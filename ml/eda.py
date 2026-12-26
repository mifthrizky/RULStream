"""Exploratory Data Analysis for NASA C-MAPSS FD001.

All feature-selection statistics are computed strictly on the 80-unit training split
to prevent data leakage from validation or test sets.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

# pyrefly: ignore[missing-import]
from rul_core.loader import (
    OP_COLS,
    SENSOR_COLS,
    add_piecewise_rul,
    load_fd001,
    split_by_unit,
)

DATA_DIR = Path("data/raw")
WINDOW_SIZE = 30
RUL_CAP = 125
TRAIN_RATIO = 0.8
SEED = 42


def _count_inf(df: pd.DataFrame) -> int:
    numeric = df.select_dtypes(include=[np.number])
    return int(np.isinf(numeric.to_numpy(dtype=float)).sum())


def main() -> None:
    # 1. Load and split cleanly
    train_df, test_df, rul_series = load_fd001(DATA_DIR)
    labeled_train_df = add_piecewise_rul(train_df, cap=RUL_CAP)
    train_split, val_split = split_by_unit(
        labeled_train_df,
        train_ratio=TRAIN_RATIO,
        seed=SEED,
    )

    print("=== 1. Dataset & Split Summary ===")
    print(f"train_df shape : {train_df.shape} ({train_df['unit_id'].nunique()} units)")
    print(f"test_df shape  : {test_df.shape} ({test_df['unit_id'].nunique()} units)")
    print(f"rul_series len : {len(rul_series)}")
    print(
        f"train_split    : {train_split.shape} ({train_split['unit_id'].nunique()} units)"
    )
    print(
        f"val_split      : {val_split.shape} ({val_split['unit_id'].nunique()} units)"
    )
    print()

    # 2. Sensor variance table (computed ONLY on train_split)
    feature_cols = [*OP_COLS, *SENSOR_COLS]
    stds = train_split[feature_cols].std().sort_values()

    print("=== 2. Feature Std Dev on train_split (80 units only) ===")
    print(f"{'Column':<8} {'Std Dev':>14}")
    print("-" * 23)
    for col, std_val in stds.items():
        print(f"{col:<8} {std_val:>14.8f}")
    print()

    # 3. Integrity & window-length check
    train_nan = int(train_df.isna().sum().sum())
    test_nan = int(test_df.isna().sum().sum())
    train_inf = _count_inf(train_df)
    test_inf = _count_inf(test_df)
    train_min_len = int(train_df.groupby("unit_id")["cycle"].count().min())
    test_min_len = int(test_df.groupby("unit_id")["cycle"].count().min())

    print("=== 3. Integrity & Window-Length Check ===")
    print(
        f"train_df : NaN={train_nan}, inf={train_inf}, "
        f"min_cycles={train_min_len} (>= {WINDOW_SIZE}: {train_min_len >= WINDOW_SIZE})"
    )
    print(
        f"test_df  : NaN={test_nan}, inf={test_inf}, "
        f"min_cycles={test_min_len} (>= {WINDOW_SIZE}: {test_min_len >= WINDOW_SIZE})"
    )
    print()

    # 4. Target sanity check (on train_split only)
    rul = train_split["rul"]
    print("=== 4. Target (rul) Summary on train_split ===")
    print(f"min    : {rul.min():.2f}")
    print(f"median : {rul.median():.2f}")
    print(f"mean   : {rul.mean():.2f}")
    print(f"max    : {rul.max():.2f}")


if __name__ == "__main__":
    main()
