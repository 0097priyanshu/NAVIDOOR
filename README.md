# NAVIDOOR – AI Accessibility & Vision Assist Ecosystem

**NAVIDOOR** is an offline-first, voice-first, camera-first AI accessibility platform built specifically for blind, visually impaired, and elderly users, alongside a dedicated **Family Companion Portal** for caregivers.

The system features a cross-platform mobile client (React Native / Expo & Flutter) operating alongside a local Node.js Express server, real-time **YOLOv11** computer vision inference, offline **Whisper.cpp** Speech-to-Text with natural code-switching, local **Ollama** LLM reasoning, and **AI4Bharat IndicF5** neural Text-to-Speech microservices.

---

## 🌟 Core Design & Technical Philosophy

1. **Camera as the Continuous Canvas**:
   - The camera remains active throughout the application. Changing navigation modes does **NOT** unmount or replace the camera stream.
   - Feature-specific floating overlays (Assist, Navigate, Read, Medicines, Location, Emergency, Medical ID, Settings) render directly over the live stream.
2. **YOLOv11 5-Model Ensemble Vision & Hazard/Landmark Detection**:
   - Powered by a concurrent **5-Model YOLOv11 Ensemble** running on local Python microservice (`http://0.0.0.0:5003`):
     - **Base Model (`yolo11n.pt`)**: 80 standard COCO classes (pedestrians, vehicles, obstacles, furniture, doors).
     - **Directional Staircases (`models/yolo11n_staircase.pt`)**: Detects ascending (`upstair`, 1.2m) and descending (`downstair`, 1.0m — critical fall risk) stairs.
     - **Road Hazards (`models/yolo11n_pothole.pt`)**: Detects ground cavities and road potholes (`pothole`, 0.15m ground hazard ratio).
     - **Pedestrian Crosswalks (`models/yolo11n_crosswalk.pt`)**: Detects zebra pedestrian crossings (`crosswalk`, 0.4m) for safe outdoor street navigation.
     - **Indoor Elevators (`models/yolo11n_elevator.pt`)**: Detects elevator doors and lift lobbies (`elevator`, 2.2m) for indoor multi-floor accessibility.
   - **Invisible Background Processing**: Hazard detection, 3D distance estimation, and obstacle proximity beeps operate completely in the background without visual bounding box clutter on screen.
   - **Unified Left `SCAN` Button**: A single tactile button triggers high-resolution scene capture, concurrent 5-model inference, distance estimation, and spoken hazard guidance.
   - Real-time 3D pinhole distance estimation with categorized risk levels (`CRITICAL` < 1.2m, `WARNING` 1.2m–2.5m, `INFO` 2.5m–5.0m) and dynamic audio beeps.
   - 3-corridor path clearance analysis (LEFT, CENTER, RIGHT) with directional spoken guidance across 10 Indian languages.
3. **Family Companion Portal & Secure QR Pairing**:
   - Single-use 5-minute encrypted QR code pairing (`react-native-qrcode-svg` + `firebase` Firestore / Socket.IO dual-sync).
   - Allows remote caregivers to monitor real-time location, receive emergency SOS notifications, and check active journeys.
4. **Universal Screen Triple-Tap Emergency SOS Trigger**:
   - Designed specifically for blind and visually impaired users who cannot pinpoint a small on-screen button during an emergency.
   - **Triple-tap anywhere on the screen** within an **850ms** window to immediately activate the Emergency SOS modal, play warning alert beeps, trigger tactile haptic feedback, and broadcast live GPS coordinates to family caregivers.
5. **100% Privacy-First & Local AI (Zero Cloud API Keys Required)**:
   - **Speech-to-Text (STT)**: Offline `Whisper.cpp` native binary (`ggml-base.bin` & `ggml-small.bin`) with clean 16kHz PCM resampling, natural bilingual code-switching, and suspicious script/gibberish rejection.
   - **General & Vision AI Engine**: Local **Ollama** open-source LLM (`llama3.2` / `qwen2.5-coder:7b`) for real-time scene perception reasoning and concise spoken Q&A on `http://127.0.0.1:11434`.
   - **Text-to-Speech (TTS)**: **AI4Bharat IndicF5** neural speech synthesis microservice supporting 10 regional Indian languages on port `5002`.
6. **Mobile-Native Voice Activity Detection (VAD) & Hands-Free Audio**:
   - Mobile-native audio metering (`isMeteringEnabled: true`) with calibrated 2.2s silence threshold, -42 dB sensitivity, and 2.0s minimum recording window.
   - Prevents cutting off mid-sentence speech or natural pauses.
   - Accessible floating mic button with animated expanding aura, tactile haptic feedback, and spatial chimes.
