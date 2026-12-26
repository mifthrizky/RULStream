"""Train PyTorch 1D-CNN challenger RUL model, validate on val_split, and export to ONNX.

Reuses artifacts/preprocess.json fitted on the 80-unit train_split and evaluates on the
exact same 3,524 validation windows as ml/train_xgb.py. test_FD001 stays locked.
"""

from __future__ import annotations

import copy
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
import pandas as pd
import torch
from torch import nn
from torch.utils.data import DataLoader, TensorDataset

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
    build_sequence,
    load_preprocess,
)
# pyrefly: ignore[missing-import]
from rul_core.loader import add_piecewise_rul, load_fd001, split_by_unit  # noqa: E402
# pyrefly: ignore[missing-import]
from rul_core.schemas import clamp_rul  # noqa: E402

DATA_DIR = REPO_ROOT / "data" / "raw"
ARTIFACTS_DIR = REPO_ROOT / "artifacts"
PREPROCESS_PATH = ARTIFACTS_DIR / "preprocess.json"
ONNX_PATH = ARTIFACTS_DIR / "cnn_challenger.onnx"

RUL_CAP = 125
TRAIN_RATIO = 0.8
SEED = 42

BATCH_SIZE = 64
LEARNING_RATE = 1e-3
MAX_EPOCHS = 80
PATIENCE = 10


class RulConv1DNet(nn.Module):
    """Compact 3-layer 1D-CNN for turbofan RUL regression: (B, C, L) -> (B, 1)."""

    def __init__(self, in_channels: int, dropout: float = 0.2) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Conv1d(in_channels, 32, kernel_size=3, padding=1),
            nn.ReLU(),
            nn.Conv1d(32, 64, kernel_size=3, padding=1),
            nn.ReLU(),
            nn.Conv1d(64, 64, kernel_size=3, padding=1),
            nn.ReLU(),
            nn.AdaptiveAvgPool1d(1),
            nn.Flatten(),
            nn.Dropout(p=dropout),
            nn.Linear(64, 1),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


