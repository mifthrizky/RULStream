# RULStream

RULStream is a real-time predictive maintenance system for turbofan engines using the NASA C-MAPSS FD001 dataset. It replays sensor telemetry over MQTT, predicts each engine's Remaining Useful Life (RUL) on every new cycle with ONNX Runtime, records non-flapping maintenance alerts in PostgreSQL, and streams live updates to a 3-page React dashboard via Server-Sent Events (SSE).

## 60-Second Demo

![RULStream live telemetry, alert escalation, and unit detail preview](docs/assets/rulstream-preview.gif)

**[Watch the full 60-second 1080p demo video](https://drive.google.com/file/d/1Kr2_io7Oc_gveXav4DJVGxhQ5LOxCkAF/view?usp=sharing)**

The demo walks through the live pipeline end to end:

1. **Warm-up gate and first prediction:** Engines stream cycles 1 to 29 in `WARMING_UP` state and score their first RUL at cycle 30.
2. **Turbofan telemetry and architecture:** Interactive NASA C-MAPSS FD001 sensor map (14 active channels) and the 7-stage MQTT-to-SSE architecture.
3. **Live escalations and alerts:** Units drop into `WARNING` (`RUL <= 50`) and `CRITICAL` (`RUL <= 20`) with stacked alert toasts, Web Audio chimes, and the Notification Center.
4. **Unit Detail and maintenance guidance:** Recommended inspection steps, RUL trend curve, and 14 selectable sensor drift charts.
5. **Measured benchmarks:** Production XGBoost ONNX (`12.24` test RMSE, `221.40` NASA score) beside the 1D-CNN challenger (`19.58` RMSE).

### Dashboard Screenshots

|                      About Project and Turbofan Cutaway                       |                      Live Fleet Overview and Alert Toasts                      |
| :---------------------------------------------------------------------------: | :----------------------------------------------------------------------------: |
| ![About Project hero and turbofan sensor cutaway](docs/assets/about-hero.png) | ![Live fleet overview with critical alert toasts](docs/assets/live-alerts.png) |
|                       **Unit 34 Maintenance Guidance**                        |                            **Sensor Drift Charts**                             |
|       ![Unit 34 maintenance guidance card](docs/assets/unit-detail.png)       |          ![Unit 34 sensor drift curves](docs/assets/unit-charts.png)           |

---

## System Architecture

```mermaid
flowchart LR
  Sim["FD001 Simulator<br/>(MQTT Producer)"] -->|"rulstream/telemetry/{unit_id}<br/>QoS 1"| Mosq["Eclipse Mosquitto 2.0<br/>(:1883)"]
  Mosq --> Ing["Ingestion Service<br/>(Pydantic v2 + Batch 50)"]
  Mosq --> Inf["ONNX Inference Worker<br/>(30-Cycle Rolling Window)"]
  Ing -->|"sensor_reading<br/>ingest_rejected"| Influx["InfluxDB 2.7<br/>(:8086)"]
  Inf -->|"rul_prediction"| Influx
  Inf -->|"engine, model_version<br/>non-flapping alert upsert"| PG["PostgreSQL 16<br/>(:5434)"]
  Influx --> API["FastAPI Read-Only API<br/>(REST + 1s SSE / :8000)"]
  PG --> API
  API -->|"/api/* & /api/stream<br/>proxy_buffering off"| Nginx["Nginx 1.27 + React 19<br/>(:8080)"]
```

### Core Engineering Decisions

- **Single shared feature module:** Training (`ml/`) and live inference (`services/inference/`) both import `rul_core.features.build_features` and `artifacts/preprocess.json` (pure NumPy scaling, no scikit-learn inside production containers).
- **Zero data leakage:** The 100 training engines are split 80/20 by `unit_id` with a fixed seed (`42`). Preprocessing stats and sensor selection fit only on the 80 training units, and `test_FD001.txt` stays locked until final single-shot evaluation.
- **Separated inference worker:** ONNX inference runs in its own worker process, separate from FastAPI, so streaming spikes never block HTTP or SSE responses.
- **Idempotent, non-flapping alerts:** PostgreSQL enforces a unique constraint on `(run_id, unit_id)`. Once an engine escalates from `WARNING` to `CRITICAL`, the level never downgrades within the same run.

---

## Benchmarks

### 1. Model Evaluation on NASA C-MAPSS FD001

Evaluated on the official 100-unit `test_FD001.txt` + `RUL_FD001.txt` test set with piecewise RUL capped at `125` cycles. Target: test RMSE `<= 20` cycles.

| Model            | Role                      | Val RMSE (All Windows) | Test RMSE (Cap 125) | Test NASA Score | ONNX CPU p95 (Offline) |
| :--------------- | :------------------------ | :--------------------: | :-----------------: | :-------------: | :--------------------: |
| **XGBoost**      | **Selected (Production)** |         13.33          |      **12.24**      |   **221.40**    |        0.019 ms        |
| 1D-CNN (PyTorch) | Challenger                |         19.73          |        19.58        |    1,377.02     |        0.058 ms        |

_NASA score penalizes late predictions (`d = pred - true > 0`) more heavily than early ones (`exp(d/10) - 1` vs `exp(-d/13) - 1`). Lower is better._

### 2. Live Streaming Load Test (10 Parallel Units in Docker Compose)

Measured by replaying 10 FD001 engines concurrently (`units=[1, 2, 3, 20, 24, 31, 34, 42, 81, 82]` at `25 ms/tick`, ~140 msg/s sustained) while injecting 2 malformed MQTT payloads (`s_2: null` and missing `s_21`).

| Metric                         |                   Measured Result                    |            Target             | Status |
| :----------------------------- | :--------------------------------------------------: | :---------------------------: | :----: |
| `sensor_reading` delivery      |              **1,506 / 1,506** (0 lost)              |            0 lost             |  Pass  |
| `rul_prediction` delivery      |              **1,216 / 1,216** (0 lost)              |     100% (`cycles - 29`)      |  Pass  |
| Malformed payload isolation    |        **2 / 2** logged to `ingest_rejected`         |     Logged without crash      |  Pass  |
| ONNX inference latency (`p95`) |                     **0.147 ms**                     |           `< 10 ms`           |  Pass  |
| End-to-end latency (`p95`)     |                     **38.53 ms**                     |         `< 3,000 ms`          |  Pass  |
| PostgreSQL alert integrity     | **8 rows** (6 Critical, 2 Warning), **0 duplicates** | 1 row per `(run_id, unit_id)` |  Pass  |

---

## Quick Start (Docker Compose)

### Prerequisites

1. **Docker Desktop** (with Docker Compose v2).
2. **NASA C-MAPSS FD001 dataset** placed under `data/raw/` (`train_FD001.txt`, `test_FD001.txt`, `RUL_FD001.txt`). See [data/README.md](data/README.md) for download instructions.

### Run Everything in One Command

1. Copy the environment template and fill in your local passwords and InfluxDB token:

   ```bash
   cp .env.example .env
   ```

2. Build and start all 9 services (Mosquitto, InfluxDB, PostgreSQL, Alembic `migrate`, `ingestion`, `inference`, `api`, Nginx `web`, and `simulator`):

   ```bash
   docker compose up -d --build
   docker compose ps
   ```

3. Open the dashboard in your browser:
   - **Web Dashboard (Nginx):** `http://localhost:8080`
   - **FastAPI Health Check:** `http://localhost:8080/health` (or `http://localhost:8000/health`)
   - **InfluxDB UI:** `http://localhost:8086`

### Trigger a Live Replay Anytime

To watch live updates, charts, and alert notifications stream into the dashboard without restarting the stack:

```bash
docker compose run --rm simulator python services/simulator/main.py --units 1,2,3,20,34,81 --interval-ms 500
```

Keep the run selector set to **Latest** in the top bar. The dashboard detects the new `run_id` automatically and streams updates over SSE.

---

## Read-Only API Summary

All REST endpoints return a consistent `{ "data": ..., "error": null }` envelope (or `{ "data": null, "error": { "code", "message" } }` on `404`, `422`, or `503`).

| Endpoint                                                 | Purpose                                                                                            |
| :------------------------------------------------------- | :------------------------------------------------------------------------------------------------- |
| `GET /health`                                            | Checks PostgreSQL and InfluxDB connectivity (`200` ok, `503` degraded).                            |
| `GET /api/runs`                                          | Lists replay sessions (`run_id`, `started_at`), newest first.                                      |
| `GET /api/units?run_id=`                                 | Latest cycle, status (`WARMING_UP`, `NORMAL`, `WARNING`, `CRITICAL`), and `rul_pred` per unit.     |
| `GET /api/units/{unit_id}/readings`                      | Sensor series filtered by `sensors` and `limit` (default `200`, max `1000`).                       |
| `GET /api/units/{unit_id}/predictions`                   | RUL trend history (`[]` while warming up, `404` for unknown units).                                |
| `GET /api/alerts`                                        | PostgreSQL alert rows filtered by `run_id`, `unit_id`, and `level`.                                |
| `GET /api/stats?run_id=`                                 | `p95_inference_ms`, `p95_e2e_ms`, and `rejected_last_hour`.                                        |
| `GET /api/models`                                        | Registered model versions (`name`, `onnx_sha256`, `rmse`, `nasa_score`).                           |
| `GET /api/engines`, `GET /api/engines/{unit_id}/history` | Combined engine metadata and historical readings, predictions, and alerts.                         |
| `GET /api/stream?run_id=`                                | SSE stream (`text/event-stream`) emitting `unit_update`, `prediction`, `alert`, and `: keepalive`. |

---

## Repository Structure

```text
RULStream/
├── artifacts/              # Frozen model.onnx, preprocess.json, and metrics.json
├── data/                   # Dataset instructions (data/raw/ is gitignored)
├── docs/                   # README demo assets (docs/assets/)
├── frontend/               # React 19 + TypeScript strict + Vite + Recharts + Vitest
├── infra/
│   ├── docker/             # Lean runtime python.Dockerfile and multi-stage frontend.Dockerfile
│   ├── mosquitto/          # Mosquitto broker config
│   └── nginx/              # SPA fallback + unbuffered SSE proxy config
├── ml/                     # Offline EDA, XGBoost/1D-CNN training, evaluation, ONNX export
├── packages/rul_core/      # Shared Python package (loader, schemas, features, SQLAlchemy models)
├── services/
│   ├── api/                # Read-only FastAPI + SSE server
│   ├── db/migrations/      # Alembic database migrations
│   ├── inference/          # ONNX Runtime worker + alert upserts
│   ├── ingestion/          # MQTT validator + batched InfluxDB writer
│   ├── simulator/          # Concurrent FD001 MQTT telemetry replayer
│   └── requirements.txt    # Pinned production runtime dependencies
├── tests/                  # Pytest suite (loader, schemas, features, metrics, inference, API)
└── docker-compose.yml      # Full 9-service stack with pinned images and healthchecks
```

---

## Testing and Local Development

### Run Automated Tests

```bash
# Backend & ML core tests (48 tests)
python -m pytest -v

# Frontend typecheck, lint, unit/UI tests (27 tests), and build
cd frontend
npm run typecheck
npm run lint
npm test
npm run build
```

### Reproduce ML Training and ONNX Export (Optional)

Pre-trained production artifacts already live in `artifacts/`. To retrain from `data/raw/train_FD001.txt`:

```bash
python ml/eda.py
python ml/train_xgb.py
python ml/train_cnn.py
python ml/finalize_model.py
```

---

## Scope Boundaries (v1)

This release intentionally excludes:

- Authentication, user roles, and multi-tenant isolation.
- Cloud deployment, Kubernetes, or Kafka.
- Automated retraining, drift monitoring, and external alert channels (email, Slack, WhatsApp).
- Alert write actions (acknowledge or close) and datasets beyond FD001 (`FD002` to `FD004`).
