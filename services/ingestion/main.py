"""MQTT-to-InfluxDB telemetry ingestion service with Pydantic validation and buffering."""

from __future__ import annotations

import argparse
import logging
import os
import signal
import sys
import threading
import time
from collections import deque
from collections.abc import Callable
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import paho.mqtt.client as mqtt
from influxdb_client import InfluxDBClient, Point, WriteOptions, WritePrecision
from pydantic import ValidationError

# pyrefly: ignore[missing-import]
from rul_core.loader import OP_COLS, SENSOR_COLS
# pyrefly: ignore[missing-import]
from rul_core.schemas import TelemetryPayload

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [ingestion] %(message)s",
)
logger = logging.getLogger("rulstream.ingestion")

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_TOPIC_FILTER = "rulstream/telemetry/#"
MAX_BUFFER_SIZE = 10_000
MAX_RECONNECT_DELAY_S = 30
INFLUX_BATCH_SIZE = 50
INFLUX_FLUSH_INTERVAL_MS = 500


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


def payload_to_point(payload: TelemetryPayload) -> Point:
    """Convert a validated ``TelemetryPayload`` into an InfluxDB ``sensor_reading`` Point."""
    point = (
        Point("sensor_reading")
        .tag("run_id", str(payload.run_id))
        .tag("unit_id", str(payload.unit_id))
        .field("cycle", int(payload.cycle))
    )
    for idx, col in enumerate(OP_COLS):
        point = point.field(col, float(payload.op_settings[idx]))
    for col in SENSOR_COLS:
        point = point.field(col, float(payload.sensors[col]))

    ts = payload.ts
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    return point.time(ts, WritePrecision.NS)


def rejected_to_point(reason: str, raw_payload: str) -> Point:
    """Build an InfluxDB ``ingest_rejected`` Point for malformed telemetry payloads."""
    return (
        Point("ingest_rejected")
        .tag("reason", reason[:120])
        .field("raw_payload", raw_payload[:4096])
        .time(datetime.now(timezone.utc), WritePrecision.NS)
    )


class BufferedInfluxWriter:
    """Thread-safe InfluxDB writer with bounded FIFO memory buffer during outages."""

    def __init__(
        self,
        write_fn: Callable[[list[Point | str]], None],
        max_buffer_size: int = MAX_BUFFER_SIZE,
    ) -> None:
        self._write_fn = write_fn
        self._max_buffer_size = max_buffer_size
        self._buffer: deque[Point | str] = deque()
        self._lock = threading.Lock()
        self.dropped_count = 0

    @property
    def buffered_count(self) -> int:
        with self._lock:
            return len(self._buffer)

    def enqueue_raw_lines(self, raw_data: str | bytes) -> None:
        """Re-buffer failed line-protocol records emitted by async WriteApi error_callback."""
        text = raw_data.decode("utf-8", errors="replace") if isinstance(raw_data, bytes) else raw_data
        lines = [ln for ln in text.splitlines() if ln.strip()]
        if not lines:
            return
        with self._lock:
            for line in lines:
                self._enqueue_locked(line)

    def _enqueue_locked(self, record: Point | str) -> None:
        if len(self._buffer) >= self._max_buffer_size:
            self._buffer.popleft()
            self.dropped_count += 1
            logger.warning(
                "InfluxDB buffer full (%d); dropped oldest reading (total_dropped=%d)",
                self._max_buffer_size,
                self.dropped_count,
            )
        self._buffer.append(record)

    def write(self, point: Point) -> bool:
        """Write a single point (draining any buffered records first). Returns True on success."""
        with self._lock:
            if self._buffer:
                if not self._flush_locked():
                    self._enqueue_locked(point)
                    return False

            try:
                self._write_fn([point])
                return True
            except Exception as exc:
                logger.warning("InfluxDB write failed; buffering point in memory: %s", exc)
                self._enqueue_locked(point)
                return False

    def flush(self) -> bool:
        """Attempt to flush all buffered records to InfluxDB."""
        with self._lock:
            return self._flush_locked()

    def _flush_locked(self) -> bool:
        if not self._buffer:
            return True
        batch = list(self._buffer)
        try:
            self._write_fn(batch)
            self._buffer.clear()
            logger.info("Flushed %d buffered records to InfluxDB", len(batch))
            return True
        except Exception as exc:
            logger.warning(
                "InfluxDB still unavailable (%d records buffered): %s",
                len(self._buffer),
                exc,
            )
            return False


