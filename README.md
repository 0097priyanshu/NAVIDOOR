<a id="top"></a>

<h1 align="center">NAVIDOOR</h1>

<p align="center">
  <strong>Find a destination, read a sign, or ask about your surroundings.</strong><br>
  An accessibility-first assistant for Android and the web, with outdoor navigation in Pune and Pimpri-Chinchwad.
</p>

<p align="center">
  <img alt="Expo SDK 58" src="https://img.shields.io/badge/Expo-SDK%2058-172033?style=flat-square&amp;logo=expo" />
  <img alt="React Native 0.88" src="https://img.shields.io/badge/React%20Native-0.88-075985?style=flat-square&amp;logo=react&amp;logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&amp;logo=typescript&amp;logoColor=white" />
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-25633B?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white" />
  <img alt="Python 3.10+" src="https://img.shields.io/badge/Python-3.10%2B-365C85?style=flat-square&amp;logo=python&amp;logoColor=white" />
</p>

<p align="center">
  <strong><a href="#quick-start">Quick start</a></strong> &nbsp;·&nbsp;
  <a href="#modules">Modules</a> &nbsp;·&nbsp;
  <a href="#voice-commands-and-navigation">Voice commands</a> &nbsp;·&nbsp;
  <a href="#read-a-sign">Try OCR</a> &nbsp;·&nbsp;
  <a href="#configuration">Configuration</a> &nbsp;·&nbsp;
  <a href="#how-it-works">API</a> &nbsp;·&nbsp;
  <a href="#verification">Tests</a>
</p>

<div align="center">

| **10** | **3** | **≤ 3 seconds** | **2 ways to confirm** |
| :---: | :---: | :---: | :---: |
| App language choices | Voice command languages | Maximum age of a scene snapshot | Voice or on-screen buttons |

</div>

NAVIDOOR brings camera guidance, text reading, walking directions and everyday reminders into one app. The voice assistant understands commands in **English, Hindi and Marathi**. Users can also choose large controls, high contrast, adjustable speech speed and haptic feedback.

> [!WARNING]
> NAVIDOOR is an assistive prototype. A quiet camera feed does not establish that a path is clear. Verify routes and medicine labels independently. An SOS activation does not confirm that anyone received the alert.

## Quick start

Use **Node.js 24** (24.3 or later) and npm. Node.js 22 also works from 22.13 onward. Run the PowerShell commands below from the repository root. You can open the web interface before setting up Python, speech models or a database.

**1. Install dependencies for the workspace, app and server.**

```powershell
npm install
npm --prefix frontend install
npm --prefix backend install
```

**2. Start the API and web app in separate terminals.**

