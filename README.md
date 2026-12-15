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
NAVIDOOR/
├── frontend/   # Expo / React Native app, map navigation, camera canvas, accessible reader UI, and Zustand store
├── backend/    # Express API, Socket.IO, Prisma ORM (Neon Postgres), Whisper STT, routing, semantic OCR & lifecycle manager
├── yolo/       # Flask vision API, YOLOv11 detector, fog/depth estimation, and scene guidance generator (port 5003)
└── ocr/        # Waitress + EasyOCR reading assistant, OpenCV preprocessor, spatial sorter, and benchmarks (port 5004)
```

| Component | Technology | Default Port | Description |
| :--- | :--- | :--- | :--- |
| **Mobile Frontend** | React Native 0.88 / Expo SDK 58 (TypeScript, React 19) | `8081` (Metro) | Home dashboard, MapLibre/OSM navigation, continuous camera canvas & Caregiver Portal |
| **Backend Server** | Node.js v22+ Express + Socket.IO | `5001` | REST APIs, routing/place search, Socket.IO gateway, Whisper STT & lifecycle manager |
| **YOLOv11 Vision Server** | Python 3.10+ Flask + Ultralytics YOLOv11 | `5003` | Object detection, fog check & 3D distance estimation (supervised via `run_yolo_server.py`) |
| **IndicF5 service** | Python Flask microservice | `5002` | Optional neural speech synthesis |
| **Local LLM Engine** | Ollama (`llama3.2` / `qwen2.5-coder:7b`) | `11434` | Local conversational Q&A & scene interpretation |
| **OCR service** | Python Waitress + EasyOCR | `5004` | Single-flight OCR reading assistant (9 domain categories, 10 app languages) |
| **Database** | Neon PostgreSQL + Prisma | `5432` outbound | Optional persistent user/medication/OCR/family data; offline fallback otherwise |

## Requirements

- **Node.js** (v18+ / v22 tested) and **npm**
- **Python 3.10+** (tested on Python 3.12) with packages from `yolo/requirements.txt` and `ocr/requirements.txt` (`waitress`, `easyocr`, `opencv-python`, `Pillow`, `torch`)
- **Neon Serverless Postgres** (optional for persistence): copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL` and `DIRECT_URL`
- **Whisper.cpp** executable and model for server-side speech transcription
- **Optional local services:** Ollama (`11434`) for deep semantic LLM refinement, and IndicF5 for neural speech synthesis

## 📦 Windows Setup (PowerShell)

### Prerequisites

- Node.js 22 LTS and npm.
- Python 3.10+ for YOLO and OCR services.
- For a local Android build: Android Studio, Android SDK Platform 36, Platform-Tools, Build-Tools, and JDK 17. Configure `ANDROID_HOME` to the SDK location (usually `$env:LOCALAPPDATA\Android\Sdk`) and add its `platform-tools` folder to `Path`.
- For a physical Android phone: USB cable, Developer options, and USB debugging.

Install JavaScript and Python dependencies:

```powershell
npm install
npm --prefix frontend install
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

Press `Ctrl+C` in each terminal to stop its process cleanly. If a window is unavailable, inspect listeners before stopping a process:

```powershell
$ports = 5001,5002,5003,5004,8081,11434
Get-NetTCPConnection -State Listen -LocalPort $ports -ErrorAction SilentlyContinue |
  Select-Object LocalPort,OwningProcess
```

## Verification & Benchmarks

| Check | Command | Coverage |
| :--- | :--- | :--- |
| Navigation, voice, medicine & backend tests | `npm test` | Navigation state machine, GPS tracker, map model, voice transcription, medicine schedule, and backend route/place/facility/AI services |
| Frontend TypeScript typecheck | `npm run lint` | Full frontend `tsc --noEmit --skipLibCheck` |
| YOLO scene analyzer tests | `python -m pytest yolo/tests/test_scene_analyzer.py` | PIL brightness/contrast stats without numpy frame materialization |
| OCR domain, geometry, & LRU suite | `npm run test:ocr` | 18 checks (9 domains, empty gate, deskew, 2-column order, 10 languages, `<=2` LRU bound, offline fallback) |
| OCR stress & Waitress burst benchmark | `npm run benchmark:ocr` | Empty-frame latency, `glance` vs `deep` timings, `/ready`, `/metrics`, 5-request concurrent `429` burst guard |
| Backend OCR & semantic verification | `npm run test:ocr-backend` | Health fallback, medicine/bus/hospital extraction, Marathi translation |
| Prisma & Neon Postgres health | `npm --prefix backend run test:phase1` | Phone normalization, 9 Prisma models, live Neon connectivity |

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

---

## Navigation & UI Modes

| Mode | Functionality & Overlays |
| :--- | :--- |
| **🏠 HOME** | Personalized dashboard, voice assistant entry, quick assistance grid, offline/backend status pill, and Emergency SOS bar. |
| **👁️ VISION / ASSIST** | Continuous YOLOv11 hazard detection, obstacle distance estimation with proximity beeps, and directional guidance. |
| **🧭 NAVIGATE** | Full-screen MapLibre / OSM map, nearby facilities finder, place search, and turn-by-turn walking/cycling/driving guidance. |
| **📖 READ** | Live OCR text highlighting, accessible document reader modal with sentence stepping, and IndicF5/TTS read-aloud controls. |
| **💊 MEDICINE** | Medicine Assistant with daily dose schedule, adherence stats, voice reminders, and prescription management. |
| **🚌 TRANSIT** | Nearby public transit assistance and bus board OCR detection. |
| **📍 LIVE LOC** | High-precision GPS coordinates, live map preview, and emergency/contact location sharing. |
| **📞 CALL SOS** | Fast-access emergency contact dialer and emergency dispatch. |
| **🩺 MEDICAL** | Medical ID card (blood group, allergies, chronic conditions, primary physician). |
| **👥 FAMILY** | One-tap connection to Caregiver stream, QR pairing, and remote companion portal. |
| **🕒 HISTORY** | Activity log and saved text reading history. |
| **⚙ SETTINGS** | Contrast themes, speech rate, haptic turn feedback, and voice/app language switcher (10 regional Indian languages). |

---

## 🎙️ Speech Pipeline & Code-Switching Architecture

### A. Audio Capture & Mobile VAD
- **Expo Audio Metering**: Monitors audio levels in real time (`isMeteringEnabled: true`) with adaptive noise floor calibration.
- **Silence & Max-Length Auto-Stop**: Automatically finalizes speech after ~1.7s of trailing silence (9s max window).

### B. Clean 16kHz Resampling & Bilingual Code-Switching
- Clean 16kHz 16-bit Mono PCM WAV resampling (`ffmpeg -ar 16000 -ac 1 -c:a pcm_s16le`) preserving full speech bandwidth.
- Context-primed Whisper prompting and `isSuspiciousScript` validation with native LLM prompting via Ollama.

---

## 🚨 Emergency SOS & Family Companion Portal

- **Universal Screen Triple-Tap Gesture**: Tapping 3 times anywhere within 850ms triggers Emergency SOS, warning haptics, and live GPS broadcast.
- **Remote Family Companion Portal**: Caregiver dashboard (`userRole = 'family_member'`) with live GPS, journey routes, activity timeline, alerts, and pairing management.
