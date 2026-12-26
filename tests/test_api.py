"""Unit tests for services.api.main (all 6 read-only REST & SSE endpoints)."""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal
from uuid import UUID

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from services.api.main import create_app  # noqa: E402

RUN_A = "11111111-1111-1111-1111-111111111111"
RUN_B = "22222222-2222-2222-2222-222222222222"


class _FakeRepository:
    """In-memory stub repository matching TelemetryRepository's interface."""

    poll_interval_s = 0.05

    def __init__(self, *, healthy: bool = True) -> None:
        self.healthy = healthy
        self.stream_polls = 0
        now_iso = datetime(2026, 12, 26, 6, 0, 0, tzinfo=timezone.utc).isoformat()

        self._models: list[dict[str, Any]] = [
            {
                "id": 1,
                "name": "xgboost",
                "onnx_sha256": "a" * 64,
                "rmse": 12.2399,
                "nasa_score": 221.40,
                "created_at": now_iso,
            }
        ]
        self._alerts: list[dict[str, Any]] = [
            {
                "id": 1,
                "run_id": RUN_A,
                "unit_id": 3,
                "level": "WARNING",
                "first_cycle": 124,
                "last_cycle": 126,
                "rul_at_open": 43.7,
                "latest_rul": 40.5,
                "model_version_id": 1,
                "created_at": now_iso,
                "updated_at": now_iso,
            },
            {
                "id": 2,
                "run_id": RUN_B,
                "unit_id": 7,
                "level": "CRITICAL",
                "first_cycle": 140,
                "last_cycle": 160,
                "rul_at_open": 48.0,
                "latest_rul": 12.3,
                "model_version_id": 1,
                "created_at": now_iso,
                "updated_at": now_iso,
            },
        ]
        self._engines: list[dict[str, Any]] = [
            {
                "unit_id": 1,
                "dataset": "FD001",
                "run_id": RUN_A,
                "cycle": 18,
                "status": "WARMING_UP",
                "predicted_rul": None,
                "inference_ms": None,
                "model_version": None,
                "ts": now_iso,
                "created_at": now_iso,
            },
            {
                "unit_id": 3,
                "dataset": "FD001",
                "run_id": RUN_A,
                "cycle": 126,
                "status": "WARNING",
                "predicted_rul": 40.5,
                "inference_ms": 0.08,
                "model_version": "xgboost",
                "ts": now_iso,
                "created_at": now_iso,
            },
        ]
        self._history: dict[int, dict[str, Any]] = {
            3: {
                "unit_id": 3,
                "dataset": "FD001",
                "run_id": RUN_A,
                "predictions": [
                    {
                        "cycle": 125,
                        "predicted_rul": 42.1,
                        "risk_level": "WARNING",
                        "inference_ms": 0.08,
                        "e2e_ms": 2.1,
                        "model_version": "xgboost",
                        "ts": now_iso,
                    },
                    {
                        "cycle": 126,
                        "predicted_rul": 40.5,
                        "risk_level": "WARNING",
                        "inference_ms": 0.07,
                        "e2e_ms": 1.9,
                        "model_version": "xgboost",
                        "ts": now_iso,
                    },
                ],
                "readings": [
                    {
                        "cycle": 125,
                        "ts": now_iso,
                        "sensors": {"s_2": 642.5, "s_4": 1405.2, "s_11": 47.6},
                    },
                    {
                        "cycle": 126,
                        "ts": now_iso,
                        "sensors": {"s_2": 642.8, "s_4": 1407.1, "s_11": 47.8},
                    },
                ],
                "alerts": [self._alerts[0]],
            }
        }

    def check_health(self) -> dict[str, str]:
        if self.healthy:
            return {"status": "ok", "postgres": "ok", "influxdb": "ok"}
        return {"status": "degraded", "postgres": "ok", "influxdb": "error"}

    def list_models(self) -> list[dict[str, Any]]:
        return list(self._models)

    def list_alerts(
        self,
        *,
        run_id: UUID | None = None,
        unit_id: int | None = None,
        level: Literal["WARNING", "CRITICAL"] | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        results = self._alerts
        if run_id is not None:
            results = [a for a in results if a["run_id"] == str(run_id)]
        if unit_id is not None:
            results = [a for a in results if a["unit_id"] == unit_id]
        if level is not None:
            results = [a for a in results if a["level"] == level]
        return results[:limit]

    def list_engines(self, *, run_id: UUID | None = None) -> list[dict[str, Any]]:
        if run_id is not None:
            return [e for e in self._engines if e["run_id"] == str(run_id)]
        return list(self._engines)

    def get_engine_history(
        self,
        unit_id: int,
        *,
        run_id: UUID | None = None,
        limit: int = 200,
        sensors: list[str] | None = None,
    ) -> dict[str, Any]:
        del run_id
        if unit_id not in self._history:
            raise HTTPException(status_code=404, detail=f"Engine unit {unit_id} not found.")
        base = self._history[unit_id]
        readings = base["readings"][-limit:]
        if sensors:
            readings = [
                {
                    "cycle": r["cycle"],
                    "ts": r["ts"],
                    "sensors": {k: v for k, v in r["sensors"].items() if k in sensors},
                }
                for r in readings
            ]
        return {
            "unit_id": base["unit_id"],
            "dataset": base["dataset"],
            "run_id": base["run_id"],
            "predictions": base["predictions"][-limit:],
            "readings": readings,
            "alerts": base["alerts"],
        }

    def list_runs(self) -> list[dict[str, str]]:
        return [
            {"run_id": RUN_B, "started_at": "2026-12-26T06:10:00+00:00"},
            {"run_id": RUN_A, "started_at": "2026-12-26T06:00:00+00:00"},
        ]

    def list_units(self, *, run_id: UUID | None = None) -> list[dict[str, Any]]:
        engines = self.list_engines(run_id=run_id)
        return [
            {
                "unit_id": e["unit_id"],
                "cycle": e["cycle"],
                "status": e["status"],
                "rul_pred": e["predicted_rul"],
            }
            for e in engines
        ]

    def get_unit_readings(
        self,
        unit_id: int,
        *,
        run_id: UUID | None = None,
        sensors: list[str] | None = None,
        limit: int = 200,
    ) -> list[dict[str, Any]]:
        if unit_id == 1:
            return [{"cycle": 18, "values": {"s_4": 1400.1, "s_11": 47.2}}]
        hist = self.get_engine_history(unit_id, run_id=run_id, limit=limit, sensors=sensors)
        return [{"cycle": r["cycle"], "values": r["sensors"]} for r in hist["readings"]]

    def get_unit_predictions(
        self,
        unit_id: int,
        *,
        run_id: UUID | None = None,
        limit: int = 200,
    ) -> list[dict[str, Any]]:
        if unit_id == 1:
            # Warming up unit exists -> returns empty list, not 404
            return []
        hist = self.get_engine_history(unit_id, run_id=run_id, limit=limit)
        return [
            {
                "cycle": p["cycle"],
                "rul_pred": p["predicted_rul"],
                "risk_level": p["risk_level"],
            }
            for p in hist["predictions"]
        ]

    def get_stats(self, *, run_id: UUID | None = None) -> dict[str, Any]:
        del run_id
        return {
            "p95_inference_ms": 0.14,
            "p95_e2e_ms": 4.2,
            "rejected_last_hour": 1,
        }

    def poll_warming_readings_since(
        self,
        since: datetime,
        *,
        run_id: UUID | None = None,
        unit_id: int | None = None,
    ) -> list[dict[str, Any]]:
        del since, run_id, unit_id
        if self.stream_polls == 0:
            t_now = datetime(2026, 12, 26, 6, 0, 50, tzinfo=timezone.utc)
            return [
                {
                    "run_id": RUN_A,
                    "unit_id": 1,
                    "cycle": 19,
                    "status": "WARMING_UP",
                    "rul_pred": None,
                    "_time": t_now,
                }
            ]
        return []

    def poll_predictions_since(
        self,
        since: datetime,
        *,
        run_id: UUID | None = None,
        unit_id: int | None = None,
    ) -> list[dict[str, Any]]:
        del since, run_id, unit_id
        self.stream_polls += 1
        t_now = datetime(2026, 12, 26, 6, 1, 0, tzinfo=timezone.utc)
        sample_event = {
            "run_id": RUN_A,
            "unit_id": 3,
            "cycle": 126,
            "predicted_rul": 40.5,
            "risk_level": "WARNING",
            "inference_ms": 0.08,
            "e2e_ms": 1.8,
            "model_version": "xgboost",
            "ts": t_now.isoformat(),
            "_time": t_now,
        }
        # Poll 1: emit new prediction; Poll 2: return duplicate (must dedupe -> keepalive)
        if self.stream_polls in (1, 2):
            return [dict(sample_event)]
        return []

    def poll_alerts_since(
        self,
        since: datetime,
        *,
        run_id: UUID | None = None,
        unit_id: int | None = None,
    ) -> list[dict[str, Any]]:
        del since, run_id, unit_id
        if self.stream_polls in (1, 2):
            return [
                {
                    **self._alerts[0],
                    "_updated_at": datetime(2026, 12, 26, 6, 1, 1, tzinfo=timezone.utc),
                }
            ]
        return []


def _make_client(*, healthy: bool = True) -> tuple[TestClient, _FakeRepository]:
    repo = _FakeRepository(healthy=healthy)
    app = create_app(repo=repo)  # type: ignore[arg-type]
    return TestClient(app), repo


def test_health_ok_and_cors_header() -> None:
    client, _ = _make_client(healthy=True)
    with client:
        resp = client.get("/health", headers={"Origin": "http://localhost:5173"})
        assert resp.status_code == 200
        assert resp.headers.get("access-control-allow-origin") == "http://localhost:5173"
        assert resp.json() == {
            "data": {"status": "ok", "postgres": "ok", "influxdb": "ok"},
            "error": None,
        }


def test_health_degraded_returns_503() -> None:
    client, _ = _make_client(healthy=False)
    with client:
        resp = client.get("/health")
        assert resp.status_code == 503
        body = resp.json()
        assert body["data"]["status"] == "degraded"
        assert body["error"]["code"] == "SERVICE_UNAVAILABLE"


def test_list_models() -> None:
    client, _ = _make_client()
    with client:
        resp = client.get("/api/models")
        assert resp.status_code == 200
        body = resp.json()
        assert body["error"] is None
        assert len(body["data"]) == 1
        assert body["data"][0]["name"] == "xgboost"
        assert body["data"][0]["rmse"] == pytest.approx(12.2399)


def test_list_alerts_with_filters_and_validation() -> None:
    client, _ = _make_client()
    with client:
        # Unfiltered
        all_resp = client.get("/api/alerts")
        assert all_resp.status_code == 200
        assert len(all_resp.json()["data"]) == 2

        # Filter by run_id + unit_id + level
        filtered = client.get(
            "/api/alerts",
            params={"run_id": RUN_A, "unit_id": 3, "level": "WARNING"},
        )
        assert filtered.status_code == 200
        rows = filtered.json()["data"]
        assert len(rows) == 1
        assert rows[0]["unit_id"] == 3
        assert rows[0]["level"] == "WARNING"

        # Filter by level=CRITICAL
        crit = client.get("/api/alerts", params={"level": "CRITICAL"})
        assert crit.status_code == 200
        assert [r["unit_id"] for r in crit.json()["data"]] == [7]

        # Invalid level -> 422 with { data: null, error } envelope
        bad = client.get("/api/alerts", params={"level": "LOW"})
        assert bad.status_code == 422
        assert bad.json()["data"] is None
        assert bad.json()["error"]["code"] == "VALIDATION_ERROR"


def test_list_engines() -> None:
    client, _ = _make_client()
    with client:
        resp = client.get("/api/engines")
        assert resp.status_code == 200
        body = resp.json()
        assert body["error"] is None
        engines = body["data"]
        assert len(engines) == 2
        assert engines[0]["unit_id"] == 1
        assert engines[0]["status"] == "WARMING_UP"
        assert engines[0]["predicted_rul"] is None
        assert engines[1]["unit_id"] == 3
        assert engines[1]["status"] == "WARNING"
        assert engines[1]["predicted_rul"] == pytest.approx(40.5)


def test_engine_history_success_sensor_filter_and_404() -> None:
    client, _ = _make_client()
    with client:
        resp = client.get("/api/engines/3/history", params={"sensors": "s_2,s_11"})
        assert resp.status_code == 200
        body = resp.json()
        assert body["error"] is None
        hist = body["data"]
        assert hist["unit_id"] == 3
        assert len(hist["predictions"]) == 2
        assert len(hist["readings"]) == 2
        assert set(hist["readings"][0]["sensors"].keys()) == {"s_2", "s_11"}
        assert len(hist["alerts"]) == 1

        # Invalid sensor query -> 422
        bad_sensor = client.get("/api/engines/3/history", params={"sensors": "bad_col"})
        assert bad_sensor.status_code == 422
        assert bad_sensor.json()["error"]["code"] == "VALIDATION_ERROR"

        # Unknown unit -> 404
        missing = client.get("/api/engines/99999/history")
        assert missing.status_code == 404
        assert missing.json()["data"] is None
        assert missing.json()["error"]["code"] == "NOT_FOUND"


def test_stream_emits_prediction_deduplicates_and_keepalive() -> None:
    client, _ = _make_client()
    with client:
        with client.stream("GET", "/api/stream") as resp:
            assert resp.status_code == 200
            assert "text/event-stream" in resp.headers["content-type"]
            assert resp.headers.get("x-accel-buffering") == "no"

            events: list[tuple[str, dict[str, Any]]] = []
            current_event = ""
            keepalives = 0

            for line in resp.iter_lines():
                if line.startswith("event: "):
                    current_event = line.removeprefix("event: ")
                elif line.startswith("data: "):
                    events.append((current_event, json.loads(line.removeprefix("data: "))))
                elif line == ": keepalive":
                    keepalives += 1
                    break

            event_names = [name for name, _ in events]
            assert event_names == ["unit_update", "prediction", "unit_update", "alert"]
            # First unit_update is warming up unit 1
            assert events[0][1] == {
                "unit_id": 1,
                "cycle": 19,
                "status": "WARMING_UP",
                "rul_pred": None,
            }
            # Prediction & predicted unit_update for unit 3
            assert events[1][1]["unit_id"] == 3
            assert events[1][1]["predicted_rul"] == pytest.approx(40.5)
            assert events[2][1] == {
                "unit_id": 3,
                "cycle": 126,
                "status": "WARNING",
                "rul_pred": pytest.approx(40.5),
            }
            # Alert event for unit 3 (and deduplicated on poll 2 -> keepalive)
            assert events[3][1]["id"] == 1
            assert events[3][1]["level"] == "WARNING"
            assert keepalives == 1


def test_prd_dashboard_endpoints() -> None:
    client, _ = _make_client()
    with client:
        # GET /api/runs
        runs_resp = client.get("/api/runs")
        assert runs_resp.status_code == 200
        runs = runs_resp.json()["data"]
        assert [r["run_id"] for r in runs] == [RUN_B, RUN_A]

        # GET /api/units
        units_resp = client.get("/api/units", params={"run_id": RUN_A})
        assert units_resp.status_code == 200
        units = units_resp.json()["data"]
        assert units == [
            {"unit_id": 1, "cycle": 18, "status": "WARMING_UP", "rul_pred": None},
            {"unit_id": 3, "cycle": 126, "status": "WARNING", "rul_pred": 40.5},
        ]

        # GET /api/units/{unit_id}/readings
        readings_resp = client.get(
            "/api/units/3/readings",
            params={"run_id": RUN_A, "sensors": "s_2,s_11", "limit": 50},
        )
        assert readings_resp.status_code == 200
        readings = readings_resp.json()["data"]
        assert len(readings) == 2
        assert set(readings[0]["values"].keys()) == {"s_2", "s_11"}
        assert client.get("/api/units/99999/readings").status_code == 404

        # GET /api/units/{unit_id}/predictions (warming up returns [], unknown returns 404)
        warm_preds = client.get("/api/units/1/predictions", params={"run_id": RUN_A})
        assert warm_preds.status_code == 200
        assert warm_preds.json()["data"] == []

        u3_preds = client.get("/api/units/3/predictions", params={"run_id": RUN_A})
        assert u3_preds.status_code == 200
        assert u3_preds.json()["data"][-1] == {
            "cycle": 126,
            "rul_pred": 40.5,
            "risk_level": "WARNING",
        }
        assert client.get("/api/units/99999/predictions").status_code == 404

        # GET /api/stats
        stats_resp = client.get("/api/stats", params={"run_id": RUN_A})
        assert stats_resp.status_code == 200
        assert stats_resp.json()["data"] == {
            "p95_inference_ms": 0.14,
            "p95_e2e_ms": 4.2,
            "rejected_last_hour": 1,
        }


def test_api_is_read_only() -> None:
    client, _ = _make_client()
    with client:
        assert client.post("/api/alerts", json={}).status_code == 405
        assert client.delete("/api/engines").status_code == 405
