# NAVIDOOR OCR Reading Assistant (Module 5)

Lightweight, mobile-friendly scene-text & printed document OCR engine designed for blind, visually impaired, and elderly users.

## 🌟 Key Capabilities
- **9 Specialized Categories**:
  1. Signboards & Street Names
  2. Door Labels & Room Indicators
  3. Hospital Departments & Directions
  4. Bus Route & Destination Boards
  5. Medicine Blister Packs & Bottle Labels
  6. Printed Documents & Letters
  7. Public Notices & Warning Boards
  8. Restaurant Menus & Price Lists
  9. Retail Product Labels
- **Multilingual Support**: English (`en`), Hindi (`hi`), Marathi (`mr`), and Devanagari script.
- **Intelligent Preprocessing**:
  - Blur detection via Laplacian variance (protects user from unreadable frames).
  - Contrast Limited Adaptive Histogram Equalization (CLAHE) for dim corridors.
  - Glare suppression for glossy pill packs and laminated notices.
- **Spatial Sorter**: Clusters text into natural reading order (Top-to-Bottom, Left-to-Right) and provides normalized bounding boxes `[0.0 - 1.0]` for mobile UI overlays.
- **Spoken Announcements**: Formulates immediate high-priority audio summaries before full reading.

---

## 🚀 Running the OCR Microservice
Default Port: `5004`

```bash
# Run server
npm run ocr
# Or directly:
python ocr/ocr_server.py
```

### CPU inference and operations

Install `ocr/requirements.txt` with the same Python interpreter that runs the
worker. English requests use RapidOCR with the bundled PP-OCRv6 small
models and ONNX Runtime on the CPU. Recognition runs locally on the server.
Low-confidence fragments and isolated letter-like marks outside paragraphs
are suppressed, which can also omit faint text. Check `quality.reader` on
processed scans. Set `OCR_ENGLISH_READER=easyocr` to revert. EasyOCR also
handles initialization and inference failures and other language selections.

On Windows x64 with Python 3.12 the EasyOCR English/Hindi/Marathi reader
uses FP32 OpenVINO for detection and visual
features when available. EasyOCR still performs sequence recognition and
decoding. Other readers use PyTorch. Set `OCR_CPU_BACKEND=torch` to disable
conversion or `OCR_CPU_BACKEND=openvino` to require it at startup. The default
`auto` falls back to PyTorch on conversion failure. Check
`/health` under `reader_cache.default_backend` after restarting the worker.

Provision models before deployment and set `OCR_ALLOW_DOWNLOAD=false` for
offline operation. Route traffic only after `/ready` returns 200. Monitor
`/metrics` for `error_count`, `invalid_images`, `busy_429_rejects` and
`p95_inference_ms` across the most recent 100 scans excluding empty-frame
skips. The percentile excludes network and backend time.

Each worker runs one inference at a time and accepts four waiting requests
in arrival order. A full queue or an eight-second queue wait returns HTTP
429. Check `/health` for `waiting` and `/metrics` for `queued_requests` and
`max_queue_wait_ms`. On HTTP 429, respect
`Retry-After` and send the latest available frame. For additional simultaneous
scans, provision independent workers according to available CPU and memory.
For backend-managed recovery set `AUTO_SPAWN_OCR=true` and
`OCR_PYTHON_BIN` to the worker interpreter. The next scan triggers recovery
after a crash. Allow for a temporary 503 during startup. For a separately
managed worker use a process supervisor and leave auto-spawn disabled.

## 🧪 Running Unit Tests
```bash
npm run test:ocr
# Or directly:
python ocr/tests/test_ocr.py
```

Run these from the repository root with the OCR dependencies and models installed.

```bash
# Starts and stops its own local server. Checks validation, busy responses and recovery.
python ocr/tests/test_service.py -v
python ocr/tests/test_english_reader.py

# Requires a running OCR service on port 5004.
python ocr/tests/accuracy_ocr.py --strict
python ocr/tests/dense_page.py --strict
python ocr/tests/distant_signs.py

# Also requires the local backend on port 5001. Use a test environment.
python ocr/tests/smoke_live.py
python ocr/tests/privacy_ocr.py
```

### Isolated load and recovery test

Install the frontend and backend dependencies and `python -m pip install psutil`, then run
`npm run test:ocr-load`. The test starts its own loopback backend and OCR
worker on temporary ports. It runs the frontend server-mode client in Node
with the backend address supplied directly. It checks text, blank frames, reading order,
privacy, 60 changing signs, ten bursts of five distinct images and recovery after
terminating only its own worker. It samples worker RSS after each sequential
scan. Set `OCR_LOAD_SCANS` for a longer run and `OCR_MAX_P95_MS` to enforce a
backend latency budget. Run without competing benchmarks for comparable timings.

The test also runs `ocr/tests/live_read.js` using the app's continuous reader
with a simulated camera and speech callback. It starts in Read mode with
automatic scanning enabled and checks two successive sign announcements
over HTTP without a manual scan. Android uses phone OCR by default. Server
OCR receives frames only when selected in the app. Physical device checks
are in [ANDROID_TESTING.md](ANDROID_TESTING.md).

The service test reports three glance round trips. Compare them with the
400 ms target separately from the functional pass/fail result.

---

## 📡 API Endpoints

### 1. `GET /health`
Returns service status, loaded models, supported categories, and languages.

### 2. `POST /ocr/read`
General OCR endpoint.
- **Body (JSON)**:
  ```json
  {
    "image": "<base64_string>",
    "mode": "glance | deep",
    "category_hint": "medicine | bus | hospital | auto"
  }
  ```
- **Or Multipart Form**: Upload file under key `image`.

### 3. `POST /ocr/glance`
Low-latency endpoint optimized for live camera viewfinder scanning (< 400ms).

### 4. `POST /ocr/deep`
High-definition snapshot endpoint with full CLAHE, glare removal, and de-skewing for dense medicine bottles and documents.

