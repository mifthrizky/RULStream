"""Unit tests for ml.evaluate (nasa_score, rmse, ONNX parity, latency, sha256)."""

from __future__ import annotations

import hashlib
import math
import sys
from pathlib import Path
from typing import Any

import numpy as np
import pytest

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


class _DummyInputMeta:
    def __init__(self, name: str) -> None:
        self.name = name


class _DummyOnnxSession:
    def __init__(self) -> None:
        self.calls = 0

    def get_inputs(self) -> list[_DummyInputMeta]:
        return [_DummyInputMeta("input")]

    def run(self, output_names: list[str] | None, input_feed: dict[str, Any]) -> list[Any]:
        del output_names
        self.calls += 1
        arr = input_feed["input"]
        return [np.zeros((arr.shape[0], 1), dtype=np.float32)]


def test_nasa_score_penalizes_late_strictly_harder_than_early() -> None:
    y_true = np.array([50.0])
    late_score = nasa_score(y_true, np.array([60.0]))   # d = +10
    early_score = nasa_score(y_true, np.array([40.0]))  # d = -10

    assert late_score == pytest.approx(math.exp(10.0 / 10.0) - 1.0, rel=1e-9)
    assert early_score == pytest.approx(math.exp(10.0 / 13.0) - 1.0, rel=1e-9)
    assert late_score > early_score
    assert nasa_score(y_true, y_true) == 0.0


def test_rmse_exact_value() -> None:
    y_true = np.array([10.0, 20.0, 30.0])
    y_pred = np.array([13.0, 16.0, 30.0])  # errors: 3, -4, 0 -> mse = 25/3
    assert rmse(y_true, y_pred) == pytest.approx(math.sqrt(25.0 / 3.0), rel=1e-9)


def test_verify_onnx_parity_passes_within_tol_and_raises_on_0_02_diff() -> None:
    native = np.array([12.5, 45.0, 88.2], dtype=np.float32)
    within = np.array([12.505, 44.995, 88.2], dtype=np.float32)
    exceeded = np.array([12.52, 45.0, 88.2], dtype=np.float32)

    max_diff = verify_onnx_parity(native, within, max_tol=0.01)
    assert max_diff <= 0.01

    with pytest.raises(RuntimeError, match="parity check failed"):
        verify_onnx_parity(native, exceeded, max_tol=0.01)


def test_benchmark_onnx_latency_returns_p95_ms_and_rejects_non_unit_batch() -> None:
    session = _DummyOnnxSession()
    sample = np.zeros((1, 42), dtype=np.float32)

    p95_ms = benchmark_onnx_latency(session, sample, n_runs=50, warmup_runs=5)
    assert p95_ms >= 0.0
    assert p95_ms < 10.0
    assert session.calls == 55

    with pytest.raises(ValueError, match="batch_size=1"):
        benchmark_onnx_latency(session, np.zeros((4, 42), dtype=np.float32), n_runs=10)


def test_sha256_file_matches_hashlib(tmp_path: Path) -> None:
    target = tmp_path / "dummy.onnx"
    content = b"rulstream-onnx-artifact-bytes"
    target.write_bytes(content)

    expected = hashlib.sha256(content).hexdigest()
    assert sha256_file(target) == expected
