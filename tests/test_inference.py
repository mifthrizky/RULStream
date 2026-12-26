"""Tests for services.inference.main (warm-up gate, alert upsert idempotency, startup checks)."""

from __future__ import annotations

import json
import os
import shutil
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pytest
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import OperationalError

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from rul_core.loader import OP_COLS, SENSOR_COLS, load_fd001  # noqa: E402
from rul_core.schemas import clamp_rul, risk_level  # noqa: E402
from services.inference.main import (  # noqa: E402
    InferenceWorker,
    LoadedModelBundle,
    PostgresAlertStore,
    PredictionResult,
    _load_dotenv_defaults,
    load_and_verify_artifacts,
    upsert_model_version,
)

ARTIFACTS_DIR = REPO_ROOT / "artifacts"
DATA_DIR = REPO_ROOT / "data" / "raw"


class _NegativeOnnxSession:
    """Stub ONNX session that always predicts a negative RUL to verify clamping."""

    def run(self, output_names: list[str] | None, input_feed: dict[str, Any]) -> list[Any]:
        del output_names, input_feed
        return [np.array([[-7.25]], dtype=np.float32)]


def _row_to_payload_bytes(row: Any, run_id: uuid.UUID) -> bytes:
    payload = {
        "run_id": str(run_id),
        "unit_id": int(row.unit_id),
        "cycle": int(row.cycle),
        "ts": datetime.now(timezone.utc).isoformat(),
        "op_settings": [float(getattr(row, col)) for col in OP_COLS],
        "sensors": {col: float(getattr(row, col)) for col in SENSOR_COLS},
    }
    return json.dumps(payload).encode("utf-8")


@pytest.fixture(scope="module")
def loaded_bundle() -> LoadedModelBundle:
    return load_and_verify_artifacts(ARTIFACTS_DIR)


@pytest.fixture(scope="module")
def unit_1_rows() -> list[Any]:
    _, test_df, _ = load_fd001(DATA_DIR)
    unit_df = test_df[test_df["unit_id"] == 1].sort_values("cycle").iloc[:30]
    assert len(unit_df) == 30
    return list(unit_df.itertuples(index=False))


def test_warmup_gate_returns_none_until_cycle_30(
    loaded_bundle: LoadedModelBundle,
    unit_1_rows: list[Any],
) -> None:
    influx_points: list[Any] = []
    pg_results: list[PredictionResult] = []
    worker = InferenceWorker(
        bundle=loaded_bundle,
        write_influx_point=influx_points.append,
        persist_pg=pg_results.append,
    )
    run_id = uuid.uuid4()

    # Cycles 1..29 must stay in warm-up and return None
    for row in unit_1_rows[:29]:
        result = worker.handle_message(_row_to_payload_bytes(row, run_id))
        assert result is None

    assert len(influx_points) == 0
    assert len(pg_results) == 0

    # Cycle 30 completes the 30-cycle window and emits a clamped prediction + risk_level
    pred = worker.handle_message(_row_to_payload_bytes(unit_1_rows[29], run_id))
    assert pred is not None
    assert pred.unit_id == 1
    assert pred.cycle == 30
    assert pred.predicted_rul >= 0.0
    assert pred.predicted_rul == clamp_rul(pred.predicted_rul)
    assert pred.risk_level == risk_level(pred.predicted_rul)
    assert pred.inference_ms >= 0.0
    assert len(influx_points) == 1
    assert len(pg_results) == 1


def test_warmup_gate_clamps_negative_model_output_to_zero_critical(
    loaded_bundle: LoadedModelBundle,
    unit_1_rows: list[Any],
) -> None:
    clamped_bundle = LoadedModelBundle(
        session=_NegativeOnnxSession(),  # type: ignore[arg-type]
        input_name=loaded_bundle.input_name,
        config=loaded_bundle.config,
        model_name=loaded_bundle.model_name,
        onnx_sha256=loaded_bundle.onnx_sha256,
        test_rmse=loaded_bundle.test_rmse,
        test_nasa_score=loaded_bundle.test_nasa_score,
    )
    worker = InferenceWorker(
        bundle=clamped_bundle,
        write_influx_point=lambda _pt: None,
        persist_pg=lambda _res: None,
    )
    run_id = uuid.uuid4()

    for row in unit_1_rows[:29]:
        assert worker.handle_message(_row_to_payload_bytes(row, run_id)) is None

    pred = worker.handle_message(_row_to_payload_bytes(unit_1_rows[29], run_id))
    assert pred is not None
    assert pred.predicted_rul == 0.0
    assert pred.risk_level == "CRITICAL"