class IngestionProcessor:
    """Validates incoming MQTT bytes and writes valid/rejected points to InfluxDB."""

    def __init__(self, writer: BufferedInfluxWriter) -> None:
        self._writer = writer
        self.accepted_count = 0
        self.rejected_count = 0

    def handle_message(self, raw_bytes: bytes) -> bool:
        """Validate and persist one MQTT message. Never raises on malformed input."""
        try:
            payload = TelemetryPayload.model_validate_json(raw_bytes)
        except ValidationError as exc:
            self.rejected_count += 1
            reason = exc.errors()[0]["type"] if exc.errors() else "validation_error"
            raw_text = raw_bytes.decode("utf-8", errors="replace")
            logger.warning(
                "Rejected malformed telemetry payload (reason=%s, total_rejected=%d): %s",
                reason,
                self.rejected_count,
                exc.errors()[0].get("msg", str(exc)) if exc.errors() else str(exc),
            )
            self._writer.write(rejected_to_point(reason, raw_text))
            return False
        except Exception as exc:
            self.rejected_count += 1
            raw_text = raw_bytes.decode("utf-8", errors="replace")
            logger.warning(
                "Rejected unreadable telemetry payload (total_rejected=%d): %s",
                self.rejected_count,
                exc,
            )
            self._writer.write(rejected_to_point("decode_error", raw_text))
            return False

        point = payload_to_point(payload)
        self._writer.write(point)
        self.accepted_count += 1
        if self.accepted_count % 100 == 0:
            logger.info(
                "Ingested %d valid readings (rejected=%d, buffered=%d)",
                self.accepted_count,
                self.rejected_count,
                self._writer.buffered_count,
            )
        return True


