"""Real-time ONNX Runtime RUL inference worker with InfluxDB & PostgreSQL persistence."""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import os
import signal
import sys
import threading
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import UUID

import numpy as np
import onnxruntime as ort
import paho.mqtt.client as mqtt
import pandas as pd
from influxdb_client import InfluxDBClient, Point, WriteOptions, WritePrecision
from pydantic import ValidationError
from sqlalchemy import case, create_engine, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.engine import Engine as SaEngine
from sqlalchemy.orm import Session

from rul_core.db import Alert, Engine, ModelVersion
from rul_core.features import PreprocessConfig, build_features, load_preprocess
from rul_core.schemas import RiskLevel, TelemetryPayload, clamp_rul, risk_level

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [inference] %(message)s",
)
logger = logging.getLogger("rulstream.inference")

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_TOPIC_FILTER = "rulstream/telemetry/#"
DEFAULT_DATASET = "FD001"
INFLUX_BATCH_SIZE = 50
INFLUX_FLUSH_INTERVAL_MS = 500
MAX_RECONNECT_DELAY_S = 30
MAX_GAP_FORWARD_FILL = 3


def _load_dotenv_defaults(env_path: Path) -> None:
    """Load key=value pairs from .env without overriding already-set env vars."""
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


@dataclass(frozen=True)
class LoadedModelBundle:
    session: ort.InferenceSession
    input_name: str
    config: PreprocessConfig
    model_name: str
    onnx_sha256: str
    test_rmse: float
    test_nasa_score: float


@dataclass(frozen=True)
class PredictionResult:
    run_id: UUID
    unit_id: int
    cycle: int
    ts: datetime
    predicted_rul: float
    risk_level: RiskLevel
    inference_ms: float
    e2e_ms: float


def load_and_verify_artifacts(model_dir: Path) -> LoadedModelBundle:
    """Fail-fast artifact loader: verifies files, ONNX input dim, and SHA-256."""
    base = Path(model_dir)
    model_path = base / "model.onnx"
    preprocess_path = base / "preprocess.json"
    metrics_path = base / "metrics.json"

    for required in (model_path, preprocess_path, metrics_path):
        if not required.is_file():
            raise RuntimeError(f"Required model artifact missing: {required}")

    config = load_preprocess(preprocess_path)
    metrics_raw = json.loads(metrics_path.read_text(encoding="utf-8"))
    if not isinstance(metrics_raw, dict):
        raise RuntimeError(f"Invalid metrics.json structure in {metrics_path}")

    actual_sha256 = _sha256_file(model_path)
    recorded_sha256 = str(metrics_raw.get("onnx_sha256", ""))
    if recorded_sha256 and recorded_sha256 != actual_sha256:
        raise RuntimeError(
            f"ONNX SHA-256 mismatch: model.onnx={actual_sha256} vs metrics.json={recorded_sha256}"
        )

    session = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
    inputs = session.get_inputs()
    if not inputs:
        raise RuntimeError("ONNX model exposes zero inputs")

    input_meta = inputs[0]
    expected_dim = 3 * len(config.selected_sensors)
    shape = input_meta.shape
    if len(shape) != 2 or shape[1] != expected_dim:
        raise RuntimeError(
            f"ONNX input shape mismatch: expected [batch, {expected_dim}] "
            f"(3 * {len(config.selected_sensors)} sensors), got {shape}"
        )

    test_metrics = metrics_raw.get("test_metrics", {})
    model_name = str(metrics_raw.get("selected_model", config.model_type))
    test_rmse = float(test_metrics["rmse"])
    test_nasa_score = float(test_metrics["nasa_score"])

    return LoadedModelBundle(
        session=session,
        input_name=input_meta.name,
        config=config,
        model_name=model_name,
        onnx_sha256=actual_sha256,
        test_rmse=test_rmse,
        test_nasa_score=test_nasa_score,
    )


