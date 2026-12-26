# FD001 loader, RUL Labeler, 80/20 unit_id split
# NASA C-MAPSS FD001 dataset loader, piecewise RUL labeler, and unit-level splitter.

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

OP_COLS: list[str] = ["op_1", "op_2", "op_3"]
SENSOR_COLS: list[str] = [f"s_{i}" for i in range(1, 22)]
FD001_COLUMNS: list[str] = ["unit_id", "cycle", *OP_COLS, *SENSOR_COLS]


def load_fd001(data_dir: Path) -> tuple[pd.DataFrame, pd.DataFrame, pd.Series]:
    """Load train_FD001.txt, test_FD001.txt, and RUL_FD001.txt from ``data_dir``.

    Returns
    -------
    tuple[pd.DataFrame, pd.DataFrame, pd.Series]
        ``(train_df, test_df, rul_series)`` where train/test DataFrames have columns
        ``["unit_id", "cycle", "op_1", "op_2", "op_3", "s_1", ..., "s_21"]`` and
        ``rul_series`` contains the ground-truth RUL values for each test unit.
    """
    base_dir = Path(data_dir)
    train_path = base_dir / "train_FD001.txt"
    test_path = base_dir / "test_FD001.txt"
    rul_path = base_dir / "RUL_FD001.txt"

    for path in (train_path, test_path, rul_path):
        if not path.is_file():
            raise FileNotFoundError(f"Missing FD001 dataset file: {path}")

    train_df = pd.read_csv(train_path, sep=r"\s+", header=None, names=FD001_COLUMNS)
    test_df = pd.read_csv(test_path, sep=r"\s+", header=None, names=FD001_COLUMNS)
    rul_df = pd.read_csv(rul_path, sep=r"\s+", header=None)

    train_df["unit_id"] = train_df["unit_id"].astype(int)
    train_df["cycle"] = train_df["cycle"].astype(int)
    test_df["unit_id"] = test_df["unit_id"].astype(int)
    test_df["cycle"] = test_df["cycle"].astype(int)

    rul_series = rul_df.iloc[:, 0].astype(float).rename("rul")
    return train_df, test_df, rul_series


def add_piecewise_rul(df: pd.DataFrame, cap: int = 125) -> pd.DataFrame:
    """Compute piecewise-linear RUL (``max_cycle - cycle``) per ``unit_id``, clipped at ``cap``.

    Returns a copy of ``df`` with an added ``"rul"`` column.
    """
    if cap <= 0:
        raise ValueError(f"cap must be a positive integer, got {cap}")
    missing = {"unit_id", "cycle"} - set(df.columns)
    if missing:
        raise ValueError(f"DataFrame missing required columns: {sorted(missing)}")

    out = df.copy()
    # 
    max_cycle = out.groupby("unit_id")["cycle"].transform("max")
    out["rul"] = (max_cycle - out["cycle"]).clip(upper=cap)
    return out


def split_by_unit(
    df: pd.DataFrame,
    train_ratio: float = 0.8,
    seed: int = 42,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Split DataFrame deterministically by unique ``unit_id`` into train and validation sets.

    Raises
    ------
    ValueError
        If ``train_ratio`` is outside ``(0, 1)``, ``unit_id`` is missing, or any
        ``unit_id`` overlaps between the resulting train and validation splits.
    """
    if not (0.0 < train_ratio < 1.0):
        raise ValueError(f"train_ratio must be strictly between 0 and 1, got {train_ratio}")
    if "unit_id" not in df.columns:
        raise ValueError("DataFrame missing required column: 'unit_id'")

    unique_units = np.sort(df["unit_id"].unique())
    if len(unique_units) < 2:
        raise ValueError("Need at least 2 unique unit_ids to perform a train/validation split")

    rng = np.random.default_rng(seed)
    shuffled_units = rng.permutation(unique_units)

    n_train = int(round(len(shuffled_units) * train_ratio))
    n_train = min(max(n_train, 1), len(shuffled_units) - 1)

    train_unit_ids = set(shuffled_units[:n_train].tolist())
    val_unit_ids = set(shuffled_units[n_train:].tolist())

    overlap = train_unit_ids & val_unit_ids
    if overlap:
        raise ValueError(f"Data leakage detected: overlapping unit_ids {sorted(overlap)}")

    train_df = df[df["unit_id"].isin(train_unit_ids)].copy().reset_index(drop=True)
    val_df = df[df["unit_id"].isin(val_unit_ids)].copy().reset_index(drop=True)

    actual_overlap = set(train_df["unit_id"].unique()) & set(val_df["unit_id"].unique())
    if actual_overlap:
        raise ValueError(f"Data leakage detected: overlapping unit_ids {sorted(actual_overlap)}")

    return train_df, val_df
