# Centralized Logging & Distributed Tracing dengan OpenTelemetry

Demo 5 microservice Node.js dengan **OpenTelemetry** distributed tracing, **Grafana Tempo** untuk penyimpanan trace, **Grafana** sebagai UI trace, dan **Elasticsearch + Kibana** untuk log terkorelasi. Semua dijalankan via **Docker Compose** dengan satu perintah.

<p align="left">
  <img alt="OpenTelemetry" src="https://img.shields.io/badge/OpenTelemetry-0.52-425CC7?logo=opentelemetry&logoColor=white">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-Express-339933?logo=node.js&logoColor=white">
  <img alt="Grafana" src="https://img.shields.io/badge/Grafana-Tempo-F46800?logo=grafana&logoColor=white">
  <img alt="Elasticsearch" src="https://img.shields.io/badge/Elasticsearch-Kibana-005571?logo=elasticsearch&logoColor=white">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white">
  <img alt="License" src="https://img.shields.io/badge/License-MIT-green">
</p>

> Satu request order menghasilkan **satu trace ID** yang sama di seluruh rantai service, dan trace ID itu juga ikut di setiap log — sehingga log (Kibana) dan trace (Grafana) bisa saling dikorelasikan.

![Distributed trace waterfall di Grafana Tempo](screenshoot/trace-waterfall.png)

---

## Daftar Isi