def _connect_mqtt_with_backoff(
    client: mqtt.Client,
    broker_host: str,
    broker_port: int,
    stop_event: threading.Event,
) -> bool:
    """Connect to MQTT broker with exponential backoff capped at 30 seconds."""
    delay = 1
    while not stop_event.is_set():
        try:
            client.connect(broker_host, broker_port, keepalive=60)
            return True
        except Exception as exc:
            logger.warning(
                "MQTT connect to %s:%d failed (%s); retrying in %ds",
                broker_host,
                broker_port,
                exc,
                delay,
            )
            stop_event.wait(timeout=float(delay))
            delay = min(MAX_RECONNECT_DELAY_S, delay * 2)
    return False


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    _load_dotenv_defaults(REPO_ROOT / ".env")
    default_influx_url = os.environ.get(
        "INFLUXDB_URL",
        f"http://localhost:{os.environ.get('INFLUXDB_PORT', '8086')}",
    )

    parser = argparse.ArgumentParser(
        description="Subscribe to MQTT telemetry, validate with Pydantic, and write to InfluxDB.",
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
        "--topic",
        type=str,
        default=DEFAULT_TOPIC_FILTER,
        help=f"MQTT topic filter (default: {DEFAULT_TOPIC_FILTER})",
    )
    parser.add_argument(
        "--influx-url",
        type=str,
        default=default_influx_url,
        help="InfluxDB URL (default: INFLUXDB_URL env or http://localhost:INFLUXDB_PORT)",
    )
    parser.add_argument(
        "--influx-org",
        type=str,
        default=os.environ.get("INFLUXDB_ORG", "rulstream"),
        help="InfluxDB organization (default: INFLUXDB_ORG env)",
    )
    parser.add_argument(
        "--influx-bucket",
        type=str,
        default=os.environ.get("INFLUXDB_BUCKET", "telemetry"),
        help="InfluxDB bucket (default: INFLUXDB_BUCKET env or telemetry)",
    )
    parser.add_argument(
        "--influx-token",
        type=str,
        default=os.environ.get("INFLUXDB_TOKEN", ""),
        help="InfluxDB API token (default: INFLUXDB_TOKEN env)",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if not args.influx_token:
        raise RuntimeError("INFLUXDB_TOKEN is required (set in .env or pass --influx-token)")

    influx_client = InfluxDBClient(
        url=args.influx_url,
        token=args.influx_token,
        org=args.influx_org,
    )

    writer_ref: list[BufferedInfluxWriter] = []

    def _on_write_error(
        conf: tuple[str, str, str],
        data: str | bytes,
        exception: Exception,
    ) -> None:
        del conf
        logger.warning("Batched InfluxDB write failed; re-buffering records: %s", exception)
        if writer_ref:
            writer_ref[0].enqueue_raw_lines(data)

    write_api = influx_client.write_api(
        write_options=WriteOptions(
            batch_size=INFLUX_BATCH_SIZE,
            flush_interval=INFLUX_FLUSH_INTERVAL_MS,
            jitter_interval=0,
            retry_interval=1000,
            max_retries=3,
            max_retry_delay=10_000,
            exponential_base=2,
            max_close_wait=10_000,
        ),
        error_callback=_on_write_error,
    )

    def _write_batch(records: list[Point | str]) -> None:
        write_api.write(bucket=args.influx_bucket, org=args.influx_org, record=records)

    writer = BufferedInfluxWriter(write_fn=_write_batch, max_buffer_size=MAX_BUFFER_SIZE)
    writer_ref.append(writer)
    processor = IngestionProcessor(writer=writer)
    stop_event = threading.Event()

    def _handle_stop(signum: int, frame: Any) -> None:
        del signum, frame
        stop_event.set()

    signal.signal(signal.SIGINT, _handle_stop)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _handle_stop)

    def on_connect(
        client: mqtt.Client,
        userdata: Any,
        flags: mqtt.ConnectFlags,
        reason_code: mqtt.ReasonCode,
        properties: mqtt.Properties | None,
    ) -> None:
        del userdata, flags, properties
        if reason_code.is_failure:
            logger.error("MQTT connection refused: %s", reason_code)
            return
        logger.info("Connected to MQTT %s:%d; subscribing to %s", args.broker_host, args.broker_port, args.topic)
        client.subscribe(args.topic, qos=1)

    def on_disconnect(
        client: mqtt.Client,
        userdata: Any,
        disconnect_flags: mqtt.DisconnectFlags,
        reason_code: mqtt.ReasonCode,
        properties: mqtt.Properties | None,
    ) -> None:
        del client, userdata, disconnect_flags, properties
        if not stop_event.is_set():
            logger.warning("Disconnected from MQTT broker (%s); auto-reconnecting with backoff", reason_code)

    def on_message(
        client: mqtt.Client,
        userdata: Any,
        msg: mqtt.MQTTMessage,
    ) -> None:
        del client, userdata
        processor.handle_message(msg.payload)

    mqtt_client = mqtt.Client(
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        client_id=f"rulstream-ingestion-{os.getpid()}",
    )
    mqtt_client.reconnect_delay_set(min_delay=1, max_delay=MAX_RECONNECT_DELAY_S)
    mqtt_client.on_connect = on_connect
    mqtt_client.on_disconnect = on_disconnect
    mqtt_client.on_message = on_message

    logger.info(
        "Starting ingestion service: mqtt=%s:%d topic=%s influx=%s bucket=%s",
        args.broker_host,
        args.broker_port,
        args.topic,
        args.influx_url,
        args.influx_bucket,
    )

    try:
        if not _connect_mqtt_with_backoff(mqtt_client, args.broker_host, args.broker_port, stop_event):
            return 0
        mqtt_client.loop_start()

        while not stop_event.is_set():
            if writer.buffered_count > 0:
                writer.flush()
            stop_event.wait(timeout=2.0)
    finally:
        logger.info(
            "Shutting down ingestion (accepted=%d, rejected=%d, buffered=%d)",
            processor.accepted_count,
            processor.rejected_count,
            writer.buffered_count,
        )
        mqtt_client.disconnect()
        mqtt_client.loop_stop()
        writer.flush()
        write_api.flush()
        write_api.close()
        influx_client.close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
