"""Train baseline XGBoost RUL regressor, validate strictly on val_split, and export to ONNX.

The official test_FD001 set is intentionally never touched here—test evaluation is
reserved until after comparing XGBoost and 1D-CNN on the validation split.
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import onnx
import onnxmltools
import onnxruntime as ort
import pandas as pd
import xgboost as xgb
from onnxmltools.convert.common.data_types import FloatTensorType

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ml.evaluate import (  # noqa: E402
    benchmark_onnx_latency,
    nasa_score,
    rmse,
    sha256_file,
    verify_onnx_parity,
)
# pyrefly: ignore[missing-import]
from rul_core.features import (  # noqa: E402
    PreprocessConfig,
    build_features,
    fit_preprocess,
    save_preprocess,
)
# pyrefly: ignore[missing-import]
from rul_core.loader import add_piecewise_rul, load_fd001, split_by_unit  # noqa: E402
# pyrefly: ignore[missing-import]
from rul_core.schemas import clamp_rul  # noqa: E402

DATA_DIR = REPO_ROOT / "data" / "raw"
ARTIFACTS_DIR = REPO_ROOT / "artifacts"
PREPROCESS_PATH = ARTIFACTS_DIR / "preprocess.json"
ONNX_PATH = ARTIFACTS_DIR / "xgb_baseline.onnx"

WINDOW_SIZE = 30
RUL_CAP = 125
TRAIN_RATIO = 0.8
SEED = 42


def build_window_dataset(
    df: pd.DataFrame,
    config: PreprocessConfig,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Slide a 30-cycle window over every unit in ``df`` using ``rul_core.features.build_features``.

    Returns
    -------
    tuple[np.ndarray, np.ndarray, np.ndarray]
        ``(X, y, is_last_window)`` where:
        - ``X`` has shape ``(n_windows, 42)`` and dtype ``np.float32``
        - ``y`` has shape ``(n_windows,)`` and dtype ``np.float32``
        - ``is_last_window`` is a boolean mask marking each unit's final window
    """
    windows_x: list[np.ndarray] = []
    targets_y: list[float] = []
    last_flags: list[bool] = []

    w = config.window_size
    for _, unit_df in df.groupby("unit_id", sort=True):
        unit_sorted = unit_df.sort_values("cycle", kind="mergesort").reset_index(drop=True)
        n_rows = len(unit_sorted)
        if n_rows < w:
            continue

        n_windows = n_rows - w + 1
        for start in range(n_windows):
            end = start + w
            win_df = unit_sorted.iloc[start:end]
            windows_x.append(build_features(win_df, config))
            targets_y.append(float(win_df["rul"].iloc[-1]))
            last_flags.append(start == n_windows - 1)

    X = np.stack(windows_x, axis=0).astype(np.float32, copy=False)
    y = np.asarray(targets_y, dtype=np.float32)
    is_last = np.asarray(last_flags, dtype=bool)
    return X, y, is_last


def _clamp_array(preds: np.ndarray) -> np.ndarray:
    return np.asarray([clamp_rul(float(v)) for v in preds.reshape(-1)], dtype=np.float32)


def main() -> None:
    # 1. Load & split cleanly (test_FD001 intentionally unused)
    train_df, _, _ = load_fd001(DATA_DIR)
    labeled_train_df = add_piecewise_rul(train_df, cap=RUL_CAP)
    train_split, val_split = split_by_unit(
        labeled_train_df,
        train_ratio=TRAIN_RATIO,
        seed=SEED,
    )

    # 2. Fit preprocessing on train_split only and save to artifacts/preprocess.json
    config = fit_preprocess(
        train_split,
        std_threshold=0.01,
        window_size=WINDOW_SIZE,
        rul_cap=RUL_CAP,
    )
    save_preprocess(config, PREPROCESS_PATH)
    print(f"Saved preprocessing config to {PREPROCESS_PATH} ({len(config.selected_sensors)} sensors)")

    # 3. Build 30-cycle sliding windows using shared rul_core.features.build_features
    X_train, y_train, _ = build_window_dataset(train_split, config)
    X_val, y_val, val_is_last = build_window_dataset(val_split, config)
    print(
        f"Sliding windows built: X_train={X_train.shape}, X_val={X_val.shape}, "
        f"val_last_windows={int(val_is_last.sum())}"
    )

    # 4. Train baseline XGBoost regressor
    model = xgb.XGBRegressor(
        n_estimators=300,
        max_depth=5,
        learning_rate=0.05,
        subsample=0.8,
        colsample_bytree=0.8,
        objective="reg:squarederror",
        random_state=SEED,
        n_jobs=-1,
    )
    model.fit(X_train, y_train)

    # 5. Evaluate on val_split (both all streaming windows and last window per unit)
    native_raw_val = np.asarray(model.predict(X_val), dtype=np.float32).reshape(-1)
    native_val_preds = _clamp_array(native_raw_val)

    all_val_rmse = rmse(y_val, native_val_preds)
    all_val_nasa = nasa_score(y_val, native_val_preds)

    last_val_rmse = rmse(y_val[val_is_last], native_val_preds[val_is_last])
    last_val_nasa = nasa_score(y_val[val_is_last], native_val_preds[val_is_last])

    print("\n=== XGBoost Baseline Validation Metrics ===")
    print(
        f"All validation windows ({len(y_val)} windows) : "
        f"RMSE = {all_val_rmse:.4f} cycles | NASA score = {all_val_nasa:.2f}"
    )
    print(
        f"Last window per unit   ({int(val_is_last.sum())} units)    : "
        f"RMSE = {last_val_rmse:.4f} cycles | NASA score = {last_val_nasa:.2f}"
    )

    # 6. Export to ONNX & verify parity + p95 latency immediately
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    n_features = X_train.shape[1]
    onnx_model = onnxmltools.convert_xgboost(
        model,
        initial_types=[("float_input", FloatTensorType([None, n_features]))],
    )
    onnx.save_model(onnx_model, str(ONNX_PATH))

    session = ort.InferenceSession(str(ONNX_PATH), providers=["CPUExecutionProvider"])
    input_name = session.get_inputs()[0].name
    onnx_raw_val = np.asarray(
        session.run(None, {input_name: X_val.astype(np.float32, copy=False)})[0],
        dtype=np.float32,
    ).reshape(-1)
    onnx_val_preds = _clamp_array(onnx_raw_val)

    raw_max_diff = verify_onnx_parity(native_raw_val, onnx_raw_val, max_tol=0.01)
    clamped_max_diff = verify_onnx_parity(native_val_preds, onnx_val_preds, max_tol=0.01)

    p95_ms = benchmark_onnx_latency(
        session,
        X_val[:1].astype(np.float32, copy=False),
        n_runs=500,
        enforce_target=True,
    )
    digest = sha256_file(ONNX_PATH)

    print("\n=== ONNX Export & Verification ===")
    print(f"Artifact path    : {ONNX_PATH}")
    print(f"SHA-256          : {digest}")
    print(f"Max parity diff  : raw={raw_max_diff:.6f} | clamped={clamped_max_diff:.6f} (tol <= 0.01)")
    print(f"Latency p95 (b=1): {p95_ms:.4f} ms (target < 10.0 ms)")


if __name__ == "__main__":
    main()