def upsert_model_version(sa_engine: SaEngine, bundle: LoadedModelBundle) -> int:
    """Register or retrieve model_version in PostgreSQL keyed by unique onnx_sha256."""
    with Session(sa_engine) as db:
        stmt = (
            pg_insert(ModelVersion)
            .values(
                name=bundle.model_name,
                onnx_sha256=bundle.onnx_sha256,
                rmse=bundle.test_rmse,
                nasa_score=bundle.test_nasa_score,
            )
            .on_conflict_do_nothing(index_elements=["onnx_sha256"])
        )
        db.execute(stmt)
        db.commit()

        model_version_id = db.scalar(
            select(ModelVersion.id).where(ModelVersion.onnx_sha256 == bundle.onnx_sha256)
        )
        if model_version_id is None:
            raise RuntimeError("Failed to retrieve model_version.id after upsert")
        return int(model_version_id)


def prediction_to_point(result: PredictionResult, model_version: str) -> Point:
    """Build an InfluxDB ``rul_prediction`` Point."""
    ts = result.ts
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    return (
        Point("rul_prediction")
        .tag("run_id", str(result.run_id))
        .tag("unit_id", str(result.unit_id))
        .tag("risk_level", result.risk_level)
        .tag("model_version", model_version)
        .field("cycle", int(result.cycle))
        .field("predicted_rul", float(result.predicted_rul))
        .field("inference_ms", float(result.inference_ms))
        .field("e2e_ms", float(result.e2e_ms))
        .time(ts, WritePrecision.NS)
    )


class PostgresAlertStore:
    """Handles idempotent engine registration and non-flapping alert upserts with retry queue."""

    def __init__(
        self,
        sa_engine: SaEngine,
        model_version_id: int,
        dataset: str = DEFAULT_DATASET,
    ) -> None:
        self._engine = sa_engine
        self._model_version_id = model_version_id
        self._dataset = dataset
        self._known_units: set[int] = set()
        self._pending_alerts: deque[PredictionResult] = deque()
        self._lock = threading.Lock()

    def ensure_engine(self, unit_id: int) -> None:
        if unit_id in self._known_units:
            return
        try:
            with Session(self._engine) as db:
                db.execute(
                    pg_insert(Engine)
                    .values(unit_id=unit_id, dataset=self._dataset)
                    .on_conflict_do_nothing(index_elements=["unit_id"])
                )
                db.commit()
            self._known_units.add(unit_id)
        except Exception as exc:
            logger.warning("Failed to upsert engine unit_id=%d (will retry): %s", unit_id, exc)

    def _upsert_alert_db(self, res: PredictionResult) -> None:
        with Session(self._engine) as db:
            need_engine = res.unit_id not in self._known_units
            if need_engine:
                db.execute(
                    pg_insert(Engine)
                    .values(unit_id=res.unit_id, dataset=self._dataset)
                    .on_conflict_do_nothing(index_elements=["unit_id"])
                )

            stmt = pg_insert(Alert).values(
                run_id=res.run_id,
                unit_id=res.unit_id,
                level=res.risk_level,
                first_cycle=res.cycle,
                last_cycle=res.cycle,
                rul_at_open=res.predicted_rul,
                latest_rul=res.predicted_rul,
                model_version_id=self._model_version_id,
            )
            # Non-flapping: CRITICAL never downgrades back to WARNING within a run;
            # first_cycle and rul_at_open remain untouched on update.
            non_flapping_level = case(
                (Alert.level == "CRITICAL", "CRITICAL"),
                else_=stmt.excluded.level,
            )
            upsert_stmt = stmt.on_conflict_do_update(
                constraint="uq_alert_run_id_unit_id",
                set_={
                    "level": non_flapping_level,
                    "last_cycle": stmt.excluded.last_cycle,
                    "latest_rul": stmt.excluded.latest_rul,
                    "updated_at": func.now(),
                },
            )
            db.execute(upsert_stmt)
            db.commit()
            if need_engine:
                self._known_units.add(res.unit_id)

    def record_prediction(self, res: PredictionResult) -> None:
        """Ensure engine exists and upsert alert when risk_level is WARNING or CRITICAL."""
        with self._lock:
            self._drain_pending_locked()

            if res.risk_level not in ("WARNING", "CRITICAL"):
                self.ensure_engine(res.unit_id)
                return

            try:
                self._upsert_alert_db(res)
            except Exception as exc:
                logger.warning(
                    "PostgreSQL alert upsert failed for run=%s unit=%d; queued for retry: %s",
                    res.run_id,
                    res.unit_id,
                    exc,
                )
                self._pending_alerts.append(res)

    def flush_pending(self) -> int:
        with self._lock:
            return self._drain_pending_locked()

    def _drain_pending_locked(self) -> int:
        flushed = 0
        while self._pending_alerts:
            nxt = self._pending_alerts[0]
            try:
                self._upsert_alert_db(nxt)
                self._pending_alerts.popleft()
                flushed += 1
            except Exception as exc:
                logger.warning(
                    "PostgreSQL still unavailable (%d alerts pending): %s",
                    len(self._pending_alerts),
                    exc,
                )
                break
        if flushed:
            logger.info("Flushed %d queued alert upserts to PostgreSQL", flushed)
        return flushed


