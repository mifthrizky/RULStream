<div align="center">

<img src="docs/screenshots/logo.svg" alt="RULStream Logo" width="88" />

<<<<<<< HEAD
# ◈ RULStream ◈
=======
# RULStream
>>>>>>> 78fff70757a76487aab454d517cd563091e7dde9

**Real-Time IoT Predictive Maintenance Engine for NASA C-MAPSS FD001**

Stream turbofan telemetry over MQTT, predict Remaining Useful Life with ONNX Runtime, and surface non-flapping maintenance alerts over SSE.

<p>
  <img src="https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=FFD43B" alt="Python 3.12" />
  <img src="https://img.shields.io/badge/FastAPI-0.168-009688?style=flat-square&logo=fastapi&logoColor=ffffff" alt="FastAPI 0.168" />
  <img src="https://img.shields.io/badge/ONNX_Runtime-1.32-6D28D9?style=flat-square&logo=onnx&logoColor=ffffff" alt="ONNX Runtime 1.32" />
  <img src="https://img.shields.io/badge/XGBoost-3.5-EA580C?style=flat-square" alt="XGBoost 3.5" />
  <img src="https://img.shields.io/badge/React-19.3-0284C7?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19.3" />
  <img src="https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square&logo=typescript&logoColor=ffffff" alt="TypeScript 6.0" />
  <img src="https://img.shields.io/badge/Docker_Compose-9_Services-1D63ED?style=flat-square&logo=docker&logoColor=ffffff" alt="Docker Compose 9 Services" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-16A34A?style=flat-square" alt="MIT License" /></a>
  <a href="https://youtu.be/knYAI2j3bPg?si=SiznB4aaLrcgGPJd"><img src="https://img.shields.io/badge/Demo_Video-60s_1080p-DC2626?style=flat-square&logo=youtube&logoColor=ffffff" alt="Watch 60s Demo Video" /></a>
</p>

<p>
  <a href="#overview">Overview</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#purpose">Purpose</a> ·
  <a href="#tech-stack">Tech Stack</a> ·
  <a href="#getting-started">Setup</a> ·
  <a href="#license">License</a>
</p>

</div>

---

<a id="overview"></a>
## ◈ What Is This Project?

**RULStream** is an end-to-end streaming predictive maintenance platform built around the NASA C-MAPSS FD001 turbofan engine dataset. Instead of scoring historical CSV files offline, it replays engine telemetry cycle by cycle over MQTT, validates every payload into InfluxDB, runs sub-millisecond ONNX Runtime inference on a 30-cycle rolling window, stores idempotent alerts in PostgreSQL, and pushes live predictions to a 3-page React dashboard through Server-Sent Events (SSE).

Training (`ml/`) and production inference (`services/inference/`) share one internal package (`rul_core`) and a frozen NumPy preprocessing config (`artifacts/preprocess.json`), keeping feature math identical without pulling `scikit-learn` or PyTorch into production containers.

> [!NOTE]
> RULStream runs locally via Docker Compose using simulated telemetry replayed from the official NASA C-MAPSS FD001 dataset (`data/raw/`). The frontend also includes a local mock engine (`VITE_USE_MOCK=true`) for isolated UI testing without starting backend services.

---

<a id="screenshots"></a>
## ◈ Screenshots

<div align="center">

<img src="docs/screenshots/rulstream-preview.gif" alt="RULStream 60-second live demo preview" width="860" />

<p>
  <sub><b>Live 60-second walkthrough:</b> warm-up gate, turbofan cutaway, live WARNING and CRITICAL escalation toasts, Notification Center, Unit 34 maintenance steps, and verified benchmarks.</sub><br />
  <a href="https://youtu.be/knYAI2j3bPg?si=SiznB4aaLrcgGPJd"><b>▸ Watch the full 60-second 1080p demo with English narration</b></a>
</p>

</div>

