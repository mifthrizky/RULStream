"""Unit tests for rul_core.schemas (clamp_rul, risk_level, TelemetryPayload)."""

from __future__ import annotations

import uuid
from typing import Any

import pytest
from pydantic import ValidationError

# pyrefly: ignore[missing-import]
from rul_core.schemas import TelemetryPayload, clamp_rul, risk_level


def _valid_payload() -> dict[str, Any]:
    return {
        "run_id": str(uuid.uuid4()),
        "unit_id": 81,
        "cycle": 42,
        "ts": "2026-12-24T10:00:00.000Z",
        "op_settings": [0.0, 0.0, 100.0],
        "sensors": {f"s_{i}": float(i) * 10.5 for i in range(1, 22)},
    }


@pytest.mark.parametrize(
    ("rul", "expected"),
    [
        (-5.0, "CRITICAL"),
        (0.0, "CRITICAL"),
        (20.0, "CRITICAL"),
        (20.01, "WARNING"),
        (50.0, "WARNING"),
        (50.01, "NORMAL"),
    ],
)
def test_risk_level_edges(rul: float, expected: str) -> None:
    assert risk_level(rul) == expected


def test_clamp_rul_floors_negative_values() -> None:
    assert clamp_rul(-3.2) == 0.0
    assert clamp_rul(0.0) == 0.0
    assert clamp_rul(18.75) == 18.75


def test_telemetry_payload_accepts_valid_21_sensors() -> None:
    payload = TelemetryPayload.model_validate(_valid_payload())
    assert payload.unit_id == 81
    assert payload.cycle == 42
    assert len(payload.op_settings) == 3
    assert len(payload.sensors) == 21


def test_telemetry_payload_rejects_missing_s21() -> None:
    raw = _valid_payload()
    del raw["sensors"]["s_21"]
    with pytest.raises(ValidationError):
        TelemetryPayload.model_validate(raw)


def test_telemetry_payload_rejects_extra_sensor_key() -> None:
    raw = _valid_payload()
    raw["sensors"]["s_22"] = 1.0
    with pytest.raises(ValidationError):
        TelemetryPayload.model_validate(raw)


@pytest.mark.parametrize(
    "bad_value",
    [float("nan"), float("inf"), float("-inf"), None, "518.67", True],
)
def test_telemetry_payload_rejects_non_finite_or_non_numeric_sensor(bad_value: Any) -> None:
    raw = _valid_payload()
    raw["sensors"]["s_2"] = bad_value
    with pytest.raises(ValidationError):
        TelemetryPayload.model_validate(raw)


@pytest.mark.parametrize(
    "bad_op_settings",
    [
        [0.0, 0.0],
        [0.0, 0.0, 100.0, 1.0],
        [0.0, float("nan"), 100.0],
        [0.0, float("inf"), 100.0],
        [0.0, None, 100.0],
    ],
)
def test_telemetry_payload_rejects_invalid_op_settings(bad_op_settings: list[Any]) -> None:
    raw = _valid_payload()
    raw["op_settings"] = bad_op_settings
    with pytest.raises(ValidationError):
        TelemetryPayload.model_validate(raw)
