"""Unit tests for rul_core.features (fit_preprocess, persistence, build_features, build_sequence)."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
import pytest

# pyrefly: ignore[missing-import]
from rul_core.features import (
    PreprocessConfig,
    build_features,
    build_sequence,
    fit_preprocess,
    load_preprocess,
    save_preprocess,
)
# pyrefly: ignore[missing-import]
from rul_core.loader import add_piecewise_rul, load_fd001, split_by_unit

DATA_DIR = Path(__file__).resolve().parent.parent / "data" / "raw"

EXPECTED_14_SENSORS = [
    "s_2",
    "s_3",
    "s_4",
    "s_7",
    "s_8",
    "s_9",
    "s_11",
    "s_12",
    "s_13",
    "s_14",
    "s_15",
    "s_17",
    "s_20",
    "s_21",
]


@pytest.fixture(scope="module")
def train_split() -> pd.DataFrame:
    train_df, _, _ = load_fd001(DATA_DIR)
    labeled = add_piecewise_rul(train_df, cap=125)
    tr_split, _ = split_by_unit(labeled, train_ratio=0.8, seed=42)
    return tr_split


@pytest.fixture(scope="module")
def fitted_config(train_split: pd.DataFrame) -> PreprocessConfig:
    return fit_preprocess(train_split, std_threshold=0.01, window_size=30, rul_cap=125)


@pytest.fixture(scope="module")
def sample_window(train_split: pd.DataFrame) -> pd.DataFrame:
    first_unit = int(train_split["unit_id"].iloc[0])
    return train_split[train_split["unit_id"] == first_unit].iloc[:30].copy()


def test_fit_preprocess_selects_exact_14_sensors(fitted_config: PreprocessConfig) -> None:
    assert fitted_config.selected_sensors == EXPECTED_14_SENSORS
    assert fitted_config.window_size == 30
    assert fitted_config.rul_cap == 125


def test_save_and_load_preprocess_round_trip(
    fitted_config: PreprocessConfig,
    tmp_path: Path,
) -> None:
    out_path = tmp_path / "preprocess.json"
    save_preprocess(fitted_config, out_path)
    loaded = load_preprocess(out_path)

    assert loaded.selected_sensors == fitted_config.selected_sensors
    assert loaded.window_size == fitted_config.window_size
    assert loaded.rul_cap == fitted_config.rul_cap
    assert loaded.mean == fitted_config.mean
    assert loaded.std == fitted_config.std


def test_build_features_shape_dtype_finite_and_slope_parity(
    sample_window: pd.DataFrame,
    fitted_config: PreprocessConfig,
) -> None:
    vec = build_features(sample_window, fitted_config)

    assert vec.shape == (42,)
    assert vec.dtype == np.float32
    assert np.all(np.isfinite(vec))

    # Closed-form slope should match np.polyfit on scaled sequence
    seq = build_sequence(sample_window, fitted_config).astype(np.float64)
    t = np.arange(30, dtype=np.float64)
    for idx in range(len(EXPECTED_14_SENSORS)):
        expected_slope = float(np.polyfit(t, seq[:, idx], 1)[0])
        assert vec[idx * 3 + 2] == pytest.approx(expected_slope, abs=1e-5)


def test_build_features_rejects_wrong_length_or_nan(
    sample_window: pd.DataFrame,
    fitted_config: PreprocessConfig,
) -> None:
    with pytest.raises(ValueError, match="length 30"):
        build_features(sample_window.iloc[:29], fitted_config)

    with pytest.raises(ValueError, match="NaN or inf"):
        build_features(sample_window.assign(s_2=np.nan), fitted_config)


def test_build_sequence_shape_dtype_and_validation(
    sample_window: pd.DataFrame,
    fitted_config: PreprocessConfig,
) -> None:
    seq = build_sequence(sample_window, fitted_config)

    assert seq.shape == (30, 14)
    assert seq.dtype == np.float32
    assert np.all(np.isfinite(seq))

    with pytest.raises(ValueError, match="length 30"):
        build_sequence(sample_window.iloc[:29], fitted_config)
