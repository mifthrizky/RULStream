"""Single-shot official test_FD001 evaluation and production artifact freezing.

Evaluates both candidate ONNX models (XGBoost baseline and 1D-CNN challenger) on
the official test_FD001 + RUL_FD001 (clipped at 125 cycles), enforces the PRD
RMSE <= 20.0 gate on the validation winner (xgboost), and freezes exactly three
production artifacts in artifacts/:
  - artifacts/model.onnx
  - artifacts/preprocess.json
  - artifacts/metrics.json
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort
import pandas as pd

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ml.evaluate import (  # noqa: E402
    benchmark_onnx_latency,
    nasa_score,
    rmse,
    sha256_file,
)
from ml.train_cnn import build_sequence_dataset  # noqa: E402
from ml.train_xgb import build_window_dataset  # noqa: E402
# pyrefly: ignore[missing-import]
from rul_core.features import (  # noqa: E402
    PreprocessConfig,
    build_features,
    build_sequence,
    load_preprocess,
    save_preprocess,
)
# pyrefly: ignore[missing-import]
from rul_core.loader import add_piecewise_rul, load_fd001, split_by_unit  # noqa: E402
# pyrefly: ignore[missing-import]
from rul_core.schemas import clamp_rul  # noqa: E402

DATA_DIR = REPO_ROOT / "data" / "raw"
ARTIFACTS_DIR = REPO_ROOT / "artifacts"

PREPROCESS_PATH = ARTIFACTS_DIR / "preprocess.json"
XGB_CANDIDATE_PATH = ARTIFACTS_DIR / "xgb_baseline.onnx"
CNN_CANDIDATE_PATH = ARTIFACTS_DIR / "cnn_challenger.onnx"
FINAL_MODEL_PATH = ARTIFACTS_DIR / "model.onnx"
METRICS_PATH = ARTIFACTS_DIR / "metrics.json"

TRAIN_RATIO = 0.8
SEED = 42
TEST_RMSE_GATE = 20.0


def _clamp_preds(raw: np.ndarray) -> np.ndarray:
    return np.asarray([clamp_rul(float(v)) for v in raw.reshape(-1)], dtype=np.float32)


def _run_onnx(session: ort.InferenceSession, X: np.ndarray) -> np.ndarray:
    input_name = session.get_inputs()[0].name
    raw = np.asarray(
        session.run(None, {input_name: X.astype(np.float32, copy=False)})[0],
        dtype=np.float32,
    ).reshape(-1)
    return _clamp_preds(raw)


def build_test_last_windows(
    test_df: pd.DataFrame,
    config: PreprocessConfig,
) -> tuple[np.ndarray, np.ndarray]:
    """Extract the last 30-cycle window for each test unit (1..100) for XGBoost and 1D-CNN."""
    xgb_rows: list[np.ndarray] = []
    cnn_rows: list[np.ndarray] = []
    unit_ids: list[int] = []

    w = config.window_size
    for uid, unit_df in test_df.groupby("unit_id", sort=True):
        unit_sorted = unit_df.sort_values("cycle", kind="mergesort").reset_index(drop=True)
        if len(unit_sorted) < w:
            raise ValueError(f"Test unit {uid} has only {len(unit_sorted)} cycles (< {w})")
        last_win = unit_sorted.tail(w)
        xgb_rows.append(build_features(last_win, config))
        cnn_rows.append(build_sequence(last_win, config).T.copy())
        unit_ids.append(int(uid))

    expected_ids = list(range(1, len(unit_ids) + 1))
    if unit_ids != expected_ids:
        raise ValueError(
            f"Unexpected test unit_id ordering: expected 1..{len(unit_ids)}, got {unit_ids[:5]}..."
        )

    X_test_xgb = np.stack(xgb_rows, axis=0).astype(np.float32, copy=False)
    X_test_cnn = np.stack(cnn_rows, axis=0).astype(np.float32, copy=False)
    return X_test_xgb, X_test_cnn


def main() -> None:
    for candidate in (XGB_CANDIDATE_PATH, CNN_CANDIDATE_PATH, PREPROCESS_PATH):
        if not candidate.is_file():
            raise FileNotFoundError(
                f"Required candidate artifact missing: {candidate}. "
                "Run ml/train_xgb.py and ml/train_cnn.py first."
            )

    # 1. Load dataset & saved preprocessing config
    train_df, test_df, rul_series = load_fd001(DATA_DIR)
    config = load_preprocess(PREPROCESS_PATH)

    labeled_train = add_piecewise_rul(train_df, cap=config.rul_cap)
    train_split, val_split = split_by_unit(labeled_train, train_ratio=TRAIN_RATIO, seed=SEED)

    train_unit_ids = sorted(int(u) for u in train_split["unit_id"].unique())
    val_unit_ids = sorted(int(u) for u in val_split["unit_id"].unique())
    if set(train_unit_ids) & set(val_unit_ids):
        raise ValueError("Train and validation unit_id splits overlap")

    # Clip official RUL_FD001 at 125 to match piecewise training target (PRD Acceptance Criteria)
    y_test = np.minimum(rul_series.to_numpy(dtype=np.float64), float(config.rul_cap))
    assert len(y_test) == 100, f"Expected 100 test RUL targets, got {len(y_test)}"

    # 2. Build validation & official test windows
    X_val_xgb, y_val_xgb, val_last_mask_xgb = build_window_dataset(val_split, config)
    X_val_cnn, y_val_cnn, val_last_mask_cnn = build_sequence_dataset(val_split, config)
    assert np.array_equal(y_val_xgb, y_val_cnn), "Validation target mismatch between XGB and CNN"

    X_test_xgb, X_test_cnn = build_test_last_windows(test_df, config)
    assert X_test_xgb.shape == (100, 42), f"Expected (100, 42), got {X_test_xgb.shape}"
    assert X_test_cnn.shape == (100, 14, 30), f"Expected (100, 14, 30), got {X_test_cnn.shape}"

    # 3. Single-shot ONNX evaluation on both candidate models
    xgb_session = ort.InferenceSession(str(XGB_CANDIDATE_PATH), providers=["CPUExecutionProvider"])
    cnn_session = ort.InferenceSession(str(CNN_CANDIDATE_PATH), providers=["CPUExecutionProvider"])

    xgb_val_preds = _run_onnx(xgb_session, X_val_xgb)
    cnn_val_preds = _run_onnx(cnn_session, X_val_cnn)

    xgb_test_preds = _run_onnx(xgb_session, X_test_xgb)
    cnn_test_preds = _run_onnx(cnn_session, X_test_cnn)

    xgb_p95_ms = benchmark_onnx_latency(xgb_session, X_test_xgb[:1], n_runs=500, enforce_target=True)
    cnn_p95_ms = benchmark_onnx_latency(cnn_session, X_test_cnn[:1], n_runs=500, enforce_target=True)

    xgb_test_rmse = rmse(y_test, xgb_test_preds)
    xgb_test_nasa = nasa_score(y_test, xgb_test_preds)
    cnn_test_rmse = rmse(y_test, cnn_test_preds)
    cnn_test_nasa = nasa_score(y_test, cnn_test_preds)

    xgb_val_rmse = rmse(y_val_xgb, xgb_val_preds)
    xgb_val_nasa = nasa_score(y_val_xgb, xgb_val_preds)
    cnn_val_rmse = rmse(y_val_cnn, cnn_val_preds)
    cnn_val_nasa = nasa_score(y_val_cnn, cnn_val_preds)

    print("=== Official Single-Shot Test Evaluation (test_FD001, RUL capped at 125) ===")
    print(
        f"XGBoost (winner) : Test RMSE = {xgb_test_rmse:.4f} cycles | "
        f"Test NASA = {xgb_test_nasa:.2f} | p95 = {xgb_p95_ms:.4f} ms"
    )
    print(
        f"1D-CNN           : Test RMSE = {cnn_test_rmse:.4f} cycles | "
        f"Test NASA = {cnn_test_nasa:.2f} | p95 = {cnn_p95_ms:.4f} ms"
    )

    # 4. Hard gate on validation winner (xgboost)
    if xgb_test_rmse > TEST_RMSE_GATE:
        raise AssertionError(
            f"Hard gate failed: selected winner (xgboost) test RMSE {xgb_test_rmse:.4f} "
            f"exceeds <= {TEST_RMSE_GATE:.1f} cycles"
        )

    # Release ONNX sessions cleanly before deleting candidate files on Windows
    del xgb_session
    del cnn_session

    # 5. Freeze exact 3 production artifacts in artifacts/
    shutil.copy2(XGB_CANDIDATE_PATH, FINAL_MODEL_PATH)
    final_sha256 = sha256_file(FINAL_MODEL_PATH)

    XGB_CANDIDATE_PATH.unlink()
    CNN_CANDIDATE_PATH.unlink()

    frozen_config = PreprocessConfig(
        selected_sensors=list(config.selected_sensors),
        mean=dict(config.mean),
        std=dict(config.std),
        window_size=config.window_size,
        rul_cap=config.rul_cap,
        model_type="xgboost",
        input_dim=int(X_test_xgb.shape[1]),
    )
    save_preprocess(frozen_config, PREPROCESS_PATH)

    metrics_payload: dict[str, Any] = {
        "selected_model": "xgboost",
        "onnx_sha256": final_sha256,
        "test_metrics": {
            "rmse": round(xgb_test_rmse, 4),
            "nasa_score": round(xgb_test_nasa, 2),
            "p95_inference_ms": round(xgb_p95_ms, 4),
        },
        "models": {
            "xgboost": {
                "validation": {
                    "all_windows_rmse": round(xgb_val_rmse, 4),
                    "all_windows_nasa_score": round(xgb_val_nasa, 2),
                    "last_window_rmse": round(
                        rmse(y_val_xgb[val_last_mask_xgb], xgb_val_preds[val_last_mask_xgb]), 4
                    ),
                    "last_window_nasa_score": round(
                        nasa_score(y_val_xgb[val_last_mask_xgb], xgb_val_preds[val_last_mask_xgb]),
                        2,
                    ),
                    "n_windows": int(len(y_val_xgb)),
                },
                "test": {
                    "rmse": round(xgb_test_rmse, 4),
                    "nasa_score": round(xgb_test_nasa, 2),
                    "n_units": int(len(y_test)),
                    "rul_cap": int(config.rul_cap),
                },
                "p95_inference_ms": round(xgb_p95_ms, 4),
            },
            "1d_cnn": {
                "validation": {
                    "all_windows_rmse": round(cnn_val_rmse, 4),
                    "all_windows_nasa_score": round(cnn_val_nasa, 2),
                    "last_window_rmse": round(
                        rmse(y_val_cnn[val_last_mask_cnn], cnn_val_preds[val_last_mask_cnn]), 4
                    ),
                    "last_window_nasa_score": round(
                        nasa_score(y_val_cnn[val_last_mask_cnn], cnn_val_preds[val_last_mask_cnn]),
                        2,
                    ),
                    "n_windows": int(len(y_val_cnn)),
                },
                "test": {
                    "rmse": round(cnn_test_rmse, 4),
                    "nasa_score": round(cnn_test_nasa, 2),
                    "n_units": int(len(y_test)),
                    "rul_cap": int(config.rul_cap),
                },
                "p95_inference_ms": round(cnn_p95_ms, 4),
            },
        },
        "splits": {
            "seed": SEED,
            "train_ratio": TRAIN_RATIO,
            "train_unit_ids": train_unit_ids,
            "val_unit_ids": val_unit_ids,
        },
    }
    METRICS_PATH.write_text(json.dumps(metrics_payload, indent=2) + "\n", encoding="utf-8")

    remaining = sorted(p.name for p in ARTIFACTS_DIR.iterdir())
    print("\n=== Frozen Production Artifacts ===")
    print(f"Directory contents : {remaining}")
    print(f"model.onnx SHA-256 : {final_sha256}")
    print(f"metrics.json saved : {METRICS_PATH}")
    print(f"preprocess.json    : model_type={frozen_config.model_type}, input_dim={frozen_config.input_dim}")


if __name__ == "__main__":
    main()