<table>
  <tr>
    <td width="50%" align="center">
      <b>About Project &amp; Turbofan Cutaway</b><br />
      <img src="docs/screenshots/about-hero.png" alt="About Project hero and turbofan sensor cutaway" width="100%" /><br />
      <sub>Interactive NASA C-MAPSS FD001 sensor map highlighting all 14 active channels.</sub>
    </td>
    <td width="50%" align="center">
      <b>Architecture Flow &amp; Model Benchmarks</b><br />
      <img src="docs/screenshots/about-benchmarks.png" alt="Pipeline architecture diagram and measured model benchmarks" width="100%" /><br />
      <sub>7-stage streaming diagram, XGBoost vs 1D-CNN evaluation, and risk level thresholds.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <b>Live Fleet Overview</b><br />
      <img src="docs/screenshots/overview.png" alt="Fleet Overview dashboard in normal streaming state" width="100%" /><br />
      <sub>Real-time fleet KPIs, System Health p95 latency telemetry, and unit status table.</sub>
    </td>
    <td width="50%" align="center">
      <b>Critical Escalations &amp; Live Toasts</b><br />
      <img src="docs/screenshots/live-alerts.png" alt="Live fleet overview with stacked critical escalation toasts" width="100%" /><br />
      <sub>Non-flapping alert escalations with Web Audio chimes and Notification Center sync.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <b>Unit 34 Maintenance Guidance</b><br />
      <img src="docs/screenshots/unit-detail.png" alt="Unit 34 detail page and maintenance guidance card" width="100%" /><br />
      <sub>Actionable shutdown checklist, lifecycle bar, and 10-cycle degradation slope.</sub>
    </td>
    <td width="50%" align="center">
      <b>RUL Trend &amp; Sensor Drift Charts</b><br />
      <img src="docs/screenshots/unit-charts.png" alt="Unit 34 RUL trend and multi-sensor drift curves" width="100%" /><br />
      <sub>Selectable Recharts curves with human-readable descriptions for all 14 active sensors.</sub>
    </td>
  </tr>
</table>

---

<a id="purpose"></a>
## ◈ What Is It Used For?

- **Catch degradation before unplanned downtime:** Tracks 14 active turbofan pressure, speed, and temperature channels across every engine cycle and flags units crossing `WARNING` (`RUL <= 50`) and `CRITICAL` (`RUL <= 20`) thresholds.
- **Eliminate alert fatigue:** PostgreSQL enforces a unique constraint on `(run_id, unit_id)` with non-flapping escalation, keeping one incident record per unit instead of flooding operators on every cycle.
- **Turn raw RUL numbers into maintenance steps:** Translates live remaining-life scores and degradation slopes into clear inspection guidance, lifecycle progress indicators, and sensor drift charts.
- **Demonstrate leak-free ML-to-production parity:** Splits the 100 training engines 80/20 by `unit_id` (seed `42`), keeps `test_FD001.txt` locked until single-shot evaluation, and verifies ONNX parity within `0.01` cycles.

### System Flow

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

### Routes & Read-Only API Surface

| Layer | Route / Endpoint | Purpose |
| :--- | :--- | :--- |
| **Web UI** | `/` | About Project overview, animated C-MAPSS turbofan cutaway, 7-stage pipeline diagram, and model benchmarks. |
| **Web UI** | `/ringkasan` | Live Fleet Overview, most-urgent Hero KPI, System Health SLA panel, unit status table, alerts, and Notification Center. |
| **Web UI** | `/units/:unitId` | Unit Detail with actionable Maintenance Guidance card, RUL trend curve, and 14 selectable sensor drift charts. |
| **REST API** | `GET /health` | Checks PostgreSQL and InfluxDB connectivity (`200` ok, `503` degraded). |
| **REST API** | `GET /api/runs`, `GET /api/units` | Lists replay sessions (`run_id`) and latest per-unit cycle, status (`WARMING_UP`, `NORMAL`, `WARNING`, `CRITICAL`), and predicted RUL. |
| **REST API** | `GET /api/units/{unit_id}/readings`, `.../predictions` | Historical sensor readings (`limit` up to `1000`) and RUL prediction curves (`404` on unknown unit). |
| **REST API** | `GET /api/alerts`, `GET /api/stats`, `GET /api/models` | Filtered PostgreSQL alert records, live latency/rejection stats, and registered ONNX model metadata. |
| **REST API** | `GET /api/engines`, `GET /api/engines/{unit_id}/history` | Combined engine metadata and historical telemetry, predictions, and alerts. |
| **Streaming** | `GET /api/stream?run_id=` | Server-Sent Events (`text/event-stream`) emitting `unit_update`, `prediction`, `alert`, and `: keepalive`. |

### Measured Benchmarks

Evaluated on the locked 100-unit `test_FD001.txt` + `RUL_FD001.txt` test set (piecewise RUL cap `125`, target RMSE `<= 20`) and a 10-unit parallel Docker Compose replay (`units=[1,2,3,20,24,31,34,42,81,82]` at `25 ms/tick` with 2 injected malformed payloads):