7. **Dynamic LAN Auto-Discovery (Zero Hardcoded IPs)**:
   - Automatically resolves PC server IP across physical Android/iOS devices, emulators, and browsers via Expo `hostUri`.

---

## 📊 Research Benchmarks & Empirical Performance

| Vision Model | Target Class(es) | Dataset Source | Total Dataset Images | Epochs | Precision (P) | Recall (R) | Test mAP@50 | Test mAP@50-95 | Weights Size |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`yolo11n_crosswalk.pt`** | `crosswalk` | Roboflow (`crossing-264hc`) | 173 (121 tr / 34 val / 18 te) | 20 | **94.1%** | **88.6%** | **91.6%** (0.9156) | **69.0%** (0.6896) | 5.50 MB |
| **`yolo11n_elevator.pt`** | `elevator` | Roboflow (`elevator-awvus`) | 1,783 (1,468 tr / 157 val / 158 te) | 12 | **85.2%** | **80.6%** | **88.1%** (0.8809) | **53.5%** (0.5353) | 5.50 MB |
| **`yolo11n_pothole.pt`** | `pothole` | Roboflow (`pothole-detection-using-yolov11-ipvd9`) | 665 (465 tr / 133 val / 67 te) | 20 | **82.9%** | **68.0%** | **78.0%** (0.7796) | **46.8%** (0.4681) | 5.50 MB |
| **`yolo11n_staircase.pt`** | `upstair`, `downstair` | Custom Pascal VOC Staircase Dataset | 502 (402 tr / 100 val) | 25 | **75.2%** | **68.4%** | **70.5%** (0.7050) | **41.2%** (0.4120) | 5.46 MB |
| **`yolo11n.pt`** (Base) | 80 COCO Classes | MS COCO 2017 Dataset | 118,287 images | Pretrained | **64.5%** | **53.8%** | **53.1%** (0.5310) | **39.5%** (0.3950) | 5.61 MB |

---

## 🌐 Supported Regional Indian Languages (10 Languages)

NAVIDOOR supports full Speech-to-Text (STT), bilingual code-switching, LLM reasoning, translation, and neural Text-to-Speech (TTS) across 10 languages:
- **English** (`en`)
- **Hindi** (`hi` - हिंदी)
- **Marathi** (`mr` - मराठी)
- **Gujarati** (`gu` - ગુજરાતી)
- **Punjabi** (`pa` - ਪੰਜਾਬੀ)
- **Bengali** (`bn` - বাংলা)
- **Tamil** (`ta` - தமிழ்)
- **Telugu** (`te` - తెలుగు)
- **Kannada** (`kn` - ಕನ್ನಡ)
- **Malayalam** (`ml` - മലയാളം)

---

## 🛠 Tech Stack & Port Map

### 📁 Architecture & Components

```text
NAVIDOOR/
├── frontend/    # React Native 0.88 / Expo SDK 58 mobile client (Android, iOS, Web)
├── backend/     # Node.js Express, Socket.IO, STT, and TTS orchestrator
└── yolo/        # Python YOLOv11 AI Vision, Distance Estimation & Hazard Engine
```

| Component | Technology | Default Port | Description |
| :--- | :--- | :--- | :--- |
| **Mobile Frontend** | React Native 0.88 / Expo SDK 58 (TypeScript, React 19) | `8081` (Metro) | Continuous camera canvas, native Android map & Caregiver Portal |
| **Backend Server** | Node.js v22+ Express + Socket.IO | `5001` | REST APIs, Socket.IO gateway, Whisper STT wrapper |
| **YOLOv11 Vision Server** | Python 3.10+ Flask + Ultralytics YOLOv11 | `5003` | Object detection & 3D distance estimation; specialized weights are optional |
| **IndicF5 service** | Python Flask microservice | `5002` | Optional; current server returns a tone and does not run neural synthesis |
| **Local LLM Engine** | Ollama (`llama3.2` / `qwen2.5-coder:7b`) | `11434` | Local conversational Q&A & scene interpretation |
| **OCR service** | Python Flask + EasyOCR | `5004` | Optional sign, document and label reading |
| **Database** | Neon PostgreSQL + Prisma | `5432` outbound | Optional persistent user/family data; in-memory fallback otherwise |

---

## 📦 Windows Setup (PowerShell)

### Prerequisites

