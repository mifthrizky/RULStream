# PRD: Real-Time IoT Predictive Maintenance Engine

Name: RULStream
Draft v0.2 · 24 Desember 2026

## 1. Objective

Mesin yang rusak mendadak menyebabkan _unplanned downtime_ karena degradasinya tidak terpantau. Sistem ini membaca data sensor yang di-_replay_ dari NASA C-MAPSS FD001, memprediksi _Remaining Useful Life_ (RUL) tiap unit setiap ada cycle baru, mencatat alert saat RUL melewati ambang batas, lalu menampilkannya di dashboard web. Hasilnya berupa demo end-to-end yang jalan lewat `docker compose up` dengan akurasi dan latensi yang terukur.

## 2. Out of Scope / Non-Goals

- Tidak ada auth, user management, atau multi-tenant.
- Tidak ada deployment cloud, Kubernetes, atau Kafka.
- Tidak ada retraining otomatis, _drift detection_, atau pipeline MLOps.
- Tidak pakai FD002–FD004 dan SKAB (deteksi anomali masuk fase berikutnya).
- Tidak pakai Grafana, Next.js, SSR, atau WebSocket.
- Frontend hanya tiga halaman: tentang project (penjelasan arsitektur & tujuan), ringkasan (unit + alert), dan detail unit, dengan sidebar navigasi.
- API hanya _read-only_. Tidak ada aksi _acknowledge_ atau tutup alert.
- Tidak ada hardware sensor fisik.
- Tidak ada notifikasi email, Slack, atau WhatsApp.

## 3. Tech Stack & Hard Constraints

**Stack**

- Bahasa: Python 3.12 dengan type hints, TypeScript _strict_.
- ML: scikit-learn, XGBoost (baseline wajib), PyTorch (1D-CNN pembanding), ONNX Runtime CPU.
- Backend: FastAPI, Pydantic v2, Server-Sent Events (SSE).
- Frontend: Vite, React, TanStack Query, Recharts.
- Streaming: Eclipse Mosquitto 2.x, client `paho-mqtt`.
- Database: InfluxDB 2.7 (time-series), PostgreSQL 16 dengan SQLAlchemy 2 dan Alembic.
- Infra: Docker Compose; nginx menyajikan build React dan mem-_proxy_ `/api`.
- Test: pytest, Vitest.

**Aturan keras**

- Semua payload MQTT divalidasi dengan Pydantic sebelum disimpan.
- Train/validation split wajib per `unit_id`, tidak boleh random per baris.
- Scaler dan pemilihan fitur hanya di-_fit_ pada data train.
- Fungsi feature engineering hanya satu modul, dipakai bersama oleh training dan inference.
- Test set resmi FD001 hanya untuk evaluasi akhir, bukan untuk tuning.
- Inference worker adalah service terpisah dari FastAPI.
- Frontend hanya bicara ke FastAPI, tidak langsung ke database.
- Tidak boleh ada `any` di TypeScript.
- Respons REST wajib berformat `{ data, error }`.
- Semua image dan dependency di-_pin_ versinya.
- Kredensial dibaca dari `.env`; repo hanya berisi `.env.example`.

## 4. Glossary

- `Unit`: satu mesin, diidentifikasi dengan `unit_id`.
- `Cycle`: satuan waktu operasi di C-MAPSS. Bukan detik atau jam.
- `Run`: satu kali sesi replay simulator, diidentifikasi dengan `run_id`.
- `Reading`: data sensor satu unit pada satu cycle.
- `Window`: 30 reading berurutan terakhir dari satu unit.
- `RUL`: perkiraan jumlah cycle tersisa sebelum unit gagal.
- `Prediction`: hasil RUL untuk satu window.
- `Risk Level`: `NORMAL` (RUL > 50), `WARNING` (20 < RUL ≤ 50), `CRITICAL` (RUL ≤ 20).
- `Alert`: catatan insiden saat unit masuk `WARNING` atau `CRITICAL`. Jangan disebut `Prediction`.

