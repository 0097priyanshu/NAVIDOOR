# NAVIDOOR

NAVIDOOR is an accessibility-focused mobile and web prototype providing a camera-based spatial vision assistant, a production-hardened OCR reading assistant, hands-free multilingual voice interaction, and Neon Postgres offline-first sync. The app is built with Expo and React Native, backed by Node.js/Express + Socket.IO, Prisma ORM, and Python microservices for YOLO (`5003`) and EasyOCR (`5004`).

> **Safety notice:** Object distance estimates, hazard labels, path guidance, and OCR readouts are assistive prototype functionality and have not been safety-validated for independent mobility or medical decisions. They do not replace a white cane, guide dog, clinician, or pharmacist label check.

## Key Capabilities & Recent Updates

### Module 5 — Production OCR Reading Assistant (`ocr/`, `ocrClientService`, `ocrVisionService`)
- **Production Waitress WSGI Server & Burst Protection:** Serves `ocr/ocr_server.py` on port `5004` via Waitress (`threads=4`, `connection_limit=64`) with a single-flight lock returning HTTP `429` (`busy: true`) under burst load, an 8 MB payload guard (`413`), `/ready` + `/metrics` observability endpoints, graceful shutdown draining, startup `warmup()`, bounded PyTorch CPU threads (`OCR_TORCH_THREADS`), and `torch.inference_mode()`.
- **Web + Native Camera & Live Modes:** Supports Web `<video>` canvas capture alongside native `CameraView`, wiring **`read`**, **`medicine`** (`medicine_label`), and **`transport`** (`bus_board`) modes to live OCR with bounding boxes and category-aware announcements.
- **Zero-Spam Continuous Glance Loop:** Live `read` mode runs a bounded `1400ms` tick with `fastGlance` (`skipLlm: true`), frame-signature deduplication, 9-second spoken cooldown filtering (`ocrDeduplication.ts`), and `AbortController` session cancellation.
- **Geometry, Layout & Domain Intelligence:** Includes a sub-15 ms blank-frame text gate (`has_text_like_edges`), OpenCV Hough deskewing (`±15°`), two-column reading order, menu item-price pairing, directional arrow detection (`->`, `<-`, Unicode arrows), and mixed Devanagari/Latin numeral normalization (`२०४` → `204`, `5OOmg` → `500mg`).
- **Memory-Bounded Multilingual Cache (10 App Languages):** Uses an `OrderedDict` LRU reader cache (`max_readers=2`) supporting native EasyOCR pairs for `en`, `hi`, `mr`, `ta`, `te`, `kn`, and `bn`, with explicit offline/unsupported-script fallback (`gu`, `pa`, `ml`) preserving downstream translation.
- **Accessible Document Reader UI:** Scrollable modal (`CapturedPhotoPreviewModal.tsx`) and live HUD (`AIVisionOverlay.tsx`) respecting `themeMode` and `fontScale`, with sentence-by-sentence **PREV / REPLAY / NEXT / READ OUT LOUD** controls (`ocrReaderHelper.ts`), optional deep-scan IndicF5 WAV playback, and alignment haptics.

### Database & Offline Sync (`backend/prisma/`, `databaseService.js`, `offlineSyncService.ts`)
- **Neon Postgres + Prisma ORM:** Persists user profiles, medical info, emergency contacts, family pairings, and manual/deep OCR scan history (`logOcrScan` skips high-frequency `fastGlance` ticks). Falls back gracefully when the database is offline.
- **Offline-First Sync:** `offlineSyncService.ts` caches snapshots locally and replays queued mutations when connectivity returns.

### Voice, Vision & On-Demand Microservice Lifecycle (`yolo/`, `backend/`)
- **On-Demand Service Lifecycle (`POST /api/services/mode`):** Starts/stops Python YOLO and OCR subprocesses automatically based on active mode (`assist`/`navigate` for YOLO; `read`/`medicine`/`transport` for OCR) to save RAM and CPU when idle.
- **Continuous Voice Loop & Snapshot Context:** Adaptive noise calibration with ~1.7s silence auto-stop (9s max), Whisper.cpp `/api/stt`, vision context snapshots (3s freshness window) for `/api/chat`, and `npm run yolo` supervisor restart recovery.

## Project Layout

```text
frontend/   Expo / React Native app, camera canvas, accessible reader UI, and Zustand store
backend/    Express API, Socket.IO, Prisma ORM (Neon Postgres), Whisper STT, semantic OCR & lifecycle manager
yolo/       Flask vision API, YOLO object detector, and scene guidance generator (port 5003)
ocr/        Waitress + EasyOCR reading assistant, OpenCV preprocessor, spatial sorter, and benchmarks (port 5004)
```

