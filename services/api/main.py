"""Read-only FastAPI backend and SSE prediction stream for RULStream."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Literal
from uuid import UUID

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Path as FastAPIPath, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from influxdb_client import InfluxDBClient
from pydantic import BaseModel
from sqlalchemy import create_engine, select, text
from sqlalchemy.engine import Engine as SaEngine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

# pyrefly: ignore[missing-import]
from rul_core.db import Alert, Engine, ModelVersion

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [api] %(message)s",
)
logger = logging.getLogger("rulstream.api")

REPO_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(REPO_ROOT / ".env", override=False)

VALID_SENSOR_RE = re.compile(r"^s_(?:[1-9]|1[0-9]|2[01])$")
DEFAULT_CORS_ORIGINS = ["http://localhost:5173"]
SSE_POLL_INTERVAL_S = 1.0


# ---------------------------------------------------------------------------
# Response & error models (PRD { data, error } envelope)
# ---------------------------------------------------------------------------


class ErrorDetail(BaseModel):
    code: str
    message: str


class ApiResponse(BaseModel):
    data: Any = None
    error: ErrorDetail | None = None


def ok_response(data: Any) -> dict[str, Any]:
    return {"data": data, "error": None}


def error_response(code: str, message: str) -> dict[str, Any]:
    return {"data": None, "error": {"code": code, "message": message}}


def _iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


def _parse_sensor_filter(sensors: str | None) -> list[str] | None:
    if sensors is None or not sensors.strip():
        return None
    parsed: list[str] = []
    for raw in sensors.split(","):
        name = raw.strip()
        if not name:
            continue
        if not VALID_SENSOR_RE.match(name):
            raise HTTPException(
                status_code=422,
                detail=f"Invalid sensor name '{name}'. Expected s_1 through s_21.",
            )
        if name not in parsed:
            parsed.append(name)
    return parsed or None


# ---------------------------------------------------------------------------
# Data-access repository (cleanly injectable for tests)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class ApiSettings:
    database_url: str
    influx_url: str
    influx_org: str
    influx_bucket: str
    influx_token: str
    cors_origins: list[str]
    sse_poll_interval_s: float = SSE_POLL_INTERVAL_S

    @classmethod
    def from_env(cls) -> ApiSettings:
        load_dotenv(REPO_ROOT / ".env", override=False)
        raw_origins = os.environ.get("CORS_ORIGINS", "http://localhost:5173")
        origins = [o.strip() for o in raw_origins.split(",") if o.strip()] or list(DEFAULT_CORS_ORIGINS)
        influx_url = os.environ.get(
            "INFLUXDB_URL",
            f"http://localhost:{os.environ.get('INFLUXDB_PORT', '8086')}",
        )
        return cls(
            database_url=os.environ.get("DATABASE_URL", ""),
            influx_url=influx_url,
            influx_org=os.environ.get("INFLUXDB_ORG", "rulstream"),
            influx_bucket=os.environ.get("INFLUXDB_BUCKET", "telemetry"),
            influx_token=os.environ.get("INFLUXDB_TOKEN", ""),
            cors_origins=origins,
            sse_poll_interval_s=float(os.environ.get("SSE_POLL_INTERVAL_S", str(SSE_POLL_INTERVAL_S))),
        )


class TelemetryRepository:
    """Read-only queries across PostgreSQL and InfluxDB."""

    def __init__(self, settings: ApiSettings) -> None:
        self._settings = settings
        self._sa_engine: SaEngine | None = (
            create_engine(settings.database_url, pool_pre_ping=True)
            if settings.database_url
            else None
        )
        self._influx_client: InfluxDBClient | None = (
            InfluxDBClient(
                url=settings.influx_url,
                token=settings.influx_token,
                org=settings.influx_org,
            )
            if settings.influx_token
            else None
        )

    @property
    def poll_interval_s(self) -> float:
        return self._settings.sse_poll_interval_s

    def close(self) -> None:
        if self._influx_client is not None:
            self._influx_client.close()
        if self._sa_engine is not None:
            self._sa_engine.dispose()

    def _require_pg(self) -> SaEngine:
        if self._sa_engine is None:
            raise HTTPException(status_code=503, detail="PostgreSQL is not configured.")
        return self._sa_engine

    def _require_influx(self) -> InfluxDBClient:
        if self._influx_client is None:
            raise HTTPException(status_code=503, detail="InfluxDB is not configured.")
        return self._influx_client

    # -- Health -------------------------------------------------------------

    def check_health(self) -> dict[str, str]:
        pg_status = "error"
        influx_status = "error"

        if self._sa_engine is not None:
            try:
                with self._sa_engine.connect() as conn:
                    conn.execute(text("SELECT 1"))
                pg_status = "ok"
            except Exception as exc:
                logger.warning("Postgres health check failed: %s", exc)

        if self._influx_client is not None:
            try:
                if self._influx_client.ping():
                    influx_status = "ok"
            except Exception as exc:
                logger.warning("InfluxDB health check failed: %s", exc)

        overall = "ok" if pg_status == "ok" and influx_status == "ok" else "degraded"
        return {
            "status": overall,
            "postgres": pg_status,
            "influxdb": influx_status,
        }

    # -- PostgreSQL queries -------------------------------------------------

    def list_models(self) -> list[dict[str, Any]]:
        sa_engine = self._require_pg()
        try:
            with Session(sa_engine) as db:
                rows = db.scalars(
                    select(ModelVersion).order_by(ModelVersion.created_at.desc(), ModelVersion.id.desc())
                ).all()
                return [
                    {
                        "id": m.id,
                        "name": m.name,
                        "onnx_sha256": m.onnx_sha256,
                        "rmse": m.rmse,
                        "nasa_score": m.nasa_score,
                        "created_at": _iso(m.created_at),
                    }
                    for m in rows
                ]
        except SQLAlchemyError as exc:
            logger.error("Failed to list model versions: %s", exc)
            raise HTTPException(status_code=503, detail="PostgreSQL unavailable.") from exc

    def list_alerts(
        self,
        *,
        run_id: UUID | None = None,
        unit_id: int | None = None,
        level: Literal["WARNING", "CRITICAL"] | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        sa_engine = self._require_pg()
        try:
            with Session(sa_engine) as db:
                stmt = select(Alert)
                if run_id is not None:
                    stmt = stmt.where(Alert.run_id == run_id)
                if unit_id is not None:
                    stmt = stmt.where(Alert.unit_id == unit_id)
                if level is not None:
                    stmt = stmt.where(Alert.level == level)
                stmt = stmt.order_by(Alert.updated_at.desc(), Alert.id.desc()).limit(limit)
                rows = db.scalars(stmt).all()
                return [
                    {
                        "id": a.id,
                        "run_id": str(a.run_id),
                        "unit_id": a.unit_id,
                        "level": a.level,
                        "first_cycle": a.first_cycle,
                        "last_cycle": a.last_cycle,
                        "rul_at_open": a.rul_at_open,
                        "latest_rul": a.latest_rul,
                        "model_version_id": a.model_version_id,
                        "created_at": _iso(a.created_at),
                        "updated_at": _iso(a.updated_at),
                    }
                    for a in rows
                ]
        except SQLAlchemyError as exc:
            logger.error("Failed to list alerts: %s", exc)
            raise HTTPException(status_code=503, detail="PostgreSQL unavailable.") from exc

    def _list_pg_engines(self) -> dict[int, dict[str, Any]]:
        sa_engine = self._require_pg()
        try:
            with Session(sa_engine) as db:
                rows = db.scalars(select(Engine).order_by(Engine.unit_id.asc())).all()
                return {
                    e.unit_id: {
                        "unit_id": e.unit_id,
                        "dataset": e.dataset,
                        "created_at": _iso(e.created_at),
                    }
                    for e in rows
                }
        except SQLAlchemyError as exc:
            logger.error("Failed to list engines: %s", exc)
            raise HTTPException(status_code=503, detail="PostgreSQL unavailable.") from exc

    def _get_pg_engine(self, unit_id: int) -> dict[str, Any] | None:
        sa_engine = self._require_pg()
        try:
            with Session(sa_engine) as db:
                eng = db.get(Engine, unit_id)
                if eng is None:
                    return None
                return {
                    "unit_id": eng.unit_id,
                    "dataset": eng.dataset,
                    "created_at": _iso(eng.created_at),
                }
        except SQLAlchemyError as exc:
            logger.error("Failed to fetch engine %d: %s", unit_id, exc)
            raise HTTPException(status_code=503, detail="PostgreSQL unavailable.") from exc

    # -- InfluxDB queries ---------------------------------------------------

    def _query_flux(self, flux: str) -> list[Any]:
        client = self._require_influx()
        try:
            return list(client.query_api().query(flux, org=self._settings.influx_org))
        except Exception as exc:
            logger.error("InfluxDB query failed: %s", exc)
            raise HTTPException(status_code=503, detail="InfluxDB unavailable.") from exc

    def _resolve_latest_run_id(self, unit_id: int | None = None) -> str | None:
        unit_clause = f' and r.unit_id == "{unit_id}"' if unit_id is not None else ""
        flux = (
            f'from(bucket: "{self._settings.influx_bucket}")'
            f" |> range(start: -30d)"
            f' |> filter(fn: (r) => (r._measurement == "rul_prediction" or r._measurement == "sensor_reading")'
            f' and r._field == "cycle"{unit_clause})'
            f" |> group()"
            f' |> sort(columns: ["_time"], desc: true)'
            f" |> limit(n: 1)"
        )
        tables = self._query_flux(flux)
        for table in tables:
            for record in table.records:
                run_val = record.values.get("run_id")
                if run_val:
                    return str(run_val)
        return None

    def list_engines(self, *, run_id: UUID | None = None) -> list[dict[str, Any]]:
        pg_engines = self._list_pg_engines()
        resolved_run_id = str(run_id) if run_id is not None else self._resolve_latest_run_id()

        latest_cycles: dict[int, tuple[int, str | None]] = {}
        latest_preds: dict[int, dict[str, Any]] = {}

        if resolved_run_id is not None:
            # Latest sensor cycle per unit
            cycle_flux = (
                f'from(bucket: "{self._settings.influx_bucket}")'
                f" |> range(start: -30d)"
                f' |> filter(fn: (r) => r._measurement == "sensor_reading"'
                f' and r.run_id == "{resolved_run_id}" and r._field == "cycle")'
                f' |> group(columns: ["unit_id"])'
                f" |> last()"
            )
            for table in self._query_flux(cycle_flux):
                for rec in table.records:
                    uid = int(rec.values["unit_id"])
                    latest_cycles[uid] = (int(rec.get_value()), _iso(rec.get_time()))

            # Latest prediction per unit (pivoted fields)
            pred_flux = (
                f'from(bucket: "{self._settings.influx_bucket}")'
                f" |> range(start: -30d)"
                f' |> filter(fn: (r) => r._measurement == "rul_prediction"'
                f' and r.run_id == "{resolved_run_id}")'
                f' |> pivot(rowKey: ["_time", "run_id", "unit_id", "risk_level", "model_version"],'
                f' columnKey: ["_field"], valueColumn: "_value")'
                f' |> group(columns: ["unit_id"])'
                f' |> sort(columns: ["cycle"], desc: true)'
                f" |> limit(n: 1)"
            )
            for table in self._query_flux(pred_flux):
                for rec in table.records:
                    uid = int(rec.values["unit_id"])
                    latest_preds[uid] = {
                        "cycle": int(rec.values["cycle"]),
                        "predicted_rul": float(rec.values["predicted_rul"]),
                        "risk_level": str(rec.values.get("risk_level", "NORMAL")),
                        "inference_ms": float(rec.values.get("inference_ms", 0.0)),
                        "e2e_ms": float(rec.values.get("e2e_ms", 0.0)),
                        "model_version": str(rec.values.get("model_version", "")),
                        "ts": _iso(rec.get_time()),
                    }

        all_unit_ids = sorted(set(pg_engines) | set(latest_cycles) | set(latest_preds))
        engines: list[dict[str, Any]] = []
        for uid in all_unit_ids:
            pg_info = pg_engines.get(uid)
            pred = latest_preds.get(uid)
            cyc_info = latest_cycles.get(uid)

            if pred is not None:
                cycle = max(pred["cycle"], cyc_info[0]) if cyc_info is not None else pred["cycle"]
                status = pred["risk_level"]
                predicted_rul: float | None = pred["predicted_rul"]
                inference_ms: float | None = pred["inference_ms"]
                model_version: str | None = pred["model_version"]
                ts = pred["ts"]
            else:
                cycle = cyc_info[0] if cyc_info is not None else 0
                status = "WARMING_UP"
                predicted_rul = None
                inference_ms = None
                model_version = None
                ts = cyc_info[1] if cyc_info is not None else None

            engines.append(
                {
                    "unit_id": uid,
                    "dataset": pg_info["dataset"] if pg_info is not None else "FD001",
                    "run_id": resolved_run_id,
                    "cycle": cycle,
                    "status": status,
                    "predicted_rul": predicted_rul,
                    "inference_ms": inference_ms,
                    "model_version": model_version,
                    "ts": ts,
                    "created_at": pg_info["created_at"] if pg_info is not None else None,
                }
            )

        return engines

    def get_engine_history(
        self,
        unit_id: int,
        *,
        run_id: UUID | None = None,
        limit: int = 200,
        sensors: list[str] | None = None,
    ) -> dict[str, Any]:
        pg_info = self._get_pg_engine(unit_id)
        resolved_run_id = str(run_id) if run_id is not None else self._resolve_latest_run_id(unit_id=unit_id)

        if pg_info is None and resolved_run_id is None:
            raise HTTPException(status_code=404, detail=f"Engine unit {unit_id} not found.")

        predictions: list[dict[str, Any]] = []
        readings: list[dict[str, Any]] = []

        if resolved_run_id is not None:
            # 1. Predictions history
            pred_flux = (
                f'from(bucket: "{self._settings.influx_bucket}")'
                f" |> range(start: -30d)"
                f' |> filter(fn: (r) => r._measurement == "rul_prediction"'
                f' and r.run_id == "{resolved_run_id}" and r.unit_id == "{unit_id}")'
                f' |> pivot(rowKey: ["_time", "run_id", "unit_id", "risk_level", "model_version"],'
                f' columnKey: ["_field"], valueColumn: "_value")'
                f" |> group()"
                f' |> sort(columns: ["cycle"], desc: true)'
                f" |> limit(n: {limit})"
                f' |> sort(columns: ["cycle"], desc: false)'
            )
            for table in self._query_flux(pred_flux):
                for rec in table.records:
                    predictions.append(
                        {
                            "cycle": int(rec.values["cycle"]),
                            "predicted_rul": float(rec.values["predicted_rul"]),
                            "risk_level": str(rec.values.get("risk_level", "NORMAL")),
                            "inference_ms": float(rec.values.get("inference_ms", 0.0)),
                            "e2e_ms": float(rec.values.get("e2e_ms", 0.0)),
                            "model_version": str(rec.values.get("model_version", "")),
                            "ts": _iso(rec.get_time()),
                        }
                    )

            # 2. Sensor readings history
            field_filter = ""
            if sensors:
                allowed = ["cycle", *sensors]
                clauses = " or ".join(f'r._field == "{f}"' for f in allowed)
                field_filter = f" and ({clauses})"

            reading_flux = (
                f'from(bucket: "{self._settings.influx_bucket}")'
                f" |> range(start: -30d)"
                f' |> filter(fn: (r) => r._measurement == "sensor_reading"'
                f' and r.run_id == "{resolved_run_id}" and r.unit_id == "{unit_id}"{field_filter})'
                f' |> pivot(rowKey: ["_time", "run_id", "unit_id"],'
                f' columnKey: ["_field"], valueColumn: "_value")'
                f" |> group()"
                f' |> sort(columns: ["cycle"], desc: true)'
                f" |> limit(n: {limit})"
                f' |> sort(columns: ["cycle"], desc: false)'
            )
            for table in self._query_flux(reading_flux):
                for rec in table.records:
                    sensor_vals: dict[str, float] = {}
                    for k, v in rec.values.items():
                        if VALID_SENSOR_RE.match(k) and v is not None:
                            sensor_vals[k] = float(v)
                    readings.append(
                        {
                            "cycle": int(rec.values["cycle"]),
                            "ts": _iso(rec.get_time()),
                            "sensors": sensor_vals,
                        }
                    )

        if pg_info is None and not predictions and not readings:
            raise HTTPException(status_code=404, detail=f"Engine unit {unit_id} not found.")

        alerts = self.list_alerts(
            run_id=UUID(resolved_run_id) if resolved_run_id is not None else None,
            unit_id=unit_id,
            limit=50,
        )

        return {
            "unit_id": unit_id,
            "dataset": pg_info["dataset"] if pg_info is not None else "FD001",
            "run_id": resolved_run_id,
            "predictions": predictions,
            "readings": readings,
            "alerts": alerts,
        }

    # -- PRD Dashboard queries (runs, units, readings, predictions, stats) --

    def list_runs(self) -> list[dict[str, str]]:
        flux = (
            f'from(bucket: "{self._settings.influx_bucket}")'
            f" |> range(start: -30d)"
            f' |> filter(fn: (r) => (r._measurement == "sensor_reading" or r._measurement == "rul_prediction")'
            f' and r._field == "cycle")'
            f' |> group(columns: ["run_id"])'
            f" |> first()"
        )
        earliest_by_run: dict[str, datetime] = {}
        for table in self._query_flux(flux):
            for rec in table.records:
                run_val = rec.values.get("run_id")
                rec_time = rec.get_time()
                if not run_val or rec_time is None:
                    continue
                rid = str(run_val)
                if rec_time.tzinfo is None:
                    rec_time = rec_time.replace(tzinfo=timezone.utc)
                prev = earliest_by_run.get(rid)
                if prev is None or rec_time < prev:
                    earliest_by_run[rid] = rec_time

        ordered = sorted(earliest_by_run.items(), key=lambda kv: kv[1], reverse=True)
        return [{"run_id": rid, "started_at": _iso(ts) or ""} for rid, ts in ordered]

    def list_units(self, *, run_id: UUID | None = None) -> list[dict[str, Any]]:
        resolved_run_id = str(run_id) if run_id is not None else self._resolve_latest_run_id()
        if resolved_run_id is None:
            return []

        latest_cycles: dict[int, int] = {}
        latest_preds: dict[int, tuple[int, float, str]] = {}

        cycle_flux = (
            f'from(bucket: "{self._settings.influx_bucket}")'
            f" |> range(start: -30d)"
            f' |> filter(fn: (r) => r._measurement == "sensor_reading"'
            f' and r.run_id == "{resolved_run_id}" and r._field == "cycle")'
            f' |> group(columns: ["unit_id"])'
            f" |> last()"
        )
        for table in self._query_flux(cycle_flux):
            for rec in table.records:
                latest_cycles[int(rec.values["unit_id"])] = int(rec.get_value())

        pred_flux = (
            f'from(bucket: "{self._settings.influx_bucket}")'
            f" |> range(start: -30d)"
            f' |> filter(fn: (r) => r._measurement == "rul_prediction"'
            f' and r.run_id == "{resolved_run_id}")'
            f' |> pivot(rowKey: ["_time", "run_id", "unit_id", "risk_level", "model_version"],'
            f' columnKey: ["_field"], valueColumn: "_value")'
            f' |> group(columns: ["unit_id"])'
            f' |> sort(columns: ["cycle"], desc: true)'
            f" |> limit(n: 1)"
        )
        for table in self._query_flux(pred_flux):
            for rec in table.records:
                uid = int(rec.values["unit_id"])
                latest_preds[uid] = (
                    int(rec.values["cycle"]),
                    float(rec.values["predicted_rul"]),
                    str(rec.values.get("risk_level", "NORMAL")),
                )

        unit_ids = sorted(set(latest_cycles) | set(latest_preds))
        units: list[dict[str, Any]] = []
        for uid in unit_ids:
            pred = latest_preds.get(uid)
            cyc = latest_cycles.get(uid)
            if pred is not None:
                pred_cycle, pred_rul, pred_risk = pred
                units.append(
                    {
                        "unit_id": uid,
                        "cycle": max(pred_cycle, cyc) if cyc is not None else pred_cycle,
                        "status": pred_risk,
                        "rul_pred": pred_rul,
                    }
                )
            else:
                units.append(
                    {
                        "unit_id": uid,
                        "cycle": cyc or 0,
                        "status": "WARMING_UP",
                        "rul_pred": None,
                    }
                )
        return units

    def _unit_exists_for_run(self, unit_id: int, run_id: str | None) -> bool:
        if self._get_pg_engine(unit_id) is not None:
            return True
        if run_id is None:
            return False
        flux = (
            f'from(bucket: "{self._settings.influx_bucket}")'
            f" |> range(start: -30d)"
            f' |> filter(fn: (r) => (r._measurement == "sensor_reading" or r._measurement == "rul_prediction")'
            f' and r.run_id == "{run_id}" and r.unit_id == "{unit_id}" and r._field == "cycle")'
            f" |> group()"
            f" |> limit(n: 1)"
        )
        return any(len(t.records) > 0 for t in self._query_flux(flux))

    def get_unit_readings(
        self,
        unit_id: int,
        *,
        run_id: UUID | None = None,
        sensors: list[str] | None = None,
        limit: int = 200,
    ) -> list[dict[str, Any]]:
        resolved_run_id = str(run_id) if run_id is not None else self._resolve_latest_run_id(unit_id=unit_id)
        if not self._unit_exists_for_run(unit_id, resolved_run_id):
            raise HTTPException(status_code=404, detail=f"Unit {unit_id} not found.")
        if resolved_run_id is None:
            return []

        field_filter = ""
        if sensors:
            allowed = ["cycle", *sensors]
            clauses = " or ".join(f'r._field == "{f}"' for f in allowed)
            field_filter = f" and ({clauses})"

        reading_flux = (
            f'from(bucket: "{self._settings.influx_bucket}")'
            f" |> range(start: -30d)"
            f' |> filter(fn: (r) => r._measurement == "sensor_reading"'
            f' and r.run_id == "{resolved_run_id}" and r.unit_id == "{unit_id}"{field_filter})'
            f' |> pivot(rowKey: ["_time", "run_id", "unit_id"],'
            f' columnKey: ["_field"], valueColumn: "_value")'
            f" |> group()"
            f' |> sort(columns: ["cycle"], desc: true)'
            f" |> limit(n: {limit})"
            f' |> sort(columns: ["cycle"], desc: false)'
        )
        readings: list[dict[str, Any]] = []
        for table in self._query_flux(reading_flux):
            for rec in table.records:
                values: dict[str, float] = {}
                for k, v in rec.values.items():
                    if VALID_SENSOR_RE.match(k) and v is not None:
                        values[k] = float(v)
                readings.append(
                    {
                        "cycle": int(rec.values["cycle"]),
                        "values": values,
                    }
                )
        return readings

    def get_unit_predictions(
        self,
        unit_id: int,
        *,
        run_id: UUID | None = None,
        limit: int = 200,
    ) -> list[dict[str, Any]]:
        resolved_run_id = str(run_id) if run_id is not None else self._resolve_latest_run_id(unit_id=unit_id)
        if not self._unit_exists_for_run(unit_id, resolved_run_id):
            raise HTTPException(status_code=404, detail=f"Unit {unit_id} not found.")
        if resolved_run_id is None:
            return []

        pred_flux = (
            f'from(bucket: "{self._settings.influx_bucket}")'
            f" |> range(start: -30d)"
            f' |> filter(fn: (r) => r._measurement == "rul_prediction"'
            f' and r.run_id == "{resolved_run_id}" and r.unit_id == "{unit_id}")'
            f' |> pivot(rowKey: ["_time", "run_id", "unit_id", "risk_level", "model_version"],'
            f' columnKey: ["_field"], valueColumn: "_value")'
            f" |> group()"
            f' |> sort(columns: ["cycle"], desc: true)'
            f" |> limit(n: {limit})"
            f' |> sort(columns: ["cycle"], desc: false)'
        )
        predictions: list[dict[str, Any]] = []
        for table in self._query_flux(pred_flux):
            for rec in table.records:
                predictions.append(
                    {
                        "cycle": int(rec.values["cycle"]),
                        "rul_pred": float(rec.values["predicted_rul"]),
                        "risk_level": str(rec.values.get("risk_level", "NORMAL")),
                    }
                )
        return predictions

    def get_stats(self, *, run_id: UUID | None = None) -> dict[str, Any]:
        resolved_run_id = str(run_id) if run_id is not None else self._resolve_latest_run_id()

        def _query_p95(field: str) -> float | None:
            if resolved_run_id is None:
                return None
            flux = (
                f'from(bucket: "{self._settings.influx_bucket}")'
                f" |> range(start: -30d)"
                f' |> filter(fn: (r) => r._measurement == "rul_prediction"'
                f' and r.run_id == "{resolved_run_id}" and r._field == "{field}")'
                f" |> group()"
                f' |> quantile(column: "_value", q: 0.95, method: "exact_mean")'
            )
            for table in self._query_flux(flux):
                for rec in table.records:
                    val = rec.get_value()
                    if val is not None:
                        return float(val)
            return None

        rejected_flux = (
            f'from(bucket: "{self._settings.influx_bucket}")'
            f" |> range(start: -1h)"
            f' |> filter(fn: (r) => r._measurement == "ingest_rejected")'
            f" |> group()"
            f" |> count()"
        )
        rejected_count = 0
        for table in self._query_flux(rejected_flux):
            for rec in table.records:
                val = rec.get_value()
                if val is not None:
                    rejected_count += int(val)

        return {
            "p95_inference_ms": _query_p95("inference_ms"),
            "p95_e2e_ms": _query_p95("e2e_ms"),
            "rejected_last_hour": rejected_count,
        }

    # -- SSE cursor poll ----------------------------------------------------

    def poll_predictions_since(
        self,
        since: datetime,
        *,
        run_id: UUID | None = None,
        unit_id: int | None = None,
    ) -> list[dict[str, Any]]:
        since_utc = since if since.tzinfo is not None else since.replace(tzinfo=timezone.utc)
        start_iso = since_utc.strftime("%Y-%m-%dT%H:%M:%S.%fZ")

        filters = ['r._measurement == "rul_prediction"']
        if run_id is not None:
            filters.append(f'r.run_id == "{run_id}"')
        if unit_id is not None:
            filters.append(f'r.unit_id == "{unit_id}"')

        flux = (
            f'from(bucket: "{self._settings.influx_bucket}")'
            f" |> range(start: time(v: \"{start_iso}\"))"
            f' |> filter(fn: (r) => {" and ".join(filters)})'
            f' |> pivot(rowKey: ["_time", "run_id", "unit_id", "risk_level", "model_version"],'
            f' columnKey: ["_field"], valueColumn: "_value")'
            f" |> group()"
            f' |> sort(columns: ["_time", "cycle"], desc: false)'
        )
        tables = self._query_flux(flux)
        events: list[dict[str, Any]] = []
        for table in tables:
            for rec in table.records:
                rec_time = rec.get_time()
                events.append(
                    {
                        "run_id": str(rec.values["run_id"]),
                        "unit_id": int(rec.values["unit_id"]),
                        "cycle": int(rec.values["cycle"]),
                        "predicted_rul": float(rec.values["predicted_rul"]),
                        "risk_level": str(rec.values.get("risk_level", "NORMAL")),
                        "inference_ms": float(rec.values.get("inference_ms", 0.0)),
                        "e2e_ms": float(rec.values.get("e2e_ms", 0.0)),
                        "model_version": str(rec.values.get("model_version", "")),
                        "ts": _iso(rec_time),
                        "_time": rec_time,
                    }
                )
        return events

    def poll_warming_readings_since(
        self,
        since: datetime,
        *,
        run_id: UUID | None = None,
        unit_id: int | None = None,
    ) -> list[dict[str, Any]]:
        """Return recent warming-up cycles (< 30) from sensor_reading for SSE unit_update."""
        since_utc = since if since.tzinfo is not None else since.replace(tzinfo=timezone.utc)
        start_iso = since_utc.strftime("%Y-%m-%dT%H:%M:%S.%fZ")

        filters = ['r._measurement == "sensor_reading"', 'r._field == "cycle"']
        if run_id is not None:
            filters.append(f'r.run_id == "{run_id}"')
        if unit_id is not None:
            filters.append(f'r.unit_id == "{unit_id}"')

        flux = (
            f'from(bucket: "{self._settings.influx_bucket}")'
            f" |> range(start: time(v: \"{start_iso}\"))"
            f' |> filter(fn: (r) => {" and ".join(filters)} and r._value < 30)'
            f" |> group()"
            f' |> sort(columns: ["_time"], desc: false)'
        )
        tables = self._query_flux(flux)
        events: list[dict[str, Any]] = []
        for table in tables:
            for rec in table.records:
                events.append(
                    {
                        "run_id": str(rec.values["run_id"]),
                        "unit_id": int(rec.values["unit_id"]),
                        "cycle": int(rec.get_value()),
                        "status": "WARMING_UP",
                        "rul_pred": None,
                        "_time": rec.get_time(),
                    }
                )
        return events

    def poll_alerts_since(
        self,
        since: datetime,
        *,
        run_id: UUID | None = None,
        unit_id: int | None = None,
    ) -> list[dict[str, Any]]:
        """Return alerts created or updated at/after ``since`` for SSE alert events."""
        sa_engine = self._require_pg()
        since_utc = since if since.tzinfo is not None else since.replace(tzinfo=timezone.utc)
        try:
            with Session(sa_engine) as db:
                stmt = select(Alert).where(Alert.updated_at >= since_utc)
                if run_id is not None:
                    stmt = stmt.where(Alert.run_id == run_id)
                if unit_id is not None:
                    stmt = stmt.where(Alert.unit_id == unit_id)
                stmt = stmt.order_by(Alert.updated_at.asc(), Alert.id.asc())
                rows = db.scalars(stmt).all()
                return [
                    {
                        "id": a.id,
                        "run_id": str(a.run_id),
                        "unit_id": a.unit_id,
                        "level": a.level,
                        "first_cycle": a.first_cycle,
                        "last_cycle": a.last_cycle,
                        "rul_at_open": a.rul_at_open,
                        "latest_rul": a.latest_rul,
                        "model_version_id": a.model_version_id,
                        "created_at": _iso(a.created_at),
                        "updated_at": _iso(a.updated_at),
                        "_updated_at": a.updated_at,
                    }
                    for a in rows
                ]
        except SQLAlchemyError as exc:
            logger.error("Failed to poll alerts: %s", exc)
            raise HTTPException(status_code=503, detail="PostgreSQL unavailable.") from exc


# ---------------------------------------------------------------------------
# FastAPI application factory & routes
# ---------------------------------------------------------------------------


def get_repo(request: Request) -> TelemetryRepository:
    repo: TelemetryRepository | None = getattr(request.app.state, "repo", None)
    if repo is None:
        raise HTTPException(status_code=503, detail="API repository not initialized.")
    return repo


def create_app(
    settings: ApiSettings | None = None,
    repo: TelemetryRepository | None = None,
) -> FastAPI:
    resolved_settings = settings or ApiSettings.from_env()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        if repo is not None:
            app.state.repo = repo
            owns_repo = False
        else:
            app.state.repo = TelemetryRepository(resolved_settings)
            owns_repo = True
        try:
            yield
        finally:
            if owns_repo:
                app.state.repo.close()

    app = FastAPI(
        title="RULStream Read-Only API",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=resolved_settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "OPTIONS"],
        allow_headers=["*"],
    )

    # -- Exception handlers enforcing { data, error } contract --------------

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
        code_map = {
            404: "NOT_FOUND",
            422: "VALIDATION_ERROR",
            503: "SERVICE_UNAVAILABLE",
        }
        code = code_map.get(exc.status_code, f"HTTP_{exc.status_code}")
        message = exc.detail if isinstance(exc.detail, str) else str(exc.detail)
        return JSONResponse(status_code=exc.status_code, content=error_response(code, message))

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        first_err = exc.errors()[0] if exc.errors() else {"msg": "Invalid request parameters."}
        loc = ".".join(str(part) for part in first_err.get("loc", []))
        msg = f"{loc}: {first_err.get('msg', 'Invalid value')}" if loc else str(first_err.get("msg"))
        return JSONResponse(
            status_code=422,
            content=error_response("VALIDATION_ERROR", msg),
        )

    # -- 6 Read-Only Endpoints ----------------------------------------------

    @app.get("/health", response_model=ApiResponse)
    def health(repository: TelemetryRepository = Depends(get_repo)) -> JSONResponse:
        status = repository.check_health()
        if status["status"] != "ok":
            return JSONResponse(
                status_code=503,
                content={
                    "data": status,
                    "error": {
                        "code": "SERVICE_UNAVAILABLE",
                        "message": "One or more backing stores are unavailable.",
                    },
                },
            )
        return JSONResponse(status_code=200, content=ok_response(status))

    @app.get("/api/models", response_model=ApiResponse)
    def list_models(repository: TelemetryRepository = Depends(get_repo)) -> dict[str, Any]:
        return ok_response(repository.list_models())

    @app.get("/api/alerts", response_model=ApiResponse)
    def list_alerts(
        run_id: UUID | None = Query(default=None),
        unit_id: int | None = Query(default=None, ge=1),
        level: Literal["WARNING", "CRITICAL"] | None = Query(default=None),
        limit: int = Query(default=100, ge=1, le=1000),
        repository: TelemetryRepository = Depends(get_repo),
    ) -> dict[str, Any]:
        return ok_response(
            repository.list_alerts(
                run_id=run_id,
                unit_id=unit_id,
                level=level,
                limit=limit,
            )
        )

    @app.get("/api/engines", response_model=ApiResponse)
    def list_engines(
        run_id: UUID | None = Query(default=None),
        repository: TelemetryRepository = Depends(get_repo),
    ) -> dict[str, Any]:
        return ok_response(repository.list_engines(run_id=run_id))

    @app.get("/api/engines/{unit_id}/history", response_model=ApiResponse)
    def engine_history(
        unit_id: int = FastAPIPath(..., ge=1),
        run_id: UUID | None = Query(default=None),
        limit: int = Query(default=200, ge=1, le=1000),
        sensors: str | None = Query(default=None),
        repository: TelemetryRepository = Depends(get_repo),
    ) -> dict[str, Any]:
        parsed_sensors = _parse_sensor_filter(sensors)
        return ok_response(
            repository.get_engine_history(
                unit_id,
                run_id=run_id,
                limit=limit,
                sensors=parsed_sensors,
            )
        )

    # -- PRD Dashboard Endpoints --------------------------------------------

    @app.get("/api/runs", response_model=ApiResponse)
    def list_runs(repository: TelemetryRepository = Depends(get_repo)) -> dict[str, Any]:
        return ok_response(repository.list_runs())

    @app.get("/api/units", response_model=ApiResponse)
    def list_units(
        run_id: UUID | None = Query(default=None),
        repository: TelemetryRepository = Depends(get_repo),
    ) -> dict[str, Any]:
        return ok_response(repository.list_units(run_id=run_id))

    @app.get("/api/units/{unit_id}/readings", response_model=ApiResponse)
    def unit_readings(
        unit_id: int = FastAPIPath(..., ge=1),
        run_id: UUID | None = Query(default=None),
        sensors: str | None = Query(default=None),
        limit: int = Query(default=200, ge=1, le=1000),
        repository: TelemetryRepository = Depends(get_repo),
    ) -> dict[str, Any]:
        parsed_sensors = _parse_sensor_filter(sensors)
        return ok_response(
            repository.get_unit_readings(
                unit_id,
                run_id=run_id,
                sensors=parsed_sensors,
                limit=limit,
            )
        )

    @app.get("/api/units/{unit_id}/predictions", response_model=ApiResponse)
    def unit_predictions(
        unit_id: int = FastAPIPath(..., ge=1),
        run_id: UUID | None = Query(default=None),
        limit: int = Query(default=200, ge=1, le=1000),
        repository: TelemetryRepository = Depends(get_repo),
    ) -> dict[str, Any]:
        return ok_response(
            repository.get_unit_predictions(
                unit_id,
                run_id=run_id,
                limit=limit,
            )
        )

    @app.get("/api/stats", response_model=ApiResponse)
    def system_stats(
        run_id: UUID | None = Query(default=None),
        repository: TelemetryRepository = Depends(get_repo),
    ) -> dict[str, Any]:
        return ok_response(repository.get_stats(run_id=run_id))

    @app.get("/api/stream")
    async def stream_predictions(
        request: Request,
        run_id: UUID | None = Query(default=None),
        unit_id: int | None = Query(default=None, ge=1),
        repository: TelemetryRepository = Depends(get_repo),
    ) -> StreamingResponse:
        poll_interval = max(0.05, repository.poll_interval_s)
        poll_warming = getattr(repository, "poll_warming_readings_since", None)
        poll_alerts = getattr(repository, "poll_alerts_since", None)

        async def event_generator() -> AsyncIterator[str]:
            now_start = datetime.now(timezone.utc) - timedelta(seconds=poll_interval)
            pred_cursor = now_start
            warming_cursor = now_start
            alert_cursor = now_start
            seen_preds: set[tuple[str, int, int]] = set()
            seen_warming: set[tuple[str, int, int]] = set()
            seen_alerts: dict[int, str] = {}

            try:
                while not await request.is_disconnected():
                    emitted = False

                    # 1. Poll warming-up cycles (< 30) for live unit_update
                    if callable(poll_warming):
                        try:
                            warm_records = await asyncio.to_thread(
                                poll_warming,
                                warming_cursor,
                                run_id=run_id,
                                unit_id=unit_id,
                            )
                            max_warm_time = warming_cursor
                            for wrec in warm_records:
                                wtime = wrec.pop("_time", None)
                                wkey = (wrec["run_id"], wrec["unit_id"], wrec["cycle"])
                                if wkey in seen_warming:
                                    continue
                                seen_warming.add(wkey)
                                if len(seen_warming) > 10_000:
                                    seen_warming.clear()
                                    seen_warming.add(wkey)
                                if isinstance(wtime, datetime):
                                    if wtime.tzinfo is None:
                                        wtime = wtime.replace(tzinfo=timezone.utc)
                                    if wtime > max_warm_time:
                                        max_warm_time = wtime
                                unit_payload = {
                                    "unit_id": wrec["unit_id"],
                                    "cycle": wrec["cycle"],
                                    "status": "WARMING_UP",
                                    "rul_pred": None,
                                }
                                yield f"event: unit_update\ndata: {json.dumps(unit_payload)}\n\n"
                                emitted = True
                            warming_cursor = max_warm_time
                        except HTTPException as exc:
                            payload = json.dumps({"code": "STREAM_POLL_ERROR", "message": exc.detail})
                            yield f"event: error\ndata: {payload}\n\n"

                    # 2. Poll rul_prediction -> emit prediction + unit_update
                    try:
                        records = await asyncio.to_thread(
                            repository.poll_predictions_since,
                            pred_cursor,
                            run_id=run_id,
                            unit_id=unit_id,
                        )
                    except HTTPException as exc:
                        payload = json.dumps({"code": "STREAM_POLL_ERROR", "message": exc.detail})
                        yield f"event: error\ndata: {payload}\n\n"
                        await asyncio.sleep(poll_interval)
                        continue

                    max_pred_time = pred_cursor
                    for rec in records:
                        rec_time = rec.pop("_time", None)
                        key = (rec["run_id"], rec["unit_id"], rec["cycle"])
                        if key in seen_preds:
                            continue
                        seen_preds.add(key)
                        if len(seen_preds) > 10_000:
                            seen_preds.clear()
                            seen_preds.add(key)
                        if isinstance(rec_time, datetime):
                            if rec_time.tzinfo is None:
                                rec_time = rec_time.replace(tzinfo=timezone.utc)
                            if rec_time > max_pred_time:
                                max_pred_time = rec_time

                        yield f"event: prediction\ndata: {json.dumps(rec)}\n\n"
                        unit_payload = {
                            "unit_id": rec["unit_id"],
                            "cycle": rec["cycle"],
                            "status": rec["risk_level"],
                            "rul_pred": rec["predicted_rul"],
                        }
                        yield f"event: unit_update\ndata: {json.dumps(unit_payload)}\n\n"
                        emitted = True

                    if max_pred_time > pred_cursor:
                        pred_cursor = max_pred_time

                    # 3. Poll PostgreSQL alerts -> emit alert upserts
                    if callable(poll_alerts):
                        try:
                            alert_records = await asyncio.to_thread(
                                poll_alerts,
                                alert_cursor,
                                run_id=run_id,
                                unit_id=unit_id,
                            )
                            max_alert_time = alert_cursor
                            for arec in alert_records:
                                atime = arec.pop("_updated_at", None)
                                aid = int(arec["id"])
                                stamp = str(arec.get("updated_at", ""))
                                if seen_alerts.get(aid) == stamp:
                                    continue
                                seen_alerts[aid] = stamp
                                if isinstance(atime, datetime):
                                    if atime.tzinfo is None:
                                        atime = atime.replace(tzinfo=timezone.utc)
                                    if atime > max_alert_time:
                                        max_alert_time = atime
                                yield f"event: alert\ndata: {json.dumps(arec)}\n\n"
                                emitted = True
                            alert_cursor = max_alert_time
                        except HTTPException as exc:
                            payload = json.dumps({"code": "STREAM_POLL_ERROR", "message": exc.detail})
                            yield f"event: error\ndata: {payload}\n\n"

                    if not emitted:
                        yield ": keepalive\n\n"

                    await asyncio.sleep(poll_interval)
            except asyncio.CancelledError:
                return

        return StreamingResponse(
            event_generator(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )

    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    host = os.environ.get("API_HOST", "0.0.0.0")
    port = int(os.environ.get("API_PORT", "8000"))
    uvicorn.run("services.api.main:app", host=host, port=port, reload=False)