def test_alert_upsert_idempotency_and_escalation(loaded_bundle: LoadedModelBundle) -> None:
    _load_dotenv_defaults(REPO_ROOT / ".env")
    database_url = os.environ.get("DATABASE_URL")
    if not database_url:
        pytest.skip("DATABASE_URL is not configured")

    sa_engine = create_engine(database_url, pool_pre_ping=True)
    test_run_id = uuid.uuid4()
    test_unit_id = 990_001

    try:
        try:
            tables = set(inspect(sa_engine).get_table_names())
        except OperationalError as exc:
            pytest.skip(f"PostgreSQL not reachable: {exc}")

        if not {"engine", "model_version", "alert"}.issubset(tables):
            pytest.skip("PostgreSQL schema not migrated yet")

        model_version_id = upsert_model_version(sa_engine, loaded_bundle)
        store = PostgresAlertStore(sa_engine=sa_engine, model_version_id=model_version_id)
        now = datetime.now(timezone.utc)

        # 1. First WARNING inserts 1 row with first_cycle == last_cycle
        store.record_prediction(
            PredictionResult(
                run_id=test_run_id,
                unit_id=test_unit_id,
                cycle=40,
                ts=now,
                predicted_rul=35.0,
                risk_level="WARNING",
                inference_ms=0.4,
                e2e_ms=5.0,
            )
        )

        with sa_engine.connect() as conn:
            rows = conn.execute(
                text(
                    "SELECT level, first_cycle, last_cycle, rul_at_open, latest_rul "
                    "FROM alert WHERE run_id = :run_id AND unit_id = :unit_id"
                ),
                {"run_id": test_run_id, "unit_id": test_unit_id},
            ).fetchall()

        assert len(rows) == 1
        level, first_cycle, last_cycle, rul_at_open, latest_rul = rows[0]
        assert level == "WARNING"
        assert first_cycle == 40
        assert last_cycle == 40
        assert first_cycle == last_cycle
        assert rul_at_open == pytest.approx(35.0)
        assert latest_rul == pytest.approx(35.0)

        # 2. Later CRITICAL updates that exact row without changing first_cycle / rul_at_open
        store.record_prediction(
            PredictionResult(
                run_id=test_run_id,
                unit_id=test_unit_id,
                cycle=52,
                ts=now,
                predicted_rul=11.5,
                risk_level="CRITICAL",
                inference_ms=0.4,
                e2e_ms=5.0,
            )
        )

        with sa_engine.connect() as conn:
            rows = conn.execute(
                text(
                    "SELECT level, first_cycle, last_cycle, rul_at_open, latest_rul "
                    "FROM alert WHERE run_id = :run_id AND unit_id = :unit_id"
                ),
                {"run_id": test_run_id, "unit_id": test_unit_id},
            ).fetchall()

        assert len(rows) == 1
        level, first_cycle, last_cycle, rul_at_open, latest_rul = rows[0]
        assert level == "CRITICAL"
        assert first_cycle == 40
        assert last_cycle == 52
        assert rul_at_open == pytest.approx(35.0)
        assert latest_rul == pytest.approx(11.5)
    finally:
        try:
            with sa_engine.begin() as conn:
                conn.execute(
                    text("DELETE FROM alert WHERE run_id = :run_id AND unit_id = :unit_id"),
                    {"run_id": test_run_id, "unit_id": test_unit_id},
                )
                conn.execute(
                    text("DELETE FROM engine WHERE unit_id = :unit_id"),
                    {"unit_id": test_unit_id},
                )
        except Exception:
            pass
        sa_engine.dispose()


def test_startup_fails_fast_on_mismatched_sensor_count(tmp_path: Path) -> None:
    shutil.copy2(ARTIFACTS_DIR / "model.onnx", tmp_path / "model.onnx")
    shutil.copy2(ARTIFACTS_DIR / "metrics.json", tmp_path / "metrics.json")

    prep = json.loads((ARTIFACTS_DIR / "preprocess.json").read_text(encoding="utf-8"))
    dropped_sensor = prep["selected_sensors"].pop()
    prep["mean"].pop(dropped_sensor, None)
    prep["std"].pop(dropped_sensor, None)
    (tmp_path / "preprocess.json").write_text(json.dumps(prep, indent=2), encoding="utf-8")

    with pytest.raises(RuntimeError, match="ONNX input shape mismatch"):
        load_and_verify_artifacts(tmp_path)