1. [Arsitektur](#arsitektur)
2. [Fungsi Setiap Stack](#fungsi-setiap-stack)
3. [Alur Data Observability](#alur-data-observability)
4. [Logic Bisnis — Alur Order](#logic-bisnis--alur-order)
5. [Trace Propagation (Teknis)](#trace-propagation-teknis)
6. [Korelasi Log & Trace](#korelasi-log--trace)
7. [Penjelasan Setiap File](#penjelasan-setiap-file)
8. [Menjalankan](#menjalankan)
9. [Test & Verifikasi](#test--verifikasi)
10. [Screenshot](#screenshot)
11. [Stop & Cleanup](#stop--cleanup)
12. [Lisensi](#lisensi)

---

## Quick Start

```bash
git clone https://github.com/nurulhidayat-tech/centralize_log_opentelemetry.git
cd centralize_log_opentelemetry
docker compose up --build -d

# tunggu ~1-2 menit hingga Elasticsearch healthy, lalu:
chmod +x scripts/test-order.sh
./scripts/test-order.sh
```

Buka **Grafana** di http://localhost:3300 dan **Kibana** di http://localhost:5601.

---

## Arsitektur

```
Client
  │
  ▼
API Gateway (:3000)
  │
  ▼
Order Service (:3001) ──┬──► Inventory Service (:3002)
                        ├──► Payment Service   (:3003)
                        └──► Notification Service (:3004)

Semua service ──OTLP──► OTel Collector ──┬──► Tempo          (traces)
                                         │       └──► Grafana (trace UI :3300)
                                         └──► Elasticsearch (logs) ──► Kibana
```

Setiap request order menghasilkan **satu trace ID** yang sama di seluruh rantai service. Trace ID ini juga disisipkan ke setiap log, sehingga bisa dicari di Kibana lalu dilacak visualnya di Grafana (Tempo).

---

## Fungsi Setiap Stack

### OpenTelemetry (OTel)

Standar terbuka untuk instrumentasi, pengumpulan, dan ekspor data telemetri (traces, metrics, logs).

| Komponen | Peran di proyek ini |
|----------|---------------------|
| **OTel SDK** (`shared/telemetry.js`) | Diinisialisasi di setiap service. Auto-instrument HTTP request masuk & keluar, buat span otomatis, kirim data via OTLP. |
| **OTel Collector** | Hub pusat. Terima OTLP dari semua service, batch-kan, lalu route ke backend yang tepat (Tempo untuk trace, ES untuk log). |
| **OTLP** (OpenTelemetry Protocol) | Protokol pengiriman data telemetri. Service kirim ke Collector via HTTP port `4318`. |

### Grafana Tempo

Backend penyimpanan distributed trace.

- Menerima spans dari OTel Collector via OTLP.
- Menyimpan trace sebagai block terkompresi di **local disk** (volume `tempo-data`).
- Di demo ini menggunakan local storage; di production bisa diganti ke S3/MinIO.
- Query API di port `3200` (internal); divisualisasikan lewat Grafana.

### Grafana

UI untuk visualisasi trace.

- Datasource **Tempo** sudah di-provision otomatis.
- Datasource **Elasticsearch** untuk korelasi trace → log.
- UI di port `3300` — login dinonaktifkan untuk kemudahan demo.
- Menu **Explore** → pilih **Tempo** → search traces by service.

### Elasticsearch

Database pencarian & penyimpanan log terpusat.

- Menerima log dari OTel Collector, disimpan di index `logs-otel`.
- Setiap dokumen log berisi `trace_id`, `span_id`, `service`, `message`, dan metadata lain.
- Bisa di-query dengan filter field (misalnya `trace_id: "abc123..."`).

### Kibana

UI untuk eksplorasi log di Elasticsearch.

- Buat index pattern `logs-otel*` untuk membaca data log.
- Menu **Discover** untuk search, filter, dan analisis log dari semua service dalam satu tempat.
- Dipakai untuk korelasi: cari log by `trace_id`, lalu buka trace yang sama di Grafana.

### Node.js + Express (5 Microservice)

Aplikasi bisnis sederhana yang mensimulasikan alur order barang. Tidak ada database — semua state in-memory agar fokus pada testing trace.

---

## Alur Data Observability

### Jalur Trace (Spans)

```
HTTP Request masuk service
        │
        ▼
@opentelemetry/auto-instrumentations-node
  → buat span untuk setiap HTTP server/client call
  → inject W3C traceparent header ke request berikutnya
        │
        ▼
OTLPTraceExporter (HTTP)
  → POST http://otel-collector:4318/v1/traces
        │
        ▼
OTel Collector [pipeline: traces]
  → receiver: otlp
  → processor: batch
  → exporter: otlp/tempo
        │
        ▼
Tempo (OTLP port 4317 internal)
  → simpan ke local storage (volume tempo-data)
  → tampil di Grafana UI :3300
```

### Jalur Log

```
logger.info("...", { orderId })
        │
        ├──► Winston → stdout (JSON ke docker logs)
        │
        └──► OTel Logger API → OTLPLogExporter
                    │
                    ▼
              OTel Collector [pipeline: logs]
                    │
                    ▼
              Elasticsearch (index: logs-otel)
                    │
                    ▼
              Kibana UI
```

---

## Logic Bisnis — Alur Order

### Sequence Diagram

```
Client          Gateway         Order           Inventory       Payment         Notification
  │                │               │                │               │                │
  │ POST /api/orders               │                │               │                │
  ├───────────────►│               │                │               │                │
  │                │ POST /orders  │                │               │                │
  │                ├──────────────►│               │               │                │
  │                │               │ POST /check   │               │                │
  │                │               ├──────────────►│               │                │
  │                │               │◄──────────────┤ 200 reserved  │                │
  │                │               │ POST /charge  │               │                │
  │                │               ├───────────────────────────────►│                │
  │                │               │◄──────────────────────────────┤ 200 paid       │
  │                │               │ POST /send    │               │                │
  │                │               ├───────────────────────────────────────────────►│
  │                │               │◄──────────────────────────────────────────────┤
  │                │◄──────────────┤ 201 CONFIRMED │               │                │
  │◄───────────────┤ 201           │               │               │                │
```

### Per Service

#### 1. API Gateway (`services/api-gateway/index.js`)

| Endpoint | Method | Logic |
|----------|--------|-------|
| `/health` | GET | Health check, return `{ status: "ok" }` |
| `/api/orders` | POST | Validasi `userId`, `productId`, `quantity` wajib ada. Forward body ke `order-service:3001/orders`. Propagasi status code & body dari downstream. |

Tidak ada logic bisnis — hanya entry point dan validasi input dasar.

#### 2. Order Service (`services/order-service/index.js`)

Orkestrator utama. Menjalankan 3 langkah **secara berurutan** (saga sederhana):

1. **Inventory** — `POST /check` → reserve stok, dapat `totalPrice`
2. **Payment** — `POST /charge` → bayar sejumlah `totalPrice`
3. **Notification** — `POST /send` → kirim konfirmasi ke user

Generate `orderId` format `ORD-XXXXXXXX` via `crypto.randomBytes`. Jika salah satu langkah gagal, order di-mark `FAILED` dan error di-propagate ke client.

#### 3. Inventory Service (`services/inventory-service/index.js`)

In-memory catalog:

| Product | Stok Awal | Harga |
|---------|-----------|-------|
| P001 | 100 | Rp 50.000 |
| P002 | 50 | Rp 75.000 |

`POST /check` — validasi stok, kurangi quantity, return `totalPrice`. Special case: `productId = "OUT_OF_STOCK"` → HTTP 409 (untuk test error trace).

#### 4. Payment Service (`services/payment-service/index.js`)

`POST /charge` — simulasi pembayaran dengan delay 100ms. Return `transactionId`. Special case: `productId = "PAYMENT_FAIL"` → HTTP 402 (untuk test error trace).

#### 5. Notification Service (`services/notification-service/index.js`)

`POST /send` — mock kirim email. Hanya log pesan konfirmasi, return `{ sent: true, channel: "email" }`.

---

## Trace Propagation (Teknis)

OpenTelemetry menggunakan standar **W3C Trace Context** untuk menyebarkan trace antar service.

1. Request pertama masuk **API Gateway** → OTel auto-instrumentation membuat **root span** + generate `trace_id` baru.
2. Saat Gateway memanggil Order Service via `fetch()`, instrumentation otomatis inject header:
   ```
   traceparent: 00-<trace_id>-<span_id>-01
   ```
3. Order Service menerima header tersebut → membuat child span dengan **trace_id yang sama**.
4. Proses berulang untuk setiap HTTP call ke Inventory, Payment, Notification.
5. Hasilnya: satu trace tree di Grafana (Tempo) dengan 5+ spans dari 5 service berbeda.

Tidak perlu manual pass `traceId` — semua ditangani oleh `@opentelemetry/auto-instrumentations-node`.

---

## Korelasi Log & Trace

Setiap log yang ditulis via `createLogger()` otomatis menyertakan `trace_id` dan `span_id` dari span yang sedang aktif:

```json
{
  "timestamp": "2026-06-24T10:00:00.000Z",
  "level": "info",
  "message": "Order confirmed",
  "service": "order-service",
  "trace_id": "a1b2c3d4e5f6...",
  "span_id": "1234567890ab...",
  "orderId": "ORD-A1B2C3D4"
}
```

**Workflow investigasi:**
1. Lihat error di Kibana → salin `trace_id`
2. Buka Grafana → Explore → Tempo → search by trace ID
3. Lihat span tree lengkap: service mana yang lambat atau error
4. Dari span di Grafana, bisa klik **Logs for this span** (tracesToLogs ke Elasticsearch)

---

## Penjelasan Setiap File

### Root

| File | Fungsi |
|------|--------|
| `docker-compose.yml` | Orkestrasi semua container: infra (ES, Kibana, Tempo, Grafana, OTel Collector) + 5 app service. Semua dalam network `observability`. |
| `otel-collector-config.yaml` | Konfigurasi pipeline Collector. **Traces**: `otlp` → `batch` → `tempo`. **Logs**: `otlp` → `batch` → `elasticsearch` (index `logs-otel`, mapping ECS). |
| `tempo-config.yaml` | Konfigurasi Tempo: OTLP receiver, local storage backend, retention 48 jam. |
| `grafana/provisioning/datasources/datasources.yml` | Auto-provision datasource Tempo + Elasticsearch di Grafana. |
| `.dockerignore` | Mengecualikan `node_modules/` dari build context agar image build lebih cepat. |
| `.gitignore` | Mengecualikan `node_modules/` dan `package-lock.json` dari git. |

### `shared/`

| File | Fungsi |
|------|--------|
| `telemetry.js` | **Modul inti observability.** Di-require pertama di setiap service (sebelum Express). Menginisialisasi: `NodeSDK` (traces), `LoggerProvider` (logs), auto-instrumentation HTTP, Winston logger, dan helper `createLogger()`. Baca env `SERVICE_NAME` dan `OTEL_EXPORTER_OTLP_ENDPOINT`. |

**Detail isi `telemetry.js`:**

| Bagian | Apa yang dilakukan |
|--------|-------------------|
| `Resource` | Menandai setiap telemetri dengan `service.name` (misal `order-service`) |
| `NodeSDK` + `OTLPTraceExporter` | Kirim spans ke Collector endpoint `/v1/traces` |
| `LoggerProvider` + `OTLPLogExporter` | Kirim log records ke Collector endpoint `/v1/logs` |
| `getNodeAutoInstrumentations` | Otomatis trace semua HTTP server & client call |
| `getTraceContext()` | Ambil `trace_id` & `span_id` dari span aktif |
| `createLogger()` | Wrapper log: tulis ke console (Winston JSON) + kirim ke OTel Logs API |

### `services/` (setiap service punya struktur sama)

```
services/<nama-service>/
├── index.js        # Logic aplikasi + routes Express
├── package.json    # Dependencies Node.js (Express, OTel SDK)
└── Dockerfile      # Build image: install deps di /app, copy shared + service
```

| Service | File `index.js` — tanggung jawab |
|---------|----------------------------------|
| `api-gateway/` | Entry point HTTP, validasi input, proxy ke order-service |
| `order-service/` | Orkestrasi saga order: inventory → payment → notification |
| `inventory-service/` | Manajemen stok in-memory, kalkulasi harga |
| `payment-service/` | Mock payment gateway dengan simulasi gagal |
| `notification-service/` | Mock notifikasi email |

**Dockerfile pattern** (sama di semua service):
1. Copy `package.json` ke `/app` → `npm install` (deps di root agar `shared/telemetry.js` bisa resolve modules)
2. Copy `shared/` dan `services/<nama>/`
3. `WORKDIR` ke folder service → `node index.js`

### `scripts/`

| File | Fungsi |
|------|--------|
| `test-order.sh` | Script otomatis: health check 5 port, happy path order, simulasi `OUT_OF_STOCK`, simulasi `PAYMENT_FAIL`. Output URL Grafana & Kibana di akhir. |

---

## Menjalankan

### Prasyarat

- Docker & Docker Compose
- Minimal 4GB RAM tersedia (Elasticsearch butuh ~512MB heap)

```bash
docker compose up --build -d
```

Tunggu ~1-2 menit hingga Elasticsearch healthy, lalu jalankan test:

```bash
chmod +x scripts/test-order.sh
./scripts/test-order.sh
```

## Endpoint

| Service | URL |
|---------|-----|
| API Gateway | http://localhost:3000 |
| Order Service | http://localhost:3001 |
| Inventory Service | http://localhost:3002 |
| Payment Service | http://localhost:3003 |
| Notification Service | http://localhost:3004 |
| **Grafana (Trace UI)** | http://localhost:3300 |
| Tempo API | http://localhost:3200 |
| Kibana (Log UI) | http://localhost:5601 |
| Elasticsearch | http://localhost:9200 |

---

## Test & Verifikasi

### Test Manual

**Happy path:**
```bash
curl -X POST http://localhost:3000/api/orders \
  -H "Content-Type: application/json" \
  -d '{"userId":"U001","productId":"P001","quantity":2}'
```

**Simulasi out of stock:**
```bash
curl -X POST http://localhost:3000/api/orders \
  -H "Content-Type: application/json" \
  -d '{"userId":"U002","productId":"OUT_OF_STOCK","quantity":1}'
```

**Simulasi payment gagal:**
```bash
curl -X POST http://localhost:3000/api/orders \
  -H "Content-Type: application/json" \
  -d '{"userId":"U003","productId":"PAYMENT_FAIL","quantity":1}'
```

### Verifikasi Distributed Trace (Grafana + Tempo)

1. Buka http://localhost:3300
2. Menu kiri → **Explore**
3. Pilih datasource **Tempo**
4. Tab **Search** → Service Name: `api-gateway` → **Run query**
5. Klik salah satu trace — Anda akan melihat span dari semua 5 service dalam satu trace waterfall
6. Untuk error path: span yang error ditandai merah, dengan status code 409 atau 402
7. Opsional: klik **Logs for this span** untuk lihat log terkait di Elasticsearch

### Verifikasi Log Terkorelasi (Kibana)

1. Buka http://localhost:5601
2. Menu **Stack Management** → **Index Patterns** → **Create index pattern**
3. Index pattern: `logs-otel*`, timestamp field: `@timestamp`
4. Menu **Discover** → filter `service: "order-service"` atau cari field `trace_id`
5. Salin `trace_id` dari log, lalu buka trace yang sama di Grafana → Explore → Tempo → **Trace ID** search

---

## Screenshot

**Pencarian trace di Grafana (Tempo)** — daftar trace dari `api-gateway` dengan durasinya:

![Tempo search](screenshoot/tempo-search.png)

**Detail trace (waterfall)** — satu request menyebar ke 5 service, lengkap dengan timing tiap span. Panel kanan menampilkan contoh trace error (status `408`):

![Trace detail split view](screenshoot/trace-detail-split.png)

**Log terpusat di Kibana (Elasticsearch)** — semua log dari kelima service dalam satu tempat, dengan field `trace_id`/`span_id` untuk korelasi ke Grafana:

![Kibana logs](screenshoot/kibana-logs.png)

---

## Stop & Cleanup

```bash
docker compose down -v
```

Flag `-v` menghapus volume Elasticsearch dan Tempo (data log & trace ikut terhapus).

---

## Lisensi

Proyek ini dirilis di bawah lisensi **MIT** — lihat file [LICENSE](LICENSE) untuk detail lengkap.