## 5. Data Model & Contracts

### MQTT

Topic `factory/engines/{unit_id}/telemetry`, QoS 1.

```json
{
  "run_id": "uuid",
  "unit_id": 81,
  "cycle": 42,
  "ts": "2026-12-24T10:00:00.000Z",
  "op_settings": [0.0, 0.0, 100.0],
  "sensors": { "s_1": 518.67, "s_2": 642.15, "s_21": 23.41 }
}
```

Contoh di atas disingkat. Payload asli wajib berisi `s_1` sampai `s_21`, semuanya angka _finite_.

### InfluxDB

| Measurement       | Tags                                 | Fields                                                      |
| ----------------- | ------------------------------------ | ----------------------------------------------------------- |
| `sensor_reading`  | `run_id`, `unit_id`                  | `cycle`, `op_1`–`op_3`, `s_1`–`s_21`                        |
| `rul_prediction`  | `run_id`, `unit_id`, `model_version` | `cycle`, `rul_pred`, `risk_level`, `inference_ms`, `e2e_ms` |
| `ingest_rejected` | `reason`                             | `raw_payload`                                               |

Timestamp point diambil dari `ts` payload, sehingga pesan yang terkirim ulang menimpa point yang sama.

### PostgreSQL

| Tabel           | Kolom                                                                                                                                                                                                             | Constraint                                                                     |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `engine`        | `unit_id int`, `dataset text`, `created_at timestamptz`                                                                                                                                                           | PK `unit_id`                                                                   |
| `model_version` | `id serial`, `name text`, `onnx_sha256 text`, `rmse float`, `nasa_score float`, `created_at timestamptz`                                                                                                          | PK `id`, unik `onnx_sha256`                                                    |
| `alert`         | `id serial`, `run_id uuid`, `unit_id int`, `level text`, `first_cycle int`, `last_cycle int`, `rul_at_open float`, `latest_rul float`, `model_version_id int`, `created_at timestamptz`, `updated_at timestamptz` | unik (`run_id`, `unit_id`), FK ke `engine` dan `model_version`, semua NOT NULL |

### Kontrak fungsi

- `build_features(window: 30 reading) -> vector`: _rolling mean_, _rolling std_, dan _slope_ per sensor terpilih. Untuk 1D-CNN, inputnya sekuens 30 × jumlah sensor yang sudah di-_scale_.
- `predict(input) -> rul: float`: hasil negatif dibulatkan ke 0.
- `risk_level(rul) -> NORMAL | WARNING | CRITICAL`.

### Artefak model

- `model.onnx`: model yang dipakai worker.
- `preprocess.json`: daftar fitur, parameter scaler, ukuran window, dan batas RUL.
- `metrics.json`: RMSE, NASA score, latensi, dan daftar `unit_id` tiap split.

### REST API & SSE

Respons sukses berbentuk `{ "data": ..., "error": null }`. Respons gagal berbentuk `{ "data": null, "error": { "code", "message" } }`. Tanpa `run_id`, API memakai run terbaru.

| Endpoint                               | Input                                                 | Output `data`                                              |
| -------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------- |
| `GET /api/runs`                        | tidak ada                                             | list `run_id`, `started_at`                                |
| `GET /api/units`                       | `run_id`                                              | list `unit_id`, `cycle`, `status`, `rul_pred` (boleh null) |
| `GET /api/units/{unit_id}/readings`    | `run_id`, `sensors`, `limit` (default 200, maks 1000) | list `cycle`, `values`                                     |
| `GET /api/units/{unit_id}/predictions` | `run_id`, `limit`                                     | list `cycle`, `rul_pred`, `risk_level`                     |
| `GET /api/alerts`                      | `run_id`, `level`, `unit_id`                          | list baris tabel `alert`                                   |
| `GET /api/stats`                       | `run_id`                                              | `p95_inference_ms`, `p95_e2e_ms`, `rejected_last_hour`     |
| `GET /api/stream`                      | `run_id`                                              | stream SSE: event `unit_update` dan `alert`                |

