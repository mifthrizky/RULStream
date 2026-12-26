"""Unit tests for rul_core.loader against NASA C-MAPSS FD001."""

from pathlib import Path

import pandas as pd
import pytest

from rul_core.loader import add_piecewise_rul, load_fd001, split_by_unit

DATA_DIR = Path(__file__).resolve().parent.parent / "data" / "raw"


@pytest.fixture(scope="module")
def fd001_data() -> tuple[pd.DataFrame, pd.DataFrame, pd.Series]:
    return load_fd001(DATA_DIR)


def test_train_shape_and_units(fd001_data: tuple[pd.DataFrame, pd.DataFrame, pd.Series]) -> None:
    train_df, _, _ = fd001_data
    assert train_df.shape == (20631, 26)
    assert train_df["unit_id"].nunique() == 100


def test_test_shape_units_and_rul_length(
    fd001_data: tuple[pd.DataFrame, pd.DataFrame, pd.Series],
) -> None:
    _, test_df, rul_series = fd001_data
    assert test_df.shape == (13096, 26)
    assert test_df["unit_id"].nunique() == 100
    assert len(rul_series) == 100


def test_add_piecewise_rul_bounds(
    fd001_data: tuple[pd.DataFrame, pd.DataFrame, pd.Series],
) -> None:
    train_df, _, _ = fd001_data
    labeled = add_piecewise_rul(train_df, cap=125)
    assert labeled["rul"].min() == 0
    assert labeled["rul"].max() == 125


def test_split_by_unit_no_leakage_and_deterministic(
    fd001_data: tuple[pd.DataFrame, pd.DataFrame, pd.Series],
) -> None:
    train_df, _, _ = fd001_data
    labeled = add_piecewise_rul(train_df, cap=125)

    train_a, val_a = split_by_unit(labeled, train_ratio=0.8, seed=42)
    train_b, val_b = split_by_unit(labeled, train_ratio=0.8, seed=42)

    train_units_a = set(train_a["unit_id"].unique())
    val_units_a = set(val_a["unit_id"].unique())

    assert len(train_units_a) == 80
    assert len(val_units_a) == 20
    assert train_units_a.isdisjoint(val_units_a)

    pd.testing.assert_frame_equal(train_a, train_b)
    pd.testing.assert_frame_equal(val_a, val_b)