class InferenceWorker:
    """Maintains per-(run_id, unit_id) 30-cycle windows and runs ONNX inference."""

    def __init__(
        self,
        bundle: LoadedModelBundle,
        write_influx_point: Callable[[Point], None],
        persist_pg: Callable[[PredictionResult], None],
    ) -> None:
        self._bundle = bundle
        self._write_influx_point = write_influx_point
        self._persist_pg = persist_pg
        self._buffers: dict[tuple[UUID, int], deque[dict[str, float]]] = {}
        self._last_cycles: dict[tuple[UUID, int], int] = {}
        self._lock = threading.Lock()
        self.predictions_count = 0
        self.rejected_count = 0

    def handle_message(self, raw_bytes: bytes) -> PredictionResult | None:
        """Validate payload, update rolling window, and run inference once window == 30."""
        try:
            payload = TelemetryPayload.model_validate_json(raw_bytes)
        except ValidationError as exc:
            self.rejected_count += 1
            msg = exc.errors()[0].get("msg", str(exc)) if exc.errors() else str(exc)
            logger.warning(
                "Dropped malformed telemetry payload (total_rejected=%d): %s",
                self.rejected_count,
                msg,
            )
            return None
        except Exception as exc:
            self.rejected_count += 1
            logger.warning(
                "Dropped unreadable telemetry payload (total_rejected=%d): %s",
                self.rejected_count,
                exc,
            )
            return None

        key = (payload.run_id, payload.unit_id)
        window_size = self._bundle.config.window_size

        with self._lock:
            buf = self._buffers.get(key)
            if buf is None:
                buf = deque(maxlen=window_size)
                self._buffers[key] = buf

            prev_cycle = self._last_cycles.get(key)
            if prev_cycle is not None:
                if payload.cycle <= prev_cycle:
                    # Late/duplicate older cycle: do not re-trigger prediction
                    return None
                gap = payload.cycle - prev_cycle
                if gap > MAX_GAP_FORWARD_FILL + 1:
                    # Gap > 3 missing cycles -> reset window to warming up
                    logger.warning(
                        "Cycle gap of %d detected for run=%s unit=%d; resetting window",
                        gap - 1,
                        payload.run_id,
                        payload.unit_id,
                    )
                    buf.clear()
                elif gap > 1 and buf:
                    # Forward-fill up to 3 missing cycles
                    last_reading = buf[-1]
                    for _ in range(gap - 1):
                        buf.append(dict(last_reading))

            buf.append(dict(payload.sensors))
            self._last_cycles[key] = payload.cycle

            if len(buf) < window_size:
                return None

            window_snapshot = list(buf)

        # Build (42,) float32 feature vector using shared rul_core.features.build_features
        features = build_features(pd.DataFrame(window_snapshot), self._bundle.config)
        batch_input = np.ascontiguousarray(features.reshape(1, -1), dtype=np.float32)

        t0 = time.perf_counter()
        raw_out = self._bundle.session.run(None, {self._bundle.input_name: batch_input})[0]
        inference_ms = (time.perf_counter() - t0) * 1000.0

        raw_pred = float(np.asarray(raw_out).reshape(-1)[0])
        predicted_rul = clamp_rul(raw_pred)
        level = risk_level(predicted_rul)

        now_utc = datetime.now(timezone.utc)
        payload_ts = payload.ts if payload.ts.tzinfo is not None else payload.ts.replace(tzinfo=timezone.utc)
        e2e_ms = max(0.0, (now_utc - payload_ts).total_seconds() * 1000.0)

        result = PredictionResult(
            run_id=payload.run_id,
            unit_id=payload.unit_id,
            cycle=payload.cycle,
            ts=payload_ts,
            predicted_rul=predicted_rul,
            risk_level=level,
            inference_ms=inference_ms,
            e2e_ms=e2e_ms,
        )

        self._write_influx_point(prediction_to_point(result, model_version=self._bundle.model_name))
        self._persist_pg(result)

        self.predictions_count += 1
        if self.predictions_count % 50 == 0 or level in ("WARNING", "CRITICAL"):
            logger.info(
                "run=%s unit=%d cycle=%d rul=%.1f risk=%s inf=%.3fms",
                str(result.run_id)[:8],
                result.unit_id,
                result.cycle,
                result.predicted_rul,
                result.risk_level,
                result.inference_ms,
            )
        return result


