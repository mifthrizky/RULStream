"""NASA C-MAPSS FD001 MQTT telemetry replay simulator."""

from __future__ import annotations

import argparse
import logging
import os
import signal
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import paho.mqtt.client as mqtt
import pandas as pd

# pyrefly: ignore[missing-import]
from rul_core.loader import OP_COLS, SENSOR_COLS, load_fd001
# pyrefly: ignore[missing-import]
from rul_core.schemas import TelemetryPayload

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [simulator] %(message)s",
)
logger = logging.getLogger("rulstream.simulator")

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATA_DIR = REPO_ROOT / "data" / "raw"
DEFAULT_TOPIC_PREFIX = "rulstream/telemetry"


def _load_dotenv_defaults(env_path: Path) -> None:
    """Load key=value pairs from .env without overriding already-set env vars."""
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def parse_unit_ids(raw: str | None) -> list[int] | None:
    """Parse a comma-separated list of positive unit IDs (e.g. '1,2,3')."""
    if raw is None or not raw.strip():
        return None
    result: list[int] = []
    for part in raw.split(","):
        token = part.strip()
        if not token:
            continue
        uid = int(token)
        if uid <= 0:
            raise ValueError(f"unit_id must be positive, got {uid}")
        if uid not in result:
            result.append(uid)
    if not result:
        raise ValueError("No valid unit IDs provided to --units")
    return result


def build_unit_streams(
    test_df: pd.DataFrame,
    selected_units: list[int] | None = None,
) -> dict[int, list[dict[str, Any]]]:
    """Group test_FD001 rows by unit_id sorted by ascending cycle."""
    df = test_df
    if selected_units is not None:
        available = set(int(u) for u in df["unit_id"].unique())
        missing = sorted(set(selected_units) - available)
        if missing:
            raise ValueError(f"Requested unit_ids not found in test_FD001: {missing}")
        df = df[df["unit_id"].isin(selected_units)]

    streams: dict[int, list[dict[str, Any]]] = {}
    for uid, group in df.groupby("unit_id", sort=True):
        ordered = group.sort_values("cycle", kind="mergesort")
        streams[int(uid)] = ordered.to_dict(orient="records")
    return streams


def row_to_payload(row: dict[str, Any], run_id: UUID) -> TelemetryPayload:
    """Convert one FD001 row into a validated ``TelemetryPayload``."""
    return TelemetryPayload(
        run_id=run_id,
        unit_id=int(row["unit_id"]),
        cycle=int(row["cycle"]),
        ts=datetime.now(timezone.utc),
        op_settings=[float(row[col]) for col in OP_COLS],
        sensors={col: float(row[col]) for col in SENSOR_COLS},
    )


def topic_for_unit(unit_id: int, topic_prefix: str = DEFAULT_TOPIC_PREFIX) -> str:
    return f"{topic_prefix.rstrip('/')}/{unit_id}"


def create_mqtt_client(broker_host: str, broker_port: int, run_id: UUID) -> mqtt.Client:
    """Connect a paho-mqtt v2 client and start its network loop."""
    connected = threading.Event()
    connect_error: list[str] = []

    def on_connect(
        client: mqtt.Client,
        userdata: Any,
        flags: mqtt.ConnectFlags,
        reason_code: mqtt.ReasonCode,
        properties: mqtt.Properties | None,
    ) -> None:
        del client, userdata, flags, properties
        if reason_code.is_failure:
            connect_error.append(str(reason_code))
        connected.set()

    client = mqtt.Client(
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        client_id=f"rulstream-sim-{str(run_id)[:8]}",
    )
    client.on_connect = on_connect
    client.connect(broker_host, broker_port, keepalive=60)
    client.loop_start()

    if not connected.wait(timeout=10.0):
        client.loop_stop()
        raise TimeoutError(f"Timed out connecting to MQTT broker at {broker_host}:{broker_port}")
    if connect_error:
        client.loop_stop()
        raise ConnectionError(
            f"MQTT broker rejected connection at {broker_host}:{broker_port}: {connect_error[0]}"
        )
    return client