Semua parameter query opsional. `status` berisi `WARMING_UP` atau nilai Risk Level.

## 6. Functional Flows & Edge Cases

### Flow A: Training & Export

1. Load `train_FD001`, buat label RUL _piecewise linear_ dengan batas 125 cycle.
2. Split 100 unit menjadi 80 train dan 20 validation dengan seed tetap.
3. Buang sensor yang variansinya mendekati nol di data train.
4. Latih XGBoost dan 1D-CNN.
5. Pilih model berdasarkan NASA score di validation, dengan RMSE sebagai pembanding.
6. Evaluasi di `test_FD001` + `RUL_FD001`, lalu export ke ONNX.

NASA score dihitung dengan `d = RUL_prediksi - RUL_asli`: jika `d < 0` maka `exp(-d/13) - 1`, selain itu `exp(d/10) - 1`, lalu dijumlahkan. Prediksi yang telat (`d > 0`) dihukum lebih berat.

- **Edge Case 1:** Selisih output ONNX dan model asli lebih dari 0,01 cycle -> export dianggap gagal.
- **Edge Case 2:** Ada `unit_id` yang muncul di dua split -> training berhenti dengan error.

### Flow B: Ingestion

1. Simulator me-_replay_ unit validation, 1 cycle per detik per unit, paralel.
2. Ingestion service menerima dan memvalidasi pesan.
3. Reading valid disimpan ke `sensor_reading`.

- **Edge Case 1:** Sensor null, NaN, hilang, atau tipe salah -> tolak, catat ke `ingest_rejected`, service tetap jalan.
- **Edge Case 2:** Pesan duplikat (`run_id`, `unit_id`, `cycle`, `ts` sama) -> tidak boleh menghasilkan data ganda.
- **Edge Case 3:** Broker putus -> reconnect dengan _exponential backoff_, maksimal jeda 30 detik.
- **Edge Case 4:** InfluxDB mati -> buffer di memori maksimal 10.000 reading; jika penuh, buang yang paling lama dan catat di log.

### Flow C: Inference & Alert

1. Worker mengecek cycle baru di InfluxDB tiap 1 detik.
2. Ambil window 30 cycle terakhir per (`run_id`, `unit_id`).
3. Bangun input, jalankan ONNX, simpan ke `rul_prediction`.
4. Jika `WARNING` atau `CRITICAL`, _upsert_ ke tabel `alert`.

- **Edge Case 1:** Reading kurang dari 30 -> tidak ada prediksi, unit berstatus _warming up_.
- **Edge Case 2:** Cycle bolong maksimal 3 -> _forward fill_. Lebih dari 3 -> reset window dan warming up lagi.
- **Edge Case 3:** Cycle lama datang terlambat -> disimpan, tapi tidak memicu prediksi ulang.
- **Edge Case 4:** Level naik ke `CRITICAL` -> update alert yang sama. Level tidak pernah diturunkan dalam satu run, supaya alert tidak _flapping_.
- **Edge Case 5:** PostgreSQL mati -> prediksi tetap disimpan, upsert alert dicoba lagi sampai berhasil.
- **Edge Case 6:** `model.onnx` hilang atau tidak cocok dengan `preprocess.json` -> worker gagal start dengan pesan jelas.
- **Edge Case 7:** Worker restart -> lanjut dari cycle prediksi terakhir tanpa membuat alert ganda.

### Flow D: Dashboard Web

