"""Shared feature engineering and pure-NumPy preprocessing for training and inference."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from rul_core.loader import SENSOR_COLS


@dataclass(frozen=True)
class PreprocessConfig:
    """Serializable preprocessing specification (saved as ``preprocess.json``)."""

    selected_sensors: list[str]
    mean: dict[str, float]
    std: dict[str, float]
    window_size: int = 30
    rul_cap: int = 125
    model_type: str = "xgboost"
    input_dim: int | None = None

    def __post_init__(self) -> None:
        if self.window_size < 2:
            raise ValueError(f"window_size must be >= 2, got {self.window_size}")
        if self.rul_cap <= 0:
            raise ValueError(f"rul_cap must be > 0, got {self.rul_cap}")
        if not self.selected_sensors:
            raise ValueError("selected_sensors must not be empty")
        if len(set(self.selected_sensors)) != len(self.selected_sensors):
            raise ValueError("selected_sensors must not contain duplicates")

        sensor_set = set(self.selected_sensors)
        if set(self.mean.keys()) != sensor_set:
            raise ValueError("mean keys must exactly match selected_sensors")
        if set(self.std.keys()) != sensor_set:
            raise ValueError("std keys must exactly match selected_sensors")

        for sensor in self.selected_sensors:
            m = self.mean[sensor]
            s = self.std[sensor]
            if not math.isfinite(m):
                raise ValueError(f"Non-finite mean for sensor {sensor}: {m!r}")
            if not math.isfinite(s) or s <= 0.0:
                raise ValueError(f"std for sensor {sensor} must be finite and > 0, got {s!r}")

        if self.input_dim is None:
            object.__setattr__(self, "input_dim", len(self.selected_sensors) * 3)
        elif self.input_dim <= 0:
            raise ValueError(f"input_dim must be > 0, got {self.input_dim}")

    @property
    def feature_names(self) -> list[str]:
        """Ordered feature names produced by ``build_features``."""
        return [
            f"{sensor}_{stat}"
            for sensor in self.selected_sensors
            for stat in ("mean", "std", "slope")
        ]

    def mean_array(self) -> np.ndarray:
        return np.array([self.mean[s] for s in self.selected_sensors], dtype=np.float64)

    def std_array(self) -> np.ndarray:
        return np.array([self.std[s] for s in self.selected_sensors], dtype=np.float64)

    def to_dict(self) -> dict[str, Any]:
        return {
            "model_type": str(self.model_type),
            "input_dim": int(self.input_dim or len(self.selected_sensors) * 3),
            "selected_sensors": list(self.selected_sensors),
            "mean": {s: float(self.mean[s]) for s in self.selected_sensors},
            "std": {s: float(self.std[s]) for s in self.selected_sensors},
            "window_size": int(self.window_size),
            "rul_cap": int(self.rul_cap),
            "feature_names": self.feature_names,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> PreprocessConfig:
        required = {"selected_sensors", "mean", "std", "window_size", "rul_cap"}
        missing = sorted(required - set(data.keys()))
        if missing:
            raise ValueError(f"preprocess.json missing required fields: {missing}")

        selected_sensors = [str(s) for s in data["selected_sensors"]]
        mean = {str(k): float(v) for k, v in data["mean"].items()}
        std = {str(k): float(v) for k, v in data["std"].items()}
        raw_input_dim = data.get("input_dim")

        return cls(
            selected_sensors=selected_sensors,
            mean=mean,
            std=std,
            window_size=int(data["window_size"]),
            rul_cap=int(data["rul_cap"]),
            model_type=str(data.get("model_type", "xgboost")),
            input_dim=int(raw_input_dim) if raw_input_dim is not None else None,
        )


def fit_preprocess(
    train_df: pd.DataFrame,
    std_threshold: float = 0.01,
    window_size: int = 30,
    rul_cap: int = 125,
) -> PreprocessConfig:
    """Fit sensor selection and z-score statistics strictly on ``train_df``.

    Drops any sensor in ``s_1``..``s_21`` whose standard deviation on ``train_df``
    is below ``std_threshold`` and computes per-sensor mean and population std
    (``ddof=0``) for pure-NumPy scaling.
    """
    if std_threshold < 0.0:
        raise ValueError(f"std_threshold must be >= 0, got {std_threshold}")

    missing = [col for col in SENSOR_COLS if col not in train_df.columns]
    if missing:
        raise ValueError(f"train_df missing sensor columns: {missing}")

    raw = train_df[SENSOR_COLS].to_numpy(dtype=np.float64)
    if not np.all(np.isfinite(raw)):
        raise ValueError("train_df contains NaN or inf in sensor columns")

    col_means = raw.mean(axis=0)
    col_stds = raw.std(axis=0, ddof=0)

    selected_sensors: list[str] = []
    mean_map: dict[str, float] = {}
    std_map: dict[str, float] = {}

    for col, m_val, s_val in zip(SENSOR_COLS, col_means, col_stds, strict=True):
        if float(s_val) >= std_threshold:
            selected_sensors.append(col)
            mean_map[col] = float(m_val)
            std_map[col] = float(s_val)

    if not selected_sensors:
        raise ValueError(f"No sensors survived std_threshold={std_threshold}")

    return PreprocessConfig(
        selected_sensors=selected_sensors,
        mean=mean_map,
        std=std_map,
        window_size=window_size,
        rul_cap=rul_cap,
    )


def save_preprocess(config: PreprocessConfig, path: Path) -> None:
    """Serialize ``PreprocessConfig`` to JSON at ``path``."""
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(config.to_dict(), indent=2) + "\n", encoding="utf-8")


def load_preprocess(path: Path) -> PreprocessConfig:
    """Load and validate ``PreprocessConfig`` from JSON at ``path``."""
    target = Path(path)
    if not target.is_file():
        raise FileNotFoundError(f"Preprocess config file not found: {target}")
    data = json.loads(target.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"Expected JSON object in {target}, got {type(data).__name__}")
    return PreprocessConfig.from_dict(data)


def _scale_window_f64(window_df: pd.DataFrame, config: PreprocessConfig) -> np.ndarray:
    """Validate a single cycle window and return float64 z-scored sensor matrix."""
    if len(window_df) != config.window_size:
        raise ValueError(
            f"Expected window of length {config.window_size}, got {len(window_df)}"
        )

    missing = [col for col in config.selected_sensors if col not in window_df.columns]
    if missing:
        raise ValueError(f"window_df missing required sensor columns: {missing}")

    raw = window_df[config.selected_sensors].to_numpy(dtype=np.float64)
    if not np.all(np.isfinite(raw)):
        raise ValueError("window_df contains NaN or inf in selected sensor columns")

    return (raw - config.mean_array()) / config.std_array()


def build_sequence(window_df: pd.DataFrame, config: PreprocessConfig) -> np.ndarray:
    """Build scaled ``(window_size, n_sensors)`` ``float32`` sequence for 1D-CNN."""
    scaled = _scale_window_f64(window_df, config)
    return scaled.astype(np.float32, copy=False)


def build_features(window_df: pd.DataFrame, config: PreprocessConfig) -> np.ndarray:
    """Build 1D ``float32`` tabular feature vector ``[mean, std, slope]`` per sensor.

    Uses a closed-form vectorized dot product against ``t = 0 .. window_size - 1``
    for the linear slope, returning length ``len(selected_sensors) * 3`` (42 for FD001).
    """
    scaled = _scale_window_f64(window_df, config)

    means = scaled.mean(axis=0)
    stds = scaled.std(axis=0, ddof=0)

    t = np.arange(config.window_size, dtype=np.float64)
    t_centered = t - t.mean()
    t_denom = float(np.dot(t_centered, t_centered))
    slopes = (t_centered @ scaled) / t_denom

    # Interleave per sensor: [s2_mean, s2_std, s2_slope, s3_mean, ...]
    features = np.stack((means, stds, slopes), axis=1).reshape(-1)
    return features.astype(np.float32)
