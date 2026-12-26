# Pydantic API Contracts, risk_level()
"""Shared Pydantic v2 contracts and RUL risk helpers for RULStream."""

from __future__ import annotations

import math
from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

RiskLevel = Literal["NORMAL", "WARNING", "CRITICAL"]

EXPECTED_SENSOR_KEYS: frozenset[str] = frozenset(f"s_{i}" for i in range(1, 22))
OP_SETTINGS_LEN = 3


def clamp_rul(rul: float) -> float:
    """Floor negative RUL predictions at 0.0."""
    return max(0.0, float(rul))


def risk_level(rul: float) -> RiskLevel:
    """Map an RUL value (in cycles) to its PRD risk level."""
    if rul > 50.0:
        return "NORMAL"
    if rul > 20.0:
        return "WARNING"
    return "CRITICAL"


def _validate_finite_number(value: Any, field_label: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{field_label} must be a finite numeric value, got {type(value).__name__}")
    num = float(value)
    if not math.isfinite(num):
        raise ValueError(f"{field_label} must be finite (no NaN or inf), got {value!r}")
    return num


class TelemetryPayload(BaseModel):
    """Validated MQTT telemetry message on ``factory/engines/{unit_id}/telemetry``."""

    model_config = ConfigDict(extra="forbid")

    run_id: UUID
    unit_id: int = Field(..., gt=0)
    cycle: int = Field(..., gt=0)
    ts: datetime
    op_settings: list[float]
    sensors: dict[str, float]

    @field_validator("unit_id", "cycle", mode="before")
    @classmethod
    def _reject_bool_ids(cls, value: Any) -> Any:
        if isinstance(value, bool):
            raise ValueError("Boolean value is not allowed for integer identifier fields")
        return value

    @field_validator("op_settings", mode="before")
    @classmethod
    def _validate_op_settings(cls, value: Any) -> list[float]:
        if not isinstance(value, (list, tuple)):
            raise ValueError("op_settings must be a list of exactly 3 finite numbers")
        if len(value) != OP_SETTINGS_LEN:
            raise ValueError(f"op_settings must have exact length {OP_SETTINGS_LEN}, got {len(value)}")
        return [
            _validate_finite_number(item, f"op_settings[{idx}]")
            for idx, item in enumerate(value)
        ]

    @field_validator("sensors", mode="before")
    @classmethod
    def _validate_sensors(cls, value: Any) -> dict[str, float]:
        if not isinstance(value, dict):
            raise ValueError("sensors must be a mapping of s_1..s_21 to finite numbers")

        keys = set(value.keys())
        missing = sorted(EXPECTED_SENSOR_KEYS - keys)
        extra = sorted(keys - EXPECTED_SENSOR_KEYS)
        if missing or extra:
            parts: list[str] = []
            if missing:
                parts.append(f"missing keys: {missing}")
            if extra:
                parts.append(f"extra keys: {extra}")
            raise ValueError(f"sensors must contain exact keys s_1..s_21 ({'; '.join(parts)})")

        return {
            key: _validate_finite_number(val, f"sensors['{key}']")
            for key, val in value.items()
        }