| Benchmark | Measured Result | Target |
| :--- | :---: | :---: |
| **XGBoost ONNX (Production)** Test RMSE / NASA Score | **12.24** / **221.40** | `<= 20.0` RMSE |
| **1D-CNN PyTorch (Challenger)** Test RMSE / NASA Score | 19.58 / 1,377.02 | Baseline comparison |
| **Telemetry & Prediction Delivery** (10 parallel units) | **1,506 / 1,506** readings, **1,216 / 1,216** predictions | 0 dropped |
| **Malformed Payload Isolation** | **2 / 2** written to `ingest_rejected` | Logged without crash |
| **ONNX Inference / End-to-End Latency (`p95`)** | **0.147 ms** / **38.53 ms** | `< 10 ms` / `< 3,000 ms` |
| **PostgreSQL Alert Integrity** | **8 rows** (6 Critical, 2 Warning), **0 duplicates** | 1 row per `(run_id, unit_id)` |

---

<a id="tech-stack"></a>
## ◈ Tech Stack

| Layer | Technology | Usage |
| :--- | :--- | :--- |
| **Shared Core** | Python `3.12.10`, `rul-core` (`0.1.0`), NumPy `2.5.5`, Pandas `3.1.2`, Pydantic `2.14.4` | Single source of truth for FD001 loading, MQTT/API schemas, 42 rolling features, and SQLAlchemy ORM models. |
| **ML & Inference** | ONNX Runtime `1.32.0`, XGBoost `3.5.0`, ONNX `1.24.0`, `onnxmltools 1.17.0`, PyTorch (offline challenger) | Offline training (`ml/`), ONNX parity verification, and isolated sub-millisecond CPU inference worker. |
| **Messaging & Storage** | Eclipse Mosquitto `2.0.20` (`paho-mqtt 2.2.0`), InfluxDB `2.7.11` (`influxdb-client 1.50.0`), PostgreSQL `16.6-alpine` | QoS 1 MQTT ingestion, time-series readings/predictions, and relational engine/model/alert persistence. |
| **API & Database** | FastAPI `0.168.5`, Uvicorn `0.58.0`, SQLAlchemy `2.1.10`, `psycopg 3.3.11`, Alembic `1.20.1` | Read-only REST endpoints, 1-second SSE cursor stream, and schema migrations. |
| **Frontend** | React `19.3.1`, TypeScript `6.0.3`, Vite `8.4.6`, Tailwind CSS `4.3.5`, React Router `8.5.4`, TanStack Query `5.108.9`, Recharts `3.11.3`, Lucide `1.89.0` | 3-page bilingual (`EN`/`ID`) dark/light dashboard with live SSE sync, Notification Center, and custom SVGs. |
| **Serving & Containers** | Docker Compose v2 (9 pinned services), `node:22.14.0-slim`, `nginx:1.27.4-alpine` | Multi-stage frontend build, SPA routing, and unbuffered `/api/stream` SSE reverse proxy. |
| **Testing & Quality** | `pytest 9.2.0` (`48` tests), Vitest `5.1.2` + Testing Library (`27` tests), ESLint `10.17.0` | Leak-free split verification, ONNX parity checks, alert upsert idempotency, API contracts, and UI tests. |

---

<a id="getting-started"></a>
## ◈ Getting Started

### Prerequisites

1. **Docker Desktop** with Docker Compose v2.
2. **NASA C-MAPSS FD001 dataset** placed in `data/raw/` (`train_FD001.txt`, `test_FD001.txt`, `RUL_FD001.txt`). See [data/README.md](data/README.md) for download steps.

### Clone & Configure

```bash
git clone https://github.com/mifthrizky/RULStream.git
cd RULStream
cp .env.example .env
```

Fill in `POSTGRES_PASSWORD`, `INFLUXDB_ADMIN_PASSWORD`, and `INFLUXDB_TOKEN` inside `.env`.

### Run Locally (Full 9-Service Stack)

```bash
docker compose up -d --build
docker compose ps
```

Open the live application:

- **Web Dashboard (Nginx):** `http://localhost:8080`
- **FastAPI Health Check:** `http://localhost:8080/health` (or `http://localhost:8000/health`)
- **InfluxDB UI:** `http://localhost:8086`

Trigger a fresh live telemetry replay anytime without restarting the stack:

```bash
docker compose run --rm simulator python services/simulator/main.py --units 1,2,3,20,34,81 --interval-ms 500
```

Keep the top-bar run selector on **Latest** to follow new `run_id` sessions automatically over SSE.

### Test & Validation Commands

