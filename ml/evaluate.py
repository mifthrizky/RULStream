"""Shared evaluation metrics, ONNX parity verification, latency benchmark, and hashing."""

from __future__ import annotations

import hashlib
import time
import warnings
from pathlib import Path
from typing import Any, Protocol

import numpy as np
from numpy.typing import ArrayLike

ONNX_PARITY_MAX_TOL = 0.01
TARGET_P95_LATENCY_MS = 10.0


class _OnnxInputMeta(Protocol):
    name: str


class _OnnxSessionLike(Protocol):
    def get_inputs(self) -> list[_OnnxInputMeta]: ...
    def run(self, output_names: list[str] | None, input_feed: dict[str, Any]) -> list[Any]: ...


def _as_matched_1d_arrays(
    y_true: ArrayLike,
    y_pred: ArrayLike,
) -> tuple[np.ndarray, np.ndarray]:
    yt = np.asarray(y_true, dtype=np.float64).reshape(-1)
    yp = np.asarray(y_pred, dtype=np.float64).reshape(-1)
    if yt.size == 0 or yp.size == 0:
        raise ValueError("Input prediction arrays must not be empty")
    if yt.shape != yp.shape:
        raise ValueError(f"Shape mismatch: y_true {yt.shape} vs y_pred {yp.shape}")
    if not (np.all(np.isfinite(yt)) and np.all(np.isfinite(yp))):
        raise ValueError("Input prediction arrays must contain only finite values")
    return yt, yp


def nasa_score(y_true: ArrayLike, y_pred: ArrayLike) -> float:
    """Compute the NASA C-MAPSS asymmetric scoring function.

    With ``d = y_pred - y_true``:
    - ``d < 0`` (early prediction): ``exp(-d / 13) - 1``
    - ``d >= 0`` (late prediction): ``exp(d / 10) - 1`` (penalized more heavily)
    """
    yt, yp = _as_matched_1d_arrays(y_true, y_pred)
    d = yp - yt
    penalties = np.where(d < 0.0, np.exp(-d / 13.0) - 1.0, np.exp(d / 10.0) - 1.0)
    return float(np.sum(penalties))


def rmse(y_true: ArrayLike, y_pred: ArrayLike) -> float:
    """Compute standard Root Mean Squared Error (in cycles)."""
    yt, yp = _as_matched_1d_arrays(y_true, y_pred)
    return float(np.sqrt(np.mean((yp - yt) ** 2)))


def verify_onnx_parity(
    native_preds: ArrayLike,
    onnx_preds: ArrayLike,
    max_tol: float = ONNX_PARITY_MAX_TOL,
) -> float:
    """Verify ONNX predictions match native model predictions within ``max_tol`` cycles.

    Raises ``RuntimeError`` if ``max(|native_preds - onnx_preds|) > max_tol``.
    Returns the measured maximum absolute difference when within tolerance.
    """
    if max_tol < 0.0:
        raise ValueError(f"max_tol must be >= 0, got {max_tol}")
    native, onnx = _as_matched_1d_arrays(native_preds, onnx_preds)
    max_diff = float(np.max(np.abs(native - onnx)))
    if max_diff > max_tol:
        raise RuntimeError(
            f"ONNX export parity check failed: max abs diff {max_diff:.6f} cycles "
            f"exceeds tolerance {max_tol:.6f} cycles"
        )
    return max_diff


def benchmark_onnx_latency(
    session: _OnnxSessionLike,
    sample_input: np.ndarray,
    n_runs: int = 500,
    target_p95_ms: float = TARGET_P95_LATENCY_MS,
    warmup_runs: int = 20,
    enforce_target: bool = False,
) -> float:
    """Benchmark single-window (batch_size=1) ONNX Runtime latency and return p95 in ms.

    Checks the measured p95 latency against ``target_p95_ms`` (< 10 ms PRD target),
    emitting a warning (or raising ``RuntimeError`` when ``enforce_target=True``)
    if the target is missed.
    """
    if n_runs <= 0:
        raise ValueError(f"n_runs must be > 0, got {n_runs}")

    arr = np.asarray(sample_input, dtype=np.float32)
    if arr.ndim == 0 or arr.shape[0] != 1:
        raise ValueError(
            f"sample_input must have batch_size=1 (shape[0] == 1), got shape {arr.shape}"
        )

    inputs = session.get_inputs()
    if not inputs:
        raise ValueError("ONNX session reported zero inputs")
    input_name = inputs[0].name
    feed = {input_name: arr}

    for _ in range(min(warmup_runs, n_runs)):
        session.run(None, feed)

    latencies_ms = np.empty(n_runs, dtype=np.float64)
    for i in range(n_runs):
        start = time.perf_counter()
        session.run(None, feed)
        latencies_ms[i] = (time.perf_counter() - start) * 1000.0

    p95_ms = float(np.percentile(latencies_ms, 95))
    if p95_ms >= target_p95_ms:
        msg = (
            f"ONNX p95 latency {p95_ms:.3f} ms missed target < {target_p95_ms:.1f} ms "
            f"(n_runs={n_runs})"
        )
        if enforce_target:
            raise RuntimeError(msg)
        warnings.warn(msg, RuntimeWarning, stacklevel=2)

    return p95_ms


def sha256_file(path: Path) -> str:
    """Return the lowercase hexadecimal SHA-256 digest of ``path``."""
    target = Path(path)
    if not target.is_file():
        raise FileNotFoundError(f"File not found for SHA-256 hashing: {target}")

    digest = hashlib.sha256()
    with target.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()