| Terminal | Command | Where to look |
| --- | --- | --- |
| 1 · Backend | `npm run server` | [API ping](http://localhost:5001/api/ping) should return `{"ok":true}` |
| 2 · Web | `npm run web` | Open the URL printed by Expo, usually [localhost:8081](http://localhost:8081) |

**3. Choose what to try.** For a first pass, open **Settings**, choose a language and adjust the speech rate. For live features, set up only the services you need.

| I want to… | What I need |
| --- | --- |
| [Find a place](#voice-commands-and-navigation) | A current location in the Pune service area and internet access for maps and routing |
| [Read a sign on Android](#read-a-sign) | Expo Go, camera permission and a loaded language model |
| [Use Server OCR or Vision Assist](#camera-services) | Python, the relevant model and camera permission for live capture |
| [Speak to the assistant](#voice-setup) | Microphone permission, speech recognition and an installed voice for playback |
| [Keep data across backend restarts](#database-and-sync) | A configured PostgreSQL database and generated Prisma client |

For Android, use `npm run android` for a local native build or `npm run tunnel` for an Expo development session. A native build needs Android Studio, JDK 17, the Android SDK and a device or emulator. The Expo tunnel serves the app bundle. The phone also needs a [reachable API address](#phone-and-emulator). Stop each foreground process with `Ctrl+C`.

## Modules

Follow a module link to its implementation. The last two rows cover services shared by the app.

| # | Module | What it does |
| :---: | --- | --- |
| 1 | [Home and settings](frontend/src/components/home/HomeDashboard.tsx) | Start a task, open history or adjust language, text size, contrast and speech. Returning users can sign back in via Face ID / Fingerprint or spoken/typed phone lookup. |
| 2 | [Vision Assist](frontend/src/services/continuousVisionManager.ts) | Estimates obstacle distance and direction, reports reduced visibility and prioritizes critical alerts. |
| 3 | [Outdoor navigation](frontend/src/components/navigation/NavigationMap.tsx) | Finds places and nearby facilities, confirms the destination and tracks walking progress on a map. |
| 4 | [Medicine assistant](frontend/src/components/overlays/panels/MedicineAssistantPanel.tsx) | Shows scheduled doses and adherence. [Reminders](frontend/src/hooks/useMedicineReminders.ts) and voice search use saved medicines. |
| 5 | [Reading assistant](#read-a-sign) | Reads signs, documents and labels on Android with offline OCR or through the EasyOCR server. The [reader](frontend/src/components/camera/CapturedPhotoPreviewModal.tsx) lets users replay or step through sentences. |
| 6 | [Transit assistant](frontend/src/components/camera/CameraViewCanvas.tsx) | Uses camera detection and text recognition to help interpret bus boards. |
| 7 | [Voice assistant](frontend/src/hooks/useContinuousVoiceLoop.ts) | Listens for commands, looks up saved medicines, handles route choices and answers questions. |
| 8 | [SOS](frontend/src/components/sos/SOSModal.tsx), [Medical ID](frontend/src/components/overlays/panels/MedicalInfoPanel.tsx) and [Family](frontend/src/components/family/) | Triple-tap anywhere within `425 ms` triggers SOS; double-tap anywhere (or tap Emergency Call) opens a double-tap-confirmed native `tel:` call to the primary family contact. Family tools include QR pairing, location and activity views. |
| 9 | [Database and sync](frontend/src/services/offlineSyncService.ts) | Caches snapshots and retries queued changes when connectivity returns. |
| 10 | [Service management](backend/index.js) | Starts and stops backend-managed vision and OCR processes as camera needs change. |

## Voice commands and navigation

Choose a language in **Settings**, grant microphone access and tap the mic. Hands-free capture ends after about 1.7 seconds of trailing silence or nine seconds total. In navigation, tap the mic again to submit a destination. Cancelling discards pending audio and late transcripts.

| Action | English | Hindi | Marathi |
| --- | --- | --- | --- |
| Slow down speech | Speak slower | धीरे बोलो | हळू बोला |
| Switch off the torch | Turn off the flashlight | टॉर्च बंद करो | दिवा बंद करा |
| Find a saved entry named Zeta | Search for Zeta | Zeta दवा खोजो | Zeta औषध शोधा |
| Find Swargate | Take me to Swargate | मुझे स्वारगेट ले चलो | मला स्वारगेटला घेऊन जा |
| Accept or reject the destination | Yes / No | हाँ / नहीं | हो / नाही |

### From destination to directions

1. **Search.** Type or say a place, or choose a nearby facility. Photon handles place search. Nearby results can come from Overpass, Photon or the local Pune catalog. Local records may be out of date.
2. **Confirm.** Choose a numbered result if prompted. Check the name, area and approximate distance. Answer by voice or tap **Yes** or **No**. A button response cancels pending voice input. The question repeats once after 15 seconds. Silence never starts a route.
3. **Follow the route.** The app requests a route from Valhalla with OSRM as a fallback. The [GPS tracker](frontend/src/services/navigation/routeTracker.ts) checks fix age and accuracy, cues turns at 30 m and 10 m, and can request a reroute after repeated off-route fixes.

The frontend and backend use the same [Pune service area](frontend/src/services/navigation/puneServiceArea.json) for search, route endpoints and route geometry. The map offers **Walk**, **Cycle** and **Drive**. Some Marathi directions retain English provider wording.

> [!NOTE]
> The full-screen map uses MapLibre or an OpenStreetMap fallback and switches off the live camera. In camera modes, critical hazard alerts can interrupt ordinary speech.

## Read a sign

### Offline OCR in Android Expo Go

1. Open **Read**, grant camera permission and select English, Hindi or Marathi in **Settings**. Android starts with automatic reading enabled.
2. Stay connected to Metro until **Offline OCR - Tap for server** appears. Metro builds the [Tesseract language assets](frontend/scripts/build-offline-ocr.js) at startup. Each language must load once before you disconnect. Keep Expo Go open during offline use. A cold start or cleared cache may require Metro again.
3. With **AUTO ON**, point the camera at a sign. The app samples photos, reads new text aloud and suppresses repeated announcements. Tap **AUTO ON** to pause. If the text appears without speech, check the mute setting and install an offline voice for the selected language.

| Control | When to use it |
| --- | --- |
| **Glance** | Request a single quick reading of a sign or label. |
| **Deep** | Capture a higher-resolution image for a page or longer passage. Open Reader to replay it sentence by sentence. |
| **Zoom In** | Center a distant sign first. The preview and OCR capture use a 2x digital center crop. Tap **Zoom Out** to restore the full view. |

The [offline reader](frontend/scripts/ocr-runtime.js) checks word confidence, skips unreliable lines and retries a small, uncertain line once at a larger size. Live reading waits for a matching frame when confidence is borderline. If words are missing, improve the lighting or move closer. Digital zoom cannot restore detail lost to blur.

**Privacy.** Offline Live, Glance and Deep scans stay on the phone. A failed local scan does not automatically upload the image. Tap the engine selector to use **Server OCR**. Medicine and Transport scans use the server. OCR history starts off and saves only manual scans in memory when enabled. Clearing history, signing out or restarting removes those session entries.

### Server OCR with EasyOCR

Try the repository's [sample image](image.png) without a webcam. Start the [OCR service](#camera-services) on port `5004`, wait for [readiness](http://127.0.0.1:5004/ready), then run this command from the repository root.

<p align="center">
  <img src="image.png" width="300" alt="Two signs showing Hospital and Emergency with a right-pointing arrow" />
</p>

```powershell
curl.exe -F "image=@image.png" -F "mode=deep" -F "language=en" http://127.0.0.1:5004/ocr/read
```

Compare the returned `text` with **Hospital** and **Emergency** in the image. Recognition can vary. For live reading, `glance` skips repeated frames and limits repeated announcements. A `deep` scan handles denser layouts, including two-column documents and menus.

The [server OCR language map](ocr/core/ocr_engine.py) uses a shared English and Devanagari reader for English, Hindi and Marathi. Tamil, Telugu, Kannada and Bengali each pair with English. Gujarati, Punjabi and Malayalam fall back to the default reader, so recognition of those scripts is limited.

<p align="right"><a href="#top">Back to top ↑</a></p>

## Configuration

Keep private settings in `backend/.env`. Start with [the example](backend/.env.example) if you have no local file. Restart the backend after changes. Only put public configuration in `EXPO_PUBLIC_*` variables.

### Voice setup

For native voice input and onboarding, run the Windows setup script once. It downloads the multilingual Whisper tiny model and Windows executable when missing. The backend uses FFmpeg to convert audio to 16 kHz mono PCM before transcription.

```powershell
node backend/scripts/setup_speech_pipeline.js
```

| Backend setting | Purpose |
| --- | --- |
| `WHISPER_BIN_PATH`, `WHISPER_MODEL_PATH` | Override the executable under `backend/bin/` and model under `backend/models/whisper/` with absolute paths. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Enable Gemini with a backend key. The default model is `gemini-3.1-flash-lite`. |
| `OLLAMA_URL`, `OLLAMA_MODEL` | Configure local chat. Defaults are `http://localhost:11434` and `qwen3.5:4b`. |
| `INDICF5_SERVER_URL` | Optional speech server. Its `/health` must report `ready: true` and `supportedLanguages`, and `/synthesize` must return WAV audio. |

**Conversation and privacy.** For model-backed questions, the backend tries Gemini when configured and then Ollama, allowing five seconds per provider. If neither responds, the assistant reports that it is unavailable. Gemini receives the question, recent conversation history and relevant scene descriptions. Leave the key unset to skip Gemini. For questions about the surroundings, the assistant requires a session snapshot no more than three seconds old.

**Offline limits.** Local commands and saved medicine search work once a transcript exists. Native transcription requires the backend. A browser can supply its own final transcript, but recognition may still need a connection. Spoken feedback uses Expo Speech or browser speech synthesis by default. The bundled IndicF5 compatibility server reports unavailable.

### Camera services

Use Python 3.10 or newer. The example below creates a virtual environment in the repository root and installs both sets of dependencies. Skip the requirements file for any service you do not need.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r yolo/requirements.txt -r ocr/requirements.txt
```

For on-demand startup, set `PYTHON_BIN` in `backend/.env` to the absolute path of `.venv\Scripts\python.exe` and restart the backend. **Assist** requests YOLO, **Read** with Server OCR requests EasyOCR and **Transit** can request both. Initial model downloads can take time.

For manual startup, use a separate terminal for each service. Choose either manual or on-demand startup for each port.

| Service | Command from the repository root | Details |
| --- | --- | --- |
| Vision · `5003` | `npm run yolo` | [YOLO setup and models](yolo/README.md) |
| Reading · `5004` | `.\.venv\Scripts\python.exe ocr/ocr_server.py` | [EasyOCR setup and diagnostics](ocr/README.md) |

### Phone and emulator

- Set `EXPO_PUBLIC_BACKEND_URL` in `frontend/.env` if automatic discovery fails. Use a URL the phone can reach, including port `5001`, and restart Expo. On a physical phone, `localhost` refers to the phone.
- For emulator testing, `EXPO_PUBLIC_PUNE_DEV_ORIGIN=true` supplies a fixed Pune search origin. It is off by default and ignored in production. Leave it off for real GPS checks.

### Database and sync

The [Prisma schema](backend/prisma/schema.prisma) uses PostgreSQL. For an existing Neon database, set `DATABASE_URL` and `DIRECT_URL` in `backend/.env`, then run `npm --prefix backend run db:generate`. Generating the client leaves the database schema unchanged. Without database configuration, backend records held in memory disappear on restart.

## How it works

The [Expo app](frontend/) keeps UI and voice state in [Zustand](frontend/src/store/useNavidoorStore.ts). The [Express backend](backend/index.js) handles HTTP requests and Socket.IO events. It calls the Python services for camera tasks and external providers for online maps, search and routing. The frontend can also contact map and search providers directly when the gateway fails.

<details>
<summary><strong>API reference</strong> · Backend on port 5001</summary>

| Request | Purpose |
| --- | --- |
| `GET /api/ping` · `GET /api/health` | Check API reachability and individual service status. |
| `POST /api/services/mode` | Send `mode`, `yolo` and `ocr` to request camera services. |
| `GET /api/places/search` · `GET /api/places/nearby` | Find destinations or facilities around a Pune origin. |
| `POST /api/navigation/route` · `POST /api/navigation/routes` | Request a route or alternatives. Out-of-area endpoints return `422 OUTSIDE_SERVICE_AREA`. |
| `POST /api/vision/detect` · `POST /api/vision/snapshot` | Analyze a frame or cache scene information for a voice session. |
| `POST /api/ocr/glance` · `POST /api/ocr/analyze` | Read a frame or perform a detailed scan with semantic extraction. |
| `POST /api/chat` | Send `query`, `language` and optional `sessionId` and `context`. Check `source` for the provider or fallback. |
| `POST /api/stt` | Upload multipart `audio` and `language`. Returns `transcription`, `422 NO_SPEECH`, `503` for missing or unavailable components, or `500 STT_FAILED`. |
| `POST /api/tts` | Send `text` and `language`. Returns WAV audio or `503 TTS_UNAVAILABLE` with `fallback: "device"`. |

The OCR server on `5004` exposes `GET /health`, `GET /ready`, `GET /metrics` and `POST /ocr/read`, `/ocr/glance` and `/ocr/deep`. It processes one scan at a time and returns `429` while busy.

</details>

## Verification

Run the JavaScript suite and frontend type check from the repository root. The chat tests use mocked providers.

```powershell
npm test
npm run lint
```

The lint script runs `tsc --noEmit --skipLibCheck`. The suite covers navigation bounds and confirmation, GPS tracking, microphone cancellation, hazard priority, multilingual voice commands, speech service failures and medicine schedules.

<details>
<summary><strong>Service checks and benchmarks</strong></summary>

With the backend running, inspect the individual health fields.

```powershell
$health = Invoke-RestMethod -Uri 'http://localhost:5001/api/health'
$health.whisper
$health.indicf5Online
$health.yoloOnline
$health.ocrOnline
```

`whisper.ready` checks for the model and converter and probes the executable. If you see `WHISPER_BINARY_UNAVAILABLE`, check OS execution policy and runtime libraries, then point `WHISPER_BIN_PATH` to an approved build. An offline IndicF5 server is expected with device speech.

For the Python checks below, activate the environment in PowerShell with `.\.venv\Scripts\Activate.ps1` first.

| Check | Command |
| --- | --- |
| YOLO scene analysis | `python -m unittest discover -s yolo/tests` |
| OCR classification, geometry and reader cache | `npm run test:ocr` |
| OCR latency and burst handling | `npm run benchmark:ocr` |
| Backend OCR and semantic extraction | `npm run test:ocr-backend` |
| Prisma client and optional Neon connectivity | `npm --prefix backend run test:phase1` |

</details>

### OCR checks

From the repository root, install frontend dependencies and activate the Python environment described under [Camera services](#camera-services). These checks run the embedded OCR engine with synthetic images and simulated camera input. They do not measure phone latency.

```powershell
node frontend/scripts/test-live-reading.js
node frontend/scripts/test-offline-ocr.js --repeat
```

See the [Android OCR test plan](ocr/ANDROID_TESTING.md) for server checks, language switching and extended device testing.

### On a phone

- [ ] Wait for Offline OCR to load, disconnect Wi-Fi and mobile data, then check Live, Glance and Deep with a two-line sign.
- [ ] Hold GATE 204 steady, then change it to GATE 205. Check that the number changes aloud and the same sign is not announced repeatedly.
- [ ] Center a distant label, tap **Zoom In** and verify both the preview and recognized text. Tap **Zoom Out** and check the full view returns.

- [ ] Try a command in each voice language and check pronunciation with the installed voices.
- [ ] Cancel while a destination is being transcribed. Check that a late answer cannot start a route.
- [ ] Leave a confirmation unanswered through the repeat, then tap **No**. Check that the app returns to destination selection.
- [ ] Use a simulated hazard to check speech interruption. Disconnect the backend and check that the assistant reports the failure.

<p align="right"><a href="#top">Back to top ↑</a></p>