def _connect_mqtt_with_backoff(
    client: mqtt.Client,
    broker_host: str,
    broker_port: int,
    stop_event: threading.Event,
) -> bool:
    delay = 1
    while not stop_event.is_set():
        try:
            client.connect(broker_host, broker_port, keepalive=60)
            return True
        except Exception as exc:
            logger.warning(
                "MQTT connect to %s:%d failed (%s); retrying in %ds",
                broker_host,
                broker_port,
                exc,
                delay,
            )
            stop_event.wait(timeout=float(delay))
            delay = min(MAX_RECONNECT_DELAY_S, delay * 2)
    return False


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    _load_dotenv_defaults(REPO_ROOT / ".env")
    default_influx_url = os.environ.get(
        "INFLUXDB_URL",
        f"http://localhost:{os.environ.get('INFLUXDB_PORT', '8086')}",
    )

    parser = argparse.ArgumentParser(
        description="Real-time ONNX RUL inference worker with InfluxDB and PostgreSQL persistence.",
    )
    parser.add_argument(
        "--model-dir",
        type=Path,
        default=Path(os.environ.get("MODEL_DIR", str(REPO_ROOT / "artifacts"))),
        help="Directory containing model.onnx, preprocess.json, and metrics.json",
    )
    parser.add_argument(
        "--broker-host",
        type=str,
        default=os.environ.get("MQTT_HOST", "localhost"),
        help="MQTT broker hostname",
    )
    parser.add_argument(
        "--broker-port",
        type=int,
        default=int(os.environ.get("MQTT_PORT", "1883")),
        help="MQTT broker port",
    )
    parser.add_argument(
        "--topic",
        type=str,
        default=DEFAULT_TOPIC_FILTER,
        help=f"MQTT topic filter (default: {DEFAULT_TOPIC_FILTER})",
    )
    parser.add_argument(
        "--influx-url",
        type=str,
        default=default_influx_url,
        help="InfluxDB URL",
    )
    parser.add_argument(
        "--influx-org",
        type=str,
        default=os.environ.get("INFLUXDB_ORG", "rulstream"),
        help="InfluxDB organization",
    )
    parser.add_argument(
        "--influx-bucket",
        type=str,
        default=os.environ.get("INFLUXDB_BUCKET", "telemetry"),
        help="InfluxDB bucket",
    )
    parser.add_argument(
        "--influx-token",
        type=str,
        default=os.environ.get("INFLUXDB_TOKEN", ""),
        help="InfluxDB token",
    )
    parser.add_argument(
        "--database-url",
        type=str,
        default=os.environ.get("DATABASE_URL", ""),
        help="PostgreSQL SQLAlchemy URL (default: DATABASE_URL env)",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if not args.influx_token:
        raise RuntimeError("INFLUXDB_TOKEN is required")
    if not args.database_url:
        raise RuntimeError("DATABASE_URL is required")

    # 1. Fail-fast startup: verify ONNX artifacts & register model_version BEFORE MQTT connect
    bundle = load_and_verify_artifacts(args.model_dir)
    logger.info(
        "Loaded ONNX model=%s sha256=%s input=%s dim=%d",
        bundle.model_name,
        bundle.onnx_sha256[:12],
        bundle.input_name,
        3 * len(bundle.config.selected_sensors),
    )

    sa_engine = create_engine(args.database_url, pool_pre_ping=True)
    model_version_id = upsert_model_version(sa_engine, bundle)
    logger.info("Registered model_version_id=%d in PostgreSQL", model_version_id)

    pg_store = PostgresAlertStore(sa_engine=sa_engine, model_version_id=model_version_id)

    influx_client = InfluxDBClient(
        url=args.influx_url,
        token=args.influx_token,
        org=args.influx_org,
    )
    write_api = influx_client.write_api(
        write_options=WriteOptions(
            batch_size=INFLUX_BATCH_SIZE,
            flush_interval=INFLUX_FLUSH_INTERVAL_MS,
            jitter_interval=0,
            retry_interval=1000,
            max_retries=3,
            max_retry_delay=10_000,
            exponential_base=2,
            max_close_wait=10_000,
        )
    )

    def _write_influx_point(point: Point) -> None:
        write_api.write(bucket=args.influx_bucket, org=args.influx_org, record=point)

    worker = InferenceWorker(
        bundle=bundle,
        write_influx_point=_write_influx_point,
        persist_pg=pg_store.record_prediction,
    )
    stop_event = threading.Event()

    def _handle_stop(signum: int, frame: Any) -> None:
        del signum, frame
        stop_event.set()

    signal.signal(signal.SIGINT, _handle_stop)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _handle_stop)

    def on_connect(
        client: mqtt.Client,
        userdata: Any,
        flags: mqtt.ConnectFlags,
        reason_code: mqtt.ReasonCode,
        properties: mqtt.Properties | None,
    ) -> None:
        del userdata, flags, properties
        if reason_code.is_failure:
            logger.error("MQTT connection refused: %s", reason_code)
            return
        logger.info(
            "Connected to MQTT %s:%d; subscribing to %s",
            args.broker_host,
            args.broker_port,
            args.topic,
        )
        client.subscribe(args.topic, qos=1)

    def on_disconnect(
        client: mqtt.Client,
        userdata: Any,
        disconnect_flags: mqtt.DisconnectFlags,
        reason_code: mqtt.ReasonCode,
        properties: mqtt.Properties | None,
    ) -> None:
        del client, userdata, disconnect_flags, properties
        if not stop_event.is_set():
            logger.warning("Disconnected from MQTT broker (%s); auto-reconnecting", reason_code)

    def on_message(
        client: mqtt.Client,
        userdata: Any,
        msg: mqtt.MQTTMessage,
    ) -> None:
        del client, userdata
        worker.handle_message(msg.payload)

    mqtt_client = mqtt.Client(
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        client_id=f"rulstream-inference-{os.getpid()}",
    )
    mqtt_client.reconnect_delay_set(min_delay=1, max_delay=MAX_RECONNECT_DELAY_S)
    mqtt_client.on_connect = on_connect
    mqtt_client.on_disconnect = on_disconnect
    mqtt_client.on_message = on_message

    try:
        if not _connect_mqtt_with_backoff(mqtt_client, args.broker_host, args.broker_port, stop_event):
            return 0
        mqtt_client.loop_start()

        while not stop_event.is_set():
            pg_store.flush_pending()
            stop_event.wait(timeout=2.0)
    finally:
        logger.info(
            "Shutting down inference worker (predictions=%d, rejected=%d)",
            worker.predictions_count,
            worker.rejected_count,
        )
        mqtt_client.disconnect()
        mqtt_client.loop_stop()
        pg_store.flush_pending()
        write_api.flush()
        write_api.close()
        influx_client.close()
        sa_engine.dispose()

    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