def replay_streams(
    streams: dict[int, list[dict[str, Any]]],
    run_id: UUID,
    interval_ms: int,
    topic_prefix: str = DEFAULT_TOPIC_PREFIX,
    client: mqtt.Client | None = None,
    stop_event: threading.Event | None = None,
    qos: int = 1,
) -> int:
    """Replay all unit streams in parallel, one cycle per unit per ``interval_ms`` tick."""
    if interval_ms < 0:
        raise ValueError(f"interval_ms must be >= 0, got {interval_ms}")
    if not streams:
        return 0

    max_len = max(len(rows) for rows in streams.values())
    unit_ids = sorted(streams.keys())
    interval_s = interval_ms / 1000.0
    published = 0

    for tick in range(max_len):
        if stop_event is not None and stop_event.is_set():
            logger.info("Stop requested at tick %d after %d messages", tick, published)
            break

        tick_start = time.monotonic()
        pending_infos: list[mqtt.MQTTMessageInfo] = []

        for uid in unit_ids:
            rows = streams[uid]
            if tick >= len(rows):
                continue

            payload = row_to_payload(rows[tick], run_id=run_id)
            topic = topic_for_unit(uid, topic_prefix=topic_prefix)
            encoded = payload.model_dump_json()

            if client is not None:
                info = client.publish(topic, encoded, qos=qos)
                pending_infos.append(info)
            published += 1

        for info in pending_infos:
            info.wait_for_publish(timeout=5.0)

        if (tick + 1) % 25 == 0 or tick == max_len - 1:
            logger.info(
                "run_id=%s tick=%d/%d published_total=%d",
                run_id,
                tick + 1,
                max_len,
                published,
            )

        if tick < max_len - 1 and interval_s > 0.0:
            elapsed = time.monotonic() - tick_start
            remaining = interval_s - elapsed
            if remaining > 0.0:
                if stop_event is not None:
                    stop_event.wait(timeout=remaining)
                else:
                    time.sleep(remaining)

    return published


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    _load_dotenv_defaults(REPO_ROOT / ".env")
    parser = argparse.ArgumentParser(
        description="Replay NASA C-MAPSS FD001 telemetry over MQTT.",
    )
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=DEFAULT_DATA_DIR,
        help="Directory containing test_FD001.txt (default: data/raw)",
    )
    parser.add_argument(
        "--units",
        type=str,
        default=None,
        help="Comma-separated list of unit IDs to replay, e.g. '1,2,3' (default: all units)",
    )
    parser.add_argument(
        "--interval-ms",
        type=int,
        default=1000,
        help="Milliseconds between cycle ticks per unit (default: 1000)",
    )
    parser.add_argument(
        "--broker-host",
        type=str,
        default=os.environ.get("MQTT_HOST", "localhost"),
        help="MQTT broker hostname (default: MQTT_HOST env or localhost)",
    )
    parser.add_argument(
        "--broker-port",
        type=int,
        default=int(os.environ.get("MQTT_PORT", "1883")),
        help="MQTT broker port (default: MQTT_PORT env or 1883)",
    )
    parser.add_argument(
        "--topic-prefix",
        type=str,
        default=DEFAULT_TOPIC_PREFIX,
        help=f"MQTT topic prefix (default: {DEFAULT_TOPIC_PREFIX})",
    )
    parser.add_argument(
        "--run-id",
        type=UUID,
        default=None,
        help="Optional fixed run_id UUID (default: generated uuid4)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate and build all payloads without connecting to an MQTT broker",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    run_id = args.run_id or uuid4()
    selected_units = parse_unit_ids(args.units)

    _, test_df, _ = load_fd001(args.data_dir)
    streams = build_unit_streams(test_df, selected_units=selected_units)
    total_messages = sum(len(rows) for rows in streams.values())

    logger.info(
        "Starting replay: run_id=%s units=%d messages=%d interval_ms=%d topic=%s/{unit_id} dry_run=%s",
        run_id,
        len(streams),
        total_messages,
        args.interval_ms,
        args.topic_prefix.rstrip("/"),
        args.dry_run,
    )

    stop_event = threading.Event()

    def _handle_stop(signum: int, frame: Any) -> None:
        del signum, frame
        stop_event.set()

    signal.signal(signal.SIGINT, _handle_stop)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _handle_stop)

    client: mqtt.Client | None = None
    try:
        if not args.dry_run:
            client = create_mqtt_client(args.broker_host, args.broker_port, run_id=run_id)
            logger.info("Connected to MQTT broker %s:%d", args.broker_host, args.broker_port)

        published = replay_streams(
            streams=streams,
            run_id=run_id,
            interval_ms=args.interval_ms,
            topic_prefix=args.topic_prefix,
            client=client,
            stop_event=stop_event,
        )
        logger.info("Replay finished: run_id=%s published=%d", run_id, published)
    finally:
        if client is not None:
            client.disconnect()
            client.loop_stop()

    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