- Node.js 22 LTS and npm.
- Python 3.10 for the `npm run yolo` shortcut. YOLO and OCR can use separate virtual environments.
- For a local Android build: Android Studio, Android SDK Platform 36, Platform-Tools, Build-Tools, and JDK 17. Configure `ANDROID_HOME` to the SDK location (usually `$env:LOCALAPPDATA\Android\Sdk`) and add its `platform-tools` folder to `Path`.
- For a physical Android phone: USB cable, Developer options, and USB debugging.

Check prerequisites in PowerShell:

```powershell
node --version
npm --version
py -0p
java -version
adb version
adb devices -l
```

`java` and `adb` are needed only to build/install the Android app. Install SDK Platform 36 and Platform-Tools using Android Studio's SDK Manager if missing. See [Expo's Windows Android setup guide](https://docs.expo.dev/get-started/set-up-your-environment/?platform=android&device=physical&os=windows).

### Install dependencies and models

Run from the repository root:

```powershell
Set-Location D:\navi\NAVIDOOR
npm ci
npm ci --prefix backend
npm ci --prefix frontend

# Optional: YOLO Python environment (npm run yolo uses py -3.10).
py -3.10 -m venv yolo\.venv
& .\yolo\.venv\Scripts\python.exe -m pip install --upgrade pip
& .\yolo\.venv\Scripts\python.exe -m pip install -r .\yolo\requirements.txt

# Optional: separate OCR Python environment.
py -3.10 -m venv ocr\.venv
& .\ocr\.venv\Scripts\python.exe -m pip install --upgrade pip
& .\ocr\.venv\Scripts\python.exe -m pip install -r .\ocr\requirements.txt

# Download Whisper model and CLI only if missing.
node .\backend\scripts\setup_speech_pipeline.js
```

The YOLO and OCR environments are separate to avoid conflicting Python dependencies. The root npm shortcut specifically requires Python 3.10; if using another Python version, run the server with that environment's `python.exe` directly. Base YOLO weights are in the repository root and specialized weights are in `yolo\models`.

### Environment and database

Expo loads `EXPO_PUBLIC_MAP_STYLE_URL` from `frontend\.env` when started from the `frontend` folder. Expo public variables are bundled into the app; do not put secrets in them. The map uses a development fallback style if the variable is missing.

Database persistence is optional. To use PostgreSQL, configure `DATABASE_URL` and `DIRECT_URL` in `backend\.env` (see `backend\.env.example`) and run these against the intended development database:

```powershell
Set-Location D:\navi\NAVIDOOR
npm --prefix backend run db:generate
npm --prefix backend run db:push
```

Without a database, the backend uses temporary in-memory data. Place search and route guidance use Photon and Valhalla over the internet; development URLs are built in. Configure provider URLs for production and use HTTPS.

### Walking navigation

The NAVIGATE mode supports voice-led destination search, confirmation, pedestrian routing and live route tracking. Spoken route guidance is available in English and Hindi.

1. Say a destination request such as **"go to a pharmacy"**, **"walk to the bus station"**, or **"मुझे अस्पताल ले चलो"**. The app requests a fresh foreground location fix; location permission and device location services must be enabled.
2. The backend asks Photon for up to 15 candidates biased to the current location. It removes results more than 10 km away, keeps at most three nearby matches, and returns their names, areas and approximate straight-line distances. The app reads these aloud. Select a result with its number/ordinal (for example **"2"** or **"second one please"**) and confirm the spoken place and area before routing.
3. After confirmation, the app requests a fresh origin and sends it with the destination to Valhalla. Valhalla is requested to produce a blind-pedestrian route. The backend returns route geometry and maneuvers; routes longer than 10 km are rejected. There is no mock place or route fallback.
4. During navigation, the existing location watcher updates route progress and the map. Turn prompts are issued once at approximately 30 m and 10 m from a maneuver. GPS fixes with accuracy worse than 20 m or older than 10 seconds are treated as weak and do not produce turn prompts. Three consecutive fixes more than 35 m off route trigger a reroute, subject to a 30-second cooldown. The app announces arrival when within 15 m of the route endpoint.
5. A compass heading is used for the initial relative direction when reliable; otherwise the app says the direction is unavailable. Say **"repeat"** for the current instruction or **"how far"** for remaining route distance. Say **"cancel navigation"** to cancel. Search, route and location failures are reported rather than replaced with invented directions.

The native Android map appears for an active route in NAVIGATE mode and for the current fix in the Location panel. The navigation map displays the route, current position and named destination, follows location updates, and refreshes after rerouting. It reuses the navigation location watcher; it does not start another one. The Location panel map follows its current location watcher. Maps are panels over the camera/content, and map errors do not stop voice guidance. On web the map components are placeholders, not native MapLibre maps.

The backend endpoints are `GET /api/places/search?q=<place>&lat=<latitude>&lon=<longitude>` and `POST /api/navigation/route` with `{ "origin": { "lat": 18.52, "lon": 73.85 }, "destination": { "lat": 18.53, "lon": 73.86 }, "language": "en" }`. Place search is limited to 10 km from the user; walking routes are limited to 10 km. Both services require internet access to their configured providers.

### Start services

Use one PowerShell window per service and leave each open. The backend is required; YOLO is needed for camera detection. Ollama and OCR are optional. The current IndicF5 server returns a tone rather than neural speech and is not required.

**1. Optional — Ollama:** install [Ollama](https://ollama.com), then in a PowerShell window:

```powershell
ollama run llama3.2
```

**2. Optional — YOLO, port 5003:** from the repository root:

```powershell
Set-Location D:\navi\NAVIDOOR
npm run yolo
```

If you created `yolo\.venv`, you can instead run:

```powershell
Set-Location D:\navi\NAVIDOOR
& .\yolo\.venv\Scripts\python.exe .\yolo\yolo_server.py
```

**3. Optional — OCR, port 5004:** start this before the backend:

```powershell
Set-Location D:\navi\NAVIDOOR
& .\ocr\.venv\Scripts\python.exe .\ocr\ocr_server.py
```

**4. Required — backend, port 5001:** from the repository root:

```powershell
Set-Location D:\navi\NAVIDOOR
npm run server
```

Check the backend in another PowerShell window:

```powershell
Invoke-RestMethod http://127.0.0.1:5001/api/health |
  Select-Object status,yoloOnline,ocrOnline,indicf5Online,databaseOnline
```

`status` should be `online`. Optional service flags can be false. The backend binds to `0.0.0.0` so a phone on the same network can reach it.

### Run the web app

In another window:

```powershell
Set-Location D:\navi\NAVIDOOR\frontend
npm run web
```

Open the URL printed by Expo (usually `http://localhost:8081`). The web version uses a map placeholder; the native MapLibre route map is available in the Android build.

### Build and run on a physical Android phone

The native map requires a development build; it does not run in Expo Go. After installing Android Studio, JDK 17 and SDK Platform 36, configure SDK access in the current PowerShell window (adjust the SDK path if yours differs):

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:Path += ";$env:ANDROID_HOME\platform-tools"
adb version
java -version
```

On the phone, enable Developer options and USB debugging, connect by USB, and approve the computer prompt. Confirm ADB sees the phone with status `device`:

```powershell
adb devices -l
```

Connect the phone and laptop to the same trusted hotspot/network. Build and install from the frontend folder:

```powershell
Set-Location D:\navi\NAVIDOOR\frontend
npx expo run:android --device --no-bundler
```

After installation succeeds, start Metro in another window:

```powershell
Set-Location D:\navi\NAVIDOOR\frontend
npx expo start --dev-client --lan
```

Open the installed NAVIDOOR development build on the phone and connect it to Metro. Keep the backend and Metro windows open. If Expo cannot find Android SDK or `adb`, verify `ANDROID_HOME`, SDK Platform-Tools and the `Path` setting above.

For hotspot connectivity, allow inbound TCP ports `5001` (backend) and `8081` (Metro) in Windows Firewall for the trusted Private network. Find the laptop's hotspot IPv4 address with `ipconfig`, then open `http://<LAPTOP-HOTSPOT-IP>:5001/api/health` in the phone's browser. The generated Android manifest permits cleartext HTTP for local development; use HTTPS in production.

Stop each service with `Ctrl+C` in its own PowerShell window. If a window is unavailable, inspect listeners before stopping a process:

```powershell
$ports = 5001,5002,5003,5004,8081,11434
Get-NetTCPConnection -State Listen -LocalPort $ports -ErrorAction SilentlyContinue |
  Select-Object LocalPort,OwningProcess
```

---

## 📱 Primary Navigation Modes (12 Modes)

| Mode | Functionality & Overlays |
| :--- | :--- |
| **🏠 ASSIST** | Invisible background YOLOv11 hazard detection, obstacle distance estimation with proximity beeps, safe walking vectors. |
| **🧭 NAVIGATE** | Nearby place search, spoken place/area confirmation, and pedestrian route guidance in English or Hindi. |
| **📖 READ** | Live OCR text highlighting, IndicF5 TTS read-aloud controls with speech rate adjustment. |
| **💊 MEDICINE** | Prescription label scanner, pill bottle tracker, dosage countdown, voice log confirmation. |
| **🚌 TRANSIT** | Nearby public transit and bus arrival countdowns, bus door detection. |
| **📍 LIVE LOC** | High-precision GPS coordinates, speed, heading, and address sharing. |
| **📞 CALL SOS** | Fast-access emergency contact dialer and emergency dispatch. |
| **🩺 MEDICAL** | Medical ID card (blood group, allergies, chronic conditions, primary physician). |
| **👥 FAMILY** | One-tap connection to Caregiver stream and remote companion portal. |
| **🕒 HISTORY** | Activity log and saved text reading history. |
| **🌐 LANG** | Interactive switcher for all 10 regional Indian languages. |
| **⚙ SETTINGS** | Contrast themes (Standard Slate, High-Contrast Dark, High-Contrast Amber) and speech rate. |

---

## 🎙️ Speech Pipeline & Code-Switching Architecture

### A. Audio Capture & Mobile VAD
- **Expo Audio Metering**: Monitors audio levels in real time (`isMeteringEnabled: true`).
- **2.2s Silence Window**: Tolerates natural pauses without cutting off speech mid-sentence.
- **2.0s Minimum Window**: Prevents premature cutoff before the user completes their thought.
- **-42 dB Sensitivity**: Reliably detects softer speech while filtering background room rumble.

### B. Clean 16kHz Resampling
- Highpass/lowpass filters that previously clipped audio or stripped high-frequency consonants have been replaced with **clean 16kHz 16-bit Mono PCM WAV resampling** (`ffmpeg -ar 16000 -ac 1 -c:a pcm_s16le`).
- Full speech bandwidth (0–8000 Hz) is preserved for crisp Devanagari fricatives and sibilants.

### C. Bilingual Code-Switching & Gibberish Rejection
- Primed with context prompts (`--prompt "Marathi and English code-switching. माझा phone कुठे आहे? Camera चालू करून सांगा."`), preserving English technical words (`phone`, `meeting`, `camera`, `app`, `login`) alongside native Devanagari text.
- Real-time `isSuspiciousScript` validator catches and retries accidental Cyrillic (Russian) or Arabic script hallucinations.

### D. Direct Native LLM Prompting & Clarification Layer
- User queries are fed directly to Llama 3.2 in their native script without lossy round-trip English translation.
- Pre-LLM validation filters garbled input and immediately responds with concise clarification:
  - **Marathi**: `"मला नीट समजलं नाही. कृपया पुन्हा सांगा."`
  - **Hindi**: `"मुझे ठीक से समझ नहीं आया। कृपया फिर से कहें।"`
  - **English**: `"I didn't quite catch that. Please repeat."`

---

## 🚨 Emergency SOS & Family Companion Portal

- **Universal Screen Triple-Tap Gesture**:
  - Tapping **3 times anywhere on the screen** within an 850ms window immediately activates the Emergency SOS modal.
  - Automatically sounds alert beeps, triggers tactile warning haptics, and streams live GPS coordinates and device battery to caregivers via Socket.IO.
- **Floating Emergency SOS Button**:
  - Top-right safety-coral alert button with a 5-second hold countdown and loud audible chime.
- **Platform-Aware Header Spacing**:
  - CameraHeader and CameraControlsOverlay feature responsive, platform-aware top offsets to ensure zero overlap between header buttons and camera control pills on iOS, Android, and Web.
- **Remote Family Companion Portal**:
  - Caregiver dashboard (`userRole = 'family_member'`) featuring 5 tabs:
    1. **HOME**: Live GPS map card, monitored user telemetry (battery, steps, medication schedule).
    2. **LOCATION**: Breadcrumb journey route map, speed, accuracy, and safe zones.
    3. **ACTIVITY**: User timeline of actions and obstacle encounters.
    4. **ALERTS**: SOS alert log and critical notifications.
    5. **PROFILE**: Caregiver profile and user pairing manager.

---

## 🧪 Verification & Diagnostic Scripts

Execute the automated test suites inside `backend/`:

```bash
# 1. Verify 10 code-switching and multilingual speech test cases
node backend/test_codeswitching_10cases.js

# 2. Verify 5-pass Marathi speech capture & turnaround latency
node backend/test_5pass_marathi_verification.js

# 3. Verify LLM response generation & clarification safety check
node backend/test_response_generation_verification.js
```