```bash
# Backend, pipeline, and ML core test suite (48 tests)
python -m pytest -v

# Frontend typecheck, lint, Vitest suite (27 tests), and production build
cd frontend
npm run typecheck
npm run lint
npm test
npm run build
```

<details>
<summary><b>▸ Build, Architecture &amp; Operational Details</b></summary>

#### Environment Variables (`.env.example`)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PORT` | `rulstream`, `rulstream`, `5432` | PostgreSQL credentials and host port mapping (Compose default host port: `5434`). |
| `POSTGRES_PASSWORD`, `DATABASE_URL` | *(required)* | Local DB password and SQLAlchemy `postgresql+psycopg://` connection string. |
| `INFLUXDB_ORG`, `INFLUXDB_BUCKET`, `INFLUXDB_PORT` | `rulstream`, `telemetry`, `8086` | InfluxDB organization, telemetry bucket, and port. |
| `INFLUXDB_ADMIN_USER`, `INFLUXDB_ADMIN_PASSWORD`, `INFLUXDB_TOKEN` | `admin`, *(required)* | InfluxDB bootstrap credentials and API token shared by services. |
| `MQTT_HOST`, `MQTT_PORT` | `localhost`, `1883` | Broker host/port (`mosquitto:1883` inside Docker network). |
| `BACKEND_PORT`, `FRONTEND_PORT` | `8000`, `8080` | Exposed ports for FastAPI and Nginx web dashboard. |
| `MODEL_DIR`, `SSE_POLL_INTERVAL_S` | `artifacts`, `1.0` | Frozen ONNX artifact path and SSE cursor polling cadence. |
| `SIMULATOR_UNITS`, `SIMULATOR_INTERVAL_MS` | `1..10`, `1000` | Default unit IDs and publish cadence for the startup replay service. |
| `VITE_USE_MOCK`, `VITE_API_BASE_URL` | `false`, `""` | Switch frontend between live Nginx `/api` proxy and local mock telemetry. |

#### Repository Structure

```text
RULStream/
├── artifacts/              # Frozen model.onnx, preprocess.json, and metrics.json
├── data/                   # Dataset download instructions (data/raw/ is gitignored)
├── docs/screenshots/       # Brand logo SVG, 60s preview GIF, and 6 HD dashboard screenshots
├── frontend/               # React 19 + TypeScript 6 + Vite 8 + Recharts + Vitest
├── infra/
│   ├── docker/             # Lean runtime python.Dockerfile and multi-stage frontend.Dockerfile
│   ├── mosquitto/          # Eclipse Mosquitto broker config
│   └── nginx/              # SPA fallback + unbuffered /api/stream SSE reverse proxy
├── ml/                     # Offline EDA, XGBoost & 1D-CNN training, evaluation, ONNX export
├── packages/rul_core/      # Shared Python package (loader, schemas, features, SQLAlchemy models)
├── services/
│   ├── api/                # Read-only FastAPI + SSE service
│   ├── db/migrations/      # Alembic database migrations
│   ├── inference/          # ONNX Runtime worker + non-flapping alert upserts
│   ├── ingestion/          # MQTT validator + batched InfluxDB writer
│   ├── simulator/          # Concurrent FD001 MQTT telemetry replayer
│   └── requirements.txt    # Pinned production runtime dependencies
├── tests/                  # Pytest suite (loader, schemas, features, metrics, inference, API)
└── docker-compose.yml      # Full 9-service stack with pinned images and healthchecks
```

#### Reproduce Offline ML Training & ONNX Export (Optional)

Frozen production artifacts already live in `artifacts/`. To retrain from `data/raw/train_FD001.txt`:

```bash
python ml/eda.py
python ml/train_xgb.py
python ml/train_cnn.py
python ml/finalize_model.py
```

#### Scope Boundaries (v1)

- No authentication, user roles, or multi-tenant isolation.
- Local Docker Compose focus (no Kubernetes, cloud deployment manifests, or Kafka).
- No automated retraining, drift alerting, or external notification webhooks (Slack, email, WhatsApp).
- Read-only alert API (no acknowledge/close write actions) and FD001 only (`FD002`–`FD004` out of scope).

</details>

---

<a id="license"></a>
## ◈ Credits & License

- **Author:** [Miftah Rizky (`@mifthrizky`)](https://github.com/mifthrizky)
- **Dataset:** NASA Ames Prognostics Center of Excellence (C-MAPSS Turbofan Engine Degradation Simulation Data Set, `FD001`).
- **License:** Distributed under the [MIT License](LICENSE).