def build_sequence_dataset(
    df: pd.DataFrame,
    config: PreprocessConfig,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Slide a 30-cycle window over every unit using ``rul_core.features.build_sequence``.

    Transposes each ``(30, 14)`` window to ``(14, 30)`` for PyTorch ``nn.Conv1d``.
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
            seq = build_sequence(win_df, config)  # (30, 14)
            windows_x.append(seq.T.copy())        # (14, 30)
            targets_y.append(float(win_df["rul"].iloc[-1]))
            last_flags.append(start == n_windows - 1)

    X = np.stack(windows_x, axis=0).astype(np.float32, copy=False)
    y = np.asarray(targets_y, dtype=np.float32)
    is_last = np.asarray(last_flags, dtype=bool)
    return X, y, is_last


def _clamp_array(preds: np.ndarray) -> np.ndarray:
    return np.asarray([clamp_rul(float(v)) for v in preds.reshape(-1)], dtype=np.float32)


@torch.no_grad()
def predict_native(model: nn.Module, loader: DataLoader[tuple[torch.Tensor, ...]]) -> np.ndarray:
    model.eval()
    preds: list[np.ndarray] = []
    for (batch_x,) in loader:
        out = model(batch_x).squeeze(-1).cpu().numpy()
        preds.append(out)
    return np.concatenate(preds, axis=0).astype(np.float32, copy=False)


def export_cnn_to_onnx(
    model: nn.Module,
    sample_input: torch.Tensor,
    onnx_path: Path,
) -> None:
    """Export eval-mode 1D-CNN to a single self-contained ONNX file with dynamic batch axis."""
    model.eval()
    onnx_path.parent.mkdir(parents=True, exist_ok=True)
    export_kwargs: dict[str, object] = {
        "input_names": ["input"],
        "output_names": ["output"],
        "dynamic_axes": {"input": {0: "batch"}, "output": {0: "batch"}},
        "opset_version": 17,
    }
    try:
        torch.onnx.export(model, (sample_input,), str(onnx_path), dynamo=False, **export_kwargs)
    except TypeError:
        torch.onnx.export(model, (sample_input,), str(onnx_path), **export_kwargs)


def main() -> None:
    torch.manual_seed(SEED)
    np.random.seed(SEED)

    # 1. Load & split identically to train_xgb.py (test_FD001 intentionally unused)
    train_df, _, _ = load_fd001(DATA_DIR)
    labeled_train_df = add_piecewise_rul(train_df, cap=RUL_CAP)
    train_split, val_split = split_by_unit(
        labeled_train_df,
        train_ratio=TRAIN_RATIO,
        seed=SEED,
    )

    # 2. Reuse saved artifacts/preprocess.json (never refit a separate scaler)
    config = load_preprocess(PREPROCESS_PATH)
    n_sensors = len(config.selected_sensors)
    print(
        f"Loaded preprocessing config from {PREPROCESS_PATH} "
        f"({n_sensors} sensors, window={config.window_size})"
    )

    # 3. Build exact same 14,207 train / 3,524 val windows transposed to (14, 30)
    X_train, y_train, _ = build_sequence_dataset(train_split, config)
    X_val, y_val, val_is_last = build_sequence_dataset(val_split, config)
    print(
        f"Sequence windows built: X_train={X_train.shape}, X_val={X_val.shape}, "
        f"val_last_windows={int(val_is_last.sum())}"
    )

    train_gen = torch.Generator().manual_seed(SEED)
    train_loader: DataLoader[tuple[torch.Tensor, torch.Tensor]] = DataLoader(
        TensorDataset(torch.from_numpy(X_train), torch.from_numpy(y_train)),
        batch_size=BATCH_SIZE,
        shuffle=True,
        generator=train_gen,
    )
    val_x_loader: DataLoader[tuple[torch.Tensor]] = DataLoader(
        TensorDataset(torch.from_numpy(X_val)),
        batch_size=256,
        shuffle=False,
    )

    # 4. Build compact 1D-CNN and train with early stopping on validation RMSE
    model = RulConv1DNet(in_channels=n_sensors, dropout=0.2)
    n_params = sum(p.numel() for p in model.parameters())
    print(f"RulConv1DNet initialized ({n_params:,} parameters)")

    optimizer = torch.optim.Adam(model.parameters(), lr=LEARNING_RATE)
    criterion = nn.MSELoss()

    best_val_rmse = float("inf")
    best_epoch = 0
    best_state = copy.deepcopy(model.state_dict())
    epochs_no_improve = 0

    for epoch in range(1, MAX_EPOCHS + 1):
        model.train()
        running_loss = 0.0
        n_samples = 0

        for batch_x, batch_y in train_loader:
            optimizer.zero_grad()
            preds = model(batch_x).squeeze(-1)
            loss = criterion(preds, batch_y)
            loss.backward()
            optimizer.step()

            bs = batch_x.size(0)
            running_loss += float(loss.item()) * bs
            n_samples += bs

        train_rmse = float(np.sqrt(running_loss / max(1, n_samples)))
        val_raw = predict_native(model, val_x_loader)
        val_clamped = _clamp_array(val_raw)
        val_rmse_epoch = rmse(y_val, val_clamped)

        improved = val_rmse_epoch < best_val_rmse - 1e-4
        if improved:
            best_val_rmse = val_rmse_epoch
            best_epoch = epoch
            best_state = copy.deepcopy(model.state_dict())
            epochs_no_improve = 0
        else:
            epochs_no_improve += 1

        if epoch == 1 or improved or epoch % 5 == 0 or epochs_no_improve >= PATIENCE:
            marker = " *" if improved else ""
            print(
                f"Epoch {epoch:02d}/{MAX_EPOCHS} | "
                f"train_rmse={train_rmse:.4f} | val_rmse={val_rmse_epoch:.4f}{marker}"
            )

        if epochs_no_improve >= PATIENCE:
            print(
                f"Early stopping at epoch {epoch} "
                f"(best epoch={best_epoch}, best val_rmse={best_val_rmse:.4f})"
            )
            break

    # Restore best validation checkpoint weights
    model.load_state_dict(best_state)
    model.eval()

    # 5. Final validation evaluation on best checkpoint
    native_raw_val = predict_native(model, val_x_loader)
    native_val_preds = _clamp_array(native_raw_val)

    all_val_rmse = rmse(y_val, native_val_preds)
    all_val_nasa = nasa_score(y_val, native_val_preds)

    last_val_rmse = rmse(y_val[val_is_last], native_val_preds[val_is_last])
    last_val_nasa = nasa_score(y_val[val_is_last], native_val_preds[val_is_last])

    print("\n=== 1D-CNN Challenger Validation Metrics (Best Checkpoint) ===")
    print(f"Best epoch             : {best_epoch}")
    print(
        f"All validation windows ({len(y_val)} windows) : "
        f"RMSE = {all_val_rmse:.4f} cycles | NASA score = {all_val_nasa:.2f}"
    )
    print(
        f"Last window per unit   ({int(val_is_last.sum())} units)    : "
        f"RMSE = {last_val_rmse:.4f} cycles | NASA score = {last_val_nasa:.2f}"
    )

    # 6. Export eval-mode model to ONNX & verify parity + p95 latency immediately
    sample_tensor = torch.from_numpy(X_val[:1].astype(np.float32, copy=False))
    export_cnn_to_onnx(model, sample_tensor, ONNX_PATH)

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