1. Sidebar navigasi menghubungkan tiga halaman: Tentang Project (`/`), Ringkasan (`/ringkasan`), dan Detail Unit (`/units/:unitId`).
2. Halaman Tentang Project menjelaskan tujuan, arsitektur end-to-end, tech stack, aturan Risk Level, dan target benchmark.
3. React mengambil data awal lewat REST, lalu membuka koneksi SSE.
4. FastAPI mengecek data baru tiap 1 detik dan mengirim event.
5. Halaman ringkasan menampilkan status semua unit, daftar alert, latensi p95, dan jumlah pesan ditolak.
6. Halaman detail menampilkan grafik sensor, tren RUL, alert unit, serta kartu panduan maintenance (posisi siklus hidup 125→0, laju degradasi, dan langkah inspeksi yang disarankan).
7. Header menyediakan toggle notifikasi in-app (toast visual + suara Web Audio sintetis) khusus untuk alert baru atau eskalasi `WARNING → CRITICAL` dari SSE (murni sisi browser, tanpa layanan notifikasi eksternal).

- **Edge Case 1:** Belum ada data -> tampilkan _empty state_, bukan error.
- **Edge Case 2:** Unit masih _warming up_ -> tampilkan statusnya tanpa angka RUL.
- **Edge Case 3:** SSE putus -> tampilkan indikator terputus, reconnect otomatis, lalu ambil ulang data lewat REST.
- **Edge Case 4:** `unit_id` tidak ditemukan -> 404, UI menampilkan “Unit tidak ditemukan”.
- **Edge Case 5:** Parameter tidak valid -> 422 dengan format `{ data, error }`.
- **Edge Case 6:** Database mati -> 503, UI menampilkan pesan error dan tombol coba lagi.

## 7. Acceptance Criteria

- **Given** repo baru di-clone dan `.env` sudah diisi, **When** menjalankan `docker compose up`, **Then** semua service sehat tanpa langkah manual lain (artefak model sudah tersedia di repo).
- **Given** unit yang dipakai evaluasi, **When** model diuji di test set FD001, **Then** RMSE ≤ 20 cycle (target awal) terhadap RUL yang dibatasi 125, dan NASA score XGBoost serta 1D-CNN tercatat.
- **Given** 10 unit streaming bersamaan, **When** berjalan 5 menit, **Then** tidak ada reading valid yang hilang.
- **Given** beban yang sama, **When** diukur, **Then** p95 inferensi ONNX < 10 ms per window dan p95 publish sampai prediksi tersimpan < 3 detik.
- **Given** prediksi RUL sebuah unit turun ke ≤ 50, **When** diproses, **Then** ada tepat satu alert untuk (`run_id`, `unit_id`) itu.
- **Given** pesan dengan sensor null, **When** dikirim, **Then** pesan tercatat ditolak dan unit lain tetap diproses.
- **Given** halaman ringkasan terbuka, **When** prediksi baru tersimpan, **Then** tampilan berubah dalam 2 detik tanpa reload.
- Semua test flow utama, endpoint, dan edge case lulus.
- README berisi diagram arsitektur, hasil benchmark, cara menjalankan, dan video demo 60 detik.

## 8. Execution Phases

AI berhenti di akhir tiap phase dan menunggu verifikasi.

- **Phase 1:** Struktur repo, `docker-compose.yml`, schema PostgreSQL dan migration, bucket InfluxDB, loader FD001, split per unit, beserta test-nya -> berhenti, tunggu verifikasi.
- **Phase 2A:** EDA, fitur, training XGBoost dan 1D-CNN, evaluasi, export ONNX -> berhenti, tunggu verifikasi.
- **Phase 2B:** Simulator, ingestion, inference worker, alert, unit test dan integration test -> berhenti, tunggu verifikasi.
- **Phase 3A:** Endpoint FastAPI, SSE, dan test API -> berhenti, tunggu verifikasi.
- **Phase 3B:** Tiga halaman React (Tentang Project, Ringkasan, Detail Unit) beserta sidebar navigasi, integrasi, uji edge case, load test, README, dan video demo.