## Requirements

- **Node.js** (v18+ / v22 tested) and **npm**
- **Python 3.10+** (tested on Python 3.12) with packages from `yolo/requirements.txt` and `ocr/requirements.txt` (`waitress`, `easyocr`, `opencv-python`, `Pillow`, `torch`)
- **Neon Serverless Postgres** (optional for persistence): copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL` and `DIRECT_URL`
- **Whisper.cpp** executable and model for server-side speech transcription
- **Optional local services:** Ollama (`11434`) for deep semantic LLM refinement, and IndicF5 for neural speech synthesis

Install JavaScript dependencies (root and backend) and Python dependencies:

```powershell
npm install
npm --prefix backend install
python -m pip install -r yolo/requirements.txt
python -m pip install -r ocr/requirements.txt
```

Generate the Prisma client (when using Neon Postgres):

```powershell
npm --prefix backend run db:generate
```

Optional Whisper speech pipeline setup (downloads Whisper tiny model and Windows executable; requires network):

```powershell
node backend/scripts/setup_speech_pipeline.js
```

## Run Locally

Start each service from the repository root (note that `/api/services/mode` can also manage YOLO/OCR on demand, or set `AUTO_SPAWN_OCR=true`):

1. **Start the Node.js backend (`5001`):**
   ```powershell
   npm run server
   ```
2. **Start YOLO vision server (`5003`, supervised):**
   ```powershell
   npm run yolo
   ```
3. **Start the OCR Waitress server (`5004`):**
   ```powershell
   npm run ocr
   ```
4. **Start the frontend (Web on `8081`, or Expo Go tunnel):**
   ```powershell
   npm run web
   # or
   npm run tunnel
   ```

Press `Ctrl+C` in each terminal to stop its process cleanly.

## Verification & Benchmarks

| Check | Command | Coverage |
| --- | --- | --- |
| OCR domain, geometry, & LRU suite | `npm run test:ocr` | 18 checks (9 domains, empty gate, deskew, 2-column order, 10 languages, `<=2` LRU bound, offline fallback) |
| OCR stress & Waitress burst benchmark | `npm run benchmark:ocr` | Empty-frame latency, `glance` vs `deep` timings, `/ready`, `/metrics`, 5-request concurrent `429` burst guard |
| Backend OCR & semantic verification | `npm run test:ocr-backend` | Health fallback, medicine/bus/hospital extraction, Marathi translation |
| Prisma & Neon Postgres health | `npm --prefix backend run test:phase1` | Phone normalization, 9 Prisma models, live Neon connectivity |
| Frontend TypeScript typecheck | `node node_modules/typescript/bin/tsc -p frontend/tsconfig.json --noEmit --skipLibCheck --types react,node` | Full frontend static type verification |

## Main Endpoints

### Node.js Backend (`http://localhost:5001`)
| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Backend, YOLO, OCR, IndicF5, and Neon database status |
| `POST /api/services/mode` | Start/stop YOLO and OCR microservices dynamically by active app mode |
| `GET /api/yolo/health` | YOLO service status |
| `POST /api/vision/detect` | Submit a frame for YOLO obstacle/scene detection |
| `POST /api/vision/snapshot` | Cache recent vision context for a voice session |
| `GET /api/ocr/health` | OCR service status, language coverage, and LRU cache stats |
| `POST /api/ocr/analyze` | Run OCR (`glance` / `deep`), semantic extraction, optional IndicF5 TTS, and DB logging |
| `POST /api/ocr/glance` | Fast low-latency OCR scan (`skipLlm: true`) |
| `POST /api/ocr/read-aloud` | Synthesize speech for provided OCR text |
| `POST /api/chat` | Ask the assistant with fresh vision snapshot context |
| `POST /api/stt` | Transcribe uploaded microphone audio via Whisper.cpp |
| `POST /api/tts` | Synthesize speech through the configured TTS service |

### Python OCR Microservice (`http://127.0.0.1:5004`)
| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Engine status, supported/fallback languages, uptime, and LRU reader stats |
| `GET /ready` | Readiness probe (`200` after warmup, `503` while starting/draining) |
| `GET /metrics` | Request counts, `429` burst rejects, empty-frame skips, and average inference latency |
| `POST /ocr/read`, `/ocr/glance`, `/ocr/deep` | Single-flight locked OCR endpoints with `mode`, `category_hint`, and `language` |
