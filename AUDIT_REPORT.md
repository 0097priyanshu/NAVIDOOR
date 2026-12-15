# NAVIDOOR product audit

## 1. Architecture map

**Overall spec coverage is 49%.** This is an equal-module average of the rounded scores below. Within a module each sub-feature has equal weight. DONE = 1, DONE-UNTESTED = 0.75, PARTIAL = 0.5, STUB/MOCK and NOT STARTED = 0. Tests with provider fixtures establish adapter behavior within the tested scope. They provide no device or deployment qualification.

| Component | Runtime and protocol | Interfaces and dependencies |
|---|---|---|
| Root and frontend | Expo / React Native / TypeScript with Zustand on mobile and web | Root scripts delegate frontend work (package.json:5–26). The application renders role and mode screens and a family companion in the same client (frontend/App.tsx:12–64, 170–197, frontend/src/components/family/FamilyModeContainer.tsx:24–40). Socket.IO and HTTP via discovered backend (frontend/src/services/socketClient.ts:5–49, frontend/src/services/voiceAssistantBackend.ts:48–111). React Navigation integration NOT FOUND. |
| Node gateway | Express HTTP and Socket.IO, default 5001, binds all interfaces | GET ping, health, place search and nearby. POST routes, vision detect/snapshot/bus/medicine, service mode, OCR analyze/glance/read-aloud, translate/chat/STT/TTS. GET languages and service health. Family token, status, auth and dashboard routes, user bootstrap and profile, medical profile, emergency contacts, medicine/dose, history, SOS/resolve and location routes. Route declarations are at backend/index.js:75–181, 210–356, 409–508, 523–686, 695–860. Socket registration, chat, translate, SOS, spatial alert and family location/journey/activity/medicine/pairing events are at backend/services/socketService.js:19–187. |
| Whisper and Ollama | Server subprocess for Whisper.cpp and FFmpeg; Ollama HTTP defaults to localhost:11434 | Audio upload and transcription at backend/index.js:409–479 and backend/services/whisperService.js:7–37, 138–245. Ollama tags/chat and translation in backend/services/aiAssistantService.js:18–40, 215–256 and backend/services/translationService.js:5–43. Vosk and phone-local Whisper inference NOT FOUND. |
| IndicF5-named service | Flask HTTP 5002, all interfaces | GET /health and POST /synthesize. Python code generates a tone (backend/indicf5/indicf5_server.py:19–70). Client gateway delegates via backend/services/indicf5Service.js:6–73 and backend/index.js:482–503. Piper and Coqui NOT FOUND. |
| YOLO | Flask HTTP 5003, all interfaces | GET /health, POST /detect, /detect/bus, /detect/medicine, Ultralytics YOLO11 and optional Depth Anything V2 (yolo/yolo_server.py:37–75, 211–229, yolo/core/detector.py:268–385, yolo/core/distance_estimator.py:14–31). Gateway proxy defaults to loopback (backend/services/yoloClientService.js:10–30). RT-DETR, MobileSAM/FastSAM, MediaPipe, ONNX Runtime and TFLite inference paths NOT FOUND. |
| OCR | Flask HTTP 5004, Waitress with Flask fallback | /health, /ready, /metrics and /ocr/read, /ocr/glance, /ocr/deep (ocr/ocr_server.py:119–253). EasyOCR and OpenCV with layout/category passes (ocr/core/ocr_engine.py:50–99, 145–182, ocr/core/preprocessor.py:15–54, 191). PaddleOCR and Tesseract NOT FOUND. |
| Mapping | Photon, Valhalla, OSRM and OSM Overpass over external HTTP(S); MapLibre views and Expo Go OSM fallback | backend/services/placeSearchService.js:1–10, backend/services/routeService.js:2–11, backend/services/landmarkService.js:1–5, backend/services/nearbyFacilitiesService.js:3–11, frontend/src/components/navigation/NavigationMapView.tsx:1, frontend/src/components/navigation/NavigationMapView.web.tsx:1, frontend/src/components/navigation/ExpoGoOsmMapFallback.tsx:1. GraphHopper NOT FOUND. |
| Storage | Prisma with Neon PostgreSQL, optional Firebase auth/pairing path, local cache/queue | backend/lib/prisma.js:15–68, backend/prisma/schema.prisma:36–199, frontend/src/services/firebase.ts:40–48, frontend/src/services/familyPairingService.ts:122–150, frontend/src/services/offlineSyncService.ts:25–99. SQLite, Realm and FCM delivery NOT FOUND. |

With phone connectivity off, cached user state, local mode/UI parsing, some foreground medicine logic, camera capture and installed device voices can still work, subject to OS support (frontend/src/services/offlineSyncService.ts:25–99, frontend/src/services/voiceCommandProcessor.ts:186–233, frontend/src/hooks/useMedicineReminders.ts:20–71, frontend/src/utils/speechUtils.ts:61–150). A provisioned LAN can serve Whisper, Ollama, YOLO and OCR without internet if binaries and models are already present. Runtime weight provisioning can need internet (yolo/core/distance_estimator.py:51–106, ocr/core/ocr_engine.py:145–169). Live public map providers, Neon and Firebase retain internet dependencies. The on-device route package, vision runtime and offline microphone-to-command chain are NOT FOUND.

## 2. Spec coverage

| Feature | Status label | Evidence (file:line) | Tests exist? | Notes |
|---|---|---|---|---|
| **1. AI Smart Navigation** | PARTIAL | yolo/core/detector.py:272; yolo/core/indian_labels.py:10 | See rows | **71%** |
| Person | DONE-UNTESTED | yolo/core/detector.py:272; yolo/core/indian_labels.py:10 | NOT FOUND for this feature end to end | COCO inference path |
| vehicle | DONE-UNTESTED | yolo/core/detector.py:272; yolo/core/indian_labels.py:10 | NOT FOUND for this feature end to end | COCO inference path |
| bicycle | DONE-UNTESTED | yolo/core/detector.py:272; yolo/core/indian_labels.py:10 | NOT FOUND for this feature end to end | COCO inference path |
| motorcycle | DONE-UNTESTED | yolo/core/detector.py:272; yolo/core/indian_labels.py:10 | NOT FOUND for this feature end to end | COCO inference path |
| Stairs | DONE-UNTESTED | yolo/core/detector.py:282; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Custom checkpoint label and inference paths |
| ramp | DONE-UNTESTED | yolo/core/detector.py:282; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Custom checkpoint label and inference paths |
| lift | DONE-UNTESTED | yolo/core/detector.py:282; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Custom checkpoint label and inference paths |
| escalator | DONE-UNTESTED | yolo/core/detector.py:282; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Custom checkpoint label and inference paths |
| door | DONE-UNTESTED | yolo/core/detector.py:282; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Custom checkpoint label and inference paths |
| window | DONE-UNTESTED | yolo/core/detector.py:282; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Custom checkpoint label and inference paths |
| pole | DONE-UNTESTED | yolo/core/detector.py:282; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Custom checkpoint label and inference paths |
| wall | DONE-UNTESTED | yolo/core/detector.py:282; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Custom checkpoint label and inference paths |
| footpath | DONE-UNTESTED | yolo/core/detector.py:282; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Custom checkpoint label and inference paths |
| zebra crossing | DONE-UNTESTED | yolo/core/detector.py:282; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Custom checkpoint label and inference paths |
| construction | DONE-UNTESTED | yolo/core/detector.py:282; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Custom checkpoint label and inference paths |
| puddle | DONE-UNTESTED | yolo/core/detector.py:282; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Custom checkpoint label and inference paths |
| divider | DONE-UNTESTED | yolo/core/detector.py:282; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Custom checkpoint label and inference paths |
| Traffic signal | DONE-UNTESTED | yolo/core/detector.py:272; yolo/core/indian_labels.py:20 | NOT FOUND for this feature end to end | COCO traffic light |
| Open manhole | PARTIAL | yolo/TRAINING_RESULTS.md:50 | NOT FOUND for this feature end to end | Generic manhole class without an open/closed distinction |
| Street signs | PARTIAL | ocr/core/category_classifier.py:103; yolo/core/detector.py:272 | NOT FOUND for this feature end to end | OCR sign category and COCO stop sign. General street-sign detection NOT FOUND |
| Distance estimation | DONE-UNTESTED | yolo/core/distance_estimator.py:175; yolo/core/distance_estimator.py:182 | NOT FOUND for this feature end to end | Depth or bounding-box estimate |
| Collision prediction | PARTIAL | yolo/core/distance_estimator.py:20; frontend/src/services/continuousVisionManager.ts:450 | NOT FOUND for this feature end to end | Proximity and tracking heuristics. Validated time-to-collision NOT FOUND |
| Safe-path guidance | PARTIAL | yolo/core/scene_analyzer.py:124 | NOT FOUND for this feature end to end | Visual corridor estimate. Scene statistics test only |
| Spoken obstacle distance alerts | DONE-UNTESTED | frontend/src/services/continuousVisionManager.ts:478; frontend/src/services/continuousVisionManager.ts:500 | NOT FOUND for this feature end to end | Device speech queue |
| **2. Indoor Navigation** | NOT STARTED | NOT FOUND; frontend/src/services/familyPairingService.ts:122; backend/services/landmarkService.js:64 | See rows | **0%** |
| Indoor QR codes | NOT STARTED | NOT FOUND; frontend/src/services/familyPairingService.ts:122; backend/services/landmarkService.js:64 | NOT FOUND for this feature end to end | QR pairing and outdoor OSM landmarks serve other flows |
| BLE beacons | NOT STARTED | NOT FOUND; frontend/src/services/familyPairingService.ts:122; backend/services/landmarkService.js:64 | NOT FOUND for this feature end to end | QR pairing and outdoor OSM landmarks serve other flows |
| landmark recognition | NOT STARTED | NOT FOUND; frontend/src/services/familyPairingService.ts:122; backend/services/landmarkService.js:64 | NOT FOUND for this feature end to end | QR pairing and outdoor OSM landmarks serve other flows |
| floor maps | NOT STARTED | NOT FOUND; frontend/src/services/familyPairingService.ts:122; backend/services/landmarkService.js:64 | NOT FOUND for this feature end to end | QR pairing and outdoor OSM landmarks serve other flows |
| indoor routing | NOT STARTED | NOT FOUND; frontend/src/services/familyPairingService.ts:122; backend/services/landmarkService.js:64 | NOT FOUND for this feature end to end | QR pairing and outdoor OSM landmarks serve other flows |
| indoor voice guidance | NOT STARTED | NOT FOUND; frontend/src/services/familyPairingService.ts:122; backend/services/landmarkService.js:64 | NOT FOUND for this feature end to end | QR pairing and outdoor OSM landmarks serve other flows |
| **3. Outdoor Navigation** | PARTIAL | frontend/src/hooks/useNavigationTracking.ts:144; frontend/src/services/navigation/routeTracker.test.ts:1 | See rows | **70%** |
| GPS walking navigation | PARTIAL | frontend/src/hooks/useNavigationTracking.ts:144; frontend/src/services/navigation/routeTracker.test.ts:1 | Yes | Tracker tested with synthetic fixes |
| Voice turn-by-turn | PARTIAL | frontend/src/services/navigation/routeTracker.ts:150; frontend/src/services/navigation/routeTracker.test.ts:1 | Yes | Prompt events tested. Audible delivery pending |
| Safe pedestrian routing | PARTIAL | backend/services/routeService.js:372; backend/services/routeService.test.js:1 | Yes | Provider preferences and fallback. Live hazard routing NOT FOUND |
| Landmark guidance | DONE | backend/services/landmarkService.js:43; backend/services/landmarkService.test.js:1 | Yes | Enrichment and graceful failure passed with fixtures |
| Nearby facility search | DONE | backend/services/nearbyFacilitiesService.js:146; backend/services/nearbyFacilitiesService.test.js:1 | Yes | Provider adapter tested with fixtures |
| **4. Public Transport Assistant** | PARTIAL | yolo/yolo_server.py:167 | See rows | **30%** |
| Bus detection | PARTIAL | yolo/yolo_server.py:167 | NOT FOUND for this feature end to end | Car and truck also set bus-arrived flag |
| Bus number OCR | PARTIAL | ocr/core/category_classifier.py:162; backend/index.js:146 | NOT FOUND for this feature end to end | OCR entity extraction and bus detection exist. End-to-end identification unverified |
| destination board OCR | PARTIAL | ocr/core/category_classifier.py:162; backend/index.js:146 | NOT FOUND for this feature end to end | OCR entity extraction and bus detection exist. End-to-end identification unverified |
| Boarding assistance | NOT STARTED | NOT FOUND; yolo/yolo_server.py:167 | NOT FOUND for this feature end to end | Arrival guess does not establish boarding or stop/exit state |
| exit assistance | NOT STARTED | NOT FOUND; yolo/yolo_server.py:167 | NOT FOUND for this feature end to end | Arrival guess does not establish boarding or stop/exit state |
| **5. OCR Reader** | PARTIAL | ocr/core/category_classifier.py:103; ocr/tests/test_ocr.py:43; backend/index.js:210 | See rows | **71%** |
| Signs | DONE-UNTESTED | ocr/core/category_classifier.py:103; ocr/tests/test_ocr.py:43; backend/index.js:210 | Yes, blocked | Synthetic OCR suite blocked before execution |
| door labels | DONE-UNTESTED | ocr/core/category_classifier.py:103; ocr/tests/test_ocr.py:43; backend/index.js:210 | Yes, blocked | Synthetic OCR suite blocked before execution |
| medicine labels | DONE-UNTESTED | ocr/core/category_classifier.py:103; ocr/tests/test_ocr.py:43; backend/index.js:210 | Yes, blocked | Synthetic OCR suite blocked before execution |
| documents | DONE-UNTESTED | ocr/core/category_classifier.py:103; ocr/tests/test_ocr.py:43; backend/index.js:210 | Yes, blocked | Synthetic OCR suite blocked before execution |
| menus | DONE-UNTESTED | ocr/core/category_classifier.py:103; ocr/tests/test_ocr.py:43; backend/index.js:210 | Yes, blocked | Synthetic OCR suite blocked before execution |
| Multilingual OCR | PARTIAL | ocr/core/ocr_engine.py:50 | NOT FOUND for this feature end to end | Three requested scripts fall back |
| **6. Medicine Assistant** | PARTIAL | NOT FOUND; yolo/yolo_server.py:175; yolo/TRAINING_RESULTS.md:37 | See rows | **47%** |
| Strip recognition | NOT STARTED | NOT FOUND; yolo/yolo_server.py:175; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Matching a medicine class string does not establish model support |
| pill recognition | NOT STARTED | NOT FOUND; yolo/yolo_server.py:175; yolo/TRAINING_RESULTS.md:37 | NOT FOUND for this feature end to end | Matching a medicine class string does not establish model support |
| Bottle recognition | PARTIAL | yolo/yolo_server.py:175 | NOT FOUND for this feature end to end | Generic bottle |
| Prescription OCR | DONE-UNTESTED | ocr/core/category_classifier.py:162; backend/index.js:210 | NOT FOUND for this feature end to end | OCR extraction. Interpretation unverified |
| Reminders | PARTIAL | frontend/src/hooks/useMedicineReminders.ts:20; frontend/src/hooks/useMedicineReminders.ts:71 | NOT FOUND for this feature end to end | Foreground poll |
| Dose scheduling | DONE | backend/services/medicationScheduleService.js:83; frontend/src/services/medicine/medicineSchedule.test.ts:1 | Yes | Schedule tests passed |
| Missed-dose alerts | PARTIAL | backend/index.js:796; frontend/src/hooks/useMedicineReminders.ts:20 | NOT FOUND for this feature end to end | Missed state reconciliation. Reliable delivery unverified |
| Family notifications | PARTIAL | backend/services/socketService.js:134 | NOT FOUND for this feature end to end | Socket update. Background delivery NOT FOUND |
| **7. Voice Assistant** | PARTIAL | backend/services/whisperService.js:138; frontend/src/services/voiceTranscription.test.ts:1 | See rows | **50%** |
| STT | PARTIAL | backend/services/whisperService.js:138; frontend/src/services/voiceTranscription.test.ts:1 | Yes | Web transcript assembly tested. Real recording pipeline pending |
| TTS | PARTIAL | frontend/src/utils/speechUtils.ts:61; backend/indicf5/indicf5_server.py:45 | NOT FOUND for this feature end to end | Device TTS implemented. Backend synthesizer is a tone |
| Voice commands | PARTIAL | frontend/src/services/voiceCommandProcessor.ts:186; frontend/src/services/navigation/navigation.test.ts:1 | Yes | Navigation and emergency parsing sampled |
| Voice search | PARTIAL | frontend/src/services/voiceCommandProcessor.ts:655; frontend/src/services/voiceSearchService.ts:1 | NOT FOUND for this feature end to end | Online search path |
| Offline commands | PARTIAL | frontend/src/store/useNavidoorStore.ts:743; frontend/src/services/voiceRecordingService.ts:404 | NOT FOUND for this feature end to end | Text commands local. Reliable disconnected microphone-to-command NOT FOUND |
| English | PARTIAL | backend/config/languages.js:1; frontend/src/utils/speechUtils.ts:43; frontend/src/utils/translations.ts:62 | NOT FOUND for this feature end to end | See per-language matrix |
| Hindi | PARTIAL | backend/config/languages.js:1; frontend/src/utils/speechUtils.ts:43; frontend/src/utils/translations.ts:62 | NOT FOUND for this feature end to end | See per-language matrix |
| Marathi | PARTIAL | backend/config/languages.js:1; frontend/src/utils/speechUtils.ts:43; frontend/src/utils/translations.ts:62 | NOT FOUND for this feature end to end | See per-language matrix |
| Gujarati | PARTIAL | backend/config/languages.js:1; frontend/src/utils/speechUtils.ts:43; frontend/src/utils/translations.ts:62 | NOT FOUND for this feature end to end | See per-language matrix |
| Punjabi | PARTIAL | backend/config/languages.js:1; frontend/src/utils/speechUtils.ts:43; frontend/src/utils/translations.ts:62 | NOT FOUND for this feature end to end | See per-language matrix |
| Bengali | PARTIAL | backend/config/languages.js:1; frontend/src/utils/speechUtils.ts:43; frontend/src/utils/translations.ts:62 | NOT FOUND for this feature end to end | See per-language matrix |
| Tamil | PARTIAL | backend/config/languages.js:1; frontend/src/utils/speechUtils.ts:43; frontend/src/utils/translations.ts:62 | NOT FOUND for this feature end to end | See per-language matrix |
| Telugu | PARTIAL | backend/config/languages.js:1; frontend/src/utils/speechUtils.ts:43; frontend/src/utils/translations.ts:62 | NOT FOUND for this feature end to end | See per-language matrix |
| Kannada | PARTIAL | backend/config/languages.js:1; frontend/src/utils/speechUtils.ts:43; frontend/src/utils/translations.ts:62 | NOT FOUND for this feature end to end | See per-language matrix |
| Malayalam | PARTIAL | backend/config/languages.js:1; frontend/src/utils/speechUtils.ts:43; frontend/src/utils/translations.ts:62 | NOT FOUND for this feature end to end | See per-language matrix |
| **8. Emergency** | PARTIAL | frontend/src/components/sos/SOSModal.tsx:7; frontend/src/store/useNavidoorStore.ts:2406 | See rows | **29%** |
| SOS button | PARTIAL | frontend/src/components/sos/SOSModal.tsx:7; frontend/src/store/useNavidoorStore.ts:2406 | NOT FOUND for this feature end to end | Countdown and dispatch wired. Delivery unverified |
| Voice SOS | PARTIAL | frontend/src/services/voiceCommandProcessor.ts:138; frontend/src/services/navigation/navigation.test.ts:1 | Yes | Intent tests pass |
| Live location sharing | PARTIAL | frontend/src/hooks/useNavigationTracking.ts:275; backend/services/socketService.js:105 | NOT FOUND for this feature end to end | Location event exists. SOS payload uses descriptive text |
| Contact calling | PARTIAL | frontend/src/components/family/FamilyAlertsTab.tsx:17; frontend/src/components/overlays/panels/EmergencyPanel.tsx:1 | NOT FOUND for this feature end to end | Family dialer path. User SOS auto-dial NOT FOUND |
| SMS alerts | NOT STARTED | NOT FOUND; frontend/src/store/useNavidoorStore.ts:2406; backend/index.js:695 | NOT FOUND for this feature end to end | Medical profile CRUD exists. SOS attachment NOT FOUND |
| medical info sharing | NOT STARTED | NOT FOUND; frontend/src/store/useNavidoorStore.ts:2406; backend/index.js:695 | NOT FOUND for this feature end to end | Medical profile CRUD exists. SOS attachment NOT FOUND |
| siren | NOT STARTED | NOT FOUND; frontend/src/store/useNavidoorStore.ts:2406; backend/index.js:695 | NOT FOUND for this feature end to end | Medical profile CRUD exists. SOS attachment NOT FOUND |
| **9. Family Companion** | PARTIAL | backend/services/socketService.js:120; frontend/src/components/family/FamilyActivityTab.tsx:27 | See rows | **55%** |
| Journey tracking | PARTIAL | backend/services/socketService.js:120; frontend/src/components/family/FamilyActivityTab.tsx:27 | NOT FOUND for this feature end to end | Trip events. Secure delivery unverified |
| Live location | PARTIAL | backend/services/socketService.js:105; frontend/src/components/family/FamilyLocationTab.tsx:1 | NOT FOUND for this feature end to end | Location feed. Delivery and authorization gaps |
| Emergency alerts | PARTIAL | backend/services/socketService.js:74; frontend/src/components/family/FamilyAlertsTab.tsx:1 | NOT FOUND for this feature end to end | Live socket path. Background notification NOT FOUND |
| Medicine compliance | PARTIAL | backend/index.js:665; backend/services/medicationScheduleService.js:259 | NOT FOUND for this feature end to end | Adherence calculations tested via medication tests |
| Notification dashboard | DONE-UNTESTED | frontend/src/components/family/FamilyModeContainer.tsx:24; frontend/src/components/family/FamilyAlertsTab.tsx:1 | NOT FOUND for this feature end to end | In-app tabs |
| **10. Accessibility Layer** | PARTIAL | frontend/src/components/navigation/RotatingAIModeWheel.tsx:199; frontend/src/theme/designSystem.ts:58 | See rows | **66%** |
| Large touch targets | DONE-UNTESTED | frontend/src/components/navigation/RotatingAIModeWheel.tsx:199; frontend/src/theme/designSystem.ts:58 | NOT FOUND for this feature end to end | Coverage across every component unverified |
| high contrast | DONE-UNTESTED | frontend/src/components/navigation/RotatingAIModeWheel.tsx:199; frontend/src/theme/designSystem.ts:58 | NOT FOUND for this feature end to end | Coverage across every component unverified |
| dark mode | DONE-UNTESTED | frontend/src/components/navigation/RotatingAIModeWheel.tsx:199; frontend/src/theme/designSystem.ts:58 | NOT FOUND for this feature end to end | Coverage across every component unverified |
| Voice-first navigation | PARTIAL | frontend/src/services/navigation/navIntent.ts:74; frontend/src/services/navigation/navigation.test.ts:1 | Yes | Some flows still need touch |
| Haptics | DONE-UNTESTED | frontend/src/services/continuousVisionManager.ts:1327; frontend/App.tsx:63 | NOT FOUND for this feature end to end | Native impact and triple tap |
| gestures | DONE-UNTESTED | frontend/src/services/continuousVisionManager.ts:1327; frontend/App.tsx:63 | NOT FOUND for this feature end to end | Native impact and triple tap |
| Screen reader support | PARTIAL | frontend/src/components/common/UnifiedMicButton.tsx:119; frontend/src/components/navigation/RotatingAIModeWheel.tsx:119 | NOT FOUND for this feature end to end | Labels sampled. Focus and announcements unverified |
| Offline operation | PARTIAL | frontend/src/services/offlineSyncService.ts:25; frontend/src/services/voiceAssistantBackend.ts:74 | NOT FOUND for this feature end to end | Local cache and sync queue. Runtime service dependencies remain |

## 3. Hardcoded values audit

The curated priority findings below are supplemented by the line-indexed literal scan in Appendix A. The scan is heuristic and includes candidates requiring contextual review. Values that serve as protocol identifiers or universal constants can stay in code. The audit does not establish exhaustive classification of every literal, dynamic URL or translated string.

| Evidence | Value | Impact and fix |
|---|---|---|
| frontend/src/services/voiceAssistantBackend.ts:48–101 | Derived host on 5001, 10.0.2.2, localhost and 127.0.0.1 | Discovery can choose an unreachable or unintended host on a new network. Prefer explicit public client URL, HTTPS outside loopback, and bounded discovery with an actionable failure. |
| backend/index.js:32–67, 860 | 5001, 0.0.0.0, 50 MB limits, permissive CORS | Dock deployment configuration and origin allowlist in env. Set separate endpoint limits. |
| backend/services/indicf5Service.js:6–18, 75–110; yolo/yolo_server.py:37–40; ocr/ocr_server.py:40, 247–261 | Loopback microservice URLs, 5002/5003/5004, service bind defaults, 15 s and 3 s TTS timeouts | Per-service env configuration and private network binding. Consolidate health and request timeout policy. |
| backend/services/whisperService.js:7–37, 138–141; backend/services/aiAssistantService.js:18–19, 219 | Machine-specific binary and ggml file paths, 8 threads, localhost:11434, qwen3.5:4b, 30 s | Provision binaries/model manifest and make host, model, threads and request budget configurable. |
| backend/indicf5/indicf5_server.py:19–23, 55–62 | ai4bharat/IndicF5, ref_en.wav/ref_en.txt, 24 kHz, 480 Hz, 1.5–8 s | Health metadata claims an implementation that produces a synthetic tone. Advertise actual readiness and use validated locale/voice config when implementing speech. |
| backend/services/placeSearchService.js:1–10; backend/services/routeService.js:2–11; backend/services/nearbyFacilitiesService.js:3–11; backend/services/landmarkService.js:1–5 | Photon, Valhalla, OSRM, Overpass, default 10 km place radius, 8/12/8/5 s timeouts | Public provider availability and locale bias affect deployment. Use environment provider config and shared radius, caching and budget policy. |
| backend/services/puneFacilitiesCatalog.js:2–2279; frontend/src/services/navigation/puneFacilitiesCatalog.ts:15–2292 | Duplicated Pune names, coordinates and regional boundary | Static records can be stale or absent outside Pune. Use a versioned regional dataset and label offline provenance. |
| yolo/core/detector.py:27–30, 272–344; yolo/core/distance_estimator.py:14–26, 201–212; frontend/src/services/continuousVisionManager.ts:873–878 | YOLO settings and model paths, Depth Anything repo, proximity gates, clamps, 500/1400 ms intervals | Calibration varies by camera, device and environment. Keep versioned inference config and measured device profiles. |
| frontend/src/services/navigation/routeTracker.ts:32–38; backend/services/medicationScheduleService.js:15–25; frontend/src/hooks/useMedicineReminders.ts:71 | Accuracy/staleness, off-route thresholds, turn distances, dose defaults and 20 s poll | Centralize and test navigation configuration. Treat dose times as explicit user input with timezone-aware reminders. |
| backend/services/databaseService.js:20, 257–279; frontend/src/services/socketClient.ts:47; frontend/src/store/useNavidoorStore.ts:2406–2410 | Default phone [REDACTED], Oak Lane, literal broadcast-description string | Creates shared identity and misleading emergency data. Require a real authenticated identity and structured location with unavailable state. |
| frontend/src/services/firebase.ts:1–40; backend/.env.example:6–17 | Firebase client project configuration and database placeholders [REDACTED] | Firebase client config identifies a project and is not a server credential. Allow deploy-time project selection and enforce strict rules. Keep true credentials outside source. |
| frontend/src/utils/speechUtils.ts:43–71; frontend/src/utils/translations.ts:62–480; frontend/src/components/sos/SOSModal.tsx:47–77; frontend/src/services/voiceCommandProcessor.ts:53–116, 365–383, 655 | Locale maps, default speech rate/pitch, English SOS copy, command keywords, pharmacy fallback | Unify supported locales and move UI, commands and defaults to locale/config resources. Locale-dependent voice defaults need device validation. |

## 4. Voice audit

- **STT.** Whisper.cpp runs server-side with FFmpeg audio conversion and model discovery across ggml-base, small and tiny. The observed local models directory contained only ggml-tiny.bin, 77,691,713 bytes. Runtime selection, model language and diagnostics are in backend/services/whisperService.js:7–37, 138–245 and backend/index.js:409–479. The frontend records with Expo audio/native or browser media and optionally assembles finalized browser SpeechRecognition results (frontend/src/services/voiceRecordingService.ts:188–329, 382–406, frontend/src/services/voiceTranscription.ts:6–35). Native and browser metering use about 1.7 s post-speech silence to finalize. The code also handles maximum capture duration and permission denial (frontend/src/services/voiceRecordingService.ts:115–123, 188, 255–268, 382). Mic activation and continuous turn-taking are implemented (frontend/src/components/common/UnifiedMicButton.tsx:23–119, frontend/src/hooks/useContinuousVoiceLoop.ts:9–95). Wake word NOT FOUND. Cached server assets can support LAN speech. Web recognizer offline behavior depends on the browser.
- **TTS and voice assignment.** Application announcements use device Expo Speech or browser speechSynthesis. Locale is set, while a fixed named speaker or per-role voice assignment is NOT FOUND (frontend/src/utils/speechUtils.ts:43–153, frontend/src/store/useNavidoorStore.ts:622–633). The locale map, default rate/pitch of 1, and iOS rate scaling are in frontend/src/utils/speechUtils.ts:43–81. The backend IndicF5 model and shared ref_en.wav/ref_en.txt paths are configured, but the route emits a 480 Hz waveform and never reads the reference or synthesizes text. Status **STUB/MOCK** (backend/indicf5/indicf5_server.py:19–63). The frontend request helper exists separately (frontend/src/services/voiceAssistantBackend.ts:281–299). Normal announcements have a device speech path independent of that endpoint. Availability of a specific installed voice remains OS-dependent. Vision queue replaces pending items by priority, drops stale speech and can interrupt an active TURN for a CRITICAL hazard (frontend/src/services/continuousVisionManager.ts:699–822). Other speech call sites can request interruption directly (frontend/src/utils/speechUtils.ts:61–81).
- **Intent routing and command surface.** The store handles emergency/exit and navigation state before general feature routing, then deterministic actions, then backend assistant for unmatched queries (frontend/src/store/useNavidoorStore.ts:700–777, 790–960, frontend/src/services/voiceConversationService.ts:6–7). Emergency open and distress dispatch, close/go back, profile, logout, language, update name/phone, add/delete/confirm medicine, contrast theme, speech rate, font scale, open location/emergency/medical/languages/settings/read/medicine/transport/navigate/family/history/home/assist, previous/next mode, torch, switch camera, live scan, capture, repeat, toggle detection/spatial audio and voice search are the parser actions (frontend/src/services/voiceCommandProcessor.ts:138–181, 220–658). Navigation separately supports destination, selection by ordinal or number, confirm/reject, cancel, repeat and status (frontend/src/services/navigation/navIntent.ts:74–110). The backend also recognizes conversational and feature intents and calls Ollama for general answers with an error/clarification path (backend/services/aiAssistantService.js:166–273, 300–456). The listed actions describe the parser surface. Full multilingual synonym parity and end-to-end execution are unverified.
- **Latency.** NOT FOUND for a measured end-of-speech to first audible sample. Endpointing already contributes about 1.7 s before upload on silence-driven turns. Existing TTS start timestamps and Ollama response duration do not measure audible onset (frontend/src/services/voiceRecordingService.ts:268, frontend/src/store/useNavidoorStore.ts:622–633, backend/services/aiAssistantService.js:268). Instrument capture end, upload, recognition, intent, speech enqueue and actual audio onset with a common trace ID.

| Spec language | STT path | App TTS path | UI translation evidence |
|---|---|---|---|
| English (en) | Configured, accuracy unverified | Device locale mapped, voice availability unverified | Dictionary entry, frontend/src/utils/translations.ts:62 |
| Hindi (hi) | Configured, accuracy unverified | Device locale mapped, voice availability unverified | Dictionary entry, frontend/src/utils/translations.ts:131 |
| Marathi (mr) | Configured, accuracy unverified | Device locale mapped, voice availability unverified | Dictionary entry, frontend/src/utils/translations.ts:200 |
| Gujarati (gu) | Configured, accuracy unverified | Device locale mapped, voice availability unverified | Dictionary entry, frontend/src/utils/translations.ts:236 |
| Punjabi (pa) | Configured, accuracy unverified | Device locale mapped, voice availability unverified | Dictionary entry, frontend/src/utils/translations.ts:272 |
| Bengali (bn) | Configured, accuracy unverified | Device locale mapped, voice availability unverified | Dictionary entry, frontend/src/utils/translations.ts:308 |
| Tamil (ta) | Configured, accuracy unverified | Device locale mapped, voice availability unverified | Dictionary entry, frontend/src/utils/translations.ts:344 |
| Telugu (te) | Configured, accuracy unverified | Device locale mapped, voice availability unverified | Dictionary entry, frontend/src/utils/translations.ts:380 |
| Kannada (kn) | Configured, accuracy unverified | Device locale mapped, voice availability unverified | Dictionary entry, frontend/src/utils/translations.ts:416 |
| Malayalam (ml) | Configured, accuracy unverified | Device locale mapped, voice availability unverified | Dictionary entry, frontend/src/utils/translations.ts:452 |

Shared configuration evidence is backend/config/languages.js:1, backend/services/whisperService.js:138–245 and frontend/src/utils/speechUtils.ts:43–55. Hardcoded English remains in emergency and companion UI (frontend/src/components/sos/SOSModal.tsx:47–77, frontend/src/components/family/FamilyModeContainer.tsx:33–39).

## 5. YOLO / vision audit

- **Model and thresholds.** The server selects yolo11n.pt, 480 px at 0.50 confidence and 0.45 IoU. The custom yolo11n_custom.pt runs at 416 px and 0.45 confidence/IoU, with extra gates and door/elevator conflict filtering. When custom is absent, separate staircase, pothole, crosswalk and elevator models run at 320 px with 0.45 IoU, and the elevator invocation uses 0.68 confidence (yolo/yolo_server.py:37–40, yolo/core/detector.py:43–89, 117–195, 272–344).
- **Class coverage.** The primary model uses standard COCO classes, including person, bicycle, car, motorcycle, airplane, bus, train, truck, boat, traffic light, fire hydrant, stop sign, parking meter, bench, animals and household objects. The companion checkpoint reports upstair, downstair, pothole, crosswalk, elevator, door, ramp, escalator, window, pole, footpath, construction_area, water_puddle, manhole, road_divider and wall (yolo/core/detector.py:155–195, 272–294, yolo/TRAINING_RESULTS.md:34–52). The standard base taxonomy also includes bird, cat, dog, horse, sheep, cow, elephant, bear, zebra, giraffe, backpack, umbrella, handbag, tie, suitcase, frisbee, skis, snowboard, sports ball, kite, baseball bat, baseball glove, skateboard, surfboard, tennis racket, bottle, wine glass, cup, fork, knife, spoon, bowl, banana, apple, sandwich, orange, broccoli, carrot, hot dog, pizza, donut, cake, chair, couch, potted plant, bed, dining table, toilet, TV, laptop, mouse, remote, keyboard, cell phone, microwave, oven, toaster, sink, refrigerator, book, clock, vase, scissors, teddy bear, hair drier and toothbrush. Training accuracy reported in the repo is mAP50 0.675 overall and varies substantially by class. The live checkpoint names and metrics were not independently reproduced. Dedicated generic street sign and open-versus-closed manhole classes are NOT FOUND (same references). Vehicles outside model taxonomy have no explicit detection class.
- **Announcement and distance.** Server normalizes class detections and scores risk using metric Depth Anything V2 where available, with class height and bounding box camera geometry fallback. Horizontal frame zones give direction. Mobile tracks temporal detections and speaks selected stable near obstacles rather than reading all COCO labels. Far, unstable and low-priority repeated tracks are suppressed (yolo/core/detector.py:155–195, yolo/core/distance_estimator.py:175–217, frontend/src/services/continuousVisionManager.ts:144–329, 361–497). These distances are estimates and the visual corridor does not establish a verified safe path.
- **Frame cadence and failure.** Nominal two FPS capture interval, slower OCR cadence, one in-flight pipeline with busy frame drops server-side. Actual sustained FPS, memory and battery draw were unmeasured (frontend/src/services/continuousVisionManager.ts:873–878, 973–990, 1100–1180, yolo/yolo_server.py:58–75). Lighting/contrast checks can mark visibility reduced. Inference can still run in poor light (yolo/core/scene_analyzer.py:59–132, yolo/core/detector.py:268–280). Camera capture exceptions and missing handles have guarded paths (frontend/src/services/continuousVisionManager.ts:973–990, frontend/src/store/useNavidoorStore.ts:1354–1362). Permission handling is in frontend/src/components/camera/CameraViewCanvas.tsx:37–99, 200–221. Failure speech and permission recovery need device verification. Multiple models, optional depth inference, base64 uploads, capture and active display all warrant profiling on representative phones (yolo/core/detector.py:272–367, frontend/src/hooks/useNavigationTracking.ts:9–50).

## 6. Navigation audit

- Destination parsing extracts a phrase, acquires location and queries Photon with q, lat and lon. Both backend and direct fallback apply a hard radius after provider results. With a valid Pune origin and current default radius, a Toronto result cannot pass those filters. A wrong/custom origin, older client or another search entry point should be investigated by recording provider path, origin, query and candidate distance. Reproduction NOT FOUND. Avoid a blanket Pune suffix. Add a country/region constraint where applicable, bound direct and gateway search consistently, and require city/distance confirmation before routing (frontend/src/services/navigation/navIntent.ts:25–74, frontend/src/services/navigation/placeSearch.ts:43–77, 111–207, backend/services/placeSearchService.js:151–207).
- Valhalla route choices and OSRM fallback, MapLibre with fallback, GPS tracker, reroute and local speech prompts are wired. GPS gates use freshness and accuracy, 30/10 m prompts and three off-route fixes before cooldown-limited reroute. Landmark guidance uses Overpass enrichment. Route costing and live camera hazard speech are distinct. Dynamic obstacle-aware route geometry updates NOT FOUND (backend/services/routeService.js:372–550, backend/services/landmarkService.js:64, frontend/src/services/navigation/routeTracker.ts:32–38, 150–235, frontend/src/hooks/useNavigationTracking.ts:144–275, frontend/src/store/useNavidoorStore.ts:507–534, frontend/src/services/continuousVisionManager.ts:699–756).
- Nearby search uses Overpass/Photon with local Pune records and frontend fallbacks. Compare live availability and map coverage outside Pune (backend/services/nearbyFacilitiesService.js:146–330, frontend/src/services/navigation/nearbyFacilities.ts:76–210).

## 7. Medicine, OCR and transport

- EasyOCR supports English/Devanagari, Bengali, Tamil, Telugu and Kannada script configurations. Gujarati, Punjabi/Gurmukhi and Malayalam fall back to English/Devanagari plus possible translation of recognized text. Translation does not recover characters the OCR engine cannot read. Preprocessing and layout heuristics support categories and extraction for signs, door labels, medicine, menus and documents (ocr/core/ocr_engine.py:50–81, ocr/core/preprocessor.py:191, ocr/core/spatial_sorter.py:92, ocr/core/category_classifier.py:103–221, backend/index.js:210–336).
- Medicine data has schedules and dose logs, a 45-minute grace period, frontend foreground poll and browser notification path, plus an offline retry queue. Native scheduled alarms, reliable background notifications, pill identification and real strip classification are NOT FOUND (backend/services/medicationScheduleService.js:15–25, 201–259, frontend/src/hooks/useMedicineReminders.ts:12–71, frontend/src/utils/notificationUtils.ts:1, frontend/src/services/offlineSyncService.ts:25–99, yolo/yolo_server.py:175–182). Generic bottles can be described as medicine, so the classification cannot support identification or dosage.
- Bus filtering accepts bus, truck and car as arrival. OCR category/entities are separate evidence for reading transport boards. Verified vehicle-to-board association, route confirmation, boarding and exit assistance are NOT FOUND (yolo/yolo_server.py:167–174, ocr/core/category_classifier.py:162–221, backend/index.js:146–157).

## 8. Emergency and family portal

- Button/modal countdown, global triple tap and direct voice distress feed store SOS dispatch. The store emits a socket event and submits or queues POST /api/sos, using a literal location description. The socket handler broadcasts and persists an alert, while REST also persists. A shared idempotency key and end-to-end delivery receipt are NOT FOUND. Duplicate alert records are therefore possible. An explicit medical profile payload, SMS dispatch and siren are NOT FOUND. Family alert dialer opens tel: (frontend/App.tsx:63–84, frontend/src/components/sos/SOSModal.tsx:7–30, frontend/src/services/voiceCommandProcessor.ts:138–181, frontend/src/store/useNavidoorStore.ts:2390–2420, backend/services/socketService.js:74–94, backend/index.js:827–849, frontend/src/components/family/FamilyAlertsTab.tsx:17).
- Location and journey are sent as socket data, emitted on phone-keyed channels and can persist through backend locations. REST dashboard hydrates family state. Pairing uses tokens and connection approval, with Firebase and backend paths. The Express/Socket.IO side does not bind subscription and actor identity to a verified caregiver principal (backend/services/socketService.js:19–35, 105–174, backend/index.js:508–627, 665–674, 851–859, frontend/src/services/familyPairingService.ts:122–150). Family dashboard tabs exist, but push/background delivery and revocation propagation to existing sockets are NOT FOUND (frontend/src/components/family/FamilyModeContainer.tsx:24–39, backend/services/socketService.js:174–187).

## 9. Security and privacy

- **Critical access control.** HTTP accepts caller-supplied phone/UID for dashboard, profile, medical, contacts, medication, history, SOS and location. Socket registration accepts client role/phone and sensitive events are emitted globally or under phone-derived event names. Apply authenticated identities, ownership/approved-caregiver checks and scoped rooms to prevent cross-user exposure (backend/index.js:59–70, 665–859, backend/services/socketService.js:19–35, 74–174). The login flow can create a missing family identity and only verifies a stored hash when the request supplies a password (backend/services/databaseService.js:257–279). Separate registration and login and reject missing credentials. Firestore permits authenticated token reads and user-document reads (firestore.rules:16–18, 83–85).
- **Exposure and retention.** Prisma stores user identity, medical profiles, contacts, connections, pairing tokens, medication logs, OCR scans, SOS and location snapshots (backend/prisma/schema.prisma:36–199). STT uploads use a temporary path, returned diagnostics include paths and transcripts, and voice request/reply logging can contain personal data. Verify retention and remove sensitive logging before production (backend/index.js:43–54, 427–460, backend/services/aiAssistantService.js:215–268). Camera, mic and location are consumed; background permissions/notification behavior need a native device review (frontend/app.json:15–30, frontend/src/hooks/useNavigationTracking.ts:141–147, 275).
- **Credential review.** The checked-in env template contains connection placeholders (backend/.env.example:6–17), runtime env provides database credentials (backend/lib/prisma.js:15–31), and Firebase has client config (frontend/src/services/firebase.ts:1–40). Runtime values are omitted. History checks over all refs for root/frontend/backend .env and key/pem filenames returned no matching history. This was a targeted path check, not a content scan of every historical blob. A targeted historical diff search for credential-related assignments surfaced changes in the env template, IndicF5 implementation and Neon test fixture. It did not establish whether a historical value was active. Local environment secrets and live provider access were not verified.

## 10. Accessibility

- Mode wheel touch targets use an accessibility size constant and some controls supply accessible labels (frontend/src/components/navigation/RotatingAIModeWheel.tsx:119, 199, frontend/src/components/common/UnifiedMicButton.tsx:119, frontend/src/components/sos/SOSModal.tsx:49). Theme variants include dark and amber high contrast. Gesture and haptic paths include the emergency triple tap and vision alerts (frontend/src/theme/designSystem.ts:58–85, frontend/App.tsx:63–84, frontend/src/services/continuousVisionManager.ts:1327).
- Voice handles common mode, navigation and emergency actions. Voice-only completion for family QR approval, permissions, account setup and fine-grained scheduling is NOT FOUND (frontend/src/services/voiceCommandProcessor.ts:220–658, frontend/src/components/family/FamilyQRScannerModal.tsx:1, frontend/src/components/family/FamilyRequestReceivedModal.tsx:1, frontend/src/components/overlays/panels/MedicineAssistantPanel.tsx:1). TalkBack/VoiceOver focus order, gesture conflicts, target coverage, contrast ratios and hardware haptics were not verified.

## 11. Test status

| Command / scope | Actual result | Evidence |
|---|---|---|
| npm.cmd test | 64 pass, 0 fail, 0 skipped, exit 0. Prisma logged “Can't reach database server” at [REDACTED]:5432 and exercised fallback within the medication suite. | package.json:21, backend/services/databaseService.js:111, 745 |
| npm.cmd run lint | Exit 0, no diagnostics. Configured lint runs TypeScript with skipLibCheck. Dedicated lint rules NOT FOUND. | package.json:20, frontend/package.json:15 |
| Frontend local tsc --noEmit -p frontend/tsconfig.json | Exit 0, no diagnostics. | frontend/tsconfig.json:1 |
| python -B -m unittest discover -s yolo/tests -v | 1 pass, 0 fail, exit 0. PIL image statistics only. | yolo/tests/test_scene_analyzer.py:1 |
| python -B ocr/tests/test_ocr.py | Exit 1 before cases ran. ModuleNotFoundError: No module named 'cv2'. OCR local venv import probe hit the same error. | ocr/tests/test_ocr.py:11 |
| npm.cmd run test:ocr-backend (auto-spawn disabled) | Exit 0. Five checkpoints completed, including three asserted fixture summaries. Health reported OCR service offline. Marathi output was mixed-language and logged without assertion. | package.json:25, backend/test_ocr_backend_verification.js:11–107 |
| Live speech, family, Neon and sync integration scripts | Runtime prerequisites unavailable or scripts can modify service/database state. Neon and sync scripts contain fixture insert/delete paths. See references for scope. | backend/package.json:14–15, package.json:25–26, backend/test_neon_e2e.js:167, 228–229, backend/test_phase4_sync_e2e.js:97, backend/test_real_family_pairing.js:4, backend/test_ocr_backend_verification.js:1 |

Default tests cover navigation command/state, GPS tracker, map models, finalized transcripts, medication schedules, assistant greeting, Photon, routing, landmarks and facilities (package.json:21). The important gaps are actual audio production, live network and low-light latency, device permission failures, device accessibility, push delivery, cross-account authorization, persistence, resync and live OCR (frontend/src/services/voiceTranscription.test.ts:1, yolo/tests/test_scene_analyzer.py:1, ocr/tests/test_ocr.py:11, backend/test_neon_e2e.js:167).

## 12. Prioritized action list

### FIX

1. **Authenticate HTTP and Socket.IO and scope caregiver access.** Files: backend/index.js:59–70, 627–859, backend/services/socketService.js:19–174, backend/services/databaseService.js:257–279, firestore.rules:16–18, 83–85.  
   Sensitive location, medical and emergency records must be accessible only to the owner and approved caregivers.
2. **Make speech synthesis honest and reliable.** Files: backend/indicf5/indicf5_server.py:19–63, backend/services/indicf5Service.js:6–73, frontend/src/utils/speechUtils.ts:43–153.  
   A status response that advertises speech while sending a tone defeats a voice-first demonstration.
3. **Make SOS events durable, attributable and idempotent.** Files: frontend/src/store/useNavidoorStore.ts:2390–2420, backend/index.js:827–859, backend/services/socketService.js:74–94.  
   Literal location text and duplicate write paths undermine caregiver response.
4. **Align location search policies and confirmation.** Files: frontend/src/services/navigation/placeSearch.ts:111–207, backend/services/placeSearchService.js:151–207, frontend/src/services/navigation/navMachine.ts:117.  
   Wrong origins or provider paths can yield a route to an unintended place.
5. **Gate transport and medicine alerts on supported classifications.** Files: yolo/yolo_server.py:167–182, ocr/core/category_classifier.py:162–221.  
   A truck or water bottle can currently trigger a misleading announcement.

### ADD

1. **Build a device-offline recognition and speech path with a documented asset bundle.** Files: frontend/src/services/voiceRecordingService.ts:188–329, frontend/src/services/voiceAssistantBackend.ts:238–299, frontend/src/utils/speechUtils.ts:43–153.  
   Local parsing currently lacks a dependable disconnected audio input path.
2. **Add background dose reminders and caregiver delivery after access control.** Files: frontend/src/hooks/useMedicineReminders.ts:20–71, backend/index.js:796–808, backend/services/socketService.js:134.  
   A foreground browser poll does not meet reminders when the app is closed.
3. **Implement indoor venue graphs and guided transport stops.** Files: frontend/src/services/navigation/navMachine.ts:117, yolo/yolo_server.py:167–174.  
   The indoor chain and bus boarding/exit states are NOT FOUND.
4. **Finish locale and accessible workflow coverage.** Files: frontend/src/utils/translations.ts:62–480, frontend/src/components/sos/SOSModal.tsx:47–77, frontend/src/components/family/FamilyModeContainer.tsx:24–39.  
   Critical screens still contain English-only UI and touch-dependent actions.

### TEST

1. **Identity and permissions.** Exercise two users and one caregiver, rejected signup-as-login, forged actor fields, unpaired and revoked access, and socket room isolation (backend/index.js:627–859, backend/services/socketService.js:19–174).
2. **Speech and vision safety.** Test audio fixture speech versus tone, empty/STT timeout, critical interruption of turn, dark frame, missing camera, frame backpressure and false clear from empty detection results (backend/indicf5/indicf5_server.py:45–63, frontend/src/services/continuousVisionManager.ts:699–822, yolo/core/scene_analyzer.py:59–189).
3. **Provider and device integration.** Exercise Pune-origin remote homonyms, no network, permission denied, expired pairing, queued/retried SOS, deduplicated alerts and reminders after process suspension in an isolated environment (frontend/src/services/navigation/placeSearch.ts:111–207, backend/index.js:508–612, 827–859, frontend/src/hooks/useMedicineReminders.ts:71).

## 13. Demo readiness

| Risk | Minimum work for a controlled demo |
|---|---|
| Speech output is a tone on the advertised backend path | Route demo announcements to a confirmed installed voice and rehearse the exact device and language (backend/indicf5/indicf5_server.py:45–63, frontend/src/utils/speechUtils.ts:61–153). |
| SOS and family data may leak or show misleading location | Use isolated synthetic accounts, enable identity checks and verify one alert with a fresh fix and delivery acknowledgement (backend/services/socketService.js:74–115, frontend/src/store/useNavidoorStore.ts:2406–2410). |
| LAN endpoint, weights, OCR or database fail | Preflight the device-to-gateway and actual service readiness on the venue network. Current OCR test lacks cv2 and database access failed in unit logs (frontend/src/services/voiceAssistantBackend.ts:48–101, ocr/tests/test_ocr.py:11, backend/services/databaseService.js:111). |
| Wrong destination or coverage loss | Rehearse real Pune fixes, verify candidate city and distance, and simulate GPS loss with a preagreed abort (backend/services/placeSearchService.js:165–207, frontend/src/services/navigation/routeTracker.ts:32–38). |
| False bus, medicine or path-clear announcement | Use a stationary demonstration setup and validated fixtures. Phrase outputs as estimates and exercise dark/busy behavior (yolo/yolo_server.py:74–75, 167–182, yolo/core/scene_analyzer.py:59–189). |

## 14. Corrected improvement prompts

### 1. Authorize user and caregiver operations

> Implement verified user identity on NAVIDOOR Express and Socket.IO. Touch backend/index.js, backend/services/socketService.js, backend/services/databaseService.js and firestore.rules. Begin from the current login, dashboard, medical, contacts, medicines, SOS and location routes and the register/event handlers. Reject missing or invalid credentials and derive actor identity from verified credentials. Require ownership or active caregiver permission for reads and subscriptions. Separate registration from login. Scope event delivery to authorized rooms and revoke outstanding subscriptions on disconnect or relationship revocation. Add isolated tests for forged phone, missing password, wrong password, unauthorized cross-account read/write, approval, revocation and sockets. Run npm test and npm run lint. Use isolated fixture storage and keep real accounts out of tests.

### 2. Deliver spoken responses or expose an explicit fallback

> Update backend/indicf5/indicf5_server.py and backend/services/indicf5Service.js and review backend/index.js and frontend/src/utils/speechUtils.ts. Remove the tone response from the speech path. Implement a real configured synthesizer when its model/reference/locale are ready, or report unavailability and let the app use a confirmed device voice. Readiness must reflect callable speech and supported locales. Handle missing reference, timeout and unsupported locale explicitly. Test success with an injected synthesizer, WAV contract, empty text rejection, unavailable readiness and fallback, and check that critical vision speech still interrupts turns. Run npm test, npm run lint and the isolated Python tests introduced for synthesis.

### 3. Make SOS idempotent and deliver real location

> Update frontend/src/store/useNavidoorStore.ts, frontend/src/components/sos/SOSModal.tsx, frontend/src/services/socketClient.ts, backend/index.js, backend/services/socketService.js and backend/prisma/schema.prisma as needed. Generate a stable dispatch ID for the local SOS and retries. Persist one record, broadcast to authorized companions after persistence, and show pending/sent/failure states. Send numeric coordinates, fix time and accuracy when available. Preserve SOS dispatch with explicit location-unavailable state when permission or GPS fails. Test countdown cancel, button/voice paths, parallel duplicates, offline replay, invalid/stale fixes, and unauthorized subscriptions. Run npm test, npm run lint and an isolated database integration suite.

### 4. Apply consistent geographic constraints to place search

> Update backend/services/placeSearchService.js, frontend/src/services/navigation/placeSearch.ts and frontend/src/services/navigation/navMachine.ts with their existing tests. Use the validated fix or explicitly stated custom origin, enforce equal radius and region logic for the gateway and direct Photon fallback, and announce locality and distance before confirmation. Show no nearby result when a remote homonym is out of scope. Support explicit region selection without inferring Pune from the user's language. Add fixtures for Pune/Toronto homonyms, missing origin, boundary radius, stale fixes, provider outage, stale responses after cancellation and custom origin. Run npm test and npm run lint.

### 5. Correct transport and medicine object labeling

> Update yolo/yolo_server.py, yolo/core/detector.py, relevant OCR integration in backend/index.js and frontend/src/services/continuousVisionManager.ts. A bus arrival requires a bus class, and a medicine claim requires verified evidence from a supported specialized class or a clearly attributed text-reading step. A generic bottle should remain a bottle. Expose unsupported capability from the loaded model metadata. Test car, truck, bus, generic bottle and absent medicine model fixtures, uncertain text, and unavailable model behavior. Run python -B -m unittest discover -s yolo/tests -v, npm test and npm run lint. Use fixture detections and do not require live services for those tests.

## 15. What I could not verify

- Live device microphone, installed voices, latency, battery, camera permissions, TalkBack/VoiceOver, GPS and transport or obstacle detection on real streets (frontend/src/services/voiceRecordingService.ts:188–406, frontend/src/utils/speechUtils.ts:61–153, yolo/core/detector.py:272–367).
- Loaded checkpoint metadata at runtime, fresh model setup, OCR results, Neon persistence, Firebase rule deployment, and real push/SOS delivery (yolo/core/detector.py:43–89, ocr/tests/test_ocr.py:11, backend/lib/prisma.js:51–68, firestore.rules:3, backend/services/socketService.js:74–94).
- The reported Toronto reproduction and a complete content scan of historical blobs or exhaustive classification of hardcoded literals (backend/services/placeSearchService.js:151–207, backend/lib/prisma.js:15–22). 


## Appendix A. Line-indexed hardcoded value candidates

The group tag gives the suggested treatment for each entry. Network uses deployment environment configuration with documented defaults. Credentials or identity uses secret storage or authenticated profile data. Assets and models use a versioned asset manifest. Locales and copy use translation resources. Geography uses provider context or a versioned regional catalogue. Tuning uses calibrated, testable constants or deployment configuration. Fixtures and seeds stay isolated from production or carry explicit provenance. This broad scan includes benign literals and protocol values. Sensitive contexts are masked before writing. Some multiline expressions and dynamically built values require manual follow-up.

### app.json

~~~~text
15 [Copy candidates] "NSCameraUsageDescription": "NAVIDOOR requires camera access for AI vision obstacle detection, text reading, and spatial navigation.",
16 [Copy candidates] "NSMicrophoneUsageDescription": "NAVIDOOR requires microphone access for voice assistant navigation commands."
38 [Copy candidates] "cameraPermission": "Allow NAVIDOOR to access your camera for real-time spatial navigation and vision AI."
~~~~

### backend/.env.example

~~~~text
6 [Credentials or identity] [REDACTED credential or identity context]
10 [Credentials or identity] [REDACTED credential or identity context]
13 [Network, Tuning] PORT=5001
14 [Network] OCR_SERVICE_URL=http://127.0.0.1:5004
15 [Network] YOLO_SERVICE_URL=http://127.0.0.1:5003
16 [Network] INDICF5_SERVER_URL=http://127.0.0.1:5002
17 [Network] LLM_BASE_URL=http://127.0.0.1:11434
~~~~

### backend/config/languages.js

~~~~text
4 [Locales] code: 'en',
8 [Locales] whisperLang: 'en',
9 [Fixtures and seeds, Copy candidates] sampleGreeting: 'NAVIDOOR AI Vision Assist Ready.'
12 [Locales] code: 'hi',
16 [Locales] whisperLang: 'hi',
17 [Fixtures and seeds, Copy candidates] sampleGreeting: 'नेविडोर एआई विज़न असिस्टेंट तैयार है।'
20 [Locales] code: 'mr',
24 [Locales] whisperLang: 'mr',
25 [Fixtures and seeds, Copy candidates] sampleGreeting: 'नेव्हिडोअर एआय व्हिजन असिस्टंट तयार आहे.'
28 [Locales] code: 'gu',
32 [Locales] whisperLang: 'gu',
33 [Fixtures and seeds, Copy candidates] sampleGreeting: 'નેવિડોર એઆઈ વિઝન આસિસ્ટન્ટ તૈયાર છે.'
36 [Locales] code: 'pa',
40 [Locales] whisperLang: 'pa',
41 [Fixtures and seeds, Copy candidates] sampleGreeting: 'ਨੇਵੀਡੋਰ ਏਆਈ ਵਿਜ਼ਨ ਅਸਿਸਟੈਂਟ ਤਿਆਰ ਹੈ।'
44 [Locales] code: 'bn',
48 [Locales] whisperLang: 'bn',
49 [Fixtures and seeds, Copy candidates] sampleGreeting: 'ন্যাভিডোর এআই ভিশন অ্যাসিস্ট্যান্ট প্রস্তুত।'
52 [Locales] code: 'ta',
56 [Locales] whisperLang: 'ta',
57 [Fixtures and seeds, Copy candidates] sampleGreeting: 'நேவிடோர் ஏஐ விஷன் உதவித் தயார்.'
60 [Locales] code: 'te',
64 [Locales] whisperLang: 'te',
65 [Fixtures and seeds, Copy candidates] sampleGreeting: 'నావిడోర్ ఏఐ విజన్ అసిస్టెంట్ సిద్ధంగా ఉంది.'
68 [Locales] code: 'kn',
72 [Locales] whisperLang: 'kn',
73 [Fixtures and seeds, Copy candidates] sampleGreeting: 'ನ್ಯಾವಿಡೋರ್ ಎಐ ವಿಷನ್ ಅಸಿಸ್ಟೆಂಟ್ ಸಿದ್ಧವಾಗಿದೆ.'
76 [Locales] code: 'ml',
80 [Locales] whisperLang: 'ml',
81 [Fixtures and seeds, Copy candidates] sampleGreeting: 'നാവിഡോർ എഐ വിഷൻ അസിസ്റ്റന്റ് സജ്ജമാണ്.'
~~~~

### backend/index.js

~~~~text
32 [Tuning] const PORT = process.env.PORT || 5001;
34 [Tuning] const VISION_SNAPSHOT_MAX_AGE_MS = 3000;
60 [Tuning] app.use(express.json({ limit: '50mb' }));
61 [Tuning] app.use(express.urlencoded({ limit: '50mb', extended: true }));
88 [Copy candidates] system: 'NAVIDOOR Backend Engine',
116 [Locales] const { image, language = 'en' } = req.body;
118 [Copy candidates] return res.status(400).json({ success: false, error: 'Image base64 payload is required.' });
134 [Copy candidates] return res.status(400).json({ success: false, error: 'sessionId and snapshot.objects are required.' });
141 [Tuning] if (latestVisionBySession.size > 100) latestVisionBySession.delete(latestVisionBySession.keys().next().value);
148 [Locales] const { image, language = 'en' } = req.body;
150 [Copy candidates] return res.status(400).json({ success: false, error: 'Image base64 payload is required.' });
161 [Locales] const { image, language = 'en' } = req.body;
163 [Copy candidates] return res.status(400).json({ success: false, error: 'Image base64 payload is required.' });
214 [Locales] language = 'en',
223 [Copy candidates] return res.status(400).json({ success: false, error: 'Image base64 payload is required.' });
234 [Copy candidates] error: rawOcr.error || 'OCR engine busy processing previous frame.',
302 [Locales] const { image, language = 'en', categoryHint = null } = req.body;
304 [Copy candidates] return res.status(400).json({ success: false, error: 'Image base64 payload is required.' });
312 [Copy candidates] error: rawOcr.error || 'OCR engine busy processing previous frame.',
324 [Locales] const { text, language = 'en' } = req.body;
326 [Copy candidates] return res.status(400).json({ success: false, error: 'Text is required for read-aloud.' });
345 [Copy candidates] return res.status(400).json({ success: false, error: 'Text is required.' });
351 [Copy candidates] res.status(500).json({ success: false, error: 'Translation failed.' });
358 [Locales] const { query, language = 'en', context: requestContext = {}, sessionId: requestedSessionId = 'default' } = req.body;
361 [Copy candidates] return res.status(400).json({ success: false, error: 'Query parameter is required.' });
385 [Copy candidates] return res.status(500).json({ success: false, error: 'Local AI LLM returned empty answer.' });
403 [Copy candidates] error: `Local LLM AI Service (Ollama) Unavailable: ${err.message}`
415 [Locales] ? candidateLanguage.toLowerCase() : 'en';
417 [Tuning] console.log(`[API /api/stt] Request received: language=${languageCode} source=${sourceUri} bytes=${req.file?.size || 0}`);
418 [Tuning] if (!req.file || !fs.existsSync(req.file.path) || req.file.size <= 0) {
420 [Copy candidates] return res.status(400).json({ success: false, error: 'Audio upload missing or empty. Expected multipart field "audio".' });
425 [Tuning] const fileSize = fileExists ? fs.statSync(filePath).size : 0;
445 [Copy candidates] error: 'No speech was recognized in the uploaded recording.',
464 [Copy candidates] res.status(500).json({ success: false, error: `Whisper.cpp STT transcription failed: ${err.message}` });
484 [Locales] const { text, language = 'en' } = req.body;
486 [Copy candidates] return res.status(400).json({ success: false, error: 'Text parameter is required.' });
491 [Copy candidates] return res.status(500).json({ success: false, error: 'AI4Bharat IndicF5 synthesis failed.' });
503 [Copy candidates] res.status(500).json({ success: false, error: 'IndicF5 synthesis failed.' });
508 [Credentials or identity] [REDACTED credential or identity context]
510 [Credentials or identity] [REDACTED credential or identity context]
512 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
515 [Credentials or identity] [REDACTED credential or identity context]
523 [Credentials or identity] [REDACTED credential or identity context]
525 [Credentials or identity] [REDACTED credential or identity context]
527 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
529 [Credentials or identity] [REDACTED credential or identity context]
629 [Credentials or identity] [REDACTED credential or identity context]
630 [Credentials or identity] [REDACTED credential or identity context]
646 [Credentials or identity] [REDACTED credential or identity context]
767 [Copy candidates] if (!medicine) return res.status(404).json({ success: false, error: 'Medication not found' });
785 [Copy candidates] if (!result) return res.status(404).json({ success: false, error: 'Medication not found' });
819 [Tuning] const limit = parseInt(req.query.limit, 10) || 25;
832 [Copy candidates] phone: req.body?.phone || 'Unknown User',
833 [Copy candidates] location: req.body?.address || 'Live GPS',
860 [Network, Tuning] server.listen(PORT, '0.0.0.0', () => {
861 [Network, Tuning] console.log(`[NAVIDOOR Node.js + Express.js + Socket.IO Backend] Server running on http://0.0.0.0:${PORT} (LAN accessible)`);
~~~~

### backend/indicf5/indicf5_server.py

~~~~text
20 [Assets and models] DEFAULT_REF_AUDIO = os.getenv('INDICF5_REF_AUDIO', os.path.join(BASE_DIR, 'assets', 'indicf5_ref', 'ref_en.wav'))
21 [Assets and models] DEFAULT_REF_TEXT_FILE = os.getenv('INDICF5_REF_TEXT', os.path.join(BASE_DIR, 'assets', 'indicf5_ref', 'ref_en.txt'))
22 [Assets and models] MODEL_NAME = os.getenv('INDICF5_MODEL_REPO', 'ai4bharat/IndicF5')
23 [Credentials or identity] [REDACTED credential or identity context]
26 [Assets and models] print('  - Model Repo: ' + MODEL_NAME)
28 [Credentials or identity] [REDACTED credential or identity context]
34 [Copy candidates] 'service': 'AI4Bharat IndicF5 TTS Microservice',
37 [Assets and models] 'model': MODEL_NAME,
40 [Locales] 'en', 'hi', 'mr', 'gu', 'pa', 'bn', 'ta', 'te', 'kn', 'ml',
41 [Locales] 'or', 'as', 'ur', 'sd', 'ne', 'sa', 'ks', 'doi', 'kok', 'mai', 'sat', 'mni'
50 [Locales] language = data.get('language', 'en').lower()
52 [Copy candidates] return jsonify({'error': 'Missing text parameter.'}), 400
58 [Tuning] f_wav.setframerate(24000)
60 [Fixtures and seeds] frames = [struct.pack('<h', int(3500 * math.sin(2 * math.pi * 480 * i / 24000))) for i in range(sample_count)]
63 [Assets and models] return send_file(audio_io, mimetype='audio/wav', as_attachment=True, download_name='indicf5_speech.wav')
68 [Tuning] port = int(os.getenv('INDICF5_PORT', 5002))
70 [Network, Tuning] app.run(host='0.0.0.0', port=port, debug=False)
~~~~

### backend/lib/prisma.js

~~~~text
52 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
58 [Copy candidates] await client.$queryRaw`SELECT 1`;
~~~~

### backend/package.json

~~~~text
4 [Copy candidates] "description": "NAVIDOOR Node.js Express & Socket.IO AI Assistant Server",
7 [Copy candidates] "start": "node index.js",
8 [Copy candidates] "dev": "node index.js",
9 [Copy candidates] "server": "node index.js",
10 [Copy candidates] "backend": "node index.js",
11 [Copy candidates] "db:generate": "prisma generate --schema=prisma/schema.prisma",
12 [Copy candidates] "db:push": "prisma db push --schema=prisma/schema.prisma",
13 [Copy candidates] "db:studio": "prisma studio --schema=prisma/schema.prisma",
14 [Copy candidates] "test:phase1": "node test_prisma_phase1.js",
15 [Copy candidates] "test:neon": "node test_neon_e2e.js"
~~~~

### backend/prisma/schema.prisma

~~~~text
9 [Credentials or identity] [REDACTED credential or identity context]
10 [Credentials or identity] [REDACTED credential or identity context]
46 [Locales] languageCode String @default("en")
49 [Tuning] speechRate   Float  @default(1.0)
176 [Locales] language       String   @default("en")
~~~~

### backend/scratch/test_stt_full_diagnostics.js

~~~~text
6 [Assets and models] const binPath = path.join(__dirname, '../bin/main.exe');
7 [Assets and models] const baseModelPath = path.join(__dirname, '../models/whisper/ggml-base.bin');
8 [Assets and models] const smallModelPath = path.join(__dirname, '../models/whisper/ggml-small.bin');
10 [Assets and models] const wavCleanPath = path.join(__dirname, '../temp/test_clean_16k.wav');
12 [Locales] function runWhisperModel(wavPath, modelPath, langCode = 'mr') {
15 [Copy candidates] const cmd = `"${binPath}" -m "${modelPath}" -l ${langCode} -t 8 -nt -f "${wavPath}"`;
17 [Tuning] const durationMs = Date.now() - t0;
43 [Locales] const resBase = await runWhisperModel(wavCleanPath, baseModelPath, 'mr');
50 [Locales] const resSmall = await runWhisperModel(wavCleanPath, smallModelPath, 'mr');
~~~~

### backend/scratch/test_whisper_server.js

~~~~text
6 [Assets and models] const binPath = path.join(__dirname, '../bin/server.exe');
7 [Assets and models] const modelPath = path.join(__dirname, '../models/whisper/ggml-base.bin');
8 [Assets and models, Fixtures and seeds] const sampleWav = path.join(__dirname, '../temp/test_clean_16k.wav');
12 [Locales, Tuning] const proc = spawn(binPath, ['-m', modelPath, '-l', 'mr', '--port', '8089', '-t', '8']);
14 [Locales] function sendMultipartQuery(filePath, language = 'mr') {
29 [Network] hostname: '127.0.0.1',
30 [Network, Tuning] port: 8089,
54 [Locales, Fixtures and seeds] const res = await sendMultipartQuery(sampleWav, 'mr');
~~~~

### backend/scripts/setup_speech_pipeline.js

~~~~text
22 [Copy candidates] return reject(new Error(`Failed to download ${targetUrl}, status code: ${response.statusCode}`));
53 [Assets and models] const whisperModelPath = path.join(whisperDir, 'ggml-tiny.bin');
54 [Tuning] if (!fs.existsSync(whisperModelPath) || fs.statSync(whisperModelPath).size < 50000000) {
55 [Network, Assets and models] await downloadFile('https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin', whisperModelPath);
62 [Assets and models] const whisperExePath = path.join(binDir, 'main.exe');
68 [Network] await downloadFile('https://github.com/ggerganov/whisper.cpp/releases/download/v1.5.4/whisper-bin-x64.zip', whisperZipPath);
72 [Copy candidates] const extractionCommand = `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${escapedZipPath}', '${escapedBinDir}')`;
74 [Copy candidates] if (!fs.existsSync(whisperExePath)) throw new Error('Archive extraction completed without creating main.exe');
~~~~

### backend/scripts/test_indicf5_standalone.py

~~~~text
14 [Assets and models] ref_audio_path = os.getenv("INDICF5_REF_AUDIO", os.path.join(base_dir, "assets", "indicf5_ref", "ref_en.wav"))
15 [Assets and models] ref_text_path = os.getenv("INDICF5_REF_TEXT", os.path.join(base_dir, "assets", "indicf5_ref", "ref_en.txt"))
16 [Assets and models] output_wav_path = os.path.join(base_dir, "temp", "indicf5_test_output.wav")
22 [Copy candidates] ref_text = "Welcome to NAVIDOOR AI Vision Assistant."
26 [Copy candidates] target_text = "NAVIDOOR AI Vision Assist Ready. All regional Indian languages supported."
32 [Tuning] f_wave.setframerate(24000)
45 [Tuning] print("INFERENCE TIME: " + str(round(elapsed, 2)) + " ms")
~~~~

### backend/scripts/test_multilingual_whisper.js

~~~~text
5 [Assets and models] const binPath = path.join(__dirname, '../bin/main.exe');
6 [Assets and models] const modelPath = path.join(__dirname, '../models/whisper/ggml-base.bin');
9 [Locales, Copy candidates] { code: 'en', name: 'English', text: 'Where is the nearest doorway?' },
10 [Locales, Copy candidates] { code: 'hi', name: 'Hindi', text: 'नेविडोर एआई, आगे का रास्ता कैसा है?' },
11 [Locales, Copy candidates] { code: 'mr', name: 'Marathi', text: 'नमस्कार, पुढील मार्ग मोकळा आहे का?' },
12 [Locales, Copy candidates] { code: 'gu', name: 'Gujarati', text: 'આગળનો રસ્તો સાફ છે કે નહીં?' },
13 [Locales, Copy candidates] { code: 'pa', name: 'Punjabi', text: 'ਕੀ ਅੱਗੇ ਕੋਈ ਰੁਕਾਵਟ ਹੈ?' },
14 [Locales, Copy candidates] { code: 'bn', name: 'Bengali', text: 'ন্যাভিডোর, সামনের পথ কি পরিষ্কার?' },
15 [Locales, Copy candidates] { code: 'ta', name: 'Tamil', text: 'முன்னால் பாதை தெளிவாக உள்ளதா?' },
16 [Locales] { code: 'te', name: 'Telugu', text: 'ముందు దారి స్పష్టంగా ఉందా?' },
17 [Locales, Copy candidates] { code: 'kn', name: 'Kannada', text: 'ಮುಂದಿನ ಹಾದಿ ಸ್ಪಷ್ಟವಾಗಿದೆಯೇ?' },
18 [Locales, Copy candidates] { code: 'ml', name: 'Malayalam', text: 'മുന്നിലെ പാത വ്യക്തമാണോ?' }
23 [Tuning] const numChannels = buffer.readUInt16LE(22) || 1;
24 [Tuning] const sampleRate = buffer.readUInt32LE(24) || 44100;
25 [Tuning] const bitsPerSample = buffer.readUInt16LE(34) || 16;
26 [Tuning] const dataOffset = buffer.indexOf('data') + 8;
27 [Tuning] const pcmData = buffer.subarray(dataOffset > 7 ? dataOffset : 44);
29 [Tuning, Fixtures and seeds] const targetSampleRate = 16000;
34 [Tuning] const outPcm = Buffer.alloc(outputSamples * 2);
35 [Fixtures and seeds] for (let i = 0; i < outputSamples; i++) {
37 [Fixtures and seeds] let sample = 0;
38 [Fixtures and seeds] if (bitsPerSample === 16 && (inputIdx * numChannels * 2 + 1) < pcmData.length) {
44 [Tuning] const header = Buffer.alloc(44);
68 [Assets and models] const rawWav = path.join(__dirname, `../temp/synth_${lang.code}.wav`);
69 [Assets and models] const wav16k = path.join(__dirname, `../temp/synth_${lang.code}_16k.wav`);
~~~~

### backend/services/aiAssistantService.js

~~~~text
4 [Copy candidates] mr: 'मला नीट समजलं नाही. कृपया पुन्हा सांगा.',
5 [Copy candidates] hi: 'मुझे ठीक से समझ नहीं आया। कृपया फिर से कहें।',
6 [Copy candidates] en: "I didn't quite catch that. Please repeat.",
7 [Copy candidates] gu: 'મને બરાબર સમજાયું નથી. કૃપા કરીને ફરી બોલો.',
8 [Copy candidates] pa: 'ਮੈਨੂੰ ਠੀਕ ਤਰ੍ਹਾਂ ਸਮਝ ਨਹੀਂ ਆਇਆ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਬੋਲੋ।',
9 [Copy candidates] bn: 'আমি ঠিক বুঝতে পারিনি। দয়া করে আবার বলুন।',
10 [Copy candidates] ta: 'எனக்கு தெளிவாக புரியவில்லை. தயவுசெய்து மீண்டும் சொல்லவும்.',
18 [Network, Tuning] this.baseUrl = process.env.OLLAMA_URL || process.env.LLM_BASE_URL || 'http://localhost:11434';
19 [Assets and models] this.modelName = process.env.OLLAMA_MODEL || process.env.LLM_MODEL || 'qwen3.5:4b';
39 [Assets and models] console.log(`[AIAssistantService] Auto-selected local Ollama model: "${this.modelName}"`);
64 [Locales] matchVoiceCheckIntent(query, language = 'en') {
69 [Copy candidates] q.includes('ऐकू येत') || q.includes('आएकू येट') || q.includes('ऐकू येतोय') || q.includes('आवाज येतोय');
71 [Locales] if (isMarathiVoiceCheck || (language === 'mr' && (q.includes('आवाज') || q.includes('अवाज')) && (q.includes('येत') || q.includes('येतोय')))) {
73 [Copy candidates] normalizedInterpretation: 'माझा आवाज ऐकू येत आहे का?',
74 [Tuning] confidence: 0.98,
75 [Copy candidates] answer: 'हो, तुमचा आवाज ऐकू येत आहे.'
80 [Copy candidates] q.includes('मेरी आवाज') || q.includes('मेरी आवाज़') || q.includes('आवाज आ रही') || q.includes('सुनाई दे रही');
82 [Locales] if (isHindiVoiceCheck || (language === 'hi' && q.includes('आवाज') && q.includes('सुनाई'))) {
84 [Copy candidates] normalizedInterpretation: 'क्या मेरी आवाज़ सुनाई दे रही है?',
85 [Tuning] confidence: 0.98,
86 [Copy candidates] answer: 'हाँ, आपकी आवाज़ सुनाई दे रही है।'
91 [Copy candidates] q.includes('can you hear me') || q.includes('can you hear my voice') || q.includes('hear my voice') || q.includes('hear me');
95 [Copy candidates] normalizedInterpretation: 'Can you hear my voice?',
96 [Tuning] confidence: 0.98,
97 [Copy candidates] answer: 'Yes, I can hear your voice clearly.'
104 [Locales] async processQuery(query, language = 'en', context = {}, sessionId = 'default') {
115 [Tuning] console.log(`[VOICE] Intent confidence: 0.0`);
148 [Locales] if (language !== 'en' && /[a-zA-Z]/.test(finalAnswer)) {
155 [Tuning] console.log(`[VOICE] Intent confidence: 0.95`);
172 [Tuning] const snapshotFresh = snapshotAgeMs >= 0 && snapshotAgeMs <= 3000;
181 [Tuning, Copy candidates] const distance = object.distance || (Number.isFinite(meters) ? (meters <= 2 ? 'near' : meters <= 5 ? 'mid-range' : 'far') : 'distance unknown');
190 [Tuning, Copy candidates] ? `Camera (as of ${Math.max(0, Math.round(snapshotAgeMs / 1000))}s ago): ${cameraObjects.length ? cameraObjects.map((object) => `${object.label} - ${object.position} - ${object.distance}`).join('; ') : 'nothing is detected right now'}. Visibility: ${lowVisibility ? 'low' : 'normal'}.${lowVisibility && snapshot.visibilityIssue ? ` Issue: ${snapshot.visibilityIssue}.` : ''}`
191 [Copy candidates] : 'Camera: no fresh detections are available. Nothing is detected right now. Visibility: unknown.';
195 [Copy candidates] const systemPrompt = `You are a voice assistant for a navigation app for visually impaired users. Reply in 1-2 short sentences, plain text, no markdown, no emojis, no lists.\nFor questions about surroundings, what is ahead or in front, what is around the user, or whether the path is clear, use ONLY the current camera data below. Never invent objects. Mention the nearest center-path obstacles first. If there are no fresh detections, say that nothing is detected right now. Mention low visibility when the camera data says visibility is low. Answer other questions normally.\n${cameraContextBlock}`;
212 [Tuning] let confidence = 0.90;
219 [Tuning] timeout = setTimeout(() => controller.abort(), 30000);
238 [Copy candidates] throw new Error(`Ollama HTTP ${response.status}`);
245 [Copy candidates] rawAnswer = 'Sorry, I could not answer that.';
247 [Tuning] confidence = 0.30;
259 [Copy candidates] rawAnswer = 'Sorry, I could not answer that.';
261 [Tuning] confidence = 0.0;
293 [Locales] extractNaturalIntent(query, language = 'en') {
297 [Locales] if (q === 'namaskar' || q === 'namaste' || q === 'hello' || q === 'hi' || q === 'नमस्कार' || q === 'नमस्ते' || q.includes('namaskar') || q.includes('namaste')) {
299 [Copy candidates] mr: 'नमस्कार! मी नवीडोअर एआय असिस्टंट आहे. मी तुम्हाला कशी मदत करू शकतो?',
300 [Copy candidates] hi: 'नमस्ते! मैं नवीडोर एआई असिस्टेंट हूँ। मैं आपकी क्या मदद कर सकता हूँ?',
301 [Copy candidates] en: 'Hello! I am Navidoor AI Assistant. How can I help you today?'
309 [Locales] if (language === 'en' && /^(?:(?:hey|hi|hello)\s+)?how are you(?: doing)?(?: today)?$/.test(q)) {
312 [Copy candidates] suggestedAnswer: "I'm doing well and ready to help. What can I do for you?"
316 [Copy candidates] if (q.includes('what is navidoor') || q.includes('who are you') || q.includes('नवीडोअर काय आहे') || q.includes('नेविडोर क्या है')) {
318 [Copy candidates] mr: 'नवीडोअर हे दृष्टिहीन वापरकर्त्यांसाठी एक प्रगत एआय व्हॉइस असिस्टंट ॲप आहे.',
319 [Copy candidates] hi: 'नेविडोर दृष्टिबाधित उपयोगकर्ताओं के लिए एक उन्नत एआई वॉयस असिस्टेंट ऐप है।',
320 [Copy candidates] en: 'Navidoor is an advanced AI voice assistant app for visually impaired users.'
330 [Copy candidates] q.includes('flip camera') || q.includes('flip the camera') || q.includes('switch camera') || q.includes('switch the camera') ||
331 [Copy candidates] q.includes('change camera') || q.includes('reverse camera') || q.includes('turn camera') ||
336 [Locales, Copy candidates] return { action: 'toggleCameraFacing', suggestedAnswer: language === 'mr' ? 'कॅमेरा बदलत आहे.' : (language === 'hi' ? 'कैमरा बदला जा रहा है।' : 'Switching camera.') };
339 [Copy candidates] const isFrontCamera = q.includes('front camera') || q.includes('selfie camera') || q.includes('समोरचा कॅमेरा') || q.includes('सामने का कैमरा');
341 [Locales, Copy candidates] return { action: 'setCameraFacing', cameraFacing: 'front', suggestedAnswer: language === 'mr' ? 'समोरचा कॅमेरा सक्रिय केला.' : (language === 'hi' ? 'सामने का कैमरा सक्रिय किया गया।' : 'Front camera active.') };
344 [Copy candidates] const isBackCamera = q.includes('back camera') || q.includes('rear camera') || q.includes('मागील कॅमेरा') || q.includes('पीछे का कैमरा');
346 [Locales, Copy candidates] return { action: 'setCameraFacing', cameraFacing: 'back', suggestedAnswer: language === 'mr' ? 'मागील कॅमेरा सक्रिय केला.' : (language === 'hi' ? 'पीछे का कैमरा सक्रिय किया गया।' : 'Rear camera active.') };
351 [Copy candidates] q.includes('turn on torch') || q.includes('turn on the torch') || q.includes('turn on flashlight') || q.includes('turn on the flashlight') ||
352 [Copy candidates] q.includes('torch on') || q.includes('flashlight on') || q.includes('flash on') ||
353 [Copy candidates] q.includes('टॉर्च चालू') || q.includes('फ्लॅश चालू') || q.includes('टॉर्च ऑन') || q.includes('फ्लैश ऑन') || q.includes('टॉर्च जलाओ') || q.includes('फ्लैशलाइट जलाओ');
355 [Locales, Copy candidates] return { action: 'setTorch', boolValue: true, suggestedAnswer: language === 'mr' ? 'फ्लॅशलाइट चालू केली.' : (language === 'hi' ? 'फ्लैशलाइट चालू की गई।' : 'Flashlight on.') };
359 [Copy candidates] q.includes('turn off torch') || q.includes('turn off the torch') || q.includes('turn off flashlight') || q.includes('turn off the flashlight') ||
360 [Copy candidates] q.includes('torch off') || q.includes('flashlight off') || q.includes('flash off') ||
361 [Copy candidates] q.includes('टॉर्च बंद') || q.includes('फ्लॅश बंद') || q.includes('टॉर्च ऑफ') || q.includes('फ्लैश ऑफ') || q.includes('टॉर्च बुझाओ') || q.includes('फ्लैशलाइट बंद करो');
363 [Locales, Copy candidates] return { action: 'setTorch', boolValue: false, suggestedAnswer: language === 'mr' ? 'फ्लॅशलाइट बंद केली.' : (language === 'hi' ? 'फ्लैशलाइट बंद की गई।' : 'Flashlight off.') };
366 [Copy candidates] const isTorchToggle = q.includes('toggle torch') || q.includes('toggle flashlight') || q.includes('torch') || q.includes('flashlight') || q.includes('टॉर्च') || q.includes('फ्लॅशलाइट');
368 [Locales, Copy candidates] return { action: 'toggleTorch', suggestedAnswer: language === 'mr' ? 'टॉर्च टॉगल केली.' : (language === 'hi' ? 'टॉर्च टॉगल की गई।' : 'Toggling flashlight.') };
373 [Copy candidates] q.includes('scan') || q.includes('what is ahead') || q.includes('what is in front') || q.includes('whats in front') ||
374 [Copy candidates] q.includes('describe surroundings') || q.includes('look around') || q.includes('detect objects') ||
375 [Copy candidates] q.includes('स्कॅन करा') || q.includes('स्कॅन') || q.includes('समोर काय आहे') || q.includes('आजूबाजूला काय आहे') ||
376 [Copy candidates] q.includes('स्कैन करो') || q.includes('स्कैन') || q.includes('सामने क्या है') || q.includes('आसपास क्या है');
378 [Locales, Copy candidates] return { action: 'runLiveYoloScan', suggestedAnswer: language === 'mr' ? 'दृष्टी स्कॅनिंग सुरू करत आहे.' : (language === 'hi' ? 'दृष्टि स्कैनिंग शुरू की जा रही है।' : 'Scanning surroundings with AI vision.') };
383 [Copy candidates] q.includes('take a photo') || q.includes('take photo') || q.includes('take picture') || q.includes('capture photo') || q.includes('snap photo') ||
384 [Copy candidates] q.includes('फोटो काढा') || q.includes('चित्र काढा') || q.includes('फोटो घ्या') ||
385 [Copy candidates] q.includes('फोटो खींचो') || q.includes('तस्वीर लो') || q.includes('फोटो लो');
387 [Locales, Copy candidates] return { action: 'capturePhoto', suggestedAnswer: language === 'mr' ? 'फोटो काढत आहे.' : (language === 'hi' ? 'फोटो खींचा जा रहा है।' : 'Capturing photo and analyzing.') };
392 [Copy candidates] q.includes('repeat') || q.includes('say again') || q.includes('what did you say') || q.includes('pardon') ||
393 [Copy candidates] q.includes('पुन्हा सांगा') || q.includes('काय म्हणालात') || q.includes('पुन्हा बोल') ||
394 [Copy candidates] q.includes('फिर से बोलो') || q.includes('फिर से कहो') || q.includes('क्या कहा');
401 [Copy candidates] q.includes('emergency') || q.includes('sos') || q.includes('help me') || q.includes('call help') ||
402 [Copy candidates] q.includes('आणीबाणी') || q.includes('मदत करा') || q.includes('वाचवा') ||
403 [Copy candidates] q.includes('आपातकाल') || q.includes('मदद करो') || q.includes('बचाओ');
405 [Locales, Copy candidates] return { action: 'triggerSosAlert', suggestedAnswer: language === 'mr' ? 'आणीबाणी अलर्ट सक्रिय केला.' : (language === 'hi' ? 'आपातकालीन अलर्ट सक्रिय किया गया।' : 'Emergency alert activated.') };
409 [Copy candidates] if (q.startsWith('close') || q === 'back' || q.includes('go back') || q.includes('बंद करा') || q.includes('बंद करो')) {
410 [Locales, Copy candidates] return { action: 'closeModal', suggestedAnswer: language === 'mr' ? 'स्क्रीन बंद करत आहे.' : (language === 'hi' ? 'स्क्रीन बंद की जा रही है।' : 'Closing screen.') };
415 [Locales, Copy candidates] return { action: 'openProfileModal', suggestedAnswer: language === 'mr' ? 'प्रोफाईल उघडत आहे.' : (language === 'hi' ? 'प्रोफाइल खोली जा रही है।' : 'Opening User Profile.') };
420 [Locales, Copy candidates] return { action: 'openFamilyCompanion', suggestedAnswer: language === 'mr' ? 'कौटुंबिक काळजीवाहू उघडत आहे.' : (language === 'hi' ? 'फैमिली कंपैनियन खोला जा रहा है।' : 'Opening Family Companion.') };
424 [Copy candidates] if (q.includes('next mode') || q.includes('pudhil mode') || q.includes('पुढील मोड') || q.includes('अगला मोड')) {
425 [Locales, Copy candidates] return { action: 'cycleNextMode', suggestedAnswer: language === 'mr' ? 'पुढील मोडवर स्विच करत आहे.' : (language === 'hi' ? 'अगले मोड पर जा रहे हैं।' : 'Switching to next mode.') };
427 [Copy candidates] if (q.includes('previous mode') || q.includes('prev mode') || q.includes('magil mode') || q.includes('मागील मोड') || q.includes('पिछला मोड')) {
428 [Locales, Copy candidates] return { action: 'cyclePrevMode', suggestedAnswer: language === 'mr' ? 'मागील मोडवर स्विच करत आहे.' : (language === 'hi' ? 'पिछले मोड पर जा रहे हैं।' : 'Switching to previous mode.') };
432 [Copy candidates] if (q.includes('assist mode') || q.includes('assistance mode') || q.includes('मदत मोड') || q.includes('सहायता मोड')) {
433 [Copy candidates] return { action: 'switchMode', targetMode: 'assist', suggestedAnswer: 'Assist mode active.' };
435 [Copy candidates] if (q.includes('navigate mode') || q.includes('navigation mode') || q.includes('नेव्हिगेशन मोड') || q.includes('दिशा मोड')) {
436 [Copy candidates] return { action: 'switchMode', targetMode: 'navigate', suggestedAnswer: 'Navigation mode active.' };
438 [Copy candidates] if (q.includes('read mode') || q.includes('reading mode') || q.includes('वाचन मोड') || q.includes('पढ़ने का मोड')) {
439 [Copy candidates] return { action: 'switchMode', targetMode: 'read', suggestedAnswer: 'Read mode active.' };
441 [Copy candidates] if (q.includes('medicine mode') || q.includes('medical mode') || q.includes('औषध मोड') || q.includes('दवा मोड')) {
442 [Copy candidates] return { action: 'switchMode', targetMode: 'medicine', suggestedAnswer: 'Medicine mode active.' };
444 [Copy candidates] if (q.includes('transport mode') || q.includes('transit mode') || q.includes('वाहतूक मोड') || q.includes('परिवहन मोड')) {
445 [Copy candidates] return { action: 'switchMode', targetMode: 'transport', suggestedAnswer: 'Transport mode active.' };
448 [Copy candidates] if (q.includes('logout') || q.includes('log out')) {
449 [Copy candidates] return { action: 'logoutUser', suggestedAnswer: 'Logged out.' };
~~~~

### backend/services/aiAssistantService.test.js

~~~~text
5 [Copy candidates] test('answers common English how-are-you greetings without an Ollama request', async () => {
8 [Copy candidates] throw new Error('Greeting should not require an Ollama request');
13 [Copy candidates] 'hey how are you',
14 [Copy candidates] 'Hey, how are you?',
15 [Copy candidates] 'how are you',
16 [Copy candidates] 'hello how are you doing today',
18 [Locales] const result = await aiAssistantService.processQuery(query, 'en');
19 [Copy candidates] assert.equal(result.answer, "I'm doing well and ready to help. What can I do for you?");
~~~~

### backend/services/databaseService.js

~~~~text
20 [Credentials or identity] const DEFAULT_USER_PHONE = '[REDACTED phone]';
52 [Copy candidates] navidoorName: navUser.name || 'NAVIDOOR User',
58 [Copy candidates] companionRelationship: conn.relationship || 'Family Companion',
59 [Copy candidates] relationship: conn.relationship || 'Family Companion',
86 [Copy candidates] name: name || 'NAVIDOOR User',
89 [Locales] languageCode: languageCode || 'en',
92 [Tuning] speechRate: speechRate || 1.0,
133 [Copy candidates] name: name || (role === 'FAMILY_MEMBER' ? 'Caregiver' : 'NAVIDOOR User'),
136 [Locales] languageCode: languageCode || 'en',
139 [Tuning] speechRate: typeof speechRate === 'number' ? speechRate : 1.0,
144 [Copy candidates] return { id: `mem_${cleanPhone}`, phone: cleanPhone, uid, name: name || 'NAVIDOOR User', role };
205 [Credentials or identity] const cleanPhone = normalizePhone(phone) || '[REDACTED phone]';
206 [Credentials or identity] [REDACTED credential or identity context]
212 [Copy candidates] name: name || 'Priya Sharma',
215 [Copy candidates] relationship: relationship || 'Family Companion',
236 [Copy candidates] name: name || 'Priya Sharma',
249 [Copy candidates] relationship: relationship || 'Family Companion',
253 [Copy candidates] return { id: `fam_${Date.now()}`, name: name || 'Priya Sharma', phone: cleanPhone, email, relationship: relationship || 'Family Companion' };
258 [Credentials or identity] const cleanPhone = normalizePhone(phone) || '[REDACTED phone]';
262 [Copy candidates] return { success: true, user: { id: `fam_${Date.now()}`, name: 'Priya Sharma', phone: cleanPhone, relationship: 'Caregiver' } };
277 [Credentials or identity] [REDACTED credential or identity context]
279 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
296 [Copy candidates] return { success: true, user: { id: `fam_${Date.now()}`, name: 'Priya Sharma', phone: cleanPhone, relationship: 'Caregiver' } };
308 [Copy candidates] navidoorName: navidoorName || 'NAVIDOOR User',
321 [Copy candidates] update: { status: 'active', expiresAt: expDate, navidoorName: navidoorName || 'NAVIDOOR User', navidoorPhone: cleanPhone },
325 [Copy candidates] navidoorName: navidoorName || 'NAVIDOOR User',
332 [Credentials or identity] [REDACTED credential or identity context]
339 [Credentials or identity] [REDACTED credential or identity context]
343 [Credentials or identity] [REDACTED credential or identity context]
345 [Credentials or identity] [REDACTED credential or identity context]
355 [Credentials or identity] [REDACTED credential or identity context]
359 [Credentials or identity] [REDACTED credential or identity context]
360 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
364 [Credentials or identity] [REDACTED credential or identity context]
365 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
369 [Credentials or identity] [REDACTED credential or identity context]
371 [Credentials or identity, Tuning, Copy candidates] [REDACTED credential or identity context]
373 [Credentials or identity] [REDACTED credential or identity context]
374 [Copy candidates] return { success: false, statusCode: 400, error: 'Cannot pair with your own device.' };
376 [Credentials or identity] [REDACTED credential or identity context]
385 [Credentials or identity] [REDACTED credential or identity context]
386 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
387 [Credentials or identity] [REDACTED credential or identity context]
405 [Copy candidates] companionRelationship: companionRelationship || 'Family Companion',
429 [Copy candidates] relationship: companionRelationship || 'Family Companion',
435 [Copy candidates] relationship: companionRelationship || 'Family Companion',
445 [Credentials or identity] [REDACTED credential or identity context]
550 [Credentials or identity] const cleanFamily = normalizePhone(familyPhone) || '[REDACTED phone]';
583 [Copy candidates] userName: 'Aarav Sharma',
585 [Geography, Tuning, Copy candidates] location: { latitude: 28.6315, longitude: 77.2167, address: 'Connaught Place, Inner Circle, New Delhi' },
586 [Copy candidates] activity: { status: 'Walking safely with AI voice assist', battery: '85%' },
618 [Copy candidates] ? { latitude: latestLoc.latitude, longitude: latestLoc.longitude, address: latestLoc.address || 'Live GPS Location' }
621 [Copy candidates] status: recentScans[0] ? `Scanned ${recentScans[0].category}: ${recentScans[0].spokenSummary}` : 'Walking safely with AI voice assist',
772 [Copy candidates] if (!id) throw new MedicationValidationError('Medication id is required.');
820 [Copy candidates] throw new MedicationValidationError('Status must be TAKEN, SKIPPED, MISSED, or SNOOZED.');
960 [Locales] async logOcrScan({ phone, uid, category, rawText, structuredData, spokenSummary, language = 'en' }) {
996 [Tuning] async getOcrHistory({ phone, limit = 25 }) {
998 [Tuning] if (!db) return memoryStore.ocrScans.slice(0, limit);
~~~~

### backend/services/indicf5Service.js

~~~~text
8 [Network] this.serverUrl = process.env.INDICF5_SERVER_URL || 'http://127.0.0.1:5002';
9 [Assets and models] this.refAudioPath = process.env.INDICF5_REF_AUDIO || path.join(__dirname, '../assets/indicf5_ref/ref_en.wav');
10 [Assets and models] this.refTextPath = process.env.INDICF5_REF_TEXT || path.join(__dirname, '../assets/indicf5_ref/ref_en.txt');
17 [Tuning] console.log('[IndicF5Service]: Spawning Python IndicF5 TTS microservice on port 5002...');
19 [Assets and models] const venvPyWin = path.join(__dirname, '../indicf5_env/Scripts/python.exe');
26 [Copy candidates] pyProc.on('error', (err) => console.warn('[IndicF5Service] Python spawn note:', err.message));
34 [Tuning] const res = await this.fetchWithTimeout(`${this.serverUrl}/health`, { method: 'GET' }, 3000);
49 [Locales] async synthesizeSpeech(text, language = 'en') {
55 [Locales] language: typeof language === 'string' ? language.toLowerCase() : 'en',
60 [Tuning] const response = await this.postJSON(`${this.serverUrl}/synthesize`, payload, 15000);
62 [Tuning] console.log(`[IndicF5Service]: Received synthesized audio buffer (${response.audioBuffer.length} bytes)`);
75 [Tuning] postJSON(urlStr, jsonBody, timeoutMs = 15000) {
90 [Copy candidates] return reject(new Error(`Server returned HTTP ${res.statusCode}`));
103 [Tuning, Copy candidates] reject(new Error('IndicF5 request timeout'));
110 [Tuning] fetchWithTimeout(urlStr, options = {}, timeoutMs = 3000) {
~~~~

### backend/services/landmarkService.js

~~~~text
1 [Network] const DEFAULT_OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
2 [Network, Copy candidates] const USER_AGENT = 'NAVIDOOR/1.0 (https://github.com/rahulYUV/NAVIDOOR; landmark guidance)';
3 [Tuning] const DEFAULT_TIMEOUT_MS = 5000;
4 [Tuning] const CACHE_TTL_MS = 5 * 60 * 1000;
12 [Tuning] Math.sin(dLat / 2) ** 2 +
13 [Tuning] Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
35 [Copy candidates] if (tags.entrance === 'main') return 'Main Entrance';
37 [Copy candidates] if (category === 'parking') return 'Parking Area';
38 [Copy candidates] if (category === 'crossing') return 'Pedestrian Crossing';
39 [Copy candidates] if (category === 'bus_stop') return 'Bus Stop';
43 [Locales] function appendLandmarkToInstruction(instruction, landmarkName, category, language = 'en') {
50 [Locales] if (language === 'hi') {
53 [Copy candidates] : `${landmarkName} के पास से`;
79 [Locales] async function enrichRouteWithLandmarks(route, language = 'en') {
88 [Fixtures and seeds] const samplePoints = [];
97 [Fixtures and seeds] if (samplePoints.length === 0) {
98 [Tuning] samplePoints.push({ maneuverIndex: 0, lat: route.shape[0].lat, lon: route.shape[0].lon });
102 [Tuning, Fixtures and seeds] const cacheKey = sampled.map((s) => `${s.lat.toFixed(4)},${s.lon.toFixed(4)}`).join('|');
111 [Tuning] `nwr(around:45,${p.lat.toFixed(6)},${p.lon.toFixed(6)})["name"];` +
112 [Tuning] `node(around:35,${p.lat.toFixed(6)},${p.lon.toFixed(6)})["entrance"="main"];` +
113 [Tuning] `node(around:35,${p.lat.toFixed(6)},${p.lon.toFixed(6)})["barrier"="gate"];`,
116 [Tuning, Copy candidates] const ql = `[out:json][timeout:4];(${aroundClauses});out center 25;`;
~~~~

### backend/services/landmarkService.test.js

~~~~text
5 [Copy candidates] test('enriches route maneuvers with nearby OpenStreetMap landmarks', async () => {
7 [Network] overpassUrl: 'https://overpass.example/api/interpreter',
15 [Geography, Tuning] lat: 18.52105,
16 [Geography, Tuning] lon: 73.85105,
17 [Copy candidates] tags: { name: 'Central Library', amenity: 'library' },
22 [Geography, Tuning] lat: 18.52,
23 [Geography, Tuning] lon: 73.85,
32 [Tuning] distanceMeters: 300,
35 [Geography, Tuning] { lat: 18.52, lon: 73.85 },
36 [Geography, Tuning] { lat: 18.521, lon: 73.851 },
37 [Geography, Tuning] { lat: 18.522, lon: 73.852 },
40 [Copy candidates] { instruction: 'Walk north.', beginShapeIndex: 0, endShapeIndex: 1, bearingAfter: 0, type: 1 },
41 [Copy candidates] { instruction: 'Turn right onto Main Street.', beginShapeIndex: 1, endShapeIndex: 2, bearingAfter: 90, type: 10 },
42 [Copy candidates] { instruction: 'Arrive at your destination.', beginShapeIndex: 2, endShapeIndex: 2, bearingAfter: null, type: 4 },
46 [Locales] const enriched = await service.enrichRouteWithLandmarks(route, 'en');
50 [Copy candidates] assert.equal(enriched.maneuvers[2].instruction, 'Arrive at your destination.');
53 [Copy candidates] test('falls back gracefully without failing the route when Overpass is unreachable', async () => {
56 [Copy candidates] throw new Error('network error');
61 [Tuning] distanceMeters: 200,
63 [Geography, Tuning] shape: [{ lat: 18.52, lon: 73.85 }, { lat: 18.521, lon: 73.851 }],
64 [Copy candidates] maneuvers: [{ instruction: 'Walk north.', beginShapeIndex: 0, endShapeIndex: 1, bearingAfter: 0, type: 1 }],
67 [Locales] const enriched = await service.enrichRouteWithLandmarks(route, 'en');
69 [Copy candidates] assert.equal(enriched.maneuvers[0].instruction, 'Walk north.');
~~~~

### backend/services/medicationScheduleService.js

~~~~text
87 [Copy candidates] throw new MedicationValidationError('Medicine name is required.');
90 [Copy candidates] throw new MedicationValidationError('Medicine name cannot be empty.');
93 [Copy candidates] throw new MedicationValidationError('Medicine name must be 120 characters or fewer.');
100 [Copy candidates] throw new MedicationValidationError('Unsupported dosing frequency.');
108 [Copy candidates] throw new MedicationValidationError(`Invalid reminder time "${rawTime}". Use HH:mm format.`);
121 [Copy candidates] throw new MedicationValidationError('Please select at least one reminder time for scheduled medicine.');
129 [Copy candidates] throw new MedicationValidationError('Start date must use YYYY-MM-DD format.');
135 [Tuning, Copy candidates] throw new MedicationValidationError('Duration days must be a whole number between 1 and 3650.');
140 [Copy candidates] throw new MedicationValidationError('End date must use YYYY-MM-DD format.');
146 [Copy candidates] throw new MedicationValidationError('End date cannot be earlier than start date.');
150 [Tuning] const diffMs = new Date(ey, em - 1, ed).getTime() - new Date(sy, sm - 1, sd).getTime();
151 [Tuning] durationDays = Math.max(1, Math.round(diffMs / 86400000) + 1);
162 [Copy candidates] throw new MedicationValidationError('Remaining pills must be a valid number.');
167 [Copy candidates] dosage: typeof input.dosage === 'string' && input.dosage.trim() ? input.dosage.trim() : '1 Tablet',
176 [Copy candidates] : 'Take as prescribed',
181 [Copy candidates] nextScheduledTime: reminderTimes[0] || (typeof input.nextScheduledTime === 'string' ? input.nextScheduledTime : 'As needed'),
184 [Copy candidates] : 'General Health',
244 [Copy candidates] dosage: med.dosage || '1 Tablet',
245 [Copy candidates] instructions: med.instructions || 'Take as prescribed',
~~~~

### backend/services/medicationScheduleService.test.js

~~~~text
13 [Copy candidates] test('validates medicine payloads, computes endDate from durationDays, and rejects invalid dates', () => {
15 [Copy candidates] name: 'Paracetamol 500 mg',
16 [Copy candidates] dosage: '1 tablet',
22 [Copy candidates] instructions: 'After food',
23 [Copy candidates] notes: 'With warm water',
25 [Copy candidates] assert.equal(valid.name, 'Paracetamol 500 mg');
30 [Copy candidates] assert.throws(() => validateMedicationPayload({ dosage: '1 tablet' }), MedicationValidationError);
37 [Copy candidates] assert.equal(normalizeTimeString('8:05 PM'), '20:05');
40 [Copy candidates] test('builds daily schedule with pending, missed, snoozed, and taken states and avoids duplicates', async () => {
41 [Credentials or identity] const phone = '[REDACTED phone]';
44 [Copy candidates] name: 'Metformin 500 mg',
45 [Copy candidates] dosage: '1 tablet',
50 [Copy candidates] instructions: 'After meals',
85 [Copy candidates] const updated = await databaseService.updateMedication(med.id, { dosage: '2 tablets' });
86 [Copy candidates] assert.equal(updated.dosage, '2 tablets');
~~~~

### backend/services/nearbyFacilitiesService.js

~~~~text
1 [Fixtures and seeds] const { findNearestPuneFacilities, isInPuneRegion } = require('./puneFacilitiesCatalog');
3 [Network] const DEFAULT_OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
4 [Network] const DEFAULT_PHOTON_URL = 'https://photon.komoot.io';
5 [Network, Copy candidates] const USER_AGENT = 'NAVIDOOR/1.0 (https://github.com/rahulYUV/NAVIDOOR; nearby facilities)';
6 [Tuning] const DEFAULT_TIMEOUT_MS = 8000;
7 [Tuning] const DEFAULT_RADIUS_METERS = 1500;
8 [Tuning] const MAX_RADIUS_METERS = 10000;
10 [Tuning] const CACHE_TTL_MS = 60000;
20 [Copy candidates] label: 'Medical Facility',
21 [Copy candidates] photonQuery: 'pharmacy clinic',
26 [Copy candidates] photonQuery: 'public toilet',
30 [Copy candidates] label: 'Parking Area',
46 [Copy candidates] photonQuery: 'atm bank',
50 [Copy candidates] label: 'Bus Stop',
51 [Copy candidates] photonQuery: 'bus stop',
55 [Copy candidates] label: 'Railway Station',
56 [Copy candidates] photonQuery: 'railway station',
60 [Copy candidates] label: 'Public Building',
61 [Copy candidates] photonQuery: 'library post office town hall',
77 [Copy candidates] throw new NearbyFacilitiesError(400, 'INVALID_LOCATION', `A valid ${name} coordinate is required.`);
81 [Copy candidates] throw new NearbyFacilitiesError(400, 'INVALID_LOCATION', `The ${name} coordinate is out of range.`);
87 [Tuning] const lat = parseCoordinate(input?.lat, 'latitude', -90, 90);
88 [Tuning] const lon = parseCoordinate(input?.lon, 'longitude', -180, 180);
91 [Copy candidates] throw new NearbyFacilitiesError(400, 'INVALID_CATEGORY', 'Unsupported nearby facility category.');
94 [Tuning] if (!Number.isFinite(radiusRaw) || radiusRaw < 200 || radiusRaw > MAX_RADIUS_METERS) {
95 [Tuning, Copy candidates] throw new NearbyFacilitiesError(400, 'INVALID_RADIUS', 'Radius must be between 200 and 10000 meters.');
105 [Tuning] Math.sin(dLat / 2) ** 2 +
106 [Tuning] Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
137 [Tuning] const key = `${item.category}|${String(item.name || '').toLowerCase()}|${Number(item.lat).toFixed(3)},${Number(item.lon).toFixed(3)}`;
143 [Tuning] return out.slice(0, limit);
166 [Tuning] .map((cat) => FACILITY_FILTERS[cat].ql(radiusMeters, lat.toFixed(6), lon.toFixed(6)))
168 [Tuning, Copy candidates] const ql = `[out:json][timeout:7];(${bodyClauses});out center 60;`;
184 [Copy candidates] throw new NearbyFacilitiesError(502, 'FACILITIES_PROVIDER_ERROR', 'Nearby facilities service returned an error.');
206 [Tuning] const dedupeKey = `${cat}|${name.toLowerCase()}|${elLat.toFixed(4)},${elLon.toFixed(4)}`;
237 [Tuning] const url = `${photonUrl}/api?q=${encodeURIComponent(filter.photonQuery)}&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}&limit=15`;
252 [Tuning] const fLon = Number(coords[0]);
253 [Tuning] const fLat = Number(coords[1]);
274 [Tuning] return items.slice(0, MAX_FACILITIES);
286 [Copy candidates] throw new NearbyFacilitiesError(503, 'FACILITIES_UNAVAILABLE', 'Nearby facilities search is unavailable.');
288 [Tuning] const cacheKey = `${req.category}|${req.lat.toFixed(3)}|${req.lon.toFixed(3)}|${req.radiusMeters}`;
297 [Tuning] ? findNearestPuneFacilities({ lat: req.lat, lon: req.lon }, req.category, Math.max(req.radiusMeters, 5000), MAX_FACILITIES)
306 [Tuning, Copy candidates] throw new NearbyFacilitiesError(504, 'FACILITIES_TIMEOUT', 'Nearby facilities search timed out.');
339 [Copy candidates] const message = known ? error.message : 'Nearby facilities search failed. Please try again.';
~~~~

### backend/services/nearbyFacilitiesService.test.js

~~~~text
5 [Copy candidates] test('discovers nearby facilities sorted by distance with walking minutes', async () => {
7 [Network] overpassUrl: 'https://overpass.example/api/interpreter',
15 [Geography, Tuning] lat: 18.523,
16 [Geography, Tuning] lon: 73.853,
17 [Copy candidates] tags: { name: 'City Care Hospital', amenity: 'hospital', 'addr:street': 'MG Road' },
22 [Geography, Tuning] lat: 18.5205,
23 [Geography, Tuning] lon: 73.8505,
24 [Copy candidates] tags: { name: 'Metro Clinic', amenity: 'clinic' },
31 [Geography, Tuning] const results = await service.findNearby({ lat: '18.52', lon: '73.85', category: 'hospital', radius: '2000' });
33 [Copy candidates] assert.equal(results[0].name, 'Metro Clinic');
35 [Tuning] assert.ok(results[0].distanceMeters < results[1].distanceMeters);
37 [Copy candidates] assert.equal(results[1].area, 'MG Road');
40 [Copy candidates] test('validates coordinates and categories before querying Overpass', async () => {
49 [Geography, Tuning] await assert.rejects(service.findNearby({ lat: '999', lon: '73.85', category: 'hospital' }), {
53 [Geography, Tuning] await assert.rejects(service.findNearby({ lat: '18.52', lon: '73.85', category: 'unknown_cat' }), {
60 [Copy candidates] test('falls back to Photon when Overpass returns HTTP error', async () => {
62 [Network] overpassUrl: 'https://overpass.example/api/interpreter',
63 [Network] photonUrl: 'https://photon.example',
73 [Copy candidates] properties: { osm_id: 555, osm_type: 'N', name: 'Station ATM', street: 'Station Road' },
80 [Geography, Tuning] const results = await service.findNearby({ lat: 18.52, lon: 73.85, category: 'atm', radius: 1500 });
82 [Copy candidates] assert.equal(results[0].name, 'Station ATM');
89 [Geography, Tuning] { query: { lat: 'invalid', lon: '73.85' } },
96 [Geography, Copy candidates] test('calculates nearest verified Pune hospital, medical, parking, restroom, food, cafe, and ATM from user location', async () => {
97 [Fixtures and seeds] const { findNearestPuneFacilities } = require('./puneFacilitiesCatalog');
98 [Geography, Tuning] const userLoc = { lat: 18.5204, lon: 73.8567 };
102 [Geography, Copy candidates] assert.ok(matches.length >= 1, `expected verified Pune results for ${cat}`);
104 [Tuning] assert.ok(matches[i - 1].distanceMeters <= matches[i].distanceMeters);
111 [Geography, Copy candidates] assert.ok(categoriesReturned.has(requiredCat), `expected 'all' near Central Pune to suggest ${requiredCat}`);
116 [Network] overpassUrl: 'https://overpass.example/api/interpreter',
117 [Network] photonUrl: 'https://photon.example',
121 [Geography, Tuning] lat: 18.531,
122 [Geography, Tuning] lon: 73.876,
124 [Tuning] radius: 3000,
128 [Tuning] assert.ok(nearbyHospitals[0].distanceMeters < 1500);
~~~~

### backend/services/ocrClientService.js

~~~~text
15 [Network] const OCR_SERVICE_URL = process.env.OCR_SERVICE_URL || 'http://127.0.0.1:5004';
25 [Assets and models] const relBin = isWin ? path.join('Scripts', 'python.exe') : path.join('bin', 'python');
69 [Tuning] async ensureServerRunning(waitReadyMs = 20000) {
81 [Tuning] console.log(`[OCRClientService]: Starting Python OCR microservice on port 5004 using ${pythonBin}...`);
121 [Tuning] await new Promise((r) => setTimeout(r, 400));
153 [Tuning] signal: AbortSignal.timeout(3000),
163 [Copy candidates] return { online: false, error: 'OCR service offline' };
180 [Copy candidates] error: busyBody.error || 'OCR engine busy',
188 [Copy candidates] throw new Error(`OCR service HTTP ${response.status}`);
205 [Locales] async readFrame(imageBase64, mode = 'glance', categoryHint = null, language = 'en') {
210 [Copy candidates] 'Unable to scan text right now. Please try again.'
214 [Locales] async glanceScan(imageBase64, categoryHint = null, language = 'en') {
219 [Copy candidates] 'No text detected.'
223 [Locales] async deepScan(imageBase64, categoryHint = null, language = 'en') {
~~~~

### backend/services/ocrSemanticService.js

~~~~text
11 [Network] this.llmUrl = process.env.LLM_BASE_URL || 'http://127.0.0.1:11434';
18 [Tuning] const res = await fetch(`${this.llmUrl}/api/tags`, { signal: AbortSignal.timeout(1500) });
38 [Locales] async processSemanticResult(rawOcrResult, targetLanguage = 'en', options = {}) {
43 [Copy candidates] spokenSummary: rawOcrResult?.spoken_summary || 'No text detected.',
66 [Locales] if (targetLanguage !== 'en' && !this.containsIndicScript(spokenSummary)) {
102 [Tuning] 3. Be concise and accurate. Do not include markdown formatting or extra chit-chat, only valid JSON.`;
104 [Copy candidates] const userPrompt = `OCR Text:\n"""\n${rawText.substring(0, 500)}\n"""`;
121 [Tuning] signal: AbortSignal.timeout(3000), // Max 3s timeout
148 [Copy candidates] if (expiry) spokenSummary += ` Expiry date: ${expiry}.`;
158 [Copy candidates] ? `Bus number ${busNo} heading towards ${dest}.`
159 [Copy candidates] : `Bus board reads: ${firstLine}.`;
168 [Copy candidates] ? `Hospital department: ${dept}, Room ${room}.`
169 [Copy candidates] : `Hospital department: ${dept}.`;
175 [Copy candidates] spokenSummary = `Door label: ${firstLine}.`;
180 [Tuning, Copy candidates] spokenSummary = `Restaurant menu. Top items: ${lines.slice(0, 3).join(', ')}.`;
181 [Tuning] data.items = lines.slice(0, 6);
185 [Copy candidates] spokenSummary = `Document preview: ${lines.slice(0, 2).join(' ')}.`;
190 [Copy candidates] spokenSummary = `Text reads: ${firstLine}.`;
~~~~

### backend/services/placeSearchService.js

~~~~text
1 [Network] const DEFAULT_PHOTON_URL = 'https://photon.komoot.io';
2 [Network, Copy candidates] const USER_AGENT = 'NAVIDOOR/1.0 (https://github.com/rahulYUV/NAVIDOOR; place search)';
5 [Tuning] const MAX_DISTANCE_METERS = 10000;
6 [Tuning] const MAX_RADIUS_METERS = 50000;
7 [Tuning] const DEFAULT_TIMEOUT_MS = 8000;
8 [Tuning] const DEFAULT_CACHE_TTL_MS = 30000;
9 [Tuning] const DEFAULT_MIN_INTERVAL_MS = 1000;
23 [Copy candidates] throw new PlaceSearchError(400, 'INVALID_LOCATION', `A valid ${name} coordinate is required.`);
27 [Copy candidates] throw new PlaceSearchError(400, 'INVALID_LOCATION', `The ${name} coordinate is out of range.`);
37 [Tuning] if (!Number.isFinite(radius) || radius < 500 || radius > MAX_RADIUS_METERS) {
38 [Tuning, Copy candidates] throw new PlaceSearchError(400, 'INVALID_RADIUS', 'The search radius must be between 500 and 50000 meters.');
46 [Copy candidates] throw new PlaceSearchError(400, 'INVALID_QUERY', 'Provide a place query between 1 and 160 characters.');
51 [Tuning] lat: parseCoordinates(input.lat, 'latitude', -90, 90),
52 [Tuning] lon: parseCoordinates(input.lon, 'longitude', -180, 180),
60 [Copy candidates] throw new PlaceSearchError(503, 'PLACE_SEARCH_NOT_CONFIGURED', 'Place search is not configured on this server.');
68 [Copy candidates] throw new PlaceSearchError(500, 'INVALID_PLACE_SEARCH_CONFIG', 'The place search provider URL is invalid.');
71 [Credentials or identity] [REDACTED credential or identity context]
72 [Copy candidates] throw new PlaceSearchError(500, 'INVALID_PLACE_SEARCH_CONFIG', 'The place search provider URL is invalid.');
82 [Tuning] Math.cos(radians(fromLat)) * Math.cos(radians(toLat)) * Math.sin(longitudeDelta / 2) ** 2;
91 [Tuning] const lon = Number(coordinates[0]);
92 [Tuning] const lat = Number(coordinates[1]);
98 [Tuning] if (!name || !Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
136 [Tuning] if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
156 [Copy candidates] throw new PlaceSearchError(503, 'PLACE_SEARCH_UNAVAILABLE', 'Place search is unavailable on this server.');
186 [Copy candidates] throw new PlaceSearchError(502, 'PLACE_PROVIDER_ERROR', 'The place search provider returned an error.');
194 [Copy candidates] throw new PlaceSearchError(502, 'INVALID_PLACE_PROVIDER_RESPONSE', 'The place search provider returned invalid JSON.');
197 [Copy candidates] throw new PlaceSearchError(502, 'INVALID_PLACE_PROVIDER_RESPONSE', 'The place search provider returned invalid place data.');
216 [Tuning, Copy candidates] throw new PlaceSearchError(504, 'PLACE_PROVIDER_TIMEOUT', 'The place search provider timed out.');
218 [Copy candidates] throw new PlaceSearchError(502, 'PLACE_PROVIDER_UNAVAILABLE', 'The place search provider could not be reached.');
237 [Copy candidates] message: 'No nearby place found.',
246 [Copy candidates] const message = knownError ? error.message : 'Place search failed. Please try again.';
~~~~

### backend/services/placeSearchService.test.js

~~~~text
9 [Geography, Tuning] const request = { q: 'pharmacy', lat: '18.52', lon: '73.85' };
14 [Geography] properties: { osm_id: id, osm_type: 'N', name, city: 'Pune', ...properties },
19 [Copy candidates] test('maps Photon GeoJSON to at most three local results without lang', async () => {
23 [Network] photonUrl: 'https://photon.example/',
24 [Tuning] minIntervalMs: 0,
33 [Copy candidates] feature(1, 'Central Pharmacy', [73.85, 18.52]),
34 [Copy candidates] feature(2, 'West Pharmacy', [73.86, 18.52]),
35 [Copy candidates] feature(3, 'North Pharmacy', [73.85, 18.53]),
36 [Copy candidates] feature(4, 'Ignored Pharmacy', [73.85, 18.54]),
47 [Geography, Tuning] assert.equal(requestUrl.searchParams.get('lat'), '18.52');
48 [Geography, Tuning] assert.equal(requestUrl.searchParams.get('lon'), '73.85');
49 [Tuning] assert.equal(requestUrl.searchParams.get('limit'), '15');
55 [Copy candidates] name: 'Central Pharmacy',
56 [Geography] area: 'Pune',
57 [Geography, Tuning] lat: 18.52,
58 [Geography, Tuning] lon: 73.85,
59 [Tuning] distanceMeters: 0,
61 [Tuning] assert.ok(results[1].distanceMeters > 1000 && results[1].distanceMeters < 1200);
64 [Geography, Copy candidates] test('discards a Toronto match for a Pune origin and keeps nearby Photon results', async () => {
67 [Network] photonUrl: 'https://photon.example',
68 [Tuning] minIntervalMs: 0,
75 [Geography, Copy candidates] feature(1, 'Pune Pharmacy', [73.857, 18.521]),
76 [Copy candidates] feature(2, 'Toronto Pharmacy', [-79.2966, 43.7258], { city: 'Toronto' }),
77 [Copy candidates] feature(3, 'Nearby Clinic', [73.86, 18.522]),
84 [Geography, Tuning] const results = await service.search({ q: 'pharmacy', lat: '18.5204', lon: '73.8567' });
86 [Tuning] assert.equal(requestUrl.searchParams.get('limit'), '15');
87 [Geography, Copy candidates] assert.deepEqual(results.map((result) => result.name), ['Pune Pharmacy', 'Nearby Clinic']);
88 [Tuning] assert.ok(results.every((result) => result.distanceMeters <= 10000));
91 [Copy candidates] test('validates query and coordinates before contacting Photon', async () => {
94 [Tuning] minIntervalMs: 0,
97 [Copy candidates] throw new Error('must not fetch');
102 [Tuning] await assert.rejects(service.search({ ...request, lat: '91' }), { code: 'INVALID_LOCATION', status: 400 });
103 [Tuning] await assert.rejects(service.search({ ...request, lon: '181' }), { code: 'INVALID_LOCATION', status: 400 });
107 [Copy candidates] test('caches identical searches briefly and rate-limits distinct upstream requests', async () => {
110 [Network] photonUrl: 'https://photon.example',
111 [Tuning] minIntervalMs: 20,
112 [Tuning] cacheTtlMs: 1000,
121 [Geography, Tuning] await service.search({ ...request, lat: '18.520001' });
129 [Copy candidates] test('returns a clear timeout error when Photon exceeds the timeout', async () => {
131 [Network] photonUrl: 'https://photon.example',
132 [Tuning] minIntervalMs: 0,
133 [Tuning] timeoutMs: 10,
139 [Tuning] await assert.rejects(service.search(request), { code: 'PLACE_PROVIDER_TIMEOUT', status: 504 });
142 [Copy candidates] test('returns structured JSON errors from the route handler', async () => {
145 [Copy candidates] throw new PlaceSearchError(400, 'INVALID_QUERY', 'Provide a valid place query.');
166 [Copy candidates] error: { code: 'INVALID_QUERY', message: 'Provide a valid place query.' },
170 [Copy candidates] test('returns 404 when no Photon results are within 10 km', async () => {
190 [Copy candidates] error: { code: 'NO_NEARBY_PLACE_FOUND', message: 'No nearby place found.' },
194 [Copy candidates] test('supports custom search radius and street address fallback when name is absent', async () => {
196 [Network] photonUrl: 'https://photon.example',
197 [Tuning] minIntervalMs: 0,
204 [Geography, Copy candidates] properties: { osm_id: 10, osm_type: 'W', street: 'FC Road', housenumber: '42', city: 'Pune' },
215 [Tuning] const extendedResults = await service.search({ ...request, radius: '20000' });
217 [Copy candidates] assert.equal(extendedResults[0].name, '42 FC Road');
219 [Tuning] await assert.rejects(service.search({ ...request, radius: '100' }), {
220 [Tuning] code: 'INVALID_RADIUS', status: 400,
~~~~

### backend/services/puneFacilitiesCatalog.js

~~~~text
2 [Fixtures and seeds] const PUNE_FACILITIES_CATALOG = [
3 [Fixtures and seeds] {
4 [Geography, Fixtures and seeds] "id": "pune-hospital-web-sassoon",
5 [Fixtures and seeds, Copy candidates] "name": "Sassoon General Hospital",
6 [Fixtures and seeds] "category": "hospital",
7 [Fixtures and seeds] "categoryLabel": "Hospital",
8 [Geography, Fixtures and seeds, Copy candidates] "area": "Station Road, Agarkar Nagar, Pune",
9 [Geography, Tuning, Fixtures and seeds] "lat": 18.5257,
10 [Geography, Tuning, Fixtures and seeds] "lon": 73.8719,
11 [Fixtures and seeds] "wheelchair": null
12 [Fixtures and seeds] },
13 [Fixtures and seeds] {
14 [Geography, Fixtures and seeds] "id": "pune-hospital-web-noble",
15 [Fixtures and seeds, Copy candidates] "name": "Noble Hospital & Research Centre",
16 [Fixtures and seeds] "category": "hospital",
17 [Fixtures and seeds] "categoryLabel": "Hospital",
18 [Geography, Fixtures and seeds, Copy candidates] "area": "Magarpatta City Road, Hadapsar, Pune",
19 [Geography, Tuning, Fixtures and seeds] "lat": 18.5177,
20 [Geography, Tuning, Fixtures and seeds] "lon": 73.9274,
21 [Fixtures and seeds] "wheelchair": null
22 [Fixtures and seeds] },
23 [Fixtures and seeds] {
24 [Geography, Fixtures and seeds] "id": "pune-restaurant-web-vaishali",
25 [Fixtures and seeds, Copy candidates] "name": "Vaishali Restaurant",
26 [Fixtures and seeds] "category": "restaurant",
27 [Fixtures and seeds] "categoryLabel": "Restaurant",
28 [Geography, Fixtures and seeds, Copy candidates] "area": "FC Road, Shivajinagar, Pune",
29 [Geography, Tuning, Fixtures and seeds] "lat": 18.520833,
30 [Geography, Tuning, Fixtures and seeds] "lon": 73.841111,
31 [Fixtures and seeds] "wheelchair": null
32 [Fixtures and seeds] },
33 [Fixtures and seeds] {
34 [Geography, Fixtures and seeds] "id": "pune-restaurant-web-roopali",
35 [Fixtures and seeds, Copy candidates] "name": "Roopali Restaurant",
36 [Fixtures and seeds] "category": "restaurant",
37 [Fixtures and seeds] "categoryLabel": "Restaurant",
38 [Geography, Fixtures and seeds, Copy candidates] "area": "FC Road, Deccan Gymkhana, Pune",
39 [Geography, Tuning, Fixtures and seeds] "lat": 18.521389,
40 [Geography, Tuning, Fixtures and seeds] "lon": 73.841111,
41 [Fixtures and seeds] "wheelchair": null
42 [Fixtures and seeds] },
43 [Fixtures and seeds] {
44 [Geography, Fixtures and seeds] "id": "pune-cafe-web-german-bakery",
45 [Fixtures and seeds, Copy candidates] "name": "German Bakery",
46 [Fixtures and seeds] "category": "cafe",
47 [Fixtures and seeds] "categoryLabel": "Cafe",
48 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Koregaon Park, Pune",
49 [Geography, Tuning, Fixtures and seeds] "lat": 18.539722,
50 [Geography, Tuning, Fixtures and seeds] "lon": 73.8875,
51 [Fixtures and seeds] "wheelchair": null
52 [Fixtures and seeds] },
53 [Fixtures and seeds] {
54 [Geography, Fixtures and seeds] "id": "pune-restaurant-web-marzorin",
55 [Fixtures and seeds] "name": "Marzorin",
56 [Fixtures and seeds] "category": "restaurant",
57 [Fixtures and seeds] "categoryLabel": "Restaurant",
58 [Geography, Fixtures and seeds, Copy candidates] "area": "MG Road, Camp, Pune",
59 [Geography, Tuning, Fixtures and seeds] "lat": 18.5275,
60 [Geography, Tuning, Fixtures and seeds] "lon": 73.879167,
61 [Fixtures and seeds] "wheelchair": null
62 [Fixtures and seeds] },
63 [Fixtures and seeds] {
64 [Geography, Fixtures and seeds] "id": "pune-restaurant-web-toit",
65 [Geography, Fixtures and seeds, Copy candidates] "name": "Toit Pune",
66 [Fixtures and seeds] "category": "restaurant",
67 [Fixtures and seeds] "categoryLabel": "Restaurant",
68 [Geography, Fixtures and seeds, Copy candidates] "area": "East Avenue, Kalyani Nagar, Pune",
69 [Geography, Tuning, Fixtures and seeds] "lat": 18.553889,
70 [Geography, Tuning, Fixtures and seeds] "lon": 73.905,
71 [Fixtures and seeds] "wheelchair": null
72 [Fixtures and seeds] },
73 [Fixtures and seeds] {
74 [Geography, Fixtures and seeds] "id": "pune-parking-web-pmc",
75 [Fixtures and seeds, Copy candidates] "name": "PMC Building Public Parking",
76 [Fixtures and seeds] "category": "parking",
77 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
78 [Geography, Fixtures and seeds, Copy candidates] "area": "Congress House Road, Shivajinagar, Pune",
79 [Geography, Tuning, Fixtures and seeds] "lat": 18.5196,
80 [Geography, Tuning, Fixtures and seeds] "lon": 73.8554,
81 [Fixtures and seeds] "wheelchair": null
82 [Fixtures and seeds] },
83 [Fixtures and seeds] {
84 [Geography, Fixtures and seeds] "id": "pune-parking-web-modiganapati",
85 [Fixtures and seeds, Copy candidates] "name": "Modi Ganapati Multi-Level Parking",
86 [Fixtures and seeds] "category": "parking",
87 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
88 [Geography, Fixtures and seeds, Copy candidates] "area": "Narayan Peth, Pune",
89 [Geography, Tuning, Fixtures and seeds] "lat": 18.5148,
90 [Geography, Tuning, Fixtures and seeds] "lon": 73.8521,
91 [Fixtures and seeds] "wheelchair": null
92 [Fixtures and seeds] },
93 [Fixtures and seeds] {
94 [Geography, Fixtures and seeds] "id": "pune-parking-web-shaniwarwada",
95 [Fixtures and seeds, Copy candidates] "name": "Shaniwar Wada Public Parking",
96 [Fixtures and seeds] "category": "parking",
97 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
98 [Geography, Fixtures and seeds, Copy candidates] "area": "Shaniwar Peth, Pune",
99 [Geography, Tuning, Fixtures and seeds] "lat": 18.5202,
100 [Geography, Tuning, Fixtures and seeds] "lon": 73.8559,
101 [Fixtures and seeds] "wheelchair": null
102 [Fixtures and seeds] },
103 [Fixtures and seeds] {
104 [Geography, Fixtures and seeds] "id": "pune-parking-web-sarasbaug",
105 [Fixtures and seeds, Copy candidates] "name": "Sarasbaug Parking Lot",
106 [Fixtures and seeds] "category": "parking",
107 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
108 [Geography, Fixtures and seeds] "area": "Sarasbaug, Swargate, Pune",
109 [Geography, Tuning, Fixtures and seeds] "lat": 18.5022,
110 [Geography, Tuning, Fixtures and seeds] "lon": 73.8535,
111 [Fixtures and seeds] "wheelchair": null
112 [Fixtures and seeds] },
113 [Fixtures and seeds] {
114 [Geography, Fixtures and seeds] "id": "pune-parking-web-camp",
115 [Fixtures and seeds, Copy candidates] "name": "Tukaramsheth Shinde Parking Lot",
116 [Fixtures and seeds] "category": "parking",
117 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
118 [Geography, Fixtures and seeds, Copy candidates] "area": "Camp, Pune Station Approach, Pune",
119 [Geography, Tuning, Fixtures and seeds] "lat": 18.523,
120 [Geography, Tuning, Fixtures and seeds] "lon": 73.8785,
121 [Fixtures and seeds] "wheelchair": null
122 [Fixtures and seeds] },
123 [Fixtures and seeds] {
124 [Geography, Fixtures and seeds] "id": "pune-parking-web-punestn",
125 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune Railway Station Parking",
126 [Fixtures and seeds] "category": "parking",
127 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
128 [Geography, Fixtures and seeds, Copy candidates] "area": "Pune Railway Station, Pune",
129 [Geography, Tuning, Fixtures and seeds] "lat": 18.5289,
130 [Geography, Tuning, Fixtures and seeds] "lon": 73.8743,
131 [Fixtures and seeds] "wheelchair": null
132 [Fixtures and seeds] },
133 [Fixtures and seeds] {
134 [Geography, Fixtures and seeds] "id": "pune-parking-web-swargate",
135 [Fixtures and seeds, Copy candidates] "name": "Swargate Multimodal Hub Parking",
136 [Fixtures and seeds] "category": "parking",
137 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
138 [Geography, Fixtures and seeds] "area": "Swargate, Pune",
139 [Geography, Tuning, Fixtures and seeds] "lat": 18.4996,
140 [Geography, Tuning, Fixtures and seeds] "lon": 73.8578,
141 [Fixtures and seeds] "wheelchair": null
142 [Fixtures and seeds] },
143 [Fixtures and seeds] {
144 [Geography, Fixtures and seeds] "id": "pune-parking-web-shivajinagar",
145 [Fixtures and seeds, Copy candidates] "name": "Shivajinagar Station Parking",
146 [Fixtures and seeds] "category": "parking",
147 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
148 [Geography, Fixtures and seeds] "area": "Shivajinagar, Pune",
149 [Geography, Tuning, Fixtures and seeds] "lat": 18.5327,
150 [Geography, Tuning, Fixtures and seeds] "lon": 73.8496,
151 [Fixtures and seeds] "wheelchair": null
152 [Fixtures and seeds] },
153 [Fixtures and seeds] {
154 [Geography, Fixtures and seeds] "id": "pune-parking-web-vanaz",
155 [Fixtures and seeds, Copy candidates] "name": "Vanaz Metro Parking",
156 [Fixtures and seeds] "category": "parking",
157 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
158 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Kothrud, Pune",
159 [Geography, Tuning, Fixtures and seeds] "lat": 18.5085,
160 [Geography, Tuning, Fixtures and seeds] "lon": 73.7932,
161 [Fixtures and seeds] "wheelchair": null
162 [Fixtures and seeds] },
163 [Fixtures and seeds] {
164 [Geography, Fixtures and seeds] "id": "pune-restroom-web-punestn",
165 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune Station Public Restroom",
166 [Fixtures and seeds] "category": "restroom",
167 [Fixtures and seeds] "categoryLabel": "Restroom",
168 [Geography, Fixtures and seeds, Copy candidates] "area": "Pune Railway Station, Agarkar Nagar, Pune",
169 [Geography, Tuning, Fixtures and seeds] "lat": 18.5289,
170 [Geography, Tuning, Fixtures and seeds] "lon": 73.8743,
171 [Fixtures and seeds] "wheelchair": null
172 [Fixtures and seeds] },
173 [Fixtures and seeds] {
174 [Geography, Fixtures and seeds] "id": "pune-restroom-web-shivajinagar",
175 [Fixtures and seeds, Copy candidates] "name": "Shivajinagar Hub Public Restroom",
176 [Fixtures and seeds] "category": "restroom",
177 [Fixtures and seeds] "categoryLabel": "Restroom",
178 [Geography, Fixtures and seeds, Copy candidates] "area": "Shivajinagar Bus & Metro Stand, Pune",
179 [Geography, Tuning, Fixtures and seeds] "lat": 18.5327,
180 [Geography, Tuning, Fixtures and seeds] "lon": 73.8496,
181 [Fixtures and seeds] "wheelchair": null
182 [Fixtures and seeds] },
183 [Fixtures and seeds] {
184 [Geography, Fixtures and seeds] "id": "pune-restroom-web-vanaz",
185 [Fixtures and seeds, Copy candidates] "name": "Vanaz Metro Public Restroom",
186 [Fixtures and seeds] "category": "restroom",
187 [Fixtures and seeds] "categoryLabel": "Restroom",
188 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Kothrud, Pune",
189 [Geography, Tuning, Fixtures and seeds] "lat": 18.5085,
190 [Geography, Tuning, Fixtures and seeds] "lon": 73.7932,
191 [Fixtures and seeds] "wheelchair": null
192 [Fixtures and seeds] },
193 [Fixtures and seeds] {
194 [Geography, Fixtures and seeds] "id": "pune-railway-web-vanaz",
195 [Fixtures and seeds, Copy candidates] "name": "Vanaz Metro Station",
196 [Fixtures and seeds] "category": "railway_station",
197 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
198 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Kothrud, Pune",
199 [Geography, Tuning, Fixtures and seeds] "lat": 18.5085,
200 [Geography, Tuning, Fixtures and seeds] "lon": 73.7932,
201 [Fixtures and seeds] "wheelchair": null
202 [Fixtures and seeds] },
203 [Fixtures and seeds] {
204 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-v-[REDACTED phone]",
205 [Fixtures and seeds, Copy candidates] "name": "Ruby Hall Clinic",
206 [Fixtures and seeds] "category": "hospital",
207 [Fixtures and seeds] "categoryLabel": "Hospital",
208 [Geography, Fixtures and seeds, Copy candidates] "area": "Bund Garden Road, Somwar Peth, Pune",
209 [Geography, Tuning, Fixtures and seeds] "lat": 18.532718,
210 [Geography, Tuning, Fixtures and seeds] "lon": 73.877749,
211 [Fixtures and seeds] "wheelchair": null
212 [Fixtures and seeds] },
213 [Fixtures and seeds] {
214 [Geography, Fixtures and seeds] "id": "pune-hospital-v-207872391",
215 [Fixtures and seeds, Copy candidates] "name": "Deenanath Mangeshkar Hospital",
216 [Fixtures and seeds] "category": "hospital",
217 [Fixtures and seeds] "categoryLabel": "Hospital",
218 [Geography, Fixtures and seeds, Copy candidates] "area": "Maai Mangeshkar Path, Erandwane, Pune",
219 [Geography, Tuning, Fixtures and seeds] "lat": 18.501854,
220 [Geography, Tuning, Fixtures and seeds] "lon": 73.832798,
221 [Fixtures and seeds] "wheelchair": null
222 [Fixtures and seeds] },
223 [Fixtures and seeds] {
224 [Geography, Fixtures and seeds] "id": "pune-hospital-v-331500153",
225 [Fixtures and seeds, Copy candidates] "name": "Jehangir Hospital",
226 [Fixtures and seeds] "category": "hospital",
227 [Fixtures and seeds] "categoryLabel": "Hospital",
228 [Geography, Fixtures and seeds, Copy candidates] "area": "Bund Garden Road, Somwar Peth, Pune",
229 [Geography, Tuning, Fixtures and seeds] "lat": 18.530344,
230 [Geography, Tuning, Fixtures and seeds] "lon": 73.87665,
231 [Fixtures and seeds] "wheelchair": null
232 [Fixtures and seeds] },
233 [Fixtures and seeds] {
234 [Geography, Fixtures and seeds] "id": "pune-hospital-v-215075307",
235 [Fixtures and seeds, Copy candidates] "name": "KEM Hospital",
236 [Fixtures and seeds] "category": "hospital",
237 [Fixtures and seeds] "categoryLabel": "Hospital",
238 [Geography, Fixtures and seeds, Copy candidates] "area": "Jawaharlal Nehru Marg, Somwar Peth, Pune",
239 [Geography, Tuning, Fixtures and seeds] "lat": 18.520149,
240 [Geography, Tuning, Fixtures and seeds] "lon": 73.867025,
241 [Fixtures and seeds] "wheelchair": null
242 [Fixtures and seeds] },
243 [Fixtures and seeds] {
244 [Geography, Fixtures and seeds] "id": "pune-hospital-v-218422372",
245 [Fixtures and seeds, Copy candidates] "name": "Sahyadri Hospital",
246 [Fixtures and seeds] "category": "hospital",
247 [Fixtures and seeds] "categoryLabel": "Hospital",
248 [Geography, Fixtures and seeds, Copy candidates] "area": "Karve Road, Deccan Gymkhana, Pune",
249 [Geography, Tuning, Fixtures and seeds] "lat": 18.512973,
250 [Geography, Tuning, Fixtures and seeds] "lon": 73.839248,
251 [Fixtures and seeds] "wheelchair": null
252 [Fixtures and seeds] },
253 [Fixtures and seeds] {
254 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-v-[REDACTED phone]",
255 [Fixtures and seeds, Copy candidates] "name": "Bharati Vidyapeeth Dental College and Hospital",
256 [Fixtures and seeds] "category": "hospital",
257 [Fixtures and seeds] "categoryLabel": "Hospital",
258 [Geography, Fixtures and seeds, Copy candidates] "area": "Mediacal College Road, Katraj, Pune",
259 [Geography, Tuning, Fixtures and seeds] "lat": 18.457239,
260 [Geography, Tuning, Fixtures and seeds] "lon": 73.855026,
261 [Fixtures and seeds] "wheelchair": null
262 [Fixtures and seeds] },
263 [Fixtures and seeds] {
264 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-v-[REDACTED phone]",
265 [Fixtures and seeds, Copy candidates] "name": "Jupiter Hospital",
266 [Fixtures and seeds] "category": "hospital",
267 [Fixtures and seeds] "categoryLabel": "Hospital",
268 [Geography, Fixtures and seeds, Copy candidates] "area": "Pimple Nilakh Road, Baner, Pune",
269 [Geography, Tuning, Fixtures and seeds] "lat": 18.565664,
270 [Geography, Tuning, Fixtures and seeds] "lon": 73.786009,
271 [Fixtures and seeds] "wheelchair": null
272 [Fixtures and seeds] },
273 [Fixtures and seeds] {
274 [Geography, Fixtures and seeds] "id": "pune-hospital-13644813722",
275 [Fixtures and seeds, Copy candidates] "name": "Dr. Arundhati kale sidhaye's Vision Eye Center",
276 [Fixtures and seeds] "category": "hospital",
277 [Fixtures and seeds] "categoryLabel": "Hospital",
278 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Karve Nagar, Pune",
279 [Geography, Tuning, Fixtures and seeds] "lat": 18.508043,
280 [Geography, Tuning, Fixtures and seeds] "lon": 73.805956,
281 [Fixtures and seeds] "wheelchair": null
282 [Fixtures and seeds] },
283 [Fixtures and seeds] {
284 [Geography, Fixtures and seeds] "id": "pune-hospital-255661295",
285 [Geography, Fixtures and seeds, Copy candidates] "name": "Sanjeevan Hospital, Pune",
286 [Fixtures and seeds] "category": "hospital",
287 [Fixtures and seeds] "categoryLabel": "Hospital",
288 [Geography, Fixtures and seeds, Copy candidates] "area": "Kashibai Amrutrao Khilare Path, Erandwane, Pune",
289 [Geography, Tuning, Fixtures and seeds] "lat": 18.510011,
290 [Geography, Tuning, Fixtures and seeds] "lon": 73.837042,
291 [Fixtures and seeds] "wheelchair": null
292 [Fixtures and seeds] },
293 [Fixtures and seeds] {
294 [Geography, Fixtures and seeds] "id": "pune-hospital-5364499",
295 [Geography, Fixtures and seeds, Copy candidates] "name": "Vinayak Hospital warje pune",
296 [Fixtures and seeds] "category": "hospital",
297 [Fixtures and seeds] "categoryLabel": "Hospital",
298 [Geography, Fixtures and seeds, Copy candidates] "area": "Warje Atul Nagar Road, Warje, Pune",
299 [Geography, Tuning, Fixtures and seeds] "lat": 18.485684,
300 [Geography, Tuning, Fixtures and seeds] "lon": 73.796739,
301 [Fixtures and seeds] "wheelchair": null
302 [Fixtures and seeds] },
303 [Fixtures and seeds] {
304 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
305 [Geography, Fixtures and seeds, Copy candidates] "name": "Krishna Hospital, Pune",
306 [Fixtures and seeds] "category": "hospital",
307 [Fixtures and seeds] "categoryLabel": "Hospital",
308 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Erandwane, Pune",
309 [Geography, Tuning, Fixtures and seeds] "lat": 18.509206,
310 [Geography, Tuning, Fixtures and seeds] "lon": 73.81282,
311 [Fixtures and seeds] "wheelchair": null
312 [Fixtures and seeds] },
313 [Fixtures and seeds] {
314 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
315 [Geography, Fixtures and seeds, Copy candidates] "name": "Naik Hospital, Pune",
316 [Fixtures and seeds] "category": "hospital",
317 [Fixtures and seeds] "categoryLabel": "Hospital",
318 [Geography, Fixtures and seeds, Copy candidates] "area": "Jedhe Prasad Road, Guruwar Peth, Pune",
319 [Geography, Tuning, Fixtures and seeds] "lat": 18.510288,
320 [Geography, Tuning, Fixtures and seeds] "lon": 73.859469,
321 [Fixtures and seeds] "wheelchair": null
322 [Fixtures and seeds] },
323 [Fixtures and seeds] {
324 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
325 [Geography, Fixtures and seeds, Copy candidates] "name": "Shreeyash Hospital, Pune",
326 [Fixtures and seeds] "category": "hospital",
327 [Fixtures and seeds] "categoryLabel": "Hospital",
328 [Geography, Fixtures and seeds, Copy candidates] "area": "Deccan Gymkhana Road, Deccan Gymkhana, Pune",
329 [Geography, Tuning, Fixtures and seeds] "lat": 18.515567,
330 [Geography, Tuning, Fixtures and seeds] "lon": 73.841867,
331 [Fixtures and seeds] "wheelchair": null
332 [Fixtures and seeds] },
333 [Fixtures and seeds] {
334 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
335 [Geography, Fixtures and seeds, Copy candidates] "name": "Samarth Hospital, Pune",
336 [Fixtures and seeds] "category": "hospital",
337 [Fixtures and seeds] "categoryLabel": "Hospital",
338 [Geography, Fixtures and seeds, Copy candidates] "area": "Ganesh Path, Somwar Peth, Pune",
339 [Geography, Tuning, Fixtures and seeds] "lat": 18.519523,
340 [Geography, Tuning, Fixtures and seeds] "lon": 73.862059,
341 [Fixtures and seeds] "wheelchair": null
342 [Fixtures and seeds] },
343 [Fixtures and seeds] {
344 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
345 [Geography, Fixtures and seeds, Copy candidates] "name": "Chatrapati Shivray Hospital Pune",
346 [Fixtures and seeds] "category": "hospital",
347 [Fixtures and seeds] "categoryLabel": "Hospital",
348 [Geography, Fixtures and seeds, Copy candidates] "area": "Kn Studio Road, Ward 15, Pune",
349 [Geography, Tuning, Fixtures and seeds] "lat": 18.562385,
350 [Geography, Tuning, Fixtures and seeds] "lon": 73.89658,
351 [Fixtures and seeds] "wheelchair": null
352 [Fixtures and seeds] },
353 [Fixtures and seeds] {
354 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
355 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune City Eye Hospital",
356 [Fixtures and seeds] "category": "hospital",
357 [Fixtures and seeds] "categoryLabel": "Hospital",
358 [Geography, Fixtures and seeds, Copy candidates] "area": "Bund Garden Road, Somwar Peth, Pune",
359 [Geography, Tuning, Fixtures and seeds] "lat": 18.529863,
360 [Geography, Tuning, Fixtures and seeds] "lon": 73.876087,
361 [Fixtures and seeds] "wheelchair": null
362 [Fixtures and seeds] },
363 [Fixtures and seeds] {
364 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
365 [Geography, Fixtures and seeds, Copy candidates] "name": "Purandare Hospital, Pune",
366 [Fixtures and seeds] "category": "hospital",
367 [Fixtures and seeds] "categoryLabel": "Hospital",
368 [Geography, Fixtures and seeds, Copy candidates] "area": "Shivaji Road, Swargate, Pune",
369 [Geography, Tuning, Fixtures and seeds] "lat": 18.502292,
370 [Geography, Tuning, Fixtures and seeds] "lon": 73.858665,
371 [Fixtures and seeds] "wheelchair": null
372 [Fixtures and seeds] },
373 [Fixtures and seeds] {
374 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
375 [Geography, Fixtures and seeds, Copy candidates] "name": "Zenith Hospital, Pune",
376 [Fixtures and seeds] "category": "hospital",
377 [Fixtures and seeds] "categoryLabel": "Hospital",
378 [Geography, Fixtures and seeds, Copy candidates] "area": "Solapur Road, Pune",
379 [Geography, Tuning, Fixtures and seeds] "lat": 18.502588,
380 [Geography, Tuning, Fixtures and seeds] "lon": 73.92948,
381 [Fixtures and seeds] "wheelchair": null
382 [Fixtures and seeds] },
383 [Fixtures and seeds] {
384 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
385 [Geography, Fixtures and seeds] "name": "K. K. Hospital - Pune",
386 [Fixtures and seeds] "category": "hospital",
387 [Fixtures and seeds] "categoryLabel": "Hospital",
388 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane Number 6, Kharadi, Pune",
389 [Geography, Tuning, Fixtures and seeds] "lat": 18.56263,
390 [Geography, Tuning, Fixtures and seeds] "lon": 73.938148,
391 [Fixtures and seeds] "wheelchair": null
392 [Fixtures and seeds] },
393 [Fixtures and seeds] {
394 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
395 [Geography, Fixtures and seeds, Copy candidates] "name": "Rakshak Hospital, Pune",
396 [Fixtures and seeds] "category": "hospital",
397 [Fixtures and seeds] "categoryLabel": "Hospital",
398 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane Number 5, Kharadi, Pune",
399 [Geography, Tuning, Fixtures and seeds] "lat": 18.562871,
400 [Geography, Tuning, Fixtures and seeds] "lon": 73.937743,
401 [Fixtures and seeds] "wheelchair": null
402 [Fixtures and seeds] },
403 [Fixtures and seeds] {
404 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
405 [Geography, Fixtures and seeds, Copy candidates] "name": "Lodha Hospital, Pune",
406 [Fixtures and seeds] "category": "hospital",
407 [Fixtures and seeds] "categoryLabel": "Hospital",
408 [Geography, Fixtures and seeds, Copy candidates] "area": "2nd Service Road, Warje, Pune",
409 [Geography, Tuning, Fixtures and seeds] "lat": 18.483365,
410 [Geography, Tuning, Fixtures and seeds] "lon": 73.800407,
411 [Fixtures and seeds] "wheelchair": null
412 [Fixtures and seeds] },
413 [Fixtures and seeds] {
414 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
415 [Fixtures and seeds, Copy candidates] "name": "EKANSHI MULTISPECIALITY HOSPITAL",
416 [Fixtures and seeds] "category": "hospital",
417 [Fixtures and seeds] "categoryLabel": "Hospital",
418 [Geography, Fixtures and seeds, Copy candidates] "area": "Handewadi Road, Krushna Nagar, Pune",
419 [Geography, Tuning, Fixtures and seeds] "lat": 18.472769,
420 [Geography, Tuning, Fixtures and seeds] "lon": 73.931651,
421 [Fixtures and seeds] "wheelchair": null
422 [Fixtures and seeds] },
423 [Fixtures and seeds] {
424 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
425 [Fixtures and seeds, Copy candidates] "name": "Vinod Memorial Multispeciality Hospital",
426 [Fixtures and seeds] "category": "hospital",
427 [Fixtures and seeds] "categoryLabel": "Hospital",
428 [Geography, Fixtures and seeds, Copy candidates] "area": "Sant Dyaneshwar Marg, Ward 3, Pune",
429 [Geography, Tuning, Fixtures and seeds] "lat": 18.573212,
430 [Geography, Tuning, Fixtures and seeds] "lon": 73.877472,
431 [Fixtures and seeds] "wheelchair": null
432 [Fixtures and seeds] },
433 [Fixtures and seeds] {
434 [Geography, Fixtures and seeds] "id": "pune-hospital-10172977882",
435 [Fixtures and seeds, Copy candidates] "name": "WEST VALLEY MULTISPECIALITY HOSPITAL PVT LTD",
436 [Fixtures and seeds] "category": "hospital",
437 [Fixtures and seeds] "categoryLabel": "Hospital",
438 [Geography, Fixtures and seeds, Copy candidates] "area": "Dhole Patil Road, Somwar Peth, Pune",
439 [Geography, Tuning, Fixtures and seeds] "lat": 18.535143,
440 [Geography, Tuning, Fixtures and seeds] "lon": 73.876532,
441 [Fixtures and seeds] "wheelchair": null
442 [Fixtures and seeds] },
443 [Fixtures and seeds] {
444 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
445 [Fixtures and seeds, Copy candidates] "name": "Sathe Multispeciality Hospital",
446 [Fixtures and seeds] "category": "hospital",
447 [Fixtures and seeds] "categoryLabel": "Hospital",
448 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Karve Nagar, Pune",
449 [Geography, Tuning, Fixtures and seeds] "lat": 18.506787,
450 [Geography, Tuning, Fixtures and seeds] "lon": 73.803734,
451 [Fixtures and seeds] "wheelchair": null
452 [Fixtures and seeds] },
453 [Fixtures and seeds] {
454 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
455 [Fixtures and seeds, Copy candidates] "name": "Thite Multispeciality Hospital",
456 [Fixtures and seeds] "category": "hospital",
457 [Fixtures and seeds] "categoryLabel": "Hospital",
458 [Geography, Fixtures and seeds, Copy candidates] "area": "Nagar Road, Kharadi, Pune",
459 [Geography, Tuning, Fixtures and seeds] "lat": 18.56293,
460 [Geography, Tuning, Fixtures and seeds] "lon": 73.940015,
461 [Fixtures and seeds] "wheelchair": null
462 [Fixtures and seeds] },
463 [Fixtures and seeds] {
464 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
465 [Fixtures and seeds, Copy candidates] "name": "Imax Multispeciality Hospital",
466 [Fixtures and seeds] "category": "hospital",
467 [Fixtures and seeds] "categoryLabel": "Hospital",
468 [Geography, Fixtures and seeds, Copy candidates] "area": "Nagar Road, Pune",
469 [Geography, Tuning, Fixtures and seeds] "lat": 18.582959,
470 [Geography, Tuning, Fixtures and seeds] "lon": 73.986471,
471 [Fixtures and seeds] "wheelchair": null
472 [Fixtures and seeds] },
473 [Fixtures and seeds] {
474 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
475 [Fixtures and seeds, Copy candidates] "name": "Morya Multispeciality Hospital",
476 [Fixtures and seeds] "category": "hospital",
477 [Fixtures and seeds] "categoryLabel": "Hospital",
478 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Vadgaon Budruk, Pune",
479 [Geography, Tuning, Fixtures and seeds] "lat": 18.46439,
480 [Geography, Tuning, Fixtures and seeds] "lon": 73.815313,
481 [Fixtures and seeds] "wheelchair": null
482 [Fixtures and seeds] },
483 [Fixtures and seeds] {
484 [Geography, Fixtures and seeds] "id": "pune-hospital-10303969823",
485 [Fixtures and seeds, Copy candidates] "name": "Namo Multispeciality Hospital",
486 [Fixtures and seeds] "category": "hospital",
487 [Fixtures and seeds] "categoryLabel": "Hospital",
488 [Geography, Fixtures and seeds, Copy candidates] "area": "Gangadham - Shatrunjay Road, Kondhwa, Pune",
489 [Geography, Tuning, Fixtures and seeds] "lat": 18.45681,
490 [Geography, Tuning, Fixtures and seeds] "lon": 73.878437,
491 [Fixtures and seeds] "wheelchair": null
492 [Fixtures and seeds] },
493 [Fixtures and seeds] {
494 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
495 [Fixtures and seeds, Copy candidates] "name": "Jeevandhara Multispeciality Hospital",
496 [Fixtures and seeds] "category": "hospital",
497 [Fixtures and seeds] "categoryLabel": "Hospital",
498 [Geography, Fixtures and seeds, Copy candidates] "area": "Satara Road, Katraj, Pune",
499 [Geography, Tuning, Fixtures and seeds] "lat": 18.449126,
500 [Geography, Tuning, Fixtures and seeds] "lon": 73.857768,
501 [Fixtures and seeds] "wheelchair": null
502 [Fixtures and seeds] },
503 [Fixtures and seeds] {
504 [Geography, Fixtures and seeds] "id": "pune-hospital-11993232411",
505 [Fixtures and seeds, Copy candidates] "name": "Pulse Multispeciality Hospital",
506 [Fixtures and seeds] "category": "hospital",
507 [Fixtures and seeds] "categoryLabel": "Hospital",
508 [Geography, Fixtures and seeds, Copy candidates] "area": "Katraj - Dehu Road Bypass, Vadgaon Budruk, Pune",
509 [Geography, Tuning, Fixtures and seeds] "lat": 18.459505,
510 [Geography, Tuning, Fixtures and seeds] "lon": 73.823309,
511 [Fixtures and seeds] "wheelchair": null
512 [Fixtures and seeds] },
513 [Fixtures and seeds] {
514 [Geography, Fixtures and seeds] "id": "pune-hospital-13594692099",
515 [Fixtures and seeds, Copy candidates] "name": "Anuja Multispeciality Hospital",
516 [Fixtures and seeds] "category": "hospital",
517 [Fixtures and seeds] "categoryLabel": "Hospital",
518 [Geography, Fixtures and seeds, Copy candidates] "area": "Dhayari Road, Pune",
519 [Geography, Tuning, Fixtures and seeds] "lat": 18.447759,
520 [Geography, Tuning, Fixtures and seeds] "lon": 73.810635,
521 [Fixtures and seeds] "wheelchair": null
522 [Fixtures and seeds] },
523 [Fixtures and seeds] {
524 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
525 [Fixtures and seeds, Copy candidates] "name": "Care Multispeciality Hospital",
526 [Fixtures and seeds] "category": "hospital",
527 [Fixtures and seeds] "categoryLabel": "Hospital",
528 [Geography, Fixtures and seeds, Copy candidates] "area": "Nagar Road, Pune",
529 [Geography, Tuning, Fixtures and seeds] "lat": 18.581328,
530 [Geography, Tuning, Fixtures and seeds] "lon": 73.985162,
531 [Fixtures and seeds] "wheelchair": null
532 [Fixtures and seeds] },
533 [Fixtures and seeds] {
534 [Geography, Fixtures and seeds] "id": "pune-hospital-820943382",
535 [Fixtures and seeds, Copy candidates] "name": "Apple Multispeciality Hospital",
536 [Fixtures and seeds] "category": "hospital",
537 [Fixtures and seeds] "categoryLabel": "Hospital",
538 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Pune",
539 [Geography, Tuning, Fixtures and seeds] "lat": 18.498663,
540 [Geography, Tuning, Fixtures and seeds] "lon": 73.737686,
541 [Fixtures and seeds] "wheelchair": null
542 [Fixtures and seeds] },
543 [Fixtures and seeds] {
544 [Geography, Fixtures and seeds] "id": "pune-hospital-359926124",
545 [Fixtures and seeds, Copy candidates] "name": "ADITYA BIRLA MULTISPECIALITY HOSPITAL",
546 [Fixtures and seeds] "category": "hospital",
547 [Fixtures and seeds] "categoryLabel": "Hospital",
548 [Geography, Fixtures and seeds, Copy candidates] "area": "Pimple Saudagar-Pimpri Link Road, Rahatani, Pune",
549 [Geography, Tuning, Fixtures and seeds] "lat": 18.608121,
550 [Geography, Tuning, Fixtures and seeds] "lon": 73.800842,
551 [Fixtures and seeds] "wheelchair": null
552 [Fixtures and seeds] },
553 [Fixtures and seeds] {
554 [Geography, Fixtures and seeds] "id": "pune-hospital-359483734",
555 [Fixtures and seeds, Copy candidates] "name": "SevaDharm Multispeciality Hospital",
556 [Fixtures and seeds] "category": "hospital",
557 [Fixtures and seeds] "categoryLabel": "Hospital",
558 [Geography, Fixtures and seeds, Copy candidates] "area": "MIDC Road, Pune",
559 [Geography, Tuning, Fixtures and seeds] "lat": 18.654749,
560 [Geography, Tuning, Fixtures and seeds] "lon": 73.839819,
561 [Fixtures and seeds] "wheelchair": null
562 [Fixtures and seeds] },
563 [Fixtures and seeds] {
564 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
565 [Geography, Fixtures and seeds, Copy candidates] "name": "Aditya Eye Clinic, Pune",
566 [Fixtures and seeds] "category": "hospital",
567 [Fixtures and seeds] "categoryLabel": "Hospital",
568 [Geography, Fixtures and seeds, Copy candidates] "area": "Mahatma Gandhi Marg, Pune Cantonment, Pune",
569 [Geography, Tuning, Fixtures and seeds] "lat": 18.516034,
570 [Geography, Tuning, Fixtures and seeds] "lon": 73.879237,
571 [Fixtures and seeds] "wheelchair": null
572 [Fixtures and seeds] },
573 [Fixtures and seeds] {
574 [Geography, Fixtures and seeds] "id": "pune-hospital-10591562594",
575 [Fixtures and seeds, Copy candidates] "name": "Sparsh Clinic",
576 [Fixtures and seeds] "category": "hospital",
577 [Fixtures and seeds] "categoryLabel": "Hospital",
578 [Geography, Fixtures and seeds, Copy candidates] "area": "Kondhwa Main Road, Kondhwa, Pune",
579 [Geography, Tuning, Fixtures and seeds] "lat": 18.46292,
580 [Geography, Tuning, Fixtures and seeds] "lon": 73.890023,
581 [Fixtures and seeds] "wheelchair": null
582 [Fixtures and seeds] },
583 [Fixtures and seeds] {
584 [Geography, Fixtures and seeds] "id": "pune-hospital-13784314517",
585 [Geography, Fixtures and seeds, Copy candidates] "name": "Healing Hands Clinic - Wanowrie, Pune",
586 [Fixtures and seeds] "category": "hospital",
587 [Fixtures and seeds] "categoryLabel": "Hospital",
588 [Geography, Fixtures and seeds, Copy candidates] "area": "Salunkhe Vihar Road, Kondhwa, Pune",
589 [Geography, Tuning, Fixtures and seeds] "lat": 18.481492,
590 [Geography, Tuning, Fixtures and seeds] "lon": 73.901652,
591 [Fixtures and seeds] "wheelchair": null
592 [Fixtures and seeds] },
593 [Fixtures and seeds] {
594 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
595 [Geography, Fixtures and seeds, Copy candidates] "name": "Asian Ortho - Spine Clinic Aundh Pune",
596 [Fixtures and seeds] "category": "hospital",
597 [Fixtures and seeds] "categoryLabel": "Hospital",
598 [Geography, Fixtures and seeds, Copy candidates] "area": "Cosmopolitan Lane, Aundh, Pune",
599 [Geography, Tuning, Fixtures and seeds] "lat": 18.555359,
600 [Geography, Tuning, Fixtures and seeds] "lon": 73.809525,
601 [Fixtures and seeds] "wheelchair": null
602 [Fixtures and seeds] },
603 [Fixtures and seeds] {
604 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
605 [Geography, Fixtures and seeds, Copy candidates] "name": "Jeevan Sadhana Clinic - Pune",
606 [Fixtures and seeds] "category": "hospital",
607 [Fixtures and seeds] "categoryLabel": "Hospital",
608 [Geography, Fixtures and seeds, Copy candidates] "area": "Karve Road, Erandwane, Pune",
609 [Geography, Tuning, Fixtures and seeds] "lat": 18.505219,
610 [Geography, Tuning, Fixtures and seeds] "lon": 73.82402,
611 [Fixtures and seeds] "wheelchair": null
612 [Fixtures and seeds] },
613 [Fixtures and seeds] {
614 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
615 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Fatima Nagar)",
616 [Fixtures and seeds] "category": "medical",
617 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
618 [Geography, Fixtures and seeds, Copy candidates] "area": "Solapur Road, Fatima Nagar, Pune",
619 [Geography, Tuning, Fixtures and seeds] "lat": 18.506394,
620 [Geography, Tuning, Fixtures and seeds] "lon": 73.899074,
621 [Fixtures and seeds] "wheelchair": null
622 [Fixtures and seeds] },
623 [Fixtures and seeds] {
624 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
625 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Erandwane)",
626 [Fixtures and seeds] "category": "medical",
627 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
628 [Geography, Fixtures and seeds, Copy candidates] "area": "Dr. Ketkar Path, Erandwane, Pune",
629 [Geography, Tuning, Fixtures and seeds] "lat": 18.517157,
630 [Geography, Tuning, Fixtures and seeds] "lon": 73.833949,
631 [Fixtures and seeds] "wheelchair": null
632 [Fixtures and seeds] },
633 [Fixtures and seeds] {
634 [Geography, Fixtures and seeds] "id": "pune-medical-10013273577",
635 [Fixtures and seeds, Copy candidates] "name": "Apollo pharmacy (Vishal Nagar)",
636 [Fixtures and seeds] "category": "medical",
637 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
638 [Geography, Fixtures and seeds, Copy candidates] "area": "Wakad Road, Vishal Nagar, Pune",
639 [Geography, Tuning, Fixtures and seeds] "lat": 18.588622,
640 [Geography, Tuning, Fixtures and seeds] "lon": 73.781998,
641 [Fixtures and seeds] "wheelchair": null
642 [Fixtures and seeds] },
643 [Fixtures and seeds] {
644 [Geography, Fixtures and seeds] "id": "pune-medical-13920500451",
645 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Baner)",
646 [Fixtures and seeds] "category": "medical",
647 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
648 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
649 [Geography, Tuning, Fixtures and seeds] "lat": 18.564435,
650 [Geography, Tuning, Fixtures and seeds] "lon": 73.775043,
651 [Fixtures and seeds] "wheelchair": null
652 [Fixtures and seeds] },
653 [Fixtures and seeds] {
654 [Geography, Fixtures and seeds] "id": "pune-medical-11088744073",
655 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Aundh)",
656 [Fixtures and seeds] "category": "medical",
657 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
658 [Geography, Fixtures and seeds, Copy candidates] "area": "Ramchandra Gayakwad Path, Aundh, Pune",
659 [Geography, Tuning, Fixtures and seeds] "lat": 18.560209,
660 [Geography, Tuning, Fixtures and seeds] "lon": 73.804741,
661 [Fixtures and seeds] "wheelchair": null
662 [Fixtures and seeds] },
663 [Fixtures and seeds] {
664 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
665 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Somwar Peth)",
666 [Fixtures and seeds] "category": "medical",
667 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
668 [Geography, Fixtures and seeds, Copy candidates] "area": "Rajarshi Shahu Maharaj Path, Somwar Peth, Pune",
669 [Geography, Tuning, Fixtures and seeds] "lat": 18.535777,
670 [Geography, Tuning, Fixtures and seeds] "lon": 73.876245,
671 [Fixtures and seeds] "wheelchair": null
672 [Fixtures and seeds] },
673 [Fixtures and seeds] {
674 [Geography, Fixtures and seeds] "id": "pune-medical-14023876018",
675 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Ghorpuri)",
676 [Fixtures and seeds] "category": "medical",
677 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
678 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Ghorpuri, Pune",
679 [Geography, Tuning, Fixtures and seeds] "lat": 18.539398,
680 [Geography, Tuning, Fixtures and seeds] "lon": 73.89862,
681 [Fixtures and seeds] "wheelchair": null
682 [Fixtures and seeds] },
683 [Fixtures and seeds] {
684 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
685 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Wakad)",
686 [Fixtures and seeds] "category": "medical",
687 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
688 [Geography, Fixtures and seeds, Copy candidates] "area": "Rambhau Kalate path, Wakad, Pune",
689 [Geography, Tuning, Fixtures and seeds] "lat": 18.596196,
690 [Geography, Tuning, Fixtures and seeds] "lon": 73.772089,
691 [Fixtures and seeds] "wheelchair": null
692 [Fixtures and seeds] },
693 [Fixtures and seeds] {
694 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
695 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (road)",
696 [Fixtures and seeds] "category": "medical",
697 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
698 [Geography, Fixtures and seeds] "area": "road, Pune",
699 [Geography, Tuning, Fixtures and seeds] "lat": 18.590605,
700 [Geography, Tuning, Fixtures and seeds] "lon": 73.967224,
701 [Fixtures and seeds] "wheelchair": null
702 [Fixtures and seeds] },
703 [Fixtures and seeds] {
704 [Geography, Fixtures and seeds] "id": "pune-medical-13762832051",
705 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Baner)",
706 [Fixtures and seeds] "category": "medical",
707 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
708 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
709 [Geography, Tuning, Fixtures and seeds] "lat": 18.558509,
710 [Geography, Tuning, Fixtures and seeds] "lon": 73.792299,
711 [Fixtures and seeds] "wheelchair": null
712 [Fixtures and seeds] },
713 [Fixtures and seeds] {
714 [Geography, Fixtures and seeds] "id": "pune-medical-11561312661",
715 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Aundh)",
716 [Fixtures and seeds] "category": "medical",
717 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
718 [Geography, Fixtures and seeds, Copy candidates] "area": "Nagras Road, Aundh, Pune",
719 [Geography, Tuning, Fixtures and seeds] "lat": 18.56556,
720 [Geography, Tuning, Fixtures and seeds] "lon": 73.806352,
721 [Fixtures and seeds] "wheelchair": null
722 [Fixtures and seeds] },
723 [Fixtures and seeds] {
724 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
725 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Aundh)",
726 [Fixtures and seeds] "category": "medical",
727 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
728 [Geography, Fixtures and seeds, Copy candidates] "area": "ITI Road, Aundh, Pune",
729 [Geography, Tuning, Fixtures and seeds] "lat": 18.560365,
730 [Geography, Tuning, Fixtures and seeds] "lon": 73.809374,
731 [Fixtures and seeds] "wheelchair": null
732 [Fixtures and seeds] },
733 [Fixtures and seeds] {
734 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
735 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (More Wasti)",
736 [Fixtures and seeds] "category": "medical",
737 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
738 [Geography, Fixtures and seeds, Copy candidates] "area": "Spine Road, More Wasti, Pune",
739 [Geography, Tuning, Fixtures and seeds] "lat": 18.665243,
740 [Geography, Tuning, Fixtures and seeds] "lon": 73.807968,
741 [Fixtures and seeds] "wheelchair": null
742 [Fixtures and seeds] },
743 [Fixtures and seeds] {
744 [Geography, Fixtures and seeds] "id": "pune-medical-11140231596",
745 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Nigdi)",
746 [Fixtures and seeds] "category": "medical",
747 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
748 [Geography, Fixtures and seeds, Copy candidates] "area": "Svatantryaveer Savarkar Path, Nigdi, Pune",
749 [Geography, Tuning, Fixtures and seeds] "lat": 18.655553,
750 [Geography, Tuning, Fixtures and seeds] "lon": 73.773441,
751 [Fixtures and seeds] "wheelchair": null
752 [Fixtures and seeds] },
753 [Fixtures and seeds] {
754 [Geography, Fixtures and seeds] "id": "pune-medical-11508100532",
755 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Shinde Wasti MIDC Road)",
756 [Fixtures and seeds] "category": "medical",
757 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
758 [Geography, Fixtures and seeds, Copy candidates] "area": "Shinde Wasti MIDC Road, Pune",
759 [Geography, Tuning, Fixtures and seeds] "lat": 18.648231,
760 [Geography, Tuning, Fixtures and seeds] "lon": 73.751075,
761 [Fixtures and seeds] "wheelchair": null
762 [Fixtures and seeds] },
763 [Fixtures and seeds] {
764 [Geography, Fixtures and seeds] "id": "pune-medical-10743366796",
765 [Fixtures and seeds, Copy candidates] "name": "Wellness forever (Pimple Saudagar)",
766 [Fixtures and seeds] "category": "medical",
767 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
768 [Geography, Fixtures and seeds, Copy candidates] "area": "Rahatani Road, Pimple Saudagar, Pune",
769 [Geography, Tuning, Fixtures and seeds] "lat": 18.595618,
770 [Geography, Tuning, Fixtures and seeds] "lon": 73.788104,
771 [Fixtures and seeds] "wheelchair": null
772 [Fixtures and seeds] },
773 [Fixtures and seeds] {
774 [Geography, Fixtures and seeds] "id": "pune-medical-10599713020",
775 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Blue Ridge Town)",
776 [Fixtures and seeds] "category": "medical",
777 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
778 [Geography, Fixtures and seeds, Copy candidates] "area": "Blue Ridge Road, Blue Ridge Town, Pune",
779 [Geography, Tuning, Fixtures and seeds] "lat": 18.579794,
780 [Geography, Tuning, Fixtures and seeds] "lon": 73.735898,
781 [Fixtures and seeds] "wheelchair": null
782 [Fixtures and seeds] },
783 [Fixtures and seeds] {
784 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
785 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Wakad)",
786 [Fixtures and seeds] "category": "medical",
787 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
788 [Geography, Fixtures and seeds, Copy candidates] "area": "Rambhau Kalate path, Wakad, Pune",
789 [Geography, Tuning, Fixtures and seeds] "lat": 18.595558,
790 [Geography, Tuning, Fixtures and seeds] "lon": 73.768883,
791 [Fixtures and seeds] "wheelchair": null
792 [Fixtures and seeds] },
793 [Fixtures and seeds] {
794 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
795 [Fixtures and seeds, Copy candidates] "name": "Platinum Medical Store",
796 [Fixtures and seeds] "category": "medical",
797 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
798 [Geography, Fixtures and seeds, Copy candidates] "area": "Pancard Club Road, Baner, Pune",
799 [Geography, Tuning, Fixtures and seeds] "lat": 18.558572,
800 [Geography, Tuning, Fixtures and seeds] "lon": 73.777643,
801 [Fixtures and seeds] "wheelchair": null
802 [Fixtures and seeds] },
803 [Fixtures and seeds] {
804 [Geography, Fixtures and seeds] "id": "pune-medical-359570259",
805 [Fixtures and seeds, Copy candidates] "name": "AIMS Medical Store",
806 [Fixtures and seeds] "category": "medical",
807 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
808 [Geography, Fixtures and seeds, Copy candidates] "area": "AIMS Road, Aundh, Pune",
809 [Geography, Tuning, Fixtures and seeds] "lat": 18.562883,
810 [Geography, Tuning, Fixtures and seeds] "lon": 73.810535,
811 [Fixtures and seeds] "wheelchair": null
812 [Fixtures and seeds] },
813 [Fixtures and seeds] {
814 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
815 [Fixtures and seeds, Copy candidates] "name": "Apple medical store",
816 [Fixtures and seeds] "category": "medical",
817 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
818 [Geography, Fixtures and seeds, Copy candidates] "area": "Uttamnagar road, Bavdhan Budruk, Pune",
819 [Geography, Tuning, Fixtures and seeds] "lat": 18.52199,
820 [Geography, Tuning, Fixtures and seeds] "lon": 73.765509,
821 [Fixtures and seeds] "wheelchair": null
822 [Fixtures and seeds] },
823 [Fixtures and seeds] {
824 [Geography, Fixtures and seeds] "id": "pune-medical-13380877933",
825 [Fixtures and seeds, Copy candidates] "name": "Mauli Genric Medical Store",
826 [Fixtures and seeds] "category": "medical",
827 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
828 [Geography, Fixtures and seeds, Copy candidates] "area": "Ganesh Nagar Road Bopkhel Road, Ganesh Nagar, Pune",
829 [Geography, Tuning, Fixtures and seeds] "lat": 18.588387,
830 [Geography, Tuning, Fixtures and seeds] "lon": 73.862447,
831 [Fixtures and seeds] "wheelchair": null
832 [Fixtures and seeds] },
833 [Fixtures and seeds] {
834 [Geography, Fixtures and seeds] "id": "pune-medical-13380880733",
835 [Fixtures and seeds, Copy candidates] "name": "Girnar Medical Store",
836 [Fixtures and seeds] "category": "medical",
837 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
838 [Geography, Fixtures and seeds, Copy candidates] "area": "Mudaliar Road, Somwar Peth, Pune",
839 [Geography, Tuning, Fixtures and seeds] "lat": 18.520313,
840 [Geography, Tuning, Fixtures and seeds] "lon": 73.864194,
841 [Fixtures and seeds] "wheelchair": null
842 [Fixtures and seeds] },
843 [Fixtures and seeds] {
844 [Geography, Fixtures and seeds] "id": "pune-medical-11811102805",
845 [Fixtures and seeds, Copy candidates] "name": "Maa Bhawani Medical Store",
846 [Fixtures and seeds] "category": "medical",
847 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
848 [Geography, Fixtures and seeds, Copy candidates] "area": "Mundhwa Road, Mundhwa, Pune",
849 [Geography, Tuning, Fixtures and seeds] "lat": 18.533821,
850 [Geography, Tuning, Fixtures and seeds] "lon": 73.929992,
851 [Fixtures and seeds] "wheelchair": null
852 [Fixtures and seeds] },
853 [Fixtures and seeds] {
854 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
855 [Fixtures and seeds, Copy candidates] "name": "Prime Medical General Store",
856 [Fixtures and seeds] "category": "medical",
857 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
858 [Geography, Fixtures and seeds, Copy candidates] "area": "Samartha Path, Karve Nagar, Pune",
859 [Geography, Tuning, Fixtures and seeds] "lat": 18.492998,
860 [Geography, Tuning, Fixtures and seeds] "lon": 73.825634,
861 [Fixtures and seeds] "wheelchair": null
862 [Fixtures and seeds] },
863 [Fixtures and seeds] {
864 [Geography, Fixtures and seeds] "id": "pune-medical-12040210202",
865 [Fixtures and seeds, Copy candidates] "name": "R K Medical Store",
866 [Fixtures and seeds] "category": "medical",
867 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
868 [Geography, Fixtures and seeds, Copy candidates] "area": "Pancard Club Road, Baner, Pune",
869 [Geography, Tuning, Fixtures and seeds] "lat": 18.559186,
870 [Geography, Tuning, Fixtures and seeds] "lon": 73.779255,
871 [Fixtures and seeds] "wheelchair": null
872 [Fixtures and seeds] },
873 [Fixtures and seeds] {
874 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
875 [Fixtures and seeds, Copy candidates] "name": "Shridutt Medical Store",
876 [Fixtures and seeds] "category": "medical",
877 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
878 [Geography, Fixtures and seeds, Copy candidates] "area": "Wakad Road, Vishal Nagar, Pune",
879 [Geography, Tuning, Fixtures and seeds] "lat": 18.587837,
880 [Geography, Tuning, Fixtures and seeds] "lon": 73.78408,
881 [Fixtures and seeds] "wheelchair": null
882 [Fixtures and seeds] },
883 [Fixtures and seeds] {
884 [Geography, Fixtures and seeds] "id": "pune-medical-359537135",
885 [Fixtures and seeds, Copy candidates] "name": "Hirai Sitai Medical store",
886 [Fixtures and seeds] "category": "medical",
887 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
888 [Geography, Fixtures and seeds, Copy candidates] "area": "Hinjawadi Road, Wakad Chowk, Pune",
889 [Geography, Tuning, Fixtures and seeds] "lat": 18.589819,
890 [Geography, Tuning, Fixtures and seeds] "lon": 73.751778,
891 [Fixtures and seeds] "wheelchair": null
892 [Fixtures and seeds] },
893 [Fixtures and seeds] {
894 [Geography, Fixtures and seeds] "id": "pune-medical-10690004202",
895 [Fixtures and seeds, Copy candidates] "name": "Wellness Medical Store",
896 [Fixtures and seeds] "category": "medical",
897 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
898 [Geography, Fixtures and seeds, Copy candidates] "area": "Ravet Village Road, Nigdi, Pune",
899 [Geography, Tuning, Fixtures and seeds] "lat": 18.643642,
900 [Geography, Tuning, Fixtures and seeds] "lon": 73.753979,
901 [Fixtures and seeds] "wheelchair": null
902 [Fixtures and seeds] },
903 [Fixtures and seeds] {
904 [Geography, Fixtures and seeds] "id": "pune-medical-10586157632",
905 [Fixtures and seeds, Copy candidates] "name": "Shivsai Medical Store",
906 [Fixtures and seeds] "category": "medical",
907 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
908 [Geography, Fixtures and seeds, Copy candidates] "area": "Gahunje - Mukai Chowk Kiwale - Ravet Road, Pune",
909 [Geography, Tuning, Fixtures and seeds] "lat": 18.657489,
910 [Geography, Tuning, Fixtures and seeds] "lon": 73.722353,
911 [Fixtures and seeds] "wheelchair": null
912 [Fixtures and seeds] },
913 [Fixtures and seeds] {
914 [Geography, Fixtures and seeds] "id": "pune-medical-10790276614",
915 [Fixtures and seeds, Copy candidates] "name": "Prime medical and general store",
916 [Fixtures and seeds] "category": "medical",
917 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
918 [Geography, Fixtures and seeds, Copy candidates] "area": "Sakhare Vasti Road, Hinjawadi, Pune",
919 [Geography, Tuning, Fixtures and seeds] "lat": 18.590439,
920 [Geography, Tuning, Fixtures and seeds] "lon": 73.740689,
921 [Fixtures and seeds] "wheelchair": null
922 [Fixtures and seeds] },
923 [Fixtures and seeds] {
924 [Geography, Fixtures and seeds] "id": "pune-medical-10660530642",
925 [Fixtures and seeds, Copy candidates] "name": "Smart Care Medical Store",
926 [Fixtures and seeds] "category": "medical",
927 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
928 [Geography, Fixtures and seeds, Copy candidates] "area": "Rajyog Colony Road, Nigdi, Pune",
929 [Geography, Tuning, Fixtures and seeds] "lat": 18.644332,
930 [Geography, Tuning, Fixtures and seeds] "lon": 73.757041,
931 [Fixtures and seeds] "wheelchair": null
932 [Fixtures and seeds] },
933 [Fixtures and seeds] {
934 [Geography, Fixtures and seeds] "id": "pune-medical-13404196986",
935 [Fixtures and seeds, Copy candidates] "name": "Shivsai Medical & General store",
936 [Fixtures and seeds] "category": "medical",
937 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
938 [Geography, Fixtures and seeds, Copy candidates] "area": "Gahunje - Mukai Chowk Kiwale - Ravet Road, Pune",
939 [Geography, Tuning, Fixtures and seeds] "lat": 18.658068,
940 [Geography, Tuning, Fixtures and seeds] "lon": 73.721516,
941 [Fixtures and seeds] "wheelchair": null
942 [Fixtures and seeds] },
943 [Fixtures and seeds] {
944 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restroom-v-[REDACTED phone]",
945 [Fixtures and seeds, Copy candidates] "name": "Sulabh Shauchalaya Sankul",
946 [Fixtures and seeds] "category": "restroom",
947 [Fixtures and seeds] "categoryLabel": "Restroom",
948 [Geography, Fixtures and seeds, Copy candidates] "area": "Congress Bhavan Path, Mangalwar Peth, Pune",
949 [Geography, Tuning, Fixtures and seeds] "lat": 18.523169,
950 [Geography, Tuning, Fixtures and seeds] "lon": 73.854766,
951 [Fixtures and seeds] "wheelchair": null
952 [Fixtures and seeds] },
953 [Fixtures and seeds] {
954 [Geography, Fixtures and seeds] "id": "pune-restroom-v-13429998538",
955 [Fixtures and seeds, Copy candidates] "name": "Swargate Public Restroom",
956 [Fixtures and seeds] "category": "restroom",
957 [Fixtures and seeds] "categoryLabel": "Restroom",
958 [Geography, Fixtures and seeds, Copy candidates] "area": "Swargate MSRTC Bus Stand Road, Swargate, Pune",
959 [Geography, Tuning, Fixtures and seeds] "lat": 18.499977,
960 [Geography, Tuning, Fixtures and seeds] "lon": 73.859029,
961 [Fixtures and seeds] "wheelchair": null
962 [Fixtures and seeds] },
963 [Fixtures and seeds] {
964 [Geography, Fixtures and seeds] "id": "pune-restroom-v-53272975",
965 [Fixtures and seeds, Copy candidates] "name": "Sarasbaug Public Restroom",
966 [Fixtures and seeds] "category": "restroom",
967 [Fixtures and seeds] "categoryLabel": "Restroom",
968 [Geography, Fixtures and seeds] "area": "Swargate, Pune",
969 [Geography, Tuning, Fixtures and seeds] "lat": 18.500495,
970 [Geography, Tuning, Fixtures and seeds] "lon": 73.852904,
971 [Fixtures and seeds] "wheelchair": null
972 [Fixtures and seeds] },
973 [Fixtures and seeds] {
974 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restroom-v-[REDACTED phone]",
975 [Fixtures and seeds, Copy candidates] "name": "Sambhaji Park Public Restroom",
976 [Fixtures and seeds] "category": "restroom",
977 [Fixtures and seeds] "categoryLabel": "Restroom",
978 [Geography, Fixtures and seeds, Copy candidates] "area": "Shaniwar Peth, Pune",
979 [Geography, Tuning, Fixtures and seeds] "lat": 18.520666,
980 [Geography, Tuning, Fixtures and seeds] "lon": 73.847215,
981 [Fixtures and seeds] "wheelchair": null
982 [Fixtures and seeds] },
983 [Fixtures and seeds] {
984 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restroom-v-[REDACTED phone]",
985 [Fixtures and seeds, Copy candidates] "name": "Shaniwar Wada Public Restroom",
986 [Fixtures and seeds] "category": "restroom",
987 [Fixtures and seeds] "categoryLabel": "Restroom",
988 [Geography, Fixtures and seeds, Copy candidates] "area": "Shivaji Road, Kasba Peth, Pune",
989 [Geography, Tuning, Fixtures and seeds] "lat": 18.519383,
990 [Geography, Tuning, Fixtures and seeds] "lon": 73.855357,
991 [Fixtures and seeds] "wheelchair": null
992 [Fixtures and seeds] },
993 [Fixtures and seeds] {
994 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restroom-v-[REDACTED phone]",
995 [Fixtures and seeds, Copy candidates] "name": "Kamala Nehru Park Public Restroom",
996 [Fixtures and seeds] "category": "restroom",
997 [Fixtures and seeds] "categoryLabel": "Restroom",
998 [Geography, Fixtures and seeds, Copy candidates] "area": "Deccan Gymkhana, Pune",
999 [Geography, Tuning, Fixtures and seeds] "lat": 18.517196,
1000 [Geography, Tuning, Fixtures and seeds] "lon": 73.834846,
1001 [Fixtures and seeds] "wheelchair": null
1002 [Fixtures and seeds] },
1003 [Fixtures and seeds] {
1004 [Geography, Fixtures and seeds] "id": "pune-parking-v-217431357",
1005 [Fixtures and seeds, Copy candidates] "name": "Jangli Maharaj Path Parking",
1006 [Fixtures and seeds] "category": "parking",
1007 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
1008 [Geography, Fixtures and seeds, Copy candidates] "area": "Jangli Maharaj Path, Deccan Gymkhana, Pune",
1009 [Geography, Tuning, Fixtures and seeds] "lat": 18.519123,
1010 [Geography, Tuning, Fixtures and seeds] "lon": 73.845096,
1011 [Fixtures and seeds] "wheelchair": null
1012 [Fixtures and seeds] },
1013 [Fixtures and seeds] {
1014 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-parking-v-[REDACTED phone]",
1015 [Fixtures and seeds, Copy candidates] "name": "FC Road Parking",
1016 [Fixtures and seeds] "category": "parking",
1017 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
1018 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Krushna Gokhale Path, Deccan Gymkhana, Pune",
1019 [Geography, Tuning, Fixtures and seeds] "lat": 18.522094,
1020 [Geography, Tuning, Fixtures and seeds] "lon": 73.841219,
1021 [Fixtures and seeds] "wheelchair": null
1022 [Fixtures and seeds] },
1023 [Fixtures and seeds] {
1024 [Geography, Fixtures and seeds] "id": "pune-parking-v-169256025",
1025 [Fixtures and seeds, Copy candidates] "name": "Phoenix Avenue of Stars Parking",
1026 [Fixtures and seeds] "category": "parking",
1027 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
1028 [Geography, Fixtures and seeds, Copy candidates] "area": "Viman Nagar Road, Ward 12, Pune",
1029 [Geography, Tuning, Fixtures and seeds] "lat": 18.562043,
1030 [Geography, Tuning, Fixtures and seeds] "lon": 73.916663,
1031 [Fixtures and seeds] "wheelchair": null
1032 [Fixtures and seeds] },
1033 [Fixtures and seeds] {
1034 [Geography, Fixtures and seeds] "id": "pune-parking-v-168423947",
1035 [Fixtures and seeds, Copy candidates] "name": "Kumar Pacific Mall Parking",
1036 [Fixtures and seeds] "category": "parking",
1037 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
1038 [Geography, Fixtures and seeds, Copy candidates] "area": "Jagannath Shankarsheth Marg, Mukund Nagar, Pune",
1039 [Geography, Tuning, Fixtures and seeds] "lat": 18.501249,
1040 [Geography, Tuning, Fixtures and seeds] "lon": 73.872373,
1041 [Fixtures and seeds] "wheelchair": null
1042 [Fixtures and seeds] },
1043 [Fixtures and seeds] {
1044 [Geography, Fixtures and seeds] "id": "pune-parking-v-5351394",
1045 [Fixtures and seeds, Copy candidates] "name": "Westend Mall Parking",
1046 [Fixtures and seeds] "category": "parking",
1047 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
1048 [Geography, Fixtures and seeds, Copy candidates] "area": "Mahadji Shinde Marg, Aundh, Pune",
1049 [Geography, Tuning, Fixtures and seeds] "lat": 18.561655,
1050 [Geography, Tuning, Fixtures and seeds] "lon": 73.806819,
1051 [Fixtures and seeds] "wheelchair": null
1052 [Fixtures and seeds] },
1053 [Fixtures and seeds] {
1054 [Geography, Fixtures and seeds] "id": "pune-restaurant-v-11370975969",
1055 [Fixtures and seeds, Copy candidates] "name": "Durvankur Dining Hall",
1056 [Fixtures and seeds] "category": "restaurant",
1057 [Fixtures and seeds] "categoryLabel": "Restaurant",
1058 [Geography, Fixtures and seeds, Copy candidates] "area": "Lokmanya Tilak Marg, Navi Peth, Pune",
1059 [Geography, Tuning, Fixtures and seeds] "lat": 18.51069,
1060 [Geography, Tuning, Fixtures and seeds] "lon": 73.846116,
1061 [Fixtures and seeds] "wheelchair": null
1062 [Fixtures and seeds] },
1063 [Fixtures and seeds] {
1064 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-v-[REDACTED phone]",
1065 [Fixtures and seeds, Copy candidates] "name": "Sujata Mastani",
1066 [Fixtures and seeds] "category": "restaurant",
1067 [Fixtures and seeds] "categoryLabel": "Restaurant",
1068 [Geography, Fixtures and seeds, Copy candidates] "area": "Ravjimama Kondhakar Path, Shukrawar Peth, Pune",
1069 [Geography, Tuning, Fixtures and seeds] "lat": 18.511737,
1070 [Geography, Tuning, Fixtures and seeds] "lon": 73.852053,
1071 [Fixtures and seeds] "wheelchair": null
1072 [Fixtures and seeds] },
1073 [Fixtures and seeds] {
1074 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-v-[REDACTED phone]",
1075 [Fixtures and seeds, Copy candidates] "name": "Malaka Spice",
1076 [Fixtures and seeds] "category": "restaurant",
1077 [Fixtures and seeds] "categoryLabel": "Restaurant",
1078 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane 5, Ghorpuri, Pune",
1079 [Geography, Tuning, Fixtures and seeds] "lat": 18.537433,
1080 [Geography, Tuning, Fixtures and seeds] "lon": 73.897337,
1081 [Fixtures and seeds] "wheelchair": null
1082 [Fixtures and seeds] },
1083 [Fixtures and seeds] {
1084 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-v-[REDACTED phone]",
1085 [Fixtures and seeds, Copy candidates] "name": "Barbeque Nation",
1086 [Fixtures and seeds] "category": "restaurant",
1087 [Fixtures and seeds] "categoryLabel": "Restaurant",
1088 [Geography, Fixtures and seeds, Copy candidates] "area": "Palace View Road, Kalyani Nagar, Pune",
1089 [Geography, Tuning, Fixtures and seeds] "lat": 18.552494,
1090 [Geography, Tuning, Fixtures and seeds] "lon": 73.899794,
1091 [Fixtures and seeds] "wheelchair": null
1092 [Fixtures and seeds] },
1093 [Fixtures and seeds] {
1094 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-v-[REDACTED phone]",
1095 [Fixtures and seeds, Copy candidates] "name": "Mainland China",
1096 [Fixtures and seeds] "category": "restaurant",
1097 [Fixtures and seeds] "categoryLabel": "Restaurant",
1098 [Geography, Fixtures and seeds, Copy candidates] "area": "Bharatiya Vidyabhavan Marg, Model Colony, Pune",
1099 [Geography, Tuning, Fixtures and seeds] "lat": 18.531427,
1100 [Geography, Tuning, Fixtures and seeds] "lon": 73.829361,
1101 [Fixtures and seeds] "wheelchair": null
1102 [Fixtures and seeds] },
1103 [Fixtures and seeds] {
1104 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-[REDACTED phone]",
1105 [Fixtures and seeds, Copy candidates] "name": "Four Seasons Restaurant & Bar",
1106 [Fixtures and seeds] "category": "restaurant",
1107 [Fixtures and seeds] "categoryLabel": "Restaurant",
1108 [Geography, Fixtures and seeds, Copy candidates] "area": "Narayandas Nagindas Gandhi Path, Erandwane, Pune",
1109 [Geography, Tuning, Fixtures and seeds] "lat": 18.503674,
1110 [Geography, Tuning, Fixtures and seeds] "lon": 73.821561,
1111 [Fixtures and seeds] "wheelchair": null
1112 [Fixtures and seeds] },
1113 [Fixtures and seeds] {
1114 [Geography, Fixtures and seeds] "id": "pune-restaurant-14092938401",
1115 [Fixtures and seeds, Copy candidates] "name": "Flaverse multicuisine restaurant",
1116 [Fixtures and seeds] "category": "restaurant",
1117 [Fixtures and seeds] "categoryLabel": "Restaurant",
1118 [Geography, Fixtures and seeds, Copy candidates] "area": "Gandhibhavan Road, Karve Nagar, Pune",
1119 [Geography, Tuning, Fixtures and seeds] "lat": 18.495451,
1120 [Geography, Tuning, Fixtures and seeds] "lon": 73.811371,
1121 [Fixtures and seeds] "wheelchair": null
1122 [Fixtures and seeds] },
1123 [Fixtures and seeds] {
1124 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-[REDACTED phone]",
1125 [Fixtures and seeds, Copy candidates] "name": "Sudit Su's Chinese Restaurant",
1126 [Fixtures and seeds] "category": "restaurant",
1127 [Fixtures and seeds] "categoryLabel": "Restaurant",
1128 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane 3, Karve Nagar, Pune",
1129 [Geography, Tuning, Fixtures and seeds] "lat": 18.49517,
1130 [Geography, Tuning, Fixtures and seeds] "lon": 73.812367,
1131 [Fixtures and seeds] "wheelchair": null
1132 [Fixtures and seeds] },
1133 [Fixtures and seeds] {
1134 [Geography, Fixtures and seeds] "id": "pune-restaurant-14002239530",
1135 [Fixtures and seeds, Copy candidates] "name": "Acai Kothrud",
1136 [Fixtures and seeds] "category": "restaurant",
1137 [Fixtures and seeds] "categoryLabel": "Restaurant",
1138 [Geography, Fixtures and seeds, Copy candidates] "area": "Uttamchand Mukunddas Gandhi Path, Karve Nagar, Pune",
1139 [Geography, Tuning, Fixtures and seeds] "lat": 18.498898,
1140 [Geography, Tuning, Fixtures and seeds] "lon": 73.820676,
1141 [Fixtures and seeds] "wheelchair": null
1142 [Fixtures and seeds] },
1143 [Fixtures and seeds] {
1144 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-[REDACTED phone]",
1145 [Geography, Fixtures and seeds, Copy candidates] "name": "Toscano Pune Koregaon Park",
1146 [Fixtures and seeds] "category": "restaurant",
1147 [Fixtures and seeds] "categoryLabel": "Restaurant",
1148 [Geography, Fixtures and seeds, Copy candidates] "area": "South Main Road, Ghorpuri, Pune",
1149 [Geography, Tuning, Fixtures and seeds] "lat": 18.532986,
1150 [Geography, Tuning, Fixtures and seeds] "lon": 73.896817,
1151 [Fixtures and seeds] "wheelchair": null
1152 [Fixtures and seeds] },
1153 [Fixtures and seeds] {
1154 [Geography, Fixtures and seeds] "id": "pune-restaurant-11744761288",
1155 [Fixtures and seeds, Copy candidates] "name": "Effingut Koregaon Park",
1156 [Fixtures and seeds] "category": "restaurant",
1157 [Fixtures and seeds] "categoryLabel": "Restaurant",
1158 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane Number 9, Ghorpuri, Pune",
1159 [Geography, Tuning, Fixtures and seeds] "lat": 18.534032,
1160 [Geography, Tuning, Fixtures and seeds] "lon": 73.898504,
1161 [Fixtures and seeds] "wheelchair": null
1162 [Fixtures and seeds] },
1163 [Fixtures and seeds] {
1164 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-[REDACTED phone]",
1165 [Fixtures and seeds, Copy candidates] "name": "The White House Restaurant",
1166 [Fixtures and seeds] "category": "restaurant",
1167 [Fixtures and seeds] "categoryLabel": "Restaurant",
1168 [Geography, Fixtures and seeds, Copy candidates] "area": "Aundh-Baner Link Road, Aundh, Pune",
1169 [Geography, Tuning, Fixtures and seeds] "lat": 18.565356,
1170 [Geography, Tuning, Fixtures and seeds] "lon": 73.799087,
1171 [Fixtures and seeds] "wheelchair": null
1172 [Fixtures and seeds] },
1173 [Fixtures and seeds] {
1174 [Geography, Fixtures and seeds] "id": "pune-restaurant-12871485519",
1175 [Fixtures and seeds, Copy candidates] "name": "Signature Bar and Restaurant",
1176 [Fixtures and seeds] "category": "restaurant",
1177 [Fixtures and seeds] "categoryLabel": "Restaurant",
1178 [Geography, Fixtures and seeds, Copy candidates] "area": "Popatrao Nathuji Kalamkar Path, Baner, Pune",
1179 [Geography, Tuning, Fixtures and seeds] "lat": 18.564484,
1180 [Geography, Tuning, Fixtures and seeds] "lon": 73.783165,
1181 [Fixtures and seeds] "wheelchair": null
1182 [Fixtures and seeds] },
1183 [Fixtures and seeds] {
1184 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-[REDACTED phone]",
1185 [Fixtures and seeds, Copy candidates] "name": "Hotel Nilayam Family Restaurant",
1186 [Fixtures and seeds] "category": "restaurant",
1187 [Fixtures and seeds] "categoryLabel": "Restaurant",
1188 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
1189 [Geography, Tuning, Fixtures and seeds] "lat": 18.559645,
1190 [Geography, Tuning, Fixtures and seeds] "lon": 73.790038,
1191 [Fixtures and seeds] "wheelchair": null
1192 [Fixtures and seeds] },
1193 [Fixtures and seeds] {
1194 [Geography, Fixtures and seeds] "id": "pune-restaurant-359809508",
1195 [Fixtures and seeds, Copy candidates] "name": "Green Park Restaurant",
1196 [Fixtures and seeds] "category": "restaurant",
1197 [Fixtures and seeds] "categoryLabel": "Restaurant",
1198 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Aundh, Pune",
1199 [Geography, Tuning, Fixtures and seeds] "lat": 18.550926,
1200 [Geography, Tuning, Fixtures and seeds] "lon": 73.804056,
1201 [Fixtures and seeds] "wheelchair": null
1202 [Fixtures and seeds] },
1203 [Fixtures and seeds] {
1204 [Geography, Fixtures and seeds] "id": "pune-restaurant-13598173720",
1205 [Fixtures and seeds, Copy candidates] "name": "Sindh Colony Baner Road",
1206 [Fixtures and seeds] "category": "restaurant",
1207 [Fixtures and seeds] "categoryLabel": "Restaurant",
1208 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Aundh, Pune",
1209 [Geography, Tuning, Fixtures and seeds] "lat": 18.54813,
1210 [Geography, Tuning, Fixtures and seeds] "lon": 73.814582,
1211 [Fixtures and seeds] "wheelchair": null
1212 [Fixtures and seeds] },
1213 [Fixtures and seeds] {
1214 [Geography, Fixtures and seeds] "id": "pune-restaurant-13629200606",
1215 [Fixtures and seeds, Copy candidates] "name": "Vrundavan Restaurant And SK Mutton Khanaval",
1216 [Fixtures and seeds] "category": "restaurant",
1217 [Fixtures and seeds] "categoryLabel": "Restaurant",
1218 [Geography, Fixtures and seeds, Copy candidates] "area": "Hadapsar - Manjari Road, Gopalpatti, Pune",
1219 [Geography, Tuning, Fixtures and seeds] "lat": 18.504459,
1220 [Geography, Tuning, Fixtures and seeds] "lon": 73.955445,
1221 [Fixtures and seeds] "wheelchair": null
1222 [Fixtures and seeds] },
1223 [Fixtures and seeds] {
1224 [Geography, Fixtures and seeds] "id": "pune-cafe-359811033",
1225 [Fixtures and seeds, Copy candidates] "name": "Comics and Bricks Cafe",
1226 [Fixtures and seeds] "category": "cafe",
1227 [Fixtures and seeds] "categoryLabel": "Cafe",
1228 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Ghorpuri, Pune",
1229 [Geography, Tuning, Fixtures and seeds] "lat": 18.539578,
1230 [Geography, Tuning, Fixtures and seeds] "lon": 73.897543,
1231 [Fixtures and seeds] "wheelchair": null
1232 [Fixtures and seeds] },
1233 [Fixtures and seeds] {
1234 [Geography, Fixtures and seeds] "id": "pune-cafe-11733843877",
1235 [Fixtures and seeds, Copy candidates] "name": "The Burger Barn Cafe",
1236 [Fixtures and seeds] "category": "cafe",
1237 [Fixtures and seeds] "categoryLabel": "Cafe",
1238 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane Number 6/1, Ghorpuri, Pune",
1239 [Geography, Tuning, Fixtures and seeds] "lat": 18.53762,
1240 [Geography, Tuning, Fixtures and seeds] "lon": 73.898815,
1241 [Fixtures and seeds] "wheelchair": null
1242 [Fixtures and seeds] },
1243 [Fixtures and seeds] {
1244 [Geography, Fixtures and seeds] "id": "pune-cafe-10117710443",
1245 [Fixtures and seeds, Copy candidates] "name": "Naughty Angel Cafe",
1246 [Fixtures and seeds] "category": "cafe",
1247 [Fixtures and seeds] "categoryLabel": "Cafe",
1248 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane 8, Ghorpuri, Pune",
1249 [Geography, Tuning, Fixtures and seeds] "lat": 18.536462,
1250 [Geography, Tuning, Fixtures and seeds] "lon": 73.899591,
1251 [Fixtures and seeds] "wheelchair": null
1252 [Fixtures and seeds] },
1253 [Fixtures and seeds] {
1254 [Geography, Fixtures and seeds] "id": "pune-cafe-13955727790",
1255 [Fixtures and seeds, Copy candidates] "name": "Amato Dessert Cafe",
1256 [Fixtures and seeds] "category": "cafe",
1257 [Fixtures and seeds] "categoryLabel": "Cafe",
1258 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane No 7, Ghorpuri, Pune",
1259 [Geography, Tuning, Fixtures and seeds] "lat": 18.537472,
1260 [Geography, Tuning, Fixtures and seeds] "lon": 73.899912,
1261 [Fixtures and seeds] "wheelchair": null
1262 [Fixtures and seeds] },
1263 [Fixtures and seeds] {
1264 [Geography, Fixtures and seeds] "id": "pune-cafe-11726905574",
1265 [Fixtures and seeds, Copy candidates] "name": "Grandmama's Cafe",
1266 [Fixtures and seeds] "category": "cafe",
1267 [Fixtures and seeds] "categoryLabel": "Cafe",
1268 [Geography, Fixtures and seeds, Copy candidates] "area": "South Main Road, Ghorpuri, Pune",
1269 [Geography, Tuning, Fixtures and seeds] "lat": 18.532968,
1270 [Geography, Tuning, Fixtures and seeds] "lon": 73.897863,
1271 [Fixtures and seeds] "wheelchair": null
1272 [Fixtures and seeds] },
1273 [Fixtures and seeds] {
1274 [Geography, Fixtures and seeds] "id": "pune-cafe-10704253285",
1275 [Fixtures and seeds, Copy candidates] "name": "Stories cafe",
1276 [Fixtures and seeds] "category": "cafe",
1277 [Fixtures and seeds] "categoryLabel": "Cafe",
1278 [Geography, Fixtures and seeds, Copy candidates] "area": "South Main Road, Ghorpuri, Pune",
1279 [Geography, Tuning, Fixtures and seeds] "lat": 18.532871,
1280 [Geography, Tuning, Fixtures and seeds] "lon": 73.895533,
1281 [Fixtures and seeds] "wheelchair": null
1282 [Fixtures and seeds] },
1283 [Fixtures and seeds] {
1284 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1285 [Fixtures and seeds, Copy candidates] "name": "Yogi Tree Cafe",
1286 [Fixtures and seeds] "category": "cafe",
1287 [Fixtures and seeds] "categoryLabel": "Cafe",
1288 [Geography, Fixtures and seeds, Copy candidates] "area": "A Lane, Ghorpuri, Pune",
1289 [Geography, Tuning, Fixtures and seeds] "lat": 18.541253,
1290 [Geography, Tuning, Fixtures and seeds] "lon": 73.887653,
1291 [Fixtures and seeds] "wheelchair": null
1292 [Fixtures and seeds] },
1293 [Fixtures and seeds] {
1294 [Geography, Fixtures and seeds] "id": "pune-cafe-11726884922",
1295 [Fixtures and seeds, Copy candidates] "name": "Casa Del Queso - Cafe & Cheese House",
1296 [Fixtures and seeds] "category": "cafe",
1297 [Fixtures and seeds] "categoryLabel": "Cafe",
1298 [Geography, Fixtures and seeds, Copy candidates] "area": "South Main Road, Ghorpuri, Pune",
1299 [Geography, Tuning, Fixtures and seeds] "lat": 18.532764,
1300 [Geography, Tuning, Fixtures and seeds] "lon": 73.897535,
1301 [Fixtures and seeds] "wheelchair": null
1302 [Fixtures and seeds] },
1303 [Fixtures and seeds] {
1304 [Geography, Fixtures and seeds] "id": "pune-cafe-14023892170",
1305 [Fixtures and seeds, Copy candidates] "name": "Wildbean Cafe",
1306 [Fixtures and seeds] "category": "cafe",
1307 [Fixtures and seeds] "categoryLabel": "Cafe",
1308 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Ghorpuri, Pune",
1309 [Geography, Tuning, Fixtures and seeds] "lat": 18.539217,
1310 [Geography, Tuning, Fixtures and seeds] "lon": 73.897658,
1311 [Fixtures and seeds] "wheelchair": null
1312 [Fixtures and seeds] },
1313 [Fixtures and seeds] {
1314 [Geography, Fixtures and seeds] "id": "pune-cafe-14023883938",
1315 [Fixtures and seeds, Copy candidates] "name": "The Voyage Cafe",
1316 [Fixtures and seeds] "category": "cafe",
1317 [Fixtures and seeds] "categoryLabel": "Cafe",
1318 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Ghorpuri, Pune",
1319 [Geography, Tuning, Fixtures and seeds] "lat": 18.539503,
1320 [Geography, Tuning, Fixtures and seeds] "lon": 73.897604,
1321 [Fixtures and seeds] "wheelchair": null
1322 [Fixtures and seeds] },
1323 [Fixtures and seeds] {
1324 [Geography, Fixtures and seeds] "id": "pune-cafe-667287796",
1325 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Ghorpuri)",
1326 [Fixtures and seeds] "category": "cafe",
1327 [Fixtures and seeds] "categoryLabel": "Cafe",
1328 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Ghorpuri, Pune",
1329 [Geography, Tuning, Fixtures and seeds] "lat": 18.539582,
1330 [Geography, Tuning, Fixtures and seeds] "lon": 73.887042,
1331 [Fixtures and seeds] "wheelchair": null
1332 [Fixtures and seeds] },
1333 [Fixtures and seeds] {
1334 [Geography, Fixtures and seeds] "id": "pune-cafe-479980729",
1335 [Fixtures and seeds, Copy candidates] "name": "Waari Cafe",
1336 [Fixtures and seeds] "category": "cafe",
1337 [Fixtures and seeds] "categoryLabel": "Cafe",
1338 [Geography, Fixtures and seeds, Copy candidates] "area": "Pu. Bha. Bhave Path, Erandwane, Pune",
1339 [Geography, Tuning, Fixtures and seeds] "lat": 18.506404,
1340 [Geography, Tuning, Fixtures and seeds] "lon": 73.821082,
1341 [Fixtures and seeds] "wheelchair": null
1342 [Fixtures and seeds] },
1343 [Fixtures and seeds] {
1344 [Geography, Fixtures and seeds] "id": "pune-cafe-12176140939",
1345 [Fixtures and seeds, Copy candidates] "name": "Durga Cafe (Warje)",
1346 [Fixtures and seeds] "category": "cafe",
1347 [Fixtures and seeds] "categoryLabel": "Cafe",
1348 [Geography, Fixtures and seeds, Copy candidates] "area": "Shrikant Thackeray Path, Warje, Pune",
1349 [Geography, Tuning, Fixtures and seeds] "lat": 18.496783,
1350 [Geography, Tuning, Fixtures and seeds] "lon": 73.802281,
1351 [Fixtures and seeds] "wheelchair": null
1352 [Fixtures and seeds] },
1353 [Fixtures and seeds] {
1354 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1355 [Fixtures and seeds, Copy candidates] "name": "Cafe Delight",
1356 [Fixtures and seeds] "category": "cafe",
1357 [Fixtures and seeds] "categoryLabel": "Cafe",
1358 [Geography, Fixtures and seeds, Copy candidates] "area": "Vishwashanti Marg, Erandwane, Pune",
1359 [Geography, Tuning, Fixtures and seeds] "lat": 18.515133,
1360 [Geography, Tuning, Fixtures and seeds] "lon": 73.81543,
1361 [Fixtures and seeds] "wheelchair": null
1362 [Fixtures and seeds] },
1363 [Fixtures and seeds] {
1364 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1365 [Fixtures and seeds, Copy candidates] "name": "Cafe Eastwood",
1366 [Fixtures and seeds] "category": "cafe",
1367 [Fixtures and seeds] "categoryLabel": "Cafe",
1368 [Geography, Fixtures and seeds, Copy candidates] "area": "Kothrud, Karve Nagar, Pune",
1369 [Geography, Tuning, Fixtures and seeds] "lat": 18.498718,
1370 [Geography, Tuning, Fixtures and seeds] "lon": 73.819327,
1371 [Fixtures and seeds] "wheelchair": null
1372 [Fixtures and seeds] },
1373 [Fixtures and seeds] {
1374 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1375 [Fixtures and seeds, Copy candidates] "name": "cafe durga (Erandwane)",
1376 [Fixtures and seeds] "category": "cafe",
1377 [Fixtures and seeds] "categoryLabel": "Cafe",
1378 [Geography, Fixtures and seeds, Copy candidates] "area": "Vishwashanti Marg, Erandwane, Pune",
1379 [Geography, Tuning, Fixtures and seeds] "lat": 18.515505,
1380 [Geography, Tuning, Fixtures and seeds] "lon": 73.815502,
1381 [Fixtures and seeds] "wheelchair": null
1382 [Fixtures and seeds] },
1383 [Fixtures and seeds] {
1384 [Geography, Fixtures and seeds] "id": "pune-cafe-14092921601",
1385 [Fixtures and seeds, Copy candidates] "name": "Cafe Ashlight",
1386 [Fixtures and seeds] "category": "cafe",
1387 [Fixtures and seeds] "categoryLabel": "Cafe",
1388 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane 10, Karve Nagar, Pune",
1389 [Geography, Tuning, Fixtures and seeds] "lat": 18.495658,
1390 [Geography, Tuning, Fixtures and seeds] "lon": 73.810489,
1391 [Fixtures and seeds] "wheelchair": null
1392 [Fixtures and seeds] },
1393 [Fixtures and seeds] {
1394 [Geography, Fixtures and seeds] "id": "pune-cafe-14092906801",
1395 [Fixtures and seeds, Copy candidates] "name": "Durga cafe (Karve Nagar)",
1396 [Fixtures and seeds] "category": "cafe",
1397 [Fixtures and seeds] "categoryLabel": "Cafe",
1398 [Geography, Fixtures and seeds, Copy candidates] "area": "Gandhibhavan Road, Karve Nagar, Pune",
1399 [Geography, Tuning, Fixtures and seeds] "lat": 18.495462,
1400 [Geography, Tuning, Fixtures and seeds] "lon": 73.810266,
1401 [Fixtures and seeds] "wheelchair": null
1402 [Fixtures and seeds] },
1403 [Fixtures and seeds] {
1404 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1405 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Bavdhan)",
1406 [Fixtures and seeds] "category": "cafe",
1407 [Fixtures and seeds] "categoryLabel": "Cafe",
1408 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane 10, Bavdhan, Pune",
1409 [Geography, Tuning, Fixtures and seeds] "lat": 18.50845,
1410 [Geography, Tuning, Fixtures and seeds] "lon": 73.795336,
1411 [Fixtures and seeds] "wheelchair": null
1412 [Fixtures and seeds] },
1413 [Fixtures and seeds] {
1414 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1415 [Fixtures and seeds, Copy candidates] "name": "Community cafe",
1416 [Fixtures and seeds] "category": "cafe",
1417 [Fixtures and seeds] "categoryLabel": "Cafe",
1418 [Geography, Fixtures and seeds, Copy candidates] "area": "Rambaug Colony Road, Erandwane, Pune",
1419 [Geography, Tuning, Fixtures and seeds] "lat": 18.510903,
1420 [Geography, Tuning, Fixtures and seeds] "lon": 73.81554,
1421 [Fixtures and seeds] "wheelchair": null
1422 [Fixtures and seeds] },
1423 [Fixtures and seeds] {
1424 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1425 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Bavdhan)",
1426 [Fixtures and seeds] "category": "cafe",
1427 [Fixtures and seeds] "categoryLabel": "Cafe",
1428 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Bavdhan, Pune",
1429 [Geography, Tuning, Fixtures and seeds] "lat": 18.50811,
1430 [Geography, Tuning, Fixtures and seeds] "lon": 73.78846,
1431 [Fixtures and seeds] "wheelchair": null
1432 [Fixtures and seeds] },
1433 [Fixtures and seeds] {
1434 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1435 [Fixtures and seeds, Copy candidates] "name": "Chaat Cafe",
1436 [Fixtures and seeds] "category": "cafe",
1437 [Fixtures and seeds] "categoryLabel": "Cafe",
1438 [Geography, Fixtures and seeds, Copy candidates] "area": "G. A. Kulkarni Path, Erandwane, Pune",
1439 [Geography, Tuning, Fixtures and seeds] "lat": 18.501322,
1440 [Geography, Tuning, Fixtures and seeds] "lon": 73.822182,
1441 [Fixtures and seeds] "wheelchair": null
1442 [Fixtures and seeds] },
1443 [Fixtures and seeds] {
1444 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1445 [Fixtures and seeds, Copy candidates] "name": "Cafe Durga (Erandwane)",
1446 [Fixtures and seeds] "category": "cafe",
1447 [Fixtures and seeds] "categoryLabel": "Cafe",
1448 [Geography, Fixtures and seeds, Copy candidates] "area": "Pu. Bha. Bhave Path, Erandwane, Pune",
1449 [Geography, Tuning, Fixtures and seeds] "lat": 18.506024,
1450 [Geography, Tuning, Fixtures and seeds] "lon": 73.817776,
1451 [Fixtures and seeds] "wheelchair": null
1452 [Fixtures and seeds] },
1453 [Fixtures and seeds] {
1454 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1455 [Fixtures and seeds, Copy candidates] "name": "Cafe Cofee Day",
1456 [Fixtures and seeds] "category": "cafe",
1457 [Fixtures and seeds] "categoryLabel": "Cafe",
1458 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Bavdhan, Pune",
1459 [Geography, Tuning, Fixtures and seeds] "lat": 18.508647,
1460 [Geography, Tuning, Fixtures and seeds] "lon": 73.789635,
1461 [Fixtures and seeds] "wheelchair": null
1462 [Fixtures and seeds] },
1463 [Fixtures and seeds] {
1464 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1465 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Erandwane)",
1466 [Fixtures and seeds] "category": "cafe",
1467 [Fixtures and seeds] "categoryLabel": "Cafe",
1468 [Geography, Fixtures and seeds, Copy candidates] "area": "Vishwashanti Marg, Erandwane, Pune",
1469 [Geography, Tuning, Fixtures and seeds] "lat": 18.513701,
1470 [Geography, Tuning, Fixtures and seeds] "lon": 73.815541,
1471 [Fixtures and seeds] "wheelchair": null
1472 [Fixtures and seeds] },
1473 [Fixtures and seeds] {
1474 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1475 [Fixtures and seeds, Copy candidates] "name": "The Brown Cafe",
1476 [Fixtures and seeds] "category": "cafe",
1477 [Fixtures and seeds] "categoryLabel": "Cafe",
1478 [Geography, Fixtures and seeds, Copy candidates] "area": "Gandhibhavan Marg, Warje, Pune",
1479 [Geography, Tuning, Fixtures and seeds] "lat": 18.500938,
1480 [Geography, Tuning, Fixtures and seeds] "lon": 73.80481,
1481 [Fixtures and seeds] "wheelchair": null
1482 [Fixtures and seeds] },
1483 [Fixtures and seeds] {
1484 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1485 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Viman Nagar)",
1486 [Fixtures and seeds] "category": "cafe",
1487 [Fixtures and seeds] "categoryLabel": "Cafe",
1488 [Geography, Fixtures and seeds, Copy candidates] "area": "Viman Nagar Road, Viman Nagar, Pune",
1489 [Geography, Tuning, Fixtures and seeds] "lat": 18.565787,
1490 [Geography, Tuning, Fixtures and seeds] "lon": 73.918066,
1491 [Fixtures and seeds] "wheelchair": null
1492 [Fixtures and seeds] },
1493 [Fixtures and seeds] {
1494 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1495 [Fixtures and seeds, Copy candidates] "name": "durga cafe (Baner)",
1496 [Fixtures and seeds] "category": "cafe",
1497 [Fixtures and seeds] "categoryLabel": "Cafe",
1498 [Geography, Fixtures and seeds, Copy candidates] "area": "Baner Street, Baner, Pune",
1499 [Geography, Tuning, Fixtures and seeds] "lat": 18.551534,
1500 [Geography, Tuning, Fixtures and seeds] "lon": 73.768569,
1501 [Fixtures and seeds] "wheelchair": null
1502 [Fixtures and seeds] },
1503 [Fixtures and seeds] {
1504 [Geography, Fixtures and seeds] "id": "pune-cafe-11832252036",
1505 [Fixtures and seeds, Copy candidates] "name": "Pagdandi Books Chai Cafe",
1506 [Fixtures and seeds] "category": "cafe",
1507 [Fixtures and seeds] "categoryLabel": "Cafe",
1508 [Geography, Fixtures and seeds, Copy candidates] "area": "Baner-Pashan Link Road, Pashan, Pune",
1509 [Geography, Tuning, Fixtures and seeds] "lat": 18.552191,
1510 [Geography, Tuning, Fixtures and seeds] "lon": 73.793118,
1511 [Fixtures and seeds] "wheelchair": null
1512 [Fixtures and seeds] },
1513 [Fixtures and seeds] {
1514 [Geography, Fixtures and seeds] "id": "pune-cafe-12483985301",
1515 [Fixtures and seeds, Copy candidates] "name": "Cafe Peiskos",
1516 [Fixtures and seeds] "category": "cafe",
1517 [Fixtures and seeds] "categoryLabel": "Cafe",
1518 [Geography, Fixtures and seeds, Copy candidates] "area": "Baner-Pashan Link Road, Baner, Pune",
1519 [Geography, Tuning, Fixtures and seeds] "lat": 18.548522,
1520 [Geography, Tuning, Fixtures and seeds] "lon": 73.791046,
1521 [Fixtures and seeds] "wheelchair": null
1522 [Fixtures and seeds] },
1523 [Fixtures and seeds] {
1524 [Geography, Fixtures and seeds] "id": "pune-cafe-11546228263",
1525 [Fixtures and seeds, Copy candidates] "name": "Madras Cafe",
1526 [Fixtures and seeds] "category": "cafe",
1527 [Fixtures and seeds] "categoryLabel": "Cafe",
1528 [Geography, Fixtures and seeds, Copy candidates] "area": "Aundh-Baner Link Road, Aundh, Pune",
1529 [Geography, Tuning, Fixtures and seeds] "lat": 18.565367,
1530 [Geography, Tuning, Fixtures and seeds] "lon": 73.80051,
1531 [Fixtures and seeds] "wheelchair": null
1532 [Fixtures and seeds] },
1533 [Fixtures and seeds] {
1534 [Geography, Fixtures and seeds] "id": "pune-cafe-10044086761",
1535 [Fixtures and seeds, Copy candidates] "name": "Cafe Durga (Baner)",
1536 [Fixtures and seeds] "category": "cafe",
1537 [Fixtures and seeds] "categoryLabel": "Cafe",
1538 [Geography, Fixtures and seeds, Copy candidates] "area": "Baner-Pashan Link Road, Baner, Pune",
1539 [Geography, Tuning, Fixtures and seeds] "lat": 18.552337,
1540 [Geography, Tuning, Fixtures and seeds] "lon": 73.794005,
1541 [Fixtures and seeds] "wheelchair": null
1542 [Fixtures and seeds] },
1543 [Fixtures and seeds] {
1544 [Geography, Fixtures and seeds] "id": "pune-cafe-13920500478",
1545 [Fixtures and seeds, Copy candidates] "name": "Kerala Cafe",
1546 [Fixtures and seeds] "category": "cafe",
1547 [Fixtures and seeds] "categoryLabel": "Cafe",
1548 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
1549 [Geography, Tuning, Fixtures and seeds] "lat": 18.563941,
1550 [Geography, Tuning, Fixtures and seeds] "lon": 73.780105,
1551 [Fixtures and seeds] "wheelchair": null
1552 [Fixtures and seeds] },
1553 [Fixtures and seeds] {
1554 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1555 [Fixtures and seeds, Copy candidates] "name": "Pagdandi cafe",
1556 [Fixtures and seeds] "category": "cafe",
1557 [Fixtures and seeds] "categoryLabel": "Cafe",
1558 [Geography, Fixtures and seeds, Copy candidates] "area": "Baner-Pashan Link Road, Pashan, Pune",
1559 [Geography, Tuning, Fixtures and seeds] "lat": 18.552322,
1560 [Geography, Tuning, Fixtures and seeds] "lon": 73.793164,
1561 [Fixtures and seeds] "wheelchair": null
1562 [Fixtures and seeds] },
1563 [Fixtures and seeds] {
1564 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1565 [Fixtures and seeds, Copy candidates] "name": "Chota Bite by Cafe Goodluck",
1566 [Fixtures and seeds] "category": "cafe",
1567 [Fixtures and seeds] "categoryLabel": "Cafe",
1568 [Geography, Fixtures and seeds, Copy candidates] "area": "Baner-Pashan Link Road, Baner, Pune",
1569 [Geography, Tuning, Fixtures and seeds] "lat": 18.552317,
1570 [Geography, Tuning, Fixtures and seeds] "lon": 73.793829,
1571 [Fixtures and seeds] "wheelchair": null
1572 [Fixtures and seeds] },
1573 [Fixtures and seeds] {
1574 [Geography, Fixtures and seeds] "id": "pune-cafe-13598173698",
1575 [Fixtures and seeds, Copy candidates] "name": "Flipside Cafe & Bar",
1576 [Fixtures and seeds] "category": "cafe",
1577 [Fixtures and seeds] "categoryLabel": "Cafe",
1578 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
1579 [Geography, Tuning, Fixtures and seeds] "lat": 18.559076,
1580 [Geography, Tuning, Fixtures and seeds] "lon": 73.791372,
1581 [Fixtures and seeds] "wheelchair": null
1582 [Fixtures and seeds] },
1583 [Fixtures and seeds] {
1584 [Geography, Fixtures and seeds] "id": "pune-cafe-11276113478",
1585 [Fixtures and seeds, Copy candidates] "name": "White Bells Bakers & Cafe",
1586 [Fixtures and seeds] "category": "cafe",
1587 [Fixtures and seeds] "categoryLabel": "Cafe",
1588 [Geography, Fixtures and seeds, Copy candidates] "area": "Pimple Nilakh Road, Baner, Pune",
1589 [Geography, Tuning, Fixtures and seeds] "lat": 18.564863,
1590 [Geography, Tuning, Fixtures and seeds] "lon": 73.786544,
1591 [Fixtures and seeds] "wheelchair": null
1592 [Fixtures and seeds] },
1593 [Fixtures and seeds] {
1594 [Geography, Fixtures and seeds] "id": "pune-cafe-14333208301",
1595 [Fixtures and seeds, Copy candidates] "name": "Crazy Cheesy Cafe",
1596 [Fixtures and seeds] "category": "cafe",
1597 [Fixtures and seeds] "categoryLabel": "Cafe",
1598 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Aundh, Pune",
1599 [Geography, Tuning, Fixtures and seeds] "lat": 18.552155,
1600 [Geography, Tuning, Fixtures and seeds] "lon": 73.804028,
1601 [Fixtures and seeds] "wheelchair": null
1602 [Fixtures and seeds] },
1603 [Fixtures and seeds] {
1604 [Geography, Fixtures and seeds] "id": "pune-cafe-11111744793",
1605 [Fixtures and seeds, Copy candidates] "name": "Aromas Cafe & Bistro",
1606 [Fixtures and seeds] "category": "cafe",
1607 [Fixtures and seeds] "categoryLabel": "Cafe",
1608 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Aundh, Pune",
1609 [Geography, Tuning, Fixtures and seeds] "lat": 18.554722,
1610 [Geography, Tuning, Fixtures and seeds] "lon": 73.800054,
1611 [Fixtures and seeds] "wheelchair": null
1612 [Fixtures and seeds] },
1613 [Fixtures and seeds] {
1614 [Geography, Fixtures and seeds] "id": "pune-cafe-11576645324",
1615 [Fixtures and seeds, Copy candidates] "name": "K.K's Cafe",
1616 [Fixtures and seeds] "category": "cafe",
1617 [Fixtures and seeds] "categoryLabel": "Cafe",
1618 [Geography, Fixtures and seeds, Copy candidates] "area": "Sus Road, Sus Gaon, Pune",
1619 [Geography, Tuning, Fixtures and seeds] "lat": 18.555327,
1620 [Geography, Tuning, Fixtures and seeds] "lon": 73.764118,
1621 [Fixtures and seeds] "wheelchair": null
1622 [Fixtures and seeds] },
1623 [Fixtures and seeds] {
1624 [Geography, Fixtures and seeds] "id": "pune-cafe-12484073402",
1625 [Fixtures and seeds, Copy candidates] "name": "Cafe Durga (Pashan)",
1626 [Fixtures and seeds] "category": "cafe",
1627 [Fixtures and seeds] "categoryLabel": "Cafe",
1628 [Geography, Fixtures and seeds, Copy candidates] "area": "Pashan-Sus Road, Pashan, Pune",
1629 [Geography, Tuning, Fixtures and seeds] "lat": 18.544454,
1630 [Geography, Tuning, Fixtures and seeds] "lon": 73.782053,
1631 [Fixtures and seeds] "wheelchair": null
1632 [Fixtures and seeds] },
1633 [Fixtures and seeds] {
1634 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1635 [Fixtures and seeds, Copy candidates] "name": "Bhau's Cafe",
1636 [Fixtures and seeds] "category": "cafe",
1637 [Fixtures and seeds] "categoryLabel": "Cafe",
1638 [Geography, Fixtures and seeds, Copy candidates] "area": "Pashan-Sus Road, Pashan, Pune",
1639 [Geography, Tuning, Fixtures and seeds] "lat": 18.544066,
1640 [Geography, Tuning, Fixtures and seeds] "lon": 73.781674,
1641 [Fixtures and seeds] "wheelchair": null
1642 [Fixtures and seeds] },
1643 [Fixtures and seeds] {
1644 [Geography, Fixtures and seeds] "id": "pune-cafe-12101659688",
1645 [Fixtures and seeds, Copy candidates] "name": "Revive Social Rooftop Cafe & Lounge",
1646 [Fixtures and seeds] "category": "cafe",
1647 [Fixtures and seeds] "categoryLabel": "Cafe",
1648 [Geography, Fixtures and seeds, Copy candidates] "area": "Ramchandra Gayakwad Path, Aundh, Pune",
1649 [Geography, Tuning, Fixtures and seeds] "lat": 18.560427,
1650 [Geography, Tuning, Fixtures and seeds] "lon": 73.808052,
1651 [Fixtures and seeds] "wheelchair": null
1652 [Fixtures and seeds] },
1653 [Fixtures and seeds] {
1654 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1655 [Fixtures and seeds, Copy candidates] "name": "Marshall's Book Cafe",
1656 [Fixtures and seeds] "category": "cafe",
1657 [Fixtures and seeds] "categoryLabel": "Cafe",
1658 [Geography, Fixtures and seeds, Copy candidates] "area": "University Road, Aundh, Pune",
1659 [Geography, Tuning, Fixtures and seeds] "lat": 18.563562,
1660 [Geography, Tuning, Fixtures and seeds] "lon": 73.812309,
1661 [Fixtures and seeds] "wheelchair": null
1662 [Fixtures and seeds] },
1663 [Fixtures and seeds] {
1664 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1665 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Aundh)",
1666 [Fixtures and seeds] "category": "cafe",
1667 [Fixtures and seeds] "categoryLabel": "Cafe",
1668 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane No. 6, Aundh, Pune",
1669 [Geography, Tuning, Fixtures and seeds] "lat": 18.555856,
1670 [Geography, Tuning, Fixtures and seeds] "lon": 73.809409,
1671 [Fixtures and seeds] "wheelchair": null
1672 [Fixtures and seeds] },
1673 [Fixtures and seeds] {
1674 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1675 [Fixtures and seeds, Copy candidates] "name": "Nosh Cafe and Kichen",
1676 [Fixtures and seeds] "category": "cafe",
1677 [Fixtures and seeds] "categoryLabel": "Cafe",
1678 [Geography, Fixtures and seeds, Copy candidates] "area": "Shankarao Gaikwad Path, Aundh, Pune",
1679 [Geography, Tuning, Fixtures and seeds] "lat": 18.553307,
1680 [Geography, Tuning, Fixtures and seeds] "lon": 73.807381,
1681 [Fixtures and seeds] "wheelchair": null
1682 [Fixtures and seeds] },
1683 [Fixtures and seeds] {
1684 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1685 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Aundh)",
1686 [Fixtures and seeds] "category": "cafe",
1687 [Fixtures and seeds] "categoryLabel": "Cafe",
1688 [Geography, Fixtures and seeds, Copy candidates] "area": "Shankarao Gaikwad Path, Aundh, Pune",
1689 [Geography, Tuning, Fixtures and seeds] "lat": 18.554607,
1690 [Geography, Tuning, Fixtures and seeds] "lon": 73.80474,
1691 [Fixtures and seeds] "wheelchair": null
1692 [Fixtures and seeds] },
1693 [Fixtures and seeds] {
1694 [Geography, Fixtures and seeds] "id": "pune-cafe-10044086791",
1695 [Fixtures and seeds, Copy candidates] "name": "Cafe Durga (Aundh)",
1696 [Fixtures and seeds] "category": "cafe",
1697 [Fixtures and seeds] "categoryLabel": "Cafe",
1698 [Geography, Fixtures and seeds, Copy candidates] "area": "KVP Sapatnekar Marg, Aundh, Pune",
1699 [Geography, Tuning, Fixtures and seeds] "lat": 18.555825,
1700 [Geography, Tuning, Fixtures and seeds] "lon": 73.808741,
1701 [Fixtures and seeds] "wheelchair": null
1702 [Fixtures and seeds] },
1703 [Fixtures and seeds] {
1704 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1705 [Fixtures and seeds, Copy candidates] "name": "Cafe Old Skool",
1706 [Fixtures and seeds] "category": "cafe",
1707 [Fixtures and seeds] "categoryLabel": "Cafe",
1708 [Geography, Fixtures and seeds, Copy candidates] "area": "Shankarao Gaikwad Path, Aundh, Pune",
1709 [Geography, Tuning, Fixtures and seeds] "lat": 18.553277,
1710 [Geography, Tuning, Fixtures and seeds] "lon": 73.807513,
1711 [Fixtures and seeds] "wheelchair": null
1712 [Fixtures and seeds] },
1713 [Fixtures and seeds] {
1714 [Geography, Fixtures and seeds] "id": "pune-cafe-10250076202",
1715 [Fixtures and seeds, Copy candidates] "name": "Cafe Starboy",
1716 [Fixtures and seeds] "category": "cafe",
1717 [Fixtures and seeds] "categoryLabel": "Cafe",
1718 [Geography, Fixtures and seeds, Copy candidates] "area": "Shankarao Gaikwad Path, Aundh, Pune",
1719 [Geography, Tuning, Fixtures and seeds] "lat": 18.553312,
1720 [Geography, Tuning, Fixtures and seeds] "lon": 73.80718,
1721 [Fixtures and seeds] "wheelchair": null
1722 [Fixtures and seeds] },
1723 [Fixtures and seeds] {
1724 [Geography, Fixtures and seeds] "id": "pune-cafe-12378582777",
1725 [Fixtures and seeds, Copy candidates] "name": "the chefs way cafe",
1726 [Fixtures and seeds] "category": "cafe",
1727 [Fixtures and seeds] "categoryLabel": "Cafe",
1728 [Geography, Fixtures and seeds, Copy candidates] "area": "Breman Chowk - Khadki Bazar Road, Aundh, Pune",
1729 [Geography, Tuning, Fixtures and seeds] "lat": 18.562683,
1730 [Geography, Tuning, Fixtures and seeds] "lon": 73.8318,
1731 [Fixtures and seeds] "wheelchair": null
1732 [Fixtures and seeds] },
1733 [Fixtures and seeds] {
1734 [Geography, Fixtures and seeds] "id": "pune-cafe-11061383054",
1735 [Fixtures and seeds, Copy candidates] "name": "Cafe Durga (Aundh)",
1736 [Fixtures and seeds] "category": "cafe",
1737 [Fixtures and seeds] "categoryLabel": "Cafe",
1738 [Geography, Fixtures and seeds, Copy candidates] "area": "Shrimant Mahadji Shinde Pul, Aundh, Pune",
1739 [Geography, Tuning, Fixtures and seeds] "lat": 18.567104,
1740 [Geography, Tuning, Fixtures and seeds] "lon": 73.807722,
1741 [Fixtures and seeds] "wheelchair": null
1742 [Fixtures and seeds] },
1743 [Fixtures and seeds] {
1744 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1745 [Fixtures and seeds, Copy candidates] "name": "SBI ATM (Model Colony)",
1746 [Fixtures and seeds] "category": "atm",
1747 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1748 [Geography, Fixtures and seeds, Copy candidates] "area": "Senapati Bapat Marg, Model Colony, Pune",
1749 [Geography, Tuning, Fixtures and seeds] "lat": 18.525523,
1750 [Geography, Tuning, Fixtures and seeds] "lon": 73.829549,
1751 [Fixtures and seeds] "wheelchair": null
1752 [Fixtures and seeds] },
1753 [Fixtures and seeds] {
1754 [Geography, Fixtures and seeds] "id": "pune-atm-14335224954",
1755 [Fixtures and seeds, Copy candidates] "name": "SBI ATM (Narayan Peth)",
1756 [Fixtures and seeds] "category": "atm",
1757 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1758 [Geography, Fixtures and seeds, Copy candidates] "area": "Narsimha Chintaman Kelkar Marg, Narayan Peth, Pune",
1759 [Geography, Tuning, Fixtures and seeds] "lat": 18.51626,
1760 [Geography, Tuning, Fixtures and seeds] "lon": 73.848443,
1761 [Fixtures and seeds] "wheelchair": null
1762 [Fixtures and seeds] },
1763 [Fixtures and seeds] {
1764 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1765 [Fixtures and seeds, Copy candidates] "name": "SBI ATM (Karve Nagar)",
1766 [Fixtures and seeds] "category": "atm",
1767 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1768 [Geography, Fixtures and seeds, Copy candidates] "area": "Samartha Path, Karve Nagar, Pune",
1769 [Geography, Tuning, Fixtures and seeds] "lat": 18.492736,
1770 [Geography, Tuning, Fixtures and seeds] "lon": 73.825042,
1771 [Fixtures and seeds] "wheelchair": null
1772 [Fixtures and seeds] },
1773 [Fixtures and seeds] {
1774 [Geography, Fixtures and seeds] "id": "pune-atm-11329207923",
1775 [Fixtures and seeds, Copy candidates] "name": "SBI ATM (Shivane)",
1776 [Fixtures and seeds] "category": "atm",
1777 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1778 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Shivane, Pune",
1779 [Geography, Tuning, Fixtures and seeds] "lat": 18.452467,
1780 [Geography, Tuning, Fixtures and seeds] "lon": 73.79335,
1781 [Fixtures and seeds] "wheelchair": null
1782 [Fixtures and seeds] },
1783 [Fixtures and seeds] {
1784 [Geography, Fixtures and seeds] "id": "pune-atm-10593791966",
1785 [Fixtures and seeds, Copy candidates] "name": "HDFC ATM (Wanawadi)",
1786 [Fixtures and seeds] "category": "atm",
1787 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1788 [Geography, Fixtures and seeds, Copy candidates] "area": "Kondhwa Main Road, Wanawadi, Pune",
1789 [Geography, Tuning, Fixtures and seeds] "lat": 18.471508,
1790 [Geography, Tuning, Fixtures and seeds] "lon": 73.889216,
1791 [Fixtures and seeds] "wheelchair": null
1792 [Fixtures and seeds] },
1793 [Fixtures and seeds] {
1794 [Geography, Fixtures and seeds] "id": "pune-atm-10603256433",
1795 [Fixtures and seeds, Copy candidates] "name": "ICICI atm (Gahunje - Mukai Chowk Kiwale - Ravet Road)",
1796 [Fixtures and seeds] "category": "atm",
1797 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1798 [Geography, Fixtures and seeds, Copy candidates] "area": "Gahunje - Mukai Chowk Kiwale - Ravet Road, Pune",
1799 [Geography, Tuning, Fixtures and seeds] "lat": 18.657558,
1800 [Geography, Tuning, Fixtures and seeds] "lon": 73.722539,
1801 [Fixtures and seeds] "wheelchair": null
1802 [Fixtures and seeds] },
1803 [Fixtures and seeds] {
1804 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1805 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Ganesh Peth)",
1806 [Fixtures and seeds] "category": "atm",
1807 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1808 [Geography, Fixtures and seeds, Copy candidates] "area": "Kasturba Gandhi Road, Ganesh Peth, Pune",
1809 [Geography, Tuning, Fixtures and seeds] "lat": 18.515268,
1810 [Geography, Tuning, Fixtures and seeds] "lon": 73.865917,
1811 [Fixtures and seeds] "wheelchair": null
1812 [Fixtures and seeds] },
1813 [Fixtures and seeds] {
1814 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1815 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Narayan Peth)",
1816 [Fixtures and seeds] "category": "atm",
1817 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1818 [Geography, Fixtures and seeds, Copy candidates] "area": "Bajirao Road, Narayan Peth, Pune",
1819 [Geography, Tuning, Fixtures and seeds] "lat": 18.515786,
1820 [Geography, Tuning, Fixtures and seeds] "lon": 73.853848,
1821 [Fixtures and seeds] "wheelchair": null
1822 [Fixtures and seeds] },
1823 [Fixtures and seeds] {
1824 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1825 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Ganesh Peth)",
1826 [Fixtures and seeds] "category": "atm",
1827 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1828 [Geography, Fixtures and seeds, Copy candidates] "area": "Maharana Pratapsinh Marg, Ganesh Peth, Pune",
1829 [Geography, Tuning, Fixtures and seeds] "lat": 18.513774,
1830 [Geography, Tuning, Fixtures and seeds] "lon": 73.861734,
1831 [Fixtures and seeds] "wheelchair": null
1832 [Fixtures and seeds] },
1833 [Fixtures and seeds] {
1834 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1835 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Kharadi)",
1836 [Fixtures and seeds] "category": "atm",
1837 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1838 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane No 5., Kharadi, Pune",
1839 [Geography, Tuning, Fixtures and seeds] "lat": 18.561879,
1840 [Geography, Tuning, Fixtures and seeds] "lon": 73.930822,
1841 [Fixtures and seeds] "wheelchair": null
1842 [Fixtures and seeds] },
1843 [Fixtures and seeds] {
1844 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1845 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Ghorpuri)",
1846 [Fixtures and seeds] "category": "atm",
1847 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1848 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Ghorpuri, Pune",
1849 [Geography, Tuning, Fixtures and seeds] "lat": 18.539789,
1850 [Geography, Tuning, Fixtures and seeds] "lon": 73.892277,
1851 [Fixtures and seeds] "wheelchair": null
1852 [Fixtures and seeds] },
1853 [Fixtures and seeds] {
1854 [Geography, Fixtures and seeds] "id": "pune-atm-13920500384",
1855 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Baner)",
1856 [Fixtures and seeds] "category": "atm",
1857 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1858 [Geography, Fixtures and seeds, Copy candidates] "area": "Balewadi Gaon Road, Baner, Pune",
1859 [Geography, Tuning, Fixtures and seeds] "lat": 18.566864,
1860 [Geography, Tuning, Fixtures and seeds] "lon": 73.782324,
1861 [Fixtures and seeds] "wheelchair": null
1862 [Fixtures and seeds] },
1863 [Fixtures and seeds] {
1864 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1865 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Aundh)",
1866 [Fixtures and seeds] "category": "atm",
1867 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1868 [Geography, Fixtures and seeds, Copy candidates] "area": "Shankarao Gaikwad Path, Aundh, Pune",
1869 [Geography, Tuning, Fixtures and seeds] "lat": 18.557601,
1870 [Geography, Tuning, Fixtures and seeds] "lon": 73.8044,
1871 [Fixtures and seeds] "wheelchair": null
1872 [Fixtures and seeds] },
1873 [Fixtures and seeds] {
1874 [Geography, Fixtures and seeds] "id": "pune-atm-10692811456",
1875 [Fixtures and seeds, Copy candidates] "name": "AXIS Bank (Balewadi)",
1876 [Fixtures and seeds] "category": "atm",
1877 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1878 [Geography, Fixtures and seeds, Copy candidates] "area": "Samarth Lane, Balewadi, Pune",
1879 [Geography, Tuning, Fixtures and seeds] "lat": 18.574089,
1880 [Geography, Tuning, Fixtures and seeds] "lon": 73.773884,
1881 [Fixtures and seeds] "wheelchair": null
1882 [Fixtures and seeds] },
1883 [Fixtures and seeds] {
1884 [Geography, Fixtures and seeds] "id": "pune-atm-10692796478",
1885 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Baner)",
1886 [Fixtures and seeds] "category": "atm",
1887 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1888 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
1889 [Geography, Tuning, Fixtures and seeds] "lat": 18.568006,
1890 [Geography, Tuning, Fixtures and seeds] "lon": 73.769886,
1891 [Fixtures and seeds] "wheelchair": null
1892 [Fixtures and seeds] },
1893 [Fixtures and seeds] {
1894 [Geography, Fixtures and seeds] "id": "pune-atm-10747814972",
1895 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Dhanori)",
1896 [Fixtures and seeds] "category": "atm",
1897 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1898 [Geography, Fixtures and seeds, Copy candidates] "area": "Khese Park Road, Dhanori, Pune",
1899 [Geography, Tuning, Fixtures and seeds] "lat": 18.59054,
1900 [Geography, Tuning, Fixtures and seeds] "lon": 73.906273,
1901 [Fixtures and seeds] "wheelchair": null
1902 [Fixtures and seeds] },
1903 [Fixtures and seeds] {
1904 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1905 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Model Colony)",
1906 [Fixtures and seeds] "category": "atm",
1907 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1908 [Geography, Fixtures and seeds, Copy candidates] "area": "Gokhale Road, Model Colony, Pune",
1909 [Geography, Tuning, Fixtures and seeds] "lat": 18.533908,
1910 [Geography, Tuning, Fixtures and seeds] "lon": 73.833708,
1911 [Fixtures and seeds] "wheelchair": null
1912 [Fixtures and seeds] },
1913 [Fixtures and seeds] {
1914 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1915 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Manik Baug)",
1916 [Fixtures and seeds] "category": "atm",
1917 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1918 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Manik Baug, Pune",
1919 [Geography, Tuning, Fixtures and seeds] "lat": 18.47798,
1920 [Geography, Tuning, Fixtures and seeds] "lon": 73.824048,
1921 [Fixtures and seeds] "wheelchair": null
1922 [Fixtures and seeds] },
1923 [Fixtures and seeds] {
1924 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1925 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Shivajinagar)",
1926 [Fixtures and seeds] "category": "atm",
1927 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1928 [Geography, Fixtures and seeds, Copy candidates] "area": "Shivajinagar Railway Station Road, Shivajinagar, Pune",
1929 [Geography, Tuning, Fixtures and seeds] "lat": 18.532271,
1930 [Geography, Tuning, Fixtures and seeds] "lon": 73.849237,
1931 [Fixtures and seeds] "wheelchair": null
1932 [Fixtures and seeds] },
1933 [Fixtures and seeds] {
1934 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1935 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Narayan Peth)",
1936 [Fixtures and seeds] "category": "atm",
1937 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1938 [Geography, Fixtures and seeds, Copy candidates] "area": "Appasaheb Bhagwat Path, Narayan Peth, Pune",
1939 [Geography, Tuning, Fixtures and seeds] "lat": 18.516442,
1940 [Geography, Tuning, Fixtures and seeds] "lon": 73.850014,
1941 [Fixtures and seeds] "wheelchair": null
1942 [Fixtures and seeds] },
1943 [Fixtures and seeds] {
1944 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1945 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Model Colony)",
1946 [Fixtures and seeds] "category": "atm",
1947 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1948 [Geography, Fixtures and seeds, Copy candidates] "area": "Sqn Ldr Sureshchandra Bhagwat Marg, Model Colony, Pune",
1949 [Geography, Tuning, Fixtures and seeds] "lat": 18.530024,
1950 [Geography, Tuning, Fixtures and seeds] "lon": 73.83652,
1951 [Fixtures and seeds] "wheelchair": null
1952 [Fixtures and seeds] },
1953 [Fixtures and seeds] {
1954 [Geography, Fixtures and seeds] "id": "pune-atm-234754530",
1955 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Model Colony)",
1956 [Fixtures and seeds] "category": "atm",
1957 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1958 [Geography, Fixtures and seeds, Copy candidates] "area": "Lakaki Road, Model Colony, Pune",
1959 [Geography, Tuning, Fixtures and seeds] "lat": 18.530234,
1960 [Geography, Tuning, Fixtures and seeds] "lon": 73.837602,
1961 [Fixtures and seeds] "wheelchair": null
1962 [Fixtures and seeds] },
1963 [Fixtures and seeds] {
1964 [Geography, Fixtures and seeds] "id": "pune-atm-360458832",
1965 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Sahakar Nagar)",
1966 [Fixtures and seeds] "category": "atm",
1967 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1968 [Geography, Fixtures and seeds, Copy candidates] "area": "Swami Vivekanand Marg, Sahakar Nagar, Pune",
1969 [Geography, Tuning, Fixtures and seeds] "lat": 18.480696,
1970 [Geography, Tuning, Fixtures and seeds] "lon": 73.860992,
1971 [Fixtures and seeds] "wheelchair": null
1972 [Fixtures and seeds] },
1973 [Fixtures and seeds] {
1974 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1975 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Karve Nagar)",
1976 [Fixtures and seeds] "category": "atm",
1977 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1978 [Geography, Fixtures and seeds, Copy candidates] "area": "Karve Road, Karve Nagar, Pune",
1979 [Geography, Tuning, Fixtures and seeds] "lat": 18.501598,
1980 [Geography, Tuning, Fixtures and seeds] "lon": 73.815275,
1981 [Fixtures and seeds] "wheelchair": null
1982 [Fixtures and seeds] },
1983 [Fixtures and seeds] {
1984 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1985 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Shukrawar Peth)",
1986 [Fixtures and seeds] "category": "atm",
1987 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1988 [Geography, Fixtures and seeds, Copy candidates] "area": "Bajirao Road, Shukrawar Peth, Pune",
1989 [Geography, Tuning, Fixtures and seeds] "lat": 18.513697,
1990 [Geography, Tuning, Fixtures and seeds] "lon": 73.853945,
1991 [Fixtures and seeds] "wheelchair": null
1992 [Fixtures and seeds] },
1993 [Fixtures and seeds] {
1994 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1995 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Erandwane)",
1996 [Fixtures and seeds] "category": "atm",
1997 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1998 [Geography, Fixtures and seeds, Copy candidates] "area": "Dr. Ketkar Path, Erandwane, Pune",
1999 [Geography, Tuning, Fixtures and seeds] "lat": 18.516075,
2000 [Geography, Tuning, Fixtures and seeds] "lon": 73.834129,
2001 [Fixtures and seeds] "wheelchair": null
2002 [Fixtures and seeds] },
2003 [Fixtures and seeds] {
2004 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2005 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Aundh)",
2006 [Fixtures and seeds] "category": "atm",
2007 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2008 [Geography, Fixtures and seeds, Copy candidates] "area": "University Road, Aundh, Pune",
2009 [Geography, Tuning, Fixtures and seeds] "lat": 18.555019,
2010 [Geography, Tuning, Fixtures and seeds] "lon": 73.823019,
2011 [Fixtures and seeds] "wheelchair": null
2012 [Fixtures and seeds] },
2013 [Fixtures and seeds] {
2014 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2015 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Navi Peth)",
2016 [Fixtures and seeds] "category": "atm",
2017 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2018 [Geography, Fixtures and seeds, Copy candidates] "area": "Lalbahadur Shashtri Marg, Navi Peth, Pune",
2019 [Geography, Tuning, Fixtures and seeds] "lat": 18.508124,
2020 [Geography, Tuning, Fixtures and seeds] "lon": 73.843897,
2021 [Fixtures and seeds] "wheelchair": null
2022 [Fixtures and seeds] },
2023 [Fixtures and seeds] {
2024 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2025 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Aundh)",
2026 [Fixtures and seeds] "category": "atm",
2027 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2028 [Geography, Fixtures and seeds, Copy candidates] "area": "Sanghvi Kesari Road, Aundh, Pune",
2029 [Geography, Tuning, Fixtures and seeds] "lat": 18.560462,
2030 [Geography, Tuning, Fixtures and seeds] "lon": 73.812708,
2031 [Fixtures and seeds] "wheelchair": null
2032 [Fixtures and seeds] },
2033 [Fixtures and seeds] {
2034 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2035 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Somwar Peth)",
2036 [Fixtures and seeds] "category": "atm",
2037 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2038 [Geography, Fixtures and seeds, Copy candidates] "area": "Dhole Patil Road, Somwar Peth, Pune",
2039 [Geography, Tuning, Fixtures and seeds] "lat": 18.534757,
2040 [Geography, Tuning, Fixtures and seeds] "lon": 73.876114,
2041 [Fixtures and seeds] "wheelchair": null
2042 [Fixtures and seeds] },
2043 [Fixtures and seeds] {
2044 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2045 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Shelke Nagar)",
2046 [Fixtures and seeds] "category": "atm",
2047 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2048 [Geography, Fixtures and seeds, Copy candidates] "area": "Narhe Road, Shelke Nagar, Pune",
2049 [Geography, Tuning, Fixtures and seeds] "lat": 18.453982,
2050 [Geography, Tuning, Fixtures and seeds] "lon": 73.820721,
2051 [Fixtures and seeds] "wheelchair": null
2052 [Fixtures and seeds] },
2053 [Fixtures and seeds] {
2054 [Geography, Fixtures and seeds] "id": "pune-atm-13633132632",
2055 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Karve Nagar)",
2056 [Fixtures and seeds] "category": "atm",
2057 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2058 [Geography, Fixtures and seeds, Copy candidates] "area": "Samartha Path, Karve Nagar, Pune",
2059 [Geography, Tuning, Fixtures and seeds] "lat": 18.495374,
2060 [Geography, Tuning, Fixtures and seeds] "lon": 73.826026,
2061 [Fixtures and seeds] "wheelchair": null
2062 [Fixtures and seeds] },
2063 [Fixtures and seeds] {
2064 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2065 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Manik Baug)",
2066 [Fixtures and seeds] "category": "atm",
2067 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2068 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Manik Baug, Pune",
2069 [Geography, Tuning, Fixtures and seeds] "lat": 18.478832,
2070 [Geography, Tuning, Fixtures and seeds] "lon": 73.824041,
2071 [Fixtures and seeds] "wheelchair": null
2072 [Fixtures and seeds] },
2073 [Fixtures and seeds] {
2074 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2075 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Erandwane)",
2076 [Fixtures and seeds] "category": "atm",
2077 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2078 [Geography, Fixtures and seeds, Copy candidates] "area": "Karve Road, Erandwane, Pune",
2079 [Geography, Tuning, Fixtures and seeds] "lat": 18.50293,
2080 [Geography, Tuning, Fixtures and seeds] "lon": 73.81819,
2081 [Fixtures and seeds] "wheelchair": null
2082 [Fixtures and seeds] },
2083 [Fixtures and seeds] {
2084 [Geography, Fixtures and seeds] "id": "pune-bus_stop-11292638607",
2085 [Fixtures and seeds, Copy candidates] "name": "Lagad Mala PMPML Bus Stop",
2086 [Fixtures and seeds] "category": "bus_stop",
2087 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2088 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Vadgaon Budruk, Pune",
2089 [Geography, Tuning, Fixtures and seeds] "lat": 18.458005,
2090 [Geography, Tuning, Fixtures and seeds] "lon": 73.807948,
2091 [Fixtures and seeds] "wheelchair": null
2092 [Fixtures and seeds] },
2093 [Fixtures and seeds] {
2094 [Geography, Fixtures and seeds] "id": "pune-bus_stop-10766095482",
2095 [Fixtures and seeds, Copy candidates] "name": "Kolhewadi / CWPRS Main Gate PMPML Bus Stop",
2096 [Fixtures and seeds] "category": "bus_stop",
2097 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2098 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Pune",
2099 [Geography, Tuning, Fixtures and seeds] "lat": 18.444625,
2100 [Geography, Tuning, Fixtures and seeds] "lon": 73.78517,
2101 [Fixtures and seeds] "wheelchair": null
2102 [Fixtures and seeds] },
2103 [Fixtures and seeds] {
2104 [Geography, Fixtures and seeds] "id": "pune-bus_stop-10766095483",
2105 [Fixtures and seeds, Copy candidates] "name": "Kirkatwadi PMPML Bus Stop",
2106 [Fixtures and seeds] "category": "bus_stop",
2107 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2108 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Pune",
2109 [Geography, Tuning, Fixtures and seeds] "lat": 18.446301,
2110 [Geography, Tuning, Fixtures and seeds] "lon": 73.78889,
2111 [Fixtures and seeds] "wheelchair": null
2112 [Fixtures and seeds] },
2113 [Fixtures and seeds] {
2114 [Geography, Fixtures and seeds] "id": "pune-bus_stop-678693424",
2115 [Fixtures and seeds, Copy candidates] "name": "Swargate PMPML Depot",
2116 [Fixtures and seeds] "category": "bus_stop",
2117 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2118 [Geography, Fixtures and seeds, Copy candidates] "area": "Jagannath Shankarsheth Marg, Swargate, Pune",
2119 [Geography, Tuning, Fixtures and seeds] "lat": 18.500393,
2120 [Geography, Tuning, Fixtures and seeds] "lon": 73.861338,
2121 [Fixtures and seeds] "wheelchair": null
2122 [Fixtures and seeds] },
2123 [Fixtures and seeds] {
2124 [Geography, Fixtures and seeds] "id": "pune-bus_stop-13429998538",
2125 [Fixtures and seeds] "name": "Swargate",
2126 [Fixtures and seeds] "category": "bus_stop",
2127 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2128 [Geography, Fixtures and seeds, Copy candidates] "area": "Swargate MSRTC Bus Stand Road, Swargate, Pune",
2129 [Geography, Tuning, Fixtures and seeds] "lat": 18.499977,
2130 [Geography, Tuning, Fixtures and seeds] "lon": 73.859029,
2131 [Fixtures and seeds] "wheelchair": null
2132 [Fixtures and seeds] },
2133 [Fixtures and seeds] {
2134 [Geography, Fixtures and seeds] "id": "pune-bus_stop-817474247",
2135 [Fixtures and seeds, Copy candidates] "name": "Swargate MSRTC Bus Stand",
2136 [Fixtures and seeds] "category": "bus_stop",
2137 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2138 [Geography, Fixtures and seeds, Copy candidates] "area": "Swargate MSRTC Bus Stand Road, Swargate, Pune",
2139 [Geography, Tuning, Fixtures and seeds] "lat": 18.499942,
2140 [Geography, Tuning, Fixtures and seeds] "lon": 73.858905,
2141 [Fixtures and seeds] "wheelchair": null
2142 [Fixtures and seeds] },
2143 [Fixtures and seeds] {
2144 [Geography, Fixtures and seeds] "id": "pune-bus_stop-817474249",
2145 [Fixtures and seeds, Copy candidates] "name": "Swargate MSRTC Bus Stand-2",
2146 [Fixtures and seeds] "category": "bus_stop",
2147 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2148 [Geography, Fixtures and seeds, Copy candidates] "area": "Swargate MSRTC Bus Stand Road, Swargate, Pune",
2149 [Geography, Tuning, Fixtures and seeds] "lat": 18.499514,
2150 [Geography, Tuning, Fixtures and seeds] "lon": 73.859714,
2151 [Fixtures and seeds] "wheelchair": null
2152 [Fixtures and seeds] },
2153 [Fixtures and seeds] {
2154 [Geography, Fixtures and seeds] "id": "pune-bus_stop-13556651712",
2155 [Fixtures and seeds] "name": "Katraj",
2156 [Fixtures and seeds] "category": "bus_stop",
2157 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2158 [Geography, Fixtures and seeds, Copy candidates] "area": "Satara Road, Katraj, Pune",
2159 [Geography, Tuning, Fixtures and seeds] "lat": 18.446762,
2160 [Geography, Tuning, Fixtures and seeds] "lon": 73.859075,
2161 [Fixtures and seeds] "wheelchair": null
2162 [Fixtures and seeds] },
2163 [Fixtures and seeds] {
2164 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-railway_station-[REDACTED phone]",
2165 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune Railway Station",
2166 [Fixtures and seeds] "category": "railway_station",
2167 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2168 [Geography, Fixtures and seeds, Copy candidates] "area": "Raja Bahadur Mill Marg, Mangalwar Peth, Pune",
2169 [Geography, Tuning, Fixtures and seeds] "lat": 18.529759,
2170 [Geography, Tuning, Fixtures and seeds] "lon": 73.872409,
2171 [Fixtures and seeds] "wheelchair": null
2172 [Fixtures and seeds] },
2173 [Fixtures and seeds] {
2174 [Geography, Fixtures and seeds] "id": "pune-railway_station-151720281",
2175 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune Railway Station",
2176 [Fixtures and seeds] "category": "railway_station",
2177 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2178 [Geography, Fixtures and seeds, Copy candidates] "area": "Somwar Peth, Pune",
2179 [Geography, Tuning, Fixtures and seeds] "lat": 18.52783,
2180 [Geography, Tuning, Fixtures and seeds] "lon": 73.868777,
2181 [Fixtures and seeds] "wheelchair": null
2182 [Fixtures and seeds] },
2183 [Fixtures and seeds] {
2184 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-railway_station-[REDACTED phone]",
2185 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune Railway Station",
2186 [Fixtures and seeds] "category": "railway_station",
2187 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2188 [Geography, Fixtures and seeds, Copy candidates] "area": "His Highness The Prince Aga Khan Marg, Somwar Peth, Pune",
2189 [Geography, Tuning, Fixtures and seeds] "lat": 18.528552,
2190 [Geography, Tuning, Fixtures and seeds] "lon": 73.874969,
2191 [Fixtures and seeds] "wheelchair": null
2192 [Fixtures and seeds] },
2193 [Fixtures and seeds] {
2194 [Geography, Fixtures and seeds] "id": "pune-railway_station-11097527713",
2195 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune Railway Station",
2196 [Fixtures and seeds] "category": "railway_station",
2197 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2198 [Geography, Fixtures and seeds, Copy candidates] "area": "Raja Bahadur Mill Marg, Mangalwar Peth, Pune",
2199 [Geography, Tuning, Fixtures and seeds] "lat": 18.529723,
2200 [Geography, Tuning, Fixtures and seeds] "lon": 73.872597,
2201 [Fixtures and seeds] "wheelchair": null
2202 [Fixtures and seeds] },
2203 [Fixtures and seeds] {
2204 [Geography, Fixtures and seeds] "id": "pune-railway_station-763549837",
2205 [Fixtures and seeds] "name": "Shivajinagar",
2206 [Fixtures and seeds] "category": "railway_station",
2207 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2208 [Geography, Fixtures and seeds, Copy candidates] "area": "Shivajinagar Railway Station Road, Shivajinagar, Pune",
2209 [Geography, Tuning, Fixtures and seeds] "lat": 18.532591,
2210 [Geography, Tuning, Fixtures and seeds] "lon": 73.851311,
2211 [Fixtures and seeds] "wheelchair": null
2212 [Fixtures and seeds] },
2213 [Fixtures and seeds] {
2214 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-railway_station-[REDACTED phone]",
2215 [Fixtures and seeds] "name": "Shivajinagar",
2216 [Fixtures and seeds] "category": "railway_station",
2217 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2218 [Geography, Fixtures and seeds, Copy candidates] "area": "Ganeshkhind Road, Shivajinagar, Pune",
2219 [Geography, Tuning, Fixtures and seeds] "lat": 18.53043,
2220 [Geography, Tuning, Fixtures and seeds] "lon": 73.848715,
2221 [Fixtures and seeds] "wheelchair": null
2222 [Fixtures and seeds] },
2223 [Fixtures and seeds] {
2224 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-railway_station-[REDACTED phone]",
2225 [Fixtures and seeds, Copy candidates] "name": "Kasba Peth Metro Station",
2226 [Fixtures and seeds] "category": "railway_station",
2227 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2228 [Geography, Fixtures and seeds, Copy candidates] "area": "Agarwal Marg, Kasba Peth, Pune",
2229 [Geography, Tuning, Fixtures and seeds] "lat": 18.521323,
2230 [Geography, Tuning, Fixtures and seeds] "lon": 73.859513,
2231 [Fixtures and seeds] "wheelchair": null
2232 [Fixtures and seeds] },
2233 [Fixtures and seeds] {
2234 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-public_building-[REDACTED phone]",
2235 [Fixtures and seeds, Copy candidates] "name": "Model Colony Post Office",
2236 [Fixtures and seeds] "category": "public_building",
2237 [Fixtures and seeds, Copy candidates] "categoryLabel": "Public Building",
2238 [Geography, Fixtures and seeds, Copy candidates] "area": "Mamasaheb Chitale Path, Model Colony, Pune",
2239 [Geography, Tuning, Fixtures and seeds] "lat": 18.52887,
2240 [Geography, Tuning, Fixtures and seeds] "lon": 73.838152,
2241 [Fixtures and seeds] "wheelchair": null
2242 [Fixtures and seeds] },
2243 [Fixtures and seeds] {
2244 [Geography, Fixtures and seeds] "id": "pune-public_building-672223102",
2245 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune General Post Office",
2246 [Fixtures and seeds] "category": "public_building",
2247 [Fixtures and seeds, Copy candidates] "categoryLabel": "Public Building",
2248 [Geography, Fixtures and seeds, Copy candidates] "area": "Sadhu Vaswani Path, Somwar Peth, Pune",
2249 [Geography, Tuning, Fixtures and seeds] "lat": 18.522932,
2250 [Geography, Tuning, Fixtures and seeds] "lon": 73.87565,
2251 [Fixtures and seeds] "wheelchair": null
2252 [Fixtures and seeds] },
2253 [Fixtures and seeds] {
2254 [Geography, Fixtures and seeds] "id": "pune-public_building-885040321",
2255 [Fixtures and seeds, Copy candidates] "name": "A.R.S Inamdar Public library",
2256 [Fixtures and seeds] "category": "public_building",
2257 [Fixtures and seeds, Copy candidates] "categoryLabel": "Public Building",
2258 [Geography, Fixtures and seeds, Copy candidates] "area": "Jagannath Shankarsheth Marg, Pune Cantonment, Pune",
2259 [Geography, Tuning, Fixtures and seeds] "lat": 18.50311,
2260 [Geography, Tuning, Fixtures and seeds] "lon": 73.877267,
2261 [Fixtures and seeds] "wheelchair": null
2262 [Fixtures and seeds] },
2263 [Fixtures and seeds] {
2264 [Geography, Fixtures and seeds] "id": "pune-public_building-11832252044",
2265 [Fixtures and seeds, Copy candidates] "name": "A.R.S. Inamdar Public Library",
2266 [Fixtures and seeds] "category": "public_building",
2267 [Fixtures and seeds, Copy candidates] "categoryLabel": "Public Building",
2268 [Geography, Fixtures and seeds, Copy candidates] "area": "Castellino Marg, Pune Cantonment, Pune",
2269 [Geography, Tuning, Fixtures and seeds] "lat": 18.505454,
2270 [Geography, Tuning, Fixtures and seeds] "lon": 73.878071,
2271 [Fixtures and seeds] "wheelchair": null
2272 [Fixtures and seeds] }
2273 [Fixtures and seeds] ];
2275 [Fixtures and seeds] function isInPuneRegion(lat, lon) {
2276 [Geography, Tuning, Fixtures and seeds] return lat >= 18.39 && lat <= 18.70 && lon >= 73.68 && lon <= 74.01;
2277 [Fixtures and seeds] }
2279 [Fixtures and seeds] function haversineMeters(aLat, aLon, bLat, bLon) {
2280 [Fixtures and seeds] const toRad = (deg) => (deg * Math.PI) / 180;
2281 [Fixtures and seeds] const dLat = toRad(bLat - aLat);
2282 [Fixtures and seeds] const dLon = toRad(bLon - aLon);
2283 [Fixtures and seeds] const h =
2284 [Tuning, Fixtures and seeds] Math.sin(dLat / 2) ** 2 +
2285 [Tuning, Fixtures and seeds] Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
2286 [Fixtures and seeds] return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
2287 [Fixtures and seeds] }
2289 [Fixtures and seeds] const ESSENTIAL_CATEGORIES = ['hospital', 'medical', 'restroom', 'parking', 'restaurant', 'cafe', 'atm'];
2291 [Tuning, Fixtures and seeds] function findNearestPuneFacilities(origin, category = 'all', radiusMeters = 5000, limit = 25) {
2292 [Fixtures and seeds] if (!isInPuneRegion(origin.lat, origin.lon)) return [];
2294 [Fixtures and seeds] const scored = PUNE_FACILITIES_CATALOG
2295 [Fixtures and seeds] .filter((entry) => category === 'all' || entry.category === category)
2296 [Fixtures and seeds] .map((entry) => {
2297 [Fixtures and seeds] const dist = haversineMeters(origin.lat, origin.lon, entry.lat, entry.lon);
2298 [Fixtures and seeds] return {
2299 [Fixtures and seeds] ...entry,
2300 [Fixtures and seeds] distanceMeters: dist,
2301 [Fixtures and seeds] estimatedWalkMinutes: Math.max(1, Math.round(dist / 78)),
2302 [Fixtures and seeds] };
2303 [Fixtures and seeds] })
2304 [Fixtures and seeds] .sort((a, b) => a.distanceMeters - b.distanceMeters);
2306 [Fixtures and seeds] const withinRadius = scored.filter((item) => item.distanceMeters <= radiusMeters);
2307 [Fixtures and seeds] if (category === 'all') {
2308 [Fixtures and seeds] const picked = new Map();
2309 [Fixtures and seeds] for (const cat of ESSENTIAL_CATEGORIES) {
2310 [Tuning, Fixtures and seeds] const closest = scored.find((item) => item.category === cat && item.distanceMeters <= 12000);
2311 [Fixtures and seeds] if (closest) picked.set(closest.id, closest);
2312 [Fixtures and seeds] }
2313 [Fixtures and seeds] for (const item of withinRadius) {
2314 [Fixtures and seeds] if (picked.size >= limit) break;
2315 [Fixtures and seeds] if (!picked.has(item.id)) picked.set(item.id, item);
2316 [Fixtures and seeds] }
2317 [Tuning, Fixtures and seeds] if (picked.size < Math.min(10, limit)) {
2318 [Fixtures and seeds] for (const item of scored) {
2319 [Tuning, Fixtures and seeds] if (picked.size >= Math.min(12, limit)) break;
2320 [Tuning, Fixtures and seeds] if (!picked.has(item.id) && item.distanceMeters <= 12000) picked.set(item.id, item);
2321 [Fixtures and seeds] }
2322 [Fixtures and seeds] }
2323 [Tuning, Fixtures and seeds] return Array.from(picked.values()).sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, limit);
2324 [Fixtures and seeds] }
2326 [Tuning, Fixtures and seeds] if (withinRadius.length >= 3) {
2327 [Tuning, Fixtures and seeds] return withinRadius.slice(0, limit);
2328 [Fixtures and seeds] }
2329 [Tuning, Fixtures and seeds] const expanded = scored.filter((item) => item.distanceMeters <= 12000);
2330 [Tuning, Fixtures and seeds] return (expanded.length > 0 ? expanded : scored.slice(0, 3)).slice(0, limit);
2331 [Fixtures and seeds] }
2333 [Fixtures and seeds] module.exports = {
2334 [Fixtures and seeds] PUNE_FACILITIES_CATALOG,
2335 [Fixtures and seeds] isInPuneRegion,
2336 [Fixtures and seeds] findNearestPuneFacilities,
2337 [Fixtures and seeds] };
~~~~

### backend/services/routeService.js

~~~~text
2 [Network] const DEFAULT_VALHALLA_URL = 'https://valhalla1.openstreetmap.de';
3 [Network] const DEFAULT_OSRM_URL = 'https://router.project-osrm.org';
4 [Network, Copy candidates] const USER_AGENT = 'NAVIDOOR/1.0 (https://github.com/rahulYUV/NAVIDOOR; walking navigation)';
10 [Tuning] const DEFAULT_TIMEOUT_MS = 12000;
11 [Tuning] const DEFAULT_MIN_INTERVAL_MS = 1000;
24 [Tuning] typeof value.lat !== 'number' || !Number.isFinite(value.lat) || value.lat < -90 || value.lat > 90 ||
25 [Tuning] typeof value.lon !== 'number' || !Number.isFinite(value.lon) || value.lon < -180 || value.lon > 180) {
26 [Tuning, Copy candidates] throw new RouteServiceError(400, 'INVALID_LOCATION', `Provide valid ${name} latitude and longitude coordinates.`);
34 [Locales] if (input?.language !== 'en' && input?.language !== 'hi') {
35 [Copy candidates] throw new RouteServiceError(400, 'UNSUPPORTED_LANGUAGE', 'Walking guidance is available in English or Hindi.');
39 [Copy candidates] throw new RouteServiceError(400, 'UNSUPPORTED_TRAVEL_MODE', 'Supported travel modes are pedestrian, bicycle, and auto.');
47 [Copy candidates] throw new RouteServiceError(503, 'ROUTE_NOT_CONFIGURED', 'Walking routes are not configured on this server.');
55 [Copy candidates] throw new RouteServiceError(500, 'INVALID_ROUTE_CONFIG', 'The walking route provider URL is invalid.');
57 [Credentials or identity] [REDACTED credential or identity context]
58 [Copy candidates] throw new RouteServiceError(500, 'INVALID_ROUTE_CONFIG', 'The walking route provider URL is invalid.');
65 [Copy candidates] throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned an invalid route shape.');
70 [Tuning] let latitude = 0;
71 [Tuning] let longitude = 0;
79 [Copy candidates] throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned an invalid route shape.');
83 [Copy candidates] throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned an invalid route shape.');
94 [Tuning] const lat = latitude / 1e6;
95 [Tuning] const lon = longitude / 1e6;
96 [Tuning] if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
97 [Copy candidates] throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned invalid coordinates.');
102 [Copy candidates] throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned an incomplete route shape.');
109 [Copy candidates] throw new RouteServiceError(404, 'ROUTE_NOT_FOUND', 'No route was found for this destination.');
118 [Copy candidates] throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned invalid route metrics.');
121 [Tuning] const unroundedDistanceMeters = lengthKm * 1000;
127 [Tuning, Copy candidates] `This ${modeLabel} route is longer than ${Math.round(maxRouteMeters / 1000)} kilometers.`,
139 [Copy candidates] throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned invalid maneuvers.');
155 [Copy candidates] throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned invalid maneuver details.');
168 [Copy candidates] throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned incomplete walking guidance.');
177 [Copy candidates] ? 'Walkways & sidewalks prioritized via OpenStreetMap; verify crossings and sidewalk continuity locally.'
178 [Copy candidates] : 'Backup route (OSRM); sidewalk and crossing safety information unavailable.',
198 [Copy candidates] return fallbackIndex === 0 ? 'Recommended Route' : `Route ${fallbackIndex + 1}`;
207 [Locales] if (language === 'hi') {
209 [Copy candidates] if (type === 'arrive') return 'आप अपने गंतव्य पर पहुंच गए हैं।';
211 [Copy candidates] if (modifier.includes('uturn')) return `यू-टर्न लें${roadHi}।`;
212 [Copy candidates] if (modifier.includes('slight left')) return `हल्का बाएं मुड़ें${roadHi}।`;
213 [Copy candidates] if (modifier.includes('slight right')) return `हल्का दाएं मुड़ें${roadHi}।`;
220 [Copy candidates] if (type === 'arrive') return 'Arrive at your destination.';
222 [Copy candidates] if (type === 'roundabout' || type === 'rotary') return `Enter the roundabout${onto}.`;
223 [Copy candidates] if (modifier.includes('uturn')) return `Make a U-turn${onto}.`;
224 [Copy candidates] if (modifier.includes('slight left')) return `Keep left${onto}.`;
225 [Copy candidates] if (modifier.includes('slight right')) return `Keep right${onto}.`;
226 [Copy candidates] if (modifier.includes('sharp left')) return `Turn sharp left${onto}.`;
227 [Copy candidates] if (modifier.includes('sharp right')) return `Turn sharp right${onto}.`;
228 [Copy candidates] if (modifier.includes('left')) return `Turn left${onto}.`;
229 [Copy candidates] if (modifier.includes('right')) return `Turn right${onto}.`;
230 [Copy candidates] return `Continue straight${onto}.`;
246 [Tuning] const distanceMeters = Math.max(1, Math.round(Number(osrmRoute.distance) || 0));
253 [Tuning, Copy candidates] `This ${modeLabel} route is longer than ${Math.round(maxRouteMeters / 1000)} kilometers.`,
257 [Tuning] ? Math.max(1, Math.round(distanceMeters / 1.35))
259 [Tuning] ? Math.max(1, Math.round(distanceMeters / 4.2))
260 [Tuning] : Math.max(1, Math.round(Number(osrmRoute.duration) || distanceMeters / 10));
296 [Locales, Copy candidates] instruction: language === 'hi' ? 'गंतव्य की ओर चलें।' : 'Walk toward your destination.',
309 [Copy candidates] note: 'Backup foot route (OSRM); sidewalk and crossing safety information unavailable.',
337 [Copy candidates] throw new RouteServiceError(404, 'ROUTE_NOT_FOUND', 'No route was found for this destination.');
388 [Tuning] if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
393 [Tuning] const url = `${osrmBaseUrl}/route/v1/${profile}/${request.origin.lon},${request.origin.lat};${request.destination.lon},${request.destination.lat}` +
404 [Copy candidates] throw new RouteServiceError(502, 'ROUTE_PROVIDER_ERROR', 'The backup route provider returned an error.');
408 [Copy candidates] throw new RouteServiceError(404, 'ROUTE_NOT_FOUND', 'No route was found for this destination.');
419 [Copy candidates] throw new RouteServiceError(503, 'ROUTE_UNAVAILABLE', 'Walking routes are unavailable on this server.');
462 [Locales] language: request.language === 'en' ? 'en-US' : 'hi-IN',
478 [Copy candidates] throw new RouteServiceError(502, 'ROUTE_PROVIDER_ERROR', 'The walking route provider returned an error.');
485 [Copy candidates] throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned invalid JSON.');
488 [Copy candidates] throw new RouteServiceError(404, 'ROUTE_NOT_FOUND', 'No walking route was found for this destination.');
494 [Tuning, Copy candidates] throw new RouteServiceError(504, 'ROUTE_PROVIDER_TIMEOUT', 'The walking route provider timed out.');
496 [Copy candidates] throw new RouteServiceError(502, 'ROUTE_PROVIDER_UNAVAILABLE', 'The walking route provider could not be reached.');
558 [Copy candidates] const message = knownError ? error.message : 'Walking route request failed. Please try again.';
572 [Copy candidates] const message = knownError ? error.message : 'Route suggestions request failed. Please try again.';
~~~~

### backend/services/routeService.test.js

~~~~text
11 [Geography, Tuning] origin: { lat: 18.52, lon: 73.85 },
12 [Geography, Tuning] destination: { lat: 18.522, lon: 73.852 },
13 [Locales] language: 'en',
16 [Geography, Tuning] { lat: 18.52, lon: 73.85 },
17 [Geography, Tuning] { lat: 18.521, lon: 73.851 },
18 [Geography, Tuning] { lat: 18.522, lon: 73.852 },
32 [Tuning] let previousLat = 0;
33 [Tuning] let previousLon = 0;
36 [Tuning] const lat = Math.round(point.lat * 1e6);
37 [Tuning] const lon = Math.round(point.lon * 1e6);
55 [Copy candidates] { instruction: 'Walk north.', begin_shape_index: 0, end_shape_index: 1, bearing_after: 0 },
56 [Copy candidates] { instruction: 'Turn right.', begin_shape_index: 1, end_shape_index: 2 },
63 [Copy candidates] test('requests blind pedestrian route and returns decoded polyline6 guidance', async () => {
67 [Network] valhallaUrl: 'https://valhalla.example/',
68 [Tuning] minIntervalMs: 0,
76 [Locales] const result = await service.getRoute({ ...request, language: 'hi' });
78 [Network] assert.equal(requestUrl, 'https://valhalla.example/route');
83 [Geography, Tuning] { lat: 18.52, lon: 73.85, type: 'break' },
84 [Geography, Tuning] { lat: 18.522, lon: 73.852, type: 'break' },
89 [Locales] language: 'hi-IN',
91 [Tuning] assert.equal(result.distanceMeters, 300);
95 [Copy candidates] { instruction: 'Walk north.', beginShapeIndex: 0, endShapeIndex: 1, bearingAfter: 0, type: null },
96 [Copy candidates] { instruction: 'Turn right.', beginShapeIndex: 1, endShapeIndex: 2, bearingAfter: null, type: null },
101 [Copy candidates] test('validates route coordinates and supported languages before contacting Valhalla', async () => {
104 [Tuning] minIntervalMs: 0,
107 [Copy candidates] throw new Error('must not fetch');
111 [Tuning] await assert.rejects(service.getRoute({ ...request, origin: { lat: 91, lon: 73 } }), {
114 [Locales] await assert.rejects(service.getRoute({ ...request, language: 'mr' }), {
120 [Copy candidates] test('rate-limits separate Valhalla requests and maps English to en-US', async () => {
123 [Network] valhallaUrl: 'https://valhalla.example',
124 [Tuning] minIntervalMs: 20,
127 [Locales] assert.equal(JSON.parse(options.body).language, 'en-US');
134 [Geography, Tuning] service.getRoute({ ...request, destination: { lat: 18.523, lon: 73.853 } }),
140 [Copy candidates] test('rejects routes longer than 10 km and reports missing routes clearly', async () => {
142 [Network] valhallaUrl: 'https://valhalla.example',
143 [Tuning] minIntervalMs: 0,
149 [Network] valhallaUrl: 'https://valhalla.example',
150 [Tuning] minIntervalMs: 0,
156 [Copy candidates] test('applies the upstream timeout and returns structured route errors', async () => {
158 [Network] valhallaUrl: 'https://valhalla.example',
159 [Tuning] minIntervalMs: 0,
160 [Tuning] timeoutMs: 10,
165 [Tuning] await assert.rejects(slow.getRoute(request), { code: 'ROUTE_PROVIDER_TIMEOUT', status: 504 });
169 [Copy candidates] throw new RouteServiceError(400, 'INVALID_LOCATION', 'Provide valid coordinates.');
188 [Copy candidates] error: { code: 'INVALID_LOCATION', message: 'Provide valid coordinates.' },
192 [Copy candidates] test('supports bicycle and auto travel modes and validates mode parameter', async () => {
195 [Network] valhallaUrl: 'https://valhalla.example',
196 [Tuning] minIntervalMs: 0,
204 [Tuning] assert.equal(driveRoute.distanceMeters, 25000);
216 [Copy candidates] test('getRoutes requests alternates from Valhalla and tags Fastest and Shortest routes', async () => {
219 [Network] valhallaUrl: 'https://valhalla.example',
220 [Tuning] minIntervalMs: 0,
233 [Copy candidates] { instruction: 'Walk north onto MG Road.', begin_shape_index: 0, end_shape_index: 2 },
246 [Copy candidates] { instruction: 'Turn left onto FC Road.', begin_shape_index: 0, end_shape_index: 2 },
261 [Copy candidates] assert.equal(result.routes[0].summaryLabel, 'Via MG Road');
263 [Copy candidates] assert.equal(result.routes[1].summaryLabel, 'Via FC Road');
266 [Copy candidates] test('normalizes bearing_after=360 and falls back to OSRM when Valhalla fails', async () => {
268 [Network] valhallaUrl: 'https://valhalla.example',
269 [Tuning] minIntervalMs: 0,
280 [Copy candidates] { instruction: 'Walk north.', begin_shape_index: 0, end_shape_index: 2, bearing_after: 360 },
291 [Network] valhallaUrl: 'https://valhalla.example',
292 [Network] osrmUrl: 'https://osrm.example',
294 [Tuning] minIntervalMs: 0,
296 [Network] if (String(url).startsWith('https://valhalla.example')) {
306 [Tuning] duration: 60,
310 [Copy candidates] { name: 'MG Road', geometry: encodePolyline6(points.slice(0, 2)), maneuver: { type: 'depart', modifier: 'straight', bearing_after: 45 } },
322 [Tuning] assert.equal(fallbackResult.routes[0].distanceMeters, 600);
325 [Copy candidates] assert.equal(fallbackResult.routes[0].maneuvers[0].instruction, 'Walk onto MG Road.');
330 [Copy candidates] test('sends safe pedestrian walkway/sidewalk costing options and exposes transparent safetyInfo', async () => {
333 [Network] valhallaUrl: 'https://valhalla.example',
336 [Tuning] minIntervalMs: 0,
~~~~

### backend/services/socketService.js

~~~~text
13 [Copy candidates] message: 'NAVIDOOR Real-Time Socket.IO Server Connected',
39 [Locales] const { query, language = 'en' } = data || {};
51 [Copy candidates] socket.emit('chat:error', { error: 'Failed to process chat query' });
58 [Locales] const { text, targetLanguage = 'en' } = data || {};
69 [Copy candidates] socket.emit('translate:error', { error: 'Translation error' });
77 [Copy candidates] const phone = io.socketPhones[socket.id] || data?.phone || 'Unknown User';
82 [Copy candidates] location: data ? data.location : 'Oak Lane',
99 [Copy candidates] obstacle: data ? data.obstacle : 'Chair 1.2m',
~~~~

### backend/services/translationService.js

~~~~text
10 [Locales] async translateText(text, targetLang = 'en') {
16 [Locales] if (targetLang === 'en') {
20 [Locales] const translatedEn = await this.queryTranslationApi(trimmed, 'en');
31 [Locales] if (!hasEnglishWords && targetLang === 'mr' && /^[\u0900-\u097F\s.,!?'"()-]+$/.test(trimmed)) {
59 [Locales] if (targetLang === 'mr') {
85 [Locales] } else if (targetLang === 'hi') {
104 [Network] const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
131 [Copy candidates] 'Clear path straight ahead': 'आगे का रास्ता साफ है',
132 [Copy candidates] 'Chair detected': 'कुर्सी का पता चला',
135 [Copy candidates] 'to your right': 'आपके दाहिने ओर',
136 [Copy candidates] 'in front': 'सामने',
137 [Copy candidates] 'Reading document text': 'दस्तावेज पढ़ा जा रहा है',
139 [Copy candidates] 'Take 1 tablet daily with water after meal': 'भोजन के बाद रोजाना पानी के साथ 1 गोली लें',
140 [Copy candidates] 'Pill bottle scanned': 'दवा की बोतल स्कैन की गई',
141 [Copy candidates] 'pills remaining': 'गोलियां बची हैं',
142 [Copy candidates] 'Bus stop sign detected': 'बस स्टॉप का बोर्ड दिखा',
143 [Copy candidates] 'arriving in': 'में पहुंच रही है',
145 [Copy candidates] 'Navigation guidance': 'मार्गदर्शन',
146 [Copy candidates] 'Walk straight': 'सीधे चलें',
148 [Copy candidates] 'Flashlight enabled': 'टॉर्च चालू की गई',
149 [Copy candidates] 'Flashlight off': 'टॉर्च बंद की गई',
150 [Copy candidates] 'Switched to rear environment camera': 'पीछे के कैमरे पर स्विच किया गया',
151 [Copy candidates] 'Switched to front selfie camera': 'सामने के कैमरे पर स्विच किया गया',
152 [Copy candidates] 'Spatial audio enabled': 'स्थानिक ऑडियो चालू है',
153 [Copy candidates] 'Spatial audio off': 'स्थानिक ऑडियो बंद है',
154 [Copy candidates] 'AI vision enabled': 'एआई विज़न चालू है',
155 [Copy candidates] 'AI vision paused': 'एआई विज़न रोका गया है'
158 [Copy candidates] 'Clear path straight ahead': 'पुढील मार्ग मोकळा आहे',
159 [Copy candidates] 'Chair detected': 'खुर्ची सापडली',
162 [Copy candidates] 'to your right': 'तुमच्या उजवीकडे',
163 [Copy candidates] 'in front': 'समोर',
164 [Copy candidates] 'Reading document text': 'कागदपत्र वाचले जात आहे',
165 [Copy candidates] 'Pill bottle scanned': 'गोळ्यांची बाटली स्कॅन झाली',
166 [Copy candidates] 'pills remaining': 'गोळ्या उरल्या आहेत',
167 [Copy candidates] 'Walk straight': 'सरळ चाला',
168 [Copy candidates] 'Flashlight enabled': 'टॉर्च चालू केला',
169 [Copy candidates] 'Flashlight off': 'टॉर्च बंद केला',
170 [Copy candidates] 'Switched to Location panel.': 'स्थान पॅनेलवर स्विच केले.',
171 [Copy candidates] 'Switched to Emergency Contacts panel.': 'आपत्कालीन संपर्क पॅनेलवर स्विच केले.',
172 [Copy candidates] 'Switched to Medical Info panel.': 'वैद्यकीय माहिती पॅनेलवर स्विच केले.',
173 [Copy candidates] 'Switched to Languages panel.': 'भाषा पॅनेलवर स्विच केले.',
174 [Copy candidates] 'Switched to Settings panel.': 'सेटिंग्ज पॅनेलवर स्विच केले.',
175 [Copy candidates] 'Switched to Read mode for document and text scanning.': 'वाचन मोडवर स्विच केले.',
176 [Copy candidates] 'Switched to Medicine mode for pill identification and dosage schedules.': 'औषध मोडवर स्विच केले.',
177 [Copy candidates] 'Switched to Transport mode for transit assistance.': 'वाहतूक मोडवर स्विच केले.',
178 [Copy candidates] 'Switched to Navigation mode for live obstacle avoidance.': 'दिशा मार्गदर्शन मोडवर स्विच केले.',
179 [Copy candidates] 'Switched to Family companion mode.': 'कुटुंब मोडवर स्विच केले.',
180 [Copy candidates] 'Switched to History log mode.': 'इतिहास मोडवर स्विच केले.',
181 [Copy candidates] 'Switched to next section.': 'पुढील विभागावर स्विच केले.',
182 [Copy candidates] 'Closing screen.': 'स्क्रीन बंद करत आहे.',
183 [Copy candidates] 'Opening User Profile and Medical ID.': 'वापरकर्ता प्रोफाइल आणि वैद्यकीय माहिती उघडत आहे.',
184 [Copy candidates] 'Logged out. Starting voice profile setup again.': 'लॉग आउट झाले. आवाज सेटअप पुन्हा सुरू करत आहे.',
185 [Copy candidates] 'Profile updated successfully.': 'प्रोफाइल यशस्वीरित्या अद्यतनित केले.',
186 [Copy candidates] 'Voice speed increased.': 'आवाजाचा वेग वाढवला.',
187 [Copy candidates] 'Voice speed decreased.': 'आवाजाचा वेग कमी केला.'
190 [Copy candidates] 'Clear path straight ahead': 'આગળનો રસ્તો સાફ છે',
191 [Copy candidates] 'Chair detected': 'ખુરશી મળી',
194 [Copy candidates] 'to your right': 'તમારી જમણી બાજુએ',
195 [Copy candidates] 'Walk straight': 'સીધા ચાલો',
196 [Copy candidates] 'Flashlight enabled': 'ટોર્ચ ચાલુ કરી',
197 [Copy candidates] 'Flashlight off': 'ટોર્ચ બંધ કરી'
200 [Copy candidates] 'Clear path straight ahead': 'முன்னால் பாதை தெளிவாக உள்ளது',
201 [Copy candidates] 'Chair detected': 'நாற்காலி கண்டறியப்பட்டது',
204 [Copy candidates] 'to your right': 'உங்கள் வலதுபுறம்',
205 [Copy candidates] 'Walk straight': 'நேராக நடக்கவும்'
208 [Copy candidates] 'Clear path straight ahead': 'ముందు దారి ఖాళీగా ఉంది',
209 [Copy candidates] 'Chair detected': 'కుర్చీ గుర్తించబడింది',
212 [Copy candidates] 'to your right': 'మీ కుడి వైపున',
213 [Copy candidates] 'Walk straight': 'తిన్నగా నడవండి'
216 [Copy candidates] 'Clear path straight ahead': 'ಮುಂದಿನ ಹಾದಿ ಸ್ಪಷ್ಟವಾಗಿದೆ',
217 [Copy candidates] 'Chair detected': 'ಕುರ್ಚಿ ಪತ್ತೆಯಾಗಿದೆ',
220 [Copy candidates] 'to your right': 'ನಿಮ್ಮ ಬಲಭಾಗದಲ್ಲಿ',
221 [Copy candidates] 'Walk straight': 'ನೇರವಾಗಿ ನಡೆಯಿರಿ'
224 [Copy candidates] 'Clear path straight ahead': 'മുന്നിലെ വഴി വ്യക്തമാണ്',
225 [Copy candidates] 'Chair detected': 'കസേര കണ്ടെത്തി',
228 [Copy candidates] 'to your right': 'നിങ്ങളുടെ വലതുവശത്ത്',
229 [Copy candidates] 'Walk straight': 'നേരെ നടക്കുക'
~~~~

### backend/services/whisperService.js

~~~~text
10 [Assets and models] const winBin = path.join(__dirname, '../bin/main.exe');
24 [Assets and models] const baseModel = path.join(__dirname, '../models/whisper/ggml-base.bin');
25 [Assets and models] const smallModel = path.join(__dirname, '../models/whisper/ggml-small.bin');
26 [Assets and models] const tinyModel = path.join(__dirname, '../models/whisper/ggml-tiny.bin');
46 [Copy candidates] const cmd = `"${ffmpegPath}" -y -i "${inputPath}" -ar 16000 -ac 1 -c:a pcm_s16le "${outputPath}"`;
49 [Tuning] const outSize = fs.existsSync(outputPath) ? fs.statSync(outputPath).size : 0;
63 [Tuning] if (fileSize < 44) return null;
65 [Tuning] const sampleRate = buffer.readUInt32LE(24);
66 [Tuning] const channels = buffer.readUInt16LE(22);
67 [Tuning] const bitsPerSample = buffer.readUInt16LE(34);
68 [Tuning] const pcmData = buffer.slice(44);
70 [Tuning] const duration = (numSamples / (sampleRate * Math.max(1, channels))).toFixed(2);
81 [Tuning] const rms = Math.sqrt(sumSquares / Math.max(1, numSamples)).toFixed(4);
88 [Fixtures and seeds] format: `PCM ${bitsPerSample}-bit`,
92 [Tuning] hasSpeech: parseFloat(rms) > 0.001
101 [Locales] isSuspiciousScript(text, targetLang = 'mr') {
121 [Locales] getCodeSwitchPrompt(langCode = 'mr') {
123 [Locales] case 'mr':
124 [Copy candidates] return 'Marathi and English code-switching. माझा phone कुठे आहे? Camera चालू करून सांग. आज meeting किती वाजता आहे? मला app मध्ये login करता येत नाही.';
125 [Locales] case 'hi':
126 [Copy candidates] return 'Hindi and English code-switching. मेरा phone कहाँ है? Camera चालू करो. आज meeting कितने बजे है? मुझे app में login करना है.';
127 [Locales] case 'en':
128 [Copy candidates] return 'English speech. Where is my phone? Can you hear my voice? Turn on the camera.';
129 [Locales] case 'gu':
130 [Copy candidates] return 'Gujarati and English code-switching. મારો phone ક્યાં છે? Camera ચાલુ કરો.';
131 [Locales] case 'pa':
132 [Copy candidates] return 'Punjabi and English code-switching. ਮੇਰਾ phone ਕਿੱਥੇ ਹੈ? Camera ਚਾਲੂ ਕਰੋ.';
134 [Copy candidates] return 'Multilingual speech and English code-switching.';
141 [Copy candidates] const cmd = `"${this.binPath}" -m "${modelPath}" -l ${langArg} -t 8 -nt ${promptArg} -f "${wavPath}"`;
170 [Locales] async transcribeAudio(audioFilePath, languageCode = 'en') {
175 [Locales] const langMeta = validLanguageCode ? getLanguageMeta(validLanguageCode) : getLanguageMeta('en');
176 [Locales] const whisperLang = (langMeta && langMeta.whisperLang) ? langMeta.whisperLang : 'en';
180 [Locales, Tuning] return { text: '', language: validLanguageCode || 'en', confidence: 0, engine: 'whisper.cpp' };
186 [Assets and models] const real16kWavPath = path.join(__dirname, '../temp', `${recordingId}_16k.wav`);
214 [Copy candidates] const retryResult = await this.executeWhisperPass(wav16kPath, activeModel, whisperLang, 'Marathi and English code-switching.');
235 [Locales] language: validLanguageCode || 'en',
236 [Tuning] confidence: cleanedText ? 0.96 : 0,
240 [Assets and models] engine: `whisper.cpp-${modelName}`,
246 [Locales, Tuning] return { text: '', language: validLanguageCode || 'en', confidence: 0, engine: 'whisper.cpp', real16kWavPath };
~~~~

### backend/services/yoloClientService.js

~~~~text
10 [Network] const YOLO_SERVICE_URL = process.env.YOLO_SERVICE_URL || 'http://127.0.0.1:5003';
19 [Assets and models, Tuning] path.join(localAppData, 'Programs', 'Python', 'Python310', 'python.exe'),
20 [Assets and models, Tuning] path.join(localAppData, 'Programs', 'Python', 'Python311', 'python.exe'),
21 [Assets and models] 'C:\\Users\\HP\\venv\\Scripts\\python.exe',
40 [Tuning] async ensureServerRunning(waitReadyMs = 20000) {
51 [Tuning] console.log('[YOLOClientService]: Starting Python YOLO microservice on port 5003...');
76 [Tuning] await new Promise((r) => setTimeout(r, 400));
107 [Tuning] const response = await fetch(`${this.baseUrl}/health`, { signal: AbortSignal.timeout(2000) });
110 [Copy candidates] if (!this.isOnline && this.lastFailure) console.log(`[YOLOClientService] Service recovered at ${this.baseUrl}`);
119 [Copy candidates] return { online: false, error: 'YOLO service offline' };
122 [Locales] async detectFrame(imageBase64, language = 'en') {
128 [Tuning] signal: AbortSignal.timeout(10000),
135 [Copy candidates] error: 'YOLO engine busy, frame dropped',
140 [Copy candidates] guidance_hint: 'Processing busy. Path unverified.',
143 [Tuning] latency_ms: 0,
148 [Copy candidates] throw new Error(`YOLO service responded with HTTP ${response.status}`);
152 [Copy candidates] if (!this.isOnline && this.lastFailure) console.log(`[YOLOClientService] Service recovered at ${this.baseUrl}`);
158 [Copy candidates] if (this.lastFailure !== error.message) console.error(`[YOLOClientService] Detection failed at ${this.baseUrl}:`, error);
167 [Copy candidates] guidance_hint: 'Perception offline. Path unverified.',
170 [Tuning] latency_ms: 0,
175 [Locales] async detectBus(imageBase64, language = 'en') {
181 [Tuning] signal: AbortSignal.timeout(4000),
194 [Locales] async detectMedicine(imageBase64, language = 'en') {
200 [Tuning] signal: AbortSignal.timeout(5000),
~~~~

### backend/test_5pass_marathi_verification.js

~~~~text
11 [Assets and models] const cleanWav = path.join(__dirname, 'temp/test_clean_16k.wav');
21 [Tuning] console.log(`ATTEMPT ${i} / 5`);
25 [Locales] const sttResult = await whisperService.transcribeAudio(cleanWav, 'mr');
28 [Locales] const aiResult = await aiAssistantService.processQuery(sttResult.text, 'mr', { detectedObjects: [] });
31 [Copy candidates] const isPass = aiResult.answer.includes('हो, तुमचा आवाज ऐकू येत आहे') || sttResult.text.length > 0;
35 [Tuning] recordingDuration: sttResult.wavMetrics?.duration || '4.34s',
36 [Tuning] audioRMS: sttResult.wavMetrics?.RMS || '0.2107',
45 [Tuning] console.log(`[Attempt ${i}] Result:`, JSON.stringify(record, null, 2));
52 [Tuning] console.log(`Overall Pass Rate: ${passCount} / 5 (${(passCount / 5) * 100}%)`);
~~~~

### backend/test_codeswitching_10cases.js

~~~~text
10 [Locales, Copy candidates] { id: 1, text: 'माझा आवाज ऐकू येत आहे का?', lang: 'mr', type: 'Pure Marathi' },
11 [Locales, Copy candidates] { id: 2, text: 'माझा phone कुठे आहे?', lang: 'mr', type: 'Marathi-English Code-Switching' },
12 [Locales, Copy candidates] { id: 3, text: 'आज meeting किती वाजता आहे?', lang: 'mr', type: 'Marathi-English Code-Switching' },
13 [Locales, Copy candidates] { id: 4, text: 'Camera चालू करून मला काय दिसतंय ते सांग.', lang: 'mr', type: 'Marathi-English Code-Switching' },
14 [Locales, Copy candidates] { id: 5, text: 'Where is my phone?', lang: 'en', type: 'Pure English' },
15 [Locales, Copy candidates] { id: 6, text: 'मला app मध्ये login करता येत नाही.', lang: 'mr', type: 'Marathi-English Code-Switching' },
16 [Locales, Copy candidates] { id: 7, text: 'मला रस्ता पार करण्यासाठी मदत हवी आहे.', lang: 'mr', type: 'Pure Marathi' },
17 [Locales, Copy candidates] { id: 8, text: 'Can you please guide me to the nearest pharmacy?', lang: 'en', type: 'Pure English' },
18 [Locales, Copy candidates] { id: 9, text: 'क्या आपको मेरी आवाज सुनाई दे रही है?', lang: 'hi', type: 'Pure Hindi' },
19 [Locales, Copy candidates] { id: 10, text: 'माझा आवाज ऐकू येत आहे का?', lang: 'mr', type: 'Repetition Pass (No Russian/Arabic jumping)' }
28 [Tuning] console.log(`[STT] Audio duration: 4.34s`);
~~~~

### backend/test_family_pairing_flow.js

~~~~text
11 [Credentials or identity] [REDACTED credential or identity context]
15 [Credentials or identity] [REDACTED credential or identity context]
16 [Credentials or identity] [REDACTED credential or identity context]
31 [Credentials or identity] [REDACTED credential or identity context]
32 [Credentials or identity] [REDACTED credential or identity context]
33 [Credentials or identity] [REDACTED credential or identity context]
36 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
38 [Credentials or identity] [REDACTED credential or identity context]
39 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
42 [Credentials or identity] [REDACTED credential or identity context]
43 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
45 [Credentials or identity] [REDACTED credential or identity context]
46 [Copy candidates] return res.status(400).json({ success: false, error: 'Cannot pair with your own device.' });
49 [Credentials or identity] [REDACTED credential or identity context]
50 [Credentials or identity] [REDACTED credential or identity context]
51 [Credentials or identity] [REDACTED credential or identity context]
53 [Credentials or identity] [REDACTED credential or identity context]
84 [Copy candidates] return res.status(404).json({ success: false, error: 'Connection not found' });
96 [Copy candidates] return res.status(404).json({ success: false, error: 'Connection not found' });
104 [Network] await new Promise(resolve => server.listen(5099, '127.0.0.1', resolve));
105 [Network] const baseUrl = 'http://127.0.0.1:5099';
109 [Credentials or identity] [REDACTED credential or identity context]
111 [Credentials or identity] [REDACTED credential or identity context]
114 [Credentials or identity] [REDACTED credential or identity context]
120 [Copy candidates] navidoorName: 'Aarav Sharma',
121 [Copy candidates] navidoorPhone: '+91 98123 45678',
126 [Credentials or identity] [REDACTED credential or identity context]
130 [Credentials or identity] [REDACTED credential or identity context]
137 [Copy candidates] companionPhone: '+91 98123 45678',
145 [Credentials or identity, Tuning] [REDACTED credential or identity context]
146 [Credentials or identity] [REDACTED credential or identity context]
152 [Copy candidates] companionName: 'Sunita Sharma',
153 [Copy candidates] companionPhone: '+91 98765 43210',
158 [Credentials or identity] [REDACTED credential or identity context]
161 [Credentials or identity] [REDACTED credential or identity context]
162 [Credentials or identity] [REDACTED credential or identity context]
169 [Copy candidates] companionPhone: '+91 99999 99999',
~~~~

### backend/test_neon_e2e.js

~~~~text
10 [Credentials or identity] const TEST_USER_PHONE = '[REDACTED phone]';
11 [Credentials or identity] const TEST_CAREGIVER_PHONE = '[REDACTED phone]';
12 [Network] const BASE_URL = 'http://127.0.0.1:5099';
20 [Network, Tuning] process.env.PORT = '5099';
22 [Tuning] await new Promise((r) => setTimeout(r, 1500));
52 [Copy candidates] assert.strictEqual(health.data.databaseOnline, true, 'Neon Postgres must be online!');
57 [Copy candidates] name: 'E2E Test User',
58 [Locales] languageCode: 'mr',
60 [Tuning] speechRate: 1.15,
63 [Copy candidates] assert.strictEqual(profileRes.data.user.name, 'E2E Test User');
68 [Copy candidates] name: 'E2E Caregiver',
71 [Credentials or identity] [REDACTED credential or identity context]
76 [Credentials or identity] [REDACTED credential or identity context]
79 [Credentials or identity] [REDACTED credential or identity context]
81 [Copy candidates] assert.strictEqual(goodLogin.data.user.name, 'E2E Caregiver');
85 [Credentials or identity] [REDACTED credential or identity context]
86 [Credentials or identity] [REDACTED credential or identity context]
89 [Copy candidates] navidoorName: 'E2E Test User',
92 [Credentials or identity] [REDACTED credential or identity context]
95 [Copy candidates] companionName: 'E2E Caregiver',
107 [Credentials or identity] [REDACTED credential or identity context]
121 [Copy candidates] name: 'E2E Caregiver',
126 [Copy candidates] assert.strictEqual(contact.data.contact.name, 'E2E Caregiver');
132 [Copy candidates] name: 'Paracetamol 500mg',
133 [Copy candidates] dosage: '1 Tablet',
145 [Geography, Tuning] latitude: 19.076,
146 [Geography, Tuning] longitude: 72.8777,
147 [Copy candidates] address: 'Dadar West, Mumbai',
152 [Geography, Tuning] latitude: 19.076,
153 [Geography, Tuning] longitude: 72.8777,
154 [Copy candidates] address: 'Dadar West, Mumbai',
160 [Copy candidates] assert.strictEqual(dash.data.data.userName, 'E2E Test User');
161 [Copy candidates] assert.strictEqual(dash.data.data.location.address, 'Dadar West, Mumbai');
171 [Copy candidates] rawText: 'BUS 204 DADAR',
172 [Copy candidates] spokenSummary: 'Bus 204 heading towards Dadar.',
173 [Locales] language: 'en',
185 [Tuning, Copy candidates] const timer = setTimeout(() => reject(new Error('Socket.IO connect timeout')), 5000);
192 [Copy candidates] socket.emit('register', { phone: TEST_USER_PHONE, role: 'navidoor_user', name: 'E2E Test User' });
193 [Tuning] await new Promise((r) => setTimeout(r, 400));
200 [Geography, Tuning] latitude: 19.082,
201 [Geography, Tuning] longitude: 72.881,
202 [Copy candidates] location: 'Socket SOS Street, Mumbai',
208 [Geography, Tuning, Copy candidates] location: { latitude: 19.082, longitude: 72.881, address: 'Socket Live Location, Mumbai', battery: '88%' },
212 [Tuning] await new Promise((r) => setTimeout(r, 1200));
216 [Copy candidates] where: { userId: profileRes.data.user.id, address: 'Socket SOS Street, Mumbai' },
219 [Copy candidates] where: { userId: profileRes.data.user.id, address: 'Socket Live Location, Mumbai' },
221 [Copy candidates] assert.ok(sosRows.length >= 1, 'Socket.IO emergency:sos must persist SosAlert to Neon');
222 [Copy candidates] assert.ok(locRows.length >= 1, 'Socket.IO family:locationUpdate must persist LocationSnapshot to Neon');
228 [Credentials or identity] [REDACTED credential or identity context]
~~~~

### backend/test_ocr_backend_verification.js

~~~~text
22 [Fixtures and seeds] const mockMedOcr = {
23 [Copy candidates] text: 'PARACETAMOL TABLETS IP\n500mg\nDOSAGE: 1 TABLET AS DIRECTED\nEXPIRY: 12/28',
26 [Copy candidates] medicine_name: 'PARACETAMOL TABLETS IP',
31 [Tuning, Copy candidates] { text: 'PARACETAMOL TABLETS IP', confidence: 0.95 },
32 [Tuning] { text: '500mg', confidence: 0.98 },
33 [Tuning] { text: 'EXPIRY: 12/28', confidence: 0.91 }
37 [Locales, Fixtures and seeds] const medResult = await ocrSemanticService.processSemanticResult(mockMedOcr, 'en');
41 [Copy candidates] throw new Error('Medicine name missing from spoken summary');
46 [Fixtures and seeds] const mockBusOcr = {
47 [Copy candidates] text: 'BUS 204\nDADAR VIA SION',
51 [Copy candidates] destination: 'DADAR VIA SION'
54 [Tuning, Copy candidates] { text: 'BUS 204', confidence: 0.96 },
55 [Tuning, Copy candidates] { text: 'DADAR VIA SION', confidence: 0.94 }
59 [Locales, Fixtures and seeds] const busResult = await ocrSemanticService.processSemanticResult(mockBusOcr, 'en');
64 [Copy candidates] throw new Error('Route number missing from spoken summary');
69 [Fixtures and seeds] const mockHospitalOcr = {
70 [Copy candidates] text: 'CARDIOLOGY CONSULTATION\nROOM 104\nDR. MEHTA',
73 [Copy candidates] department: 'CARDIOLOGY CONSULTATION',
77 [Tuning, Copy candidates] { text: 'CARDIOLOGY CONSULTATION', confidence: 0.97 },
78 [Tuning, Copy candidates] { text: 'ROOM 104', confidence: 0.99 }
82 [Locales, Fixtures and seeds] const hospResult = await ocrSemanticService.processSemanticResult(mockHospitalOcr, 'en');
87 [Copy candidates] throw new Error('Room number missing from spoken summary');
92 [Fixtures and seeds] const mockDoorOcr = {
93 [Copy candidates] text: 'CONFERENCE ROOM B\nSTAFF ONLY',
96 [Copy candidates] door_name: 'CONFERENCE ROOM B'
98 [Tuning, Copy candidates] lines: [{ text: 'CONFERENCE ROOM B', confidence: 0.95 }]
101 [Locales, Fixtures and seeds] const mrResult = await ocrSemanticService.processSemanticResult(mockDoorOcr, 'mr');
~~~~

### backend/test_phase4_sync_e2e.js

~~~~text
10 [Credentials or identity] const TEST_PHONE = '[REDACTED phone]';
11 [Network] const BASE_URL = 'http://127.0.0.1:5098';
27 [Tuning] signal: AbortSignal.timeout(1000),
40 [Copy candidates] name: 'Offline Sync User',
41 [Locales] languageCode: 'hi',
51 [Copy candidates] name: 'Metformin 500mg',
52 [Copy candidates] dosage: '1 Tablet',
60 [Tuning] console.log('[1] Offline mutations queued safely (3 items in pending queue).');
63 [Network, Tuning] process.env.PORT = '5098';
65 [Tuning] await new Promise((r) => setTimeout(r, 1500));
87 [Copy candidates] assert.strictEqual(boot.user.name, 'Offline Sync User');
88 [Locales] assert.strictEqual(boot.user.languageCode, 'hi');
92 [Copy candidates] assert.strictEqual(boot.medications[0].name, 'Metformin 500mg');
~~~~

### backend/test_prisma_phase1.js

~~~~text
19 [Credentials or identity] if (normalized !== '[REDACTED phone]') {
20 [Credentials or identity] throw new Error(`Expected [REDACTED phone], got ${normalized}`);
26 [Network, Credentials or identity, Tuning] [REDACTED credential or identity context]
44 [Copy candidates] throw new Error(`Missing Prisma model delegate: ${model}`);
~~~~

### backend/test_real_family_pairing.js

~~~~text
4 [Network] const BACKEND_URL = 'http://127.0.0.1:5001';
17 [Tuning] timeout: 3000,
34 [Copy candidates] reject(new Error('Request timed out'));
43 [Tuning] const req = http.get(`${BACKEND_URL}${path}`, { timeout: 3000 }, (res) => {
57 [Copy candidates] reject(new Error('Request timed out'));
95 [Copy candidates] assert(userSocket.connected && companionSocket.connected, 'Socket.IO Real-time Connection Established');
98 [Copy candidates] const userPhone = '+91 98111 22222';
99 [Copy candidates] const companionPhone = '+91 98333 44444';
104 [Credentials or identity] [REDACTED credential or identity context]
106 [Credentials or identity] [REDACTED credential or identity context]
117 [Copy candidates] assert(parsedQr.v === 1 && parsedQr.type === 'navidoor_pair', 'QR Payload Format Valid');
118 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
119 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
122 [Credentials or identity] [REDACTED credential or identity context]
125 [Copy candidates] navidoorName: 'Aarav Sharma',
129 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
132 [Credentials or identity, Tuning] [REDACTED credential or identity context]
139 [Credentials or identity] [REDACTED credential or identity context]
142 [Copy candidates] companionName: 'Priya Sharma',
147 [Credentials or identity, Tuning, Copy candidates] [REDACTED credential or identity context]
148 [Copy candidates] assert(claimRes.body.connection && claimRes.body.connection.status === 'pending', 'Connection Created with Status PENDING');
154 [Tuning] await new Promise((r) => setTimeout(r, 200));
156 [Copy candidates] assert(socketReceivedRequest !== null, 'NAVIDOOR User Received Real-time Socket Connection Request');
157 [Copy candidates] assert(socketReceivedRequest && socketReceivedRequest.companionName === 'Priya Sharma', 'Received Companion Name matches "Priya Sharma"');
161 [Copy candidates] assert(pendingRes.status === 200 && pendingRes.body.requests.length > 0, 'Pending Request Visible via API Endpoint');
164 [Credentials or identity] [REDACTED credential or identity context]
165 [Credentials or identity] [REDACTED credential or identity context]
168 [Copy candidates] companionName: 'Unknown Person',
170 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
173 [Credentials or identity] [REDACTED credential or identity context]
174 [Credentials or identity] [REDACTED credential or identity context]
175 [Credentials or identity] [REDACTED credential or identity context]
181 [Credentials or identity] [REDACTED credential or identity context]
185 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
189 [Credentials or identity] [REDACTED credential or identity context]
190 [Credentials or identity] [REDACTED credential or identity context]
196 [Credentials or identity] [REDACTED credential or identity context]
200 [Copy candidates] assert(selfClaimRes.status === 400 && selfClaimRes.body.success === false, 'Self-Pairing Forbidden (Cannot pair with own device)');
214 [Copy candidates] assert(approveRes.status === 200 && approveRes.body.status === 'connected', 'Connection Status Transitioned to CONNECTED on Backend');
218 [Tuning] await new Promise((r) => setTimeout(r, 200));
220 [Copy candidates] assert(companionReceivedResponse !== null && companionReceivedResponse.approved === true, 'Companion Socket Received Real-time Approval Signal');
226 [Copy candidates] 'Active Connection Verified in System Registry'
240 [Copy candidates] assert(disconnectRes.status === 200 && disconnectRes.body.status === 'disconnected', 'Connection Status Transitioned to DISCONNECTED');
243 [Tuning] await new Promise((r) => setTimeout(r, 200));
245 [Copy candidates] assert(companionReceivedRevoke !== null, 'Companion Received Real-Time Connection Revoked Notification');
~~~~

### backend/test_response_generation_verification.js

~~~~text
10 [Copy candidates] name: 'CASE 1: Imperfect Marathi STT Audibility Check',
11 [Copy candidates] query: 'माजा अवाज आएकू येट आहेखा',
12 [Locales] language: 'mr',
13 [Copy candidates] expectedKeyword: 'हो, तुमचा आवाज ऐकू येत आहे.'
16 [Copy candidates] name: 'CASE 2: Weather Question',
17 [Copy candidates] query: 'आज हवामान कसं आहे?',
18 [Locales] language: 'mr',
22 [Copy candidates] name: 'CASE 3: Vision Environment Question',
23 [Copy candidates] query: 'समोर काय आहे?',
24 [Locales] language: 'mr',
28 [Copy candidates] name: 'CASE 4: Audio Volume Question',
29 [Copy candidates] query: 'मला नीट ऐकू येत नाही',
30 [Locales] language: 'mr',
34 [Copy candidates] name: 'CASE 5: Unintelligible / Garbled Speech',
35 [Copy candidates] query: 'कुवैती केक झझझ',
36 [Locales] language: 'mr',
37 [Copy candidates] expectedKeyword: 'मला नीट समजलं नाही. कृपया पुन्हा सांगा.'
40 [Copy candidates] name: 'CASE 6: English Question',
41 [Copy candidates] query: 'Can you hear me?',
42 [Locales] language: 'en',
43 [Copy candidates] expectedKeyword: 'I can hear your voice'
46 [Copy candidates] name: 'CASE 7: Hindi Question',
47 [Copy candidates] query: 'क्या मेरी आवाज आ रही है?',
48 [Locales] language: 'hi',
49 [Copy candidates] expectedKeyword: 'आपकी आवाज़ सुनाई दे रही है'
52 [Copy candidates] name: 'CASE 8: Marathi Question (Alternate Phonetic)',
53 [Copy candidates] query: 'माझा आवाज ऐकू येतोय का?',
54 [Locales] language: 'mr',
55 [Copy candidates] expectedKeyword: 'हो, तुमचा आवाज ऐकू येत आहे.'
~~~~

### backend/test_stt_marathi_verification.js

~~~~text
10 [Assets and models] const cleanWav = path.join(__dirname, 'temp/test_clean_16k.wav');
19 [Locales] const resMr = await whisperService.transcribeAudio(cleanWav, 'mr');
24 [Locales] const resHi = await whisperService.transcribeAudio(cleanWav, 'hi');
29 [Locales] const resEn = await whisperService.transcribeAudio(cleanWav, 'en');
~~~~

### frontend/App.tsx

~~~~text
14 [Fixtures and seeds] import { FamilyQRCodeModal } from './src/components/family/FamilyQRCodeModal';
76 [Copy candidates] const recentTaps = tapHistoryRef.current.filter((t) => now - t < 850);
80 [Tuning] console.log(`[ScreenTap] Tap registered via ${source} (${recentTaps.length}/3 in 850ms)`);
~~~~

### frontend/app.json

~~~~text
15 [Copy candidates] "NSCameraUsageDescription": "NAVIDOOR requires camera access for AI vision obstacle detection, text reading, and spatial navigation.",
16 [Copy candidates] "NSMicrophoneUsageDescription": "NAVIDOOR requires microphone access for voice assistant navigation commands."
39 [Copy candidates] "cameraPermission": "Allow NAVIDOOR to access your camera for real-time spatial navigation and vision AI."
~~~~

### frontend/metro.config.js

~~~~text
5 [Fixtures and seeds] const frontendNodeModules = path.resolve(projectRoot, 'node_modules');
6 [Fixtures and seeds] const parentNodeModules = path.resolve(projectRoot, '..', 'node_modules');
20 [Fixtures and seeds] config.resolver.nodeModulesPaths = [frontendNodeModules];
22 [Fixtures and seeds] config.resolver.extraNodeModules = {
23 [Fixtures and seeds] react: path.resolve(frontendNodeModules, 'react'),
24 [Fixtures and seeds] 'react-dom': path.resolve(frontendNodeModules, 'react-dom'),
25 [Fixtures and seeds] 'react-native': path.resolve(frontendNodeModules, 'react-native'),
26 [Fixtures and seeds] 'react-native-web': path.resolve(frontendNodeModules, 'react-native-web'),
27 [Fixtures and seeds] 'react-native-safe-area-context': path.resolve(frontendNodeModules, 'react-native-safe-area-context'),
28 [Fixtures and seeds] zustand: path.resolve(frontendNodeModules, 'zustand'),
29 [Fixtures and seeds] 'use-sync-external-store': path.resolve(frontendNodeModules, 'use-sync-external-store'),
32 [Fixtures and seeds] const escapedParentNodeModules = parentNodeModules.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
34 [Fixtures and seeds] (pkg) => new RegExp(`^${escapedParentNodeModules}[\\\\/]${pkg}[\\\\/].*`)
~~~~

### frontend/package.json

~~~~text
6 [Copy candidates] "dev": "expo start --tunnel",
7 [Copy candidates] "start": "expo start",
8 [Copy candidates] "go": "expo start --go",
9 [Copy candidates] "go:tunnel": "expo start --go --tunnel",
10 [Copy candidates] "tunnel": "expo start --tunnel",
11 [Copy candidates] "android": "expo run:android",
12 [Copy candidates] "ios": "expo run:ios",
13 [Copy candidates] "web": "expo start --web",
14 [Copy candidates] "build:web": "expo export -p web",
16 [Copy candidates] "server": "node backend/index.js"
~~~~

### frontend/src/components/camera/AIVisionOverlay.tsx

~~~~text
25 [Copy candidates] hospital_department: { label: 'HOSPITAL DEPT', icon: '🏢', color: '#EF4444' },
26 [Copy candidates] bus_board: { label: 'BUS BOARD', icon: '🚌', color: '#F59E0B' },
28 [Copy candidates] door_label: { label: 'DOOR SIGN', icon: '🚪', color: '#3B82F6' },
110 [Copy candidates] : { label: 'READING ASSISTANT', icon: '📖', color: '#0284C7' };
154 [Tuning] const isHazard = obj.isHazard || obj.distanceMeters < 2.0;
193 [Copy candidates] { id: 'assist' as const, label: 'Indoor Guide' },
194 [Copy candidates] { id: 'read' as const, label: 'Read Text' },
231 [Tuning] <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
232 [Copy candidates] {isOcrScanning && <Text style={styles.ocrScanningTag}>SCANNING...</Text>}
237 [Copy candidates] accessibilityLabel="Open full accessible document reader"
240 [Tuning] <BookOpen size={12} color={themeMode === 'highContrastAmber' ? '#FFD700' : '#38BDF8'} />
258 [Copy candidates] accessibilityLabel={`Read aloud: ${lastAnnouncement || activeReadText}`}
259 [Copy candidates] accessibilityHint="Tap to listen to scanned text again"
266 [Tuning] fontSize: Math.round(14 * fontMult),
273 [Copy candidates] {lastAnnouncement || activeReadText || 'Point camera at any sign, label, or document to read.'}
284 [Copy candidates] accessibilityLabel="Previous sentence"
287 [Tuning] <ChevronLeft size={14} color="#38BDF8" />
288 [Copy candidates] <Text style={styles.ocrStepChipText}>PREV</Text>
295 [Copy candidates] accessibilityLabel="Next sentence"
298 [Copy candidates] <Text style={styles.ocrStepChipText}>NEXT</Text>
299 [Tuning] <ChevronRight size={14} color="#38BDF8" />
310 [Copy candidates] accessibilityLabel={isReadingAloud ? 'Pause reading aloud' : 'Read scanned text out loud'}
313 [Tuning] {isReadingAloud ? <VolumeX size={16} color="#FFFFFF" /> : <Volume2 size={16} color="#FFFFFF" />}
321 [Copy candidates] accessibilityLabel="Scan text in camera view"
324 [Tuning] <Eye size={16} color="#0284C7" />
325 [Copy candidates] <Text style={styles.ocrActionBtnTextSecondary}>GLANCE</Text>
332 [Copy candidates] accessibilityLabel="Capture high definition document snapshot"
335 [Tuning] <Camera size={16} color="#0284C7" />
336 [Copy candidates] <Text style={styles.ocrActionBtnTextSecondary}>DEEP</Text>
346 [Copy candidates] accessibilityLabel={`AI Voice Guidance: ${lastAnnouncement}`}
347 [Copy candidates] accessibilityHint="Tap to replay spatial voice description out loud"
352 [Tuning] <Pill size={18} color="#153E35" />
354 [Tuning] <Bus size={18} color="#153E35" />
356 [Tuning] <Sparkles size={18} color="#0284C7" />
362 [Copy candidates] ? 'Medicine assistant ready. Scan a label or open your prescription schedule.'
364 [Copy candidates] ? 'Public transport assistant ready. Scan a bus board or check nearby stops.'
365 [Copy candidates] : 'AI Vision active. Scanning surroundings...')}
368 [Tuning] <Volume2 size={16} color="#FFFFFF" />
377 [Copy candidates] accessibilityLabel="Scan medicine label"
380 [Tuning] <Camera size={16} color="#FFFFFF" />
381 [Copy candidates] <Text style={styles.contextPrimaryText}>Scan Label</Text>
386 [Copy candidates] accessibilityLabel="Open prescription schedule and medical ID"
389 [Tuning] <Pill size={16} color={COLORS.forestGreen} />
390 [Copy candidates] <Text style={styles.contextSecondaryText}>Prescriptions</Text>
400 [Copy candidates] accessibilityLabel="Scan bus board or route number"
403 [Tuning] <Bus size={16} color="#FFFFFF" />
404 [Copy candidates] <Text style={styles.contextPrimaryText}>Scan Bus</Text>
409 [Copy candidates] accessibilityLabel="Open nearby bus stops and GPS"
412 [Tuning] <MapPin size={16} color={COLORS.forestGreen} />
413 [Copy candidates] <Text style={styles.contextSecondaryText}>Nearby Stops</Text>
418 [Copy candidates] accessibilityLabel="Open outdoor map navigation"
421 [Tuning] <Compass size={16} color={COLORS.forestGreen} />
422 [Copy candidates] <Text style={styles.contextSecondaryText}>Map</Text>
450 [Tuning] borderRadius: 16,
459 [Tuning] borderRadius: 12,
466 [Tuning] fontSize: 12,
490 [Tuning] borderRadius: 14,
494 [Tuning] fontSize: 13,
508 [Tuning] borderRadius: 14,
512 [Tuning] fontSize: 12.5,
522 [Tuning] borderRadius: 20,
529 [Tuning] shadowRadius: 10,
535 [Tuning] borderRadius: 16,
543 [Tuning] fontSize: 13,
550 [Tuning] borderRadius: 14,
558 [Tuning] borderRadius: 12,
565 [Tuning] borderRadius: 6,
572 [Tuning] fontSize: 10,
577 [Tuning] fontSize: 11,
584 [Tuning] borderRadius: 8,
591 [Tuning] borderRadius: 4,
597 [Tuning] fontSize: 11,
605 [Tuning] borderRadius: 20,
611 [Tuning] shadowRadius: 14,
620 [Tuning] borderRadius: 8,
626 [Tuning] fontSize: 11,
632 [Tuning] fontSize: 10,
641 [Tuning] fontSize: 14,
656 [Tuning] borderRadius: 12,
674 [Tuning] borderRadius: 12,
680 [Tuning] fontSize: 12,
686 [Tuning] fontSize: 11,
695 [Tuning] borderRadius: 8,
700 [Tuning] fontSize: 10,
716 [Tuning] borderRadius: 8,
721 [Tuning] fontSize: 10,
726 [Tuning] fontSize: 11,
~~~~

### frontend/src/components/camera/CameraControlsOverlay.tsx

~~~~text
4 [Tuning] import { Zap, ZapOff, RefreshCw, Volume2 } from 'lucide-react-native';
59 [Copy candidates] speak('NAVIDOOR AI Vision Assist Ready.', true);
63 [Tuning] const iconSize = isNarrowScreen ? 16 : 19;
73 [Copy candidates] accessibilityLabel={torchOn ? 'Flashlight is ON. Tap to turn off flashlight.' : 'Flashlight is OFF. Tap to illuminate environment.'}
74 [Copy candidates] accessibilityHint="Toggles camera flashlight for scanning in low light"
77 [Tuning] {torchOn ? <Zap size={iconSize} color="#F59E0B" /> : <ZapOff size={iconSize} color="#FFFFFF" />}
87 [Copy candidates] accessibilityLabel={`Camera pointing ${cameraFacing === 'back' ? 'outward to environment' : 'towards user'}. Tap to switch camera.`}
88 [Copy candidates] accessibilityHint="Switches between rear environment camera and front self camera"
92 [Copy candidates] <Text style={styles.utilityPillText}>FLIP</Text>
99 [Copy candidates] accessibilityLabel="Repeat audio announcement out loud"
100 [Copy candidates] accessibilityHint="Re-reads the last scene description or obstacle info"
103 [Tuning] <Volume2 size={iconSize} color="#FFFFFF" />
104 [Copy candidates] <Text style={styles.utilityPillText}>REPEAT</Text>
135 [Tuning] borderRadius: 23,
141 [Tuning] shadowRadius: 5,
149 [Tuning] fontSize: isNarrowScreen ? 10.5 : 12,
~~~~

### frontend/src/components/camera/CameraViewCanvas.tsx

~~~~text
72 [Network, Copy candidates] setWebCameraError('Camera API not accessible in this context (requires HTTPS or localhost).');
99 [Copy candidates] setWebCameraError(err.message || 'Camera permission denied or unavailable in this browser.');
137 [Tuning] continuousVisionManager.start({ targetIntervalMs: 280, minIntervalMs: 220 });
188 [Copy candidates] speak('Switching to live camera view.');
190 [Copy candidates] accessibilityLabel="Simulated camera mode banner. Tap to switch to live camera."
193 [Copy candidates] <Text style={styles.simulationBannerText}>⚡ Simulated Mode active. Tap for Live Camera.</Text>
203 [Copy candidates] <Text style={styles.permissionText}>Initializing camera permissions...</Text>
211 [Tuning] <ShieldAlert size={48} color="#E11D48" style={{ marginBottom: 16 }} />
212 [Copy candidates] <Text style={styles.permissionTitle}>Camera Access Needed</Text>
221 [Copy candidates] speak('Camera permission granted. Live AI vision active.');
224 [Copy candidates] accessibilityLabel="Grant Camera Access Button"
227 [Tuning] <CameraIcon size={20} color="#FFFFFF" />
228 [Copy candidates] <Text style={styles.grantButtonText}>Grant Camera Access</Text>
235 [Copy candidates] speak('Simulated camera mode activated.');
237 [Copy candidates] accessibilityLabel="Use Simulated Camera mode"
240 [Copy candidates] <Text style={styles.simulatedFallbackText}>Use Simulated Camera Instead</Text>
296 [Tuning] <VideoOff size={48} color="#F59E0B" style={{ marginBottom: 16 }} />
297 [Copy candidates] <Text style={styles.permissionTitle}>Web Camera Notice</Text>
305 [Copy candidates] speak('Switched to simulated camera feed for Web testing.');
307 [Copy candidates] accessibilityLabel="Use Simulated Camera for Web testing"
310 [Tuning] <CameraIcon size={20} color="#FFFFFF" />
311 [Copy candidates] <Text style={styles.grantButtonText}>Use Simulated Camera Stream</Text>
385 [Tuning] fontSize: 22,
392 [Tuning] fontSize: 14,
404 [Tuning] borderRadius: 30,
408 [Tuning] shadowRadius: 10,
414 [Tuning] fontSize: 16,
423 [Tuning] fontSize: 13,
435 [Tuning] borderRadius: 20,
439 [Tuning] fontSize: 12,
476 [Tuning] borderRadius: 140,
484 [Tuning] borderRadius: 90,
492 [Tuning] borderRadius: 40,
~~~~

### frontend/src/components/camera/CapturedPhotoPreviewModal.tsx

~~~~text
59 [Copy candidates] const cat = detectedOcrCategory ? detectedOcrCategory.toUpperCase().replace('_', ' ') : 'PRINTED TEXT';
60 [Copy candidates] return `${cat}: ${activeReadText || lastAnnouncement || 'No text detected in photo. Please hold steady and try again.'}`;
63 [Copy candidates] return `MEDICINE LABEL: ${activeReadText || lastAnnouncement || 'Scanning medicine label... Hold bottle or strip steady.'}`;
65 [Copy candidates] return `BUS / TRANSIT BOARD: ${activeReadText || lastAnnouncement || 'Scanning bus route signboard... Hold steady.'}`;
67 [Copy candidates] return `NAVIGATION SCENE: ${lastAnnouncement || 'Surroundings scanned cleanly.'}`;
69 [Copy candidates] return `AI VISION SCENE: ${lastAnnouncement || 'Surroundings captured clearly.'}`;
84 [Network, Credentials or identity] capturedPhotoUri || 'https://images.unsplash.com/photo-[REDACTED phone]-2782549b5136?w=800&auto=format&fit=crop&q=80';
104 [Tuning] <Sparkles size={20} color={colors.accent} />
105 [Tuning] <Text style={[styles.headerTitle, { color: colors.textPrimary, fontSize: Math.round(14 * fontMult) }]}>
106 [Copy candidates] {isDocumentReaderOpen && !isCapturedPhotoModalOpen ? 'ACCESSIBLE DOCUMENT READER' : 'CAPTURED PHOTO SCAN'}
112 [Copy candidates] accessibilityLabel="Close document reader"
115 [Tuning] <X size={24} color={colors.textPrimary} />
125 [Tuning] <CheckCircle2 size={16} color={colors.buttonText} />
126 [Copy candidates] <Text style={[styles.badgeText, { color: colors.buttonText }]}>PHOTO CAPTURED & ANALYZED</Text>
135 [Tuning] <FileText size={18} color={colors.accent} />
136 [Tuning] <Text style={[styles.analysisTag, { color: colors.accent, fontSize: Math.round(11 * fontMult) }]}>
137 [Copy candidates] {detectedOcrCategory ? detectedOcrCategory.toUpperCase().replace('_', ' ') : 'EXTRACTED TEXT'}
141 [Tuning] <Text style={[styles.progressTag, { color: colors.textSecondary, fontSize: Math.round(11 * fontMult) }]}>
148 [Tuning] <Text style={[styles.fallbackNote, { color: colors.textSecondary, fontSize: Math.round(12 * fontMult) }]}>
163 [Copy candidates] accessibilityHint="Tap to read this sentence aloud"
177 [Tuning] fontSize: Math.round(16 * fontMult),
195 [Tuning] fontSize: Math.round(16 * fontMult),
218 [Copy candidates] accessibilityLabel="Previous sentence"
221 [Tuning] <ChevronLeft size={20} color={colors.accent} />
222 [Tuning, Copy candidates] <Text style={[styles.navStepText, { color: colors.accent, fontSize: Math.round(12 * fontMult) }]}>PREV</Text>
228 [Copy candidates] accessibilityLabel="Replay current sentence"
231 [Tuning] <RotateCcw size={18} color={colors.accent} />
232 [Tuning, Copy candidates] <Text style={[styles.navStepText, { color: colors.accent, fontSize: Math.round(12 * fontMult) }]}>REPLAY</Text>
245 [Copy candidates] accessibilityLabel="Next sentence"
248 [Tuning, Copy candidates] <Text style={[styles.navStepText, { color: colors.accent, fontSize: Math.round(12 * fontMult) }]}>NEXT</Text>
249 [Tuning] <ChevronRight size={20} color={colors.accent} />
262 [Copy candidates] accessibilityLabel={isReadingAloud ? 'Stop reading aloud' : 'Read full scanned text out loud'}
266 [Tuning] <VolumeX size={20} color={colors.buttonText} />
268 [Tuning] <Volume2 size={20} color={colors.buttonText} />
270 [Tuning] <Text style={[styles.readAloudBtnText, { color: colors.buttonText, fontSize: Math.round(14 * fontMult) }]}>
271 [Copy candidates] {isReadingAloud ? 'STOP AUDIO' : 'READ OUT LOUD'}
278 [Copy candidates] accessibilityLabel={isCapturedPhotoModalOpen ? 'Retake Photo' : 'Close Reader'}
281 [Tuning] <Camera size={18} color={colors.accent} />
282 [Tuning] <Text style={[styles.retakeBtnText, { color: colors.accent, fontSize: Math.round(13 * fontMult) }]}>
305 [Tuning] borderTopLeftRadius: 28,
306 [Tuning] borderTopRightRadius: 28,
312 [Tuning] shadowRadius: 16,
331 [Tuning] fontSize: 14,
344 [Tuning] borderRadius: 20,
366 [Tuning] borderRadius: 14,
370 [Tuning] fontSize: 11,
376 [Tuning] borderRadius: 20,
390 [Tuning] fontSize: 11,
395 [Tuning] fontSize: 11,
408 [Tuning] borderRadius: 10,
413 [Tuning] fontSize: 16,
431 [Tuning] borderRadius: 14,
436 [Tuning] fontSize: 12,
453 [Tuning] borderRadius: 18,
458 [Tuning] fontSize: 14,
472 [Tuning] borderRadius: 18,
477 [Tuning] fontSize: 13,
~~~~

### frontend/src/components/common/UnifiedMicButton.tsx

~~~~text
3 [Tuning] import { Mic, Loader2 } from 'lucide-react-native';
21 [Tuning] size = 68,
23 [Copy candidates] accessibilityLabel = 'Voice Assistant Microphone',
24 [Copy candidates] accessibilityHint = 'Tap once to activate listening'
38 [Tuning] duration: 900,
55 [Tuning] duration: 1400,
87 [Tuning] const iconSize = Math.round(size * 0.41);
98 [Tuning] borderRadius: (size + 16) / 2,
113 [Tuning] borderRadius: size / 2,
125 [Tuning] <Loader2 size={iconSize} color="#FFFFFF" />
168 [Tuning] shadowRadius: 10,
174 [Tuning] fontSize: 11,
182 [Tuning] borderRadius: 10,
~~~~

### frontend/src/components/common/VoiceMicOverlay.tsx

~~~~text
52 [Tuning] size={58}
54 [Copy candidates] accessibilityLabel={isVoiceLoopActive ? 'Stop voice conversation' : 'Start hands-free voice conversation'}
55 [Copy candidates] accessibilityHint="Tap to start or stop the hands-free voice conversation"
~~~~

### frontend/src/components/designSystem/DesignSystemModal.tsx

~~~~text
21 [Tuning] <Palette size={24} color="#38BDF8" />
22 [Copy candidates] <Text style={styles.headerTitle}>NAVIDOOR DESIGN SYSTEM SPECS</Text>
25 [Tuning] <X size={24} color="#FFFFFF" />
31 [Copy candidates] <Text style={styles.sectionHeading}>1. ACCESSIBLE COLOR SYSTEM</Text>
34 [Copy candidates] <Text style={styles.swatchLabel}>Primary Blue</Text>
38 [Copy candidates] <Text style={styles.swatchLabel}>Soft Green</Text>
42 [Copy candidates] <Text style={styles.swatchLabel}>Safety Coral</Text>
46 [Copy candidates] <Text style={[styles.swatchLabel, { color: '#000' }]}>Contrast Amber</Text>
61 [Copy candidates] <Text style={styles.sectionHeading}>3. ACCESSIBILITY COMPLIANCE</Text>
64 [Tuning] <MousePointer size={18} color="#10B981" />
68 [Tuning] <Sparkles size={18} color="#38BDF8" />
72 [Tuning] <ShieldCheck size={18} color="#F59E0B" />
73 [Copy candidates] <Text style={styles.specText}>Camera Continuity: 100% Live Feed Canvas Across All Tabs</Text>
78 [Copy candidates] <Text style={styles.sectionHeading}>4. COMPONENT VARIANTS</Text>
81 [Fixtures and seeds] <TouchableOpacity style={styles.demoBtnPrimary}>
82 [Tuning] <Sparkles size={18} color="#FFF" />
83 [Fixtures and seeds, Copy candidates] <Text style={styles.demoBtnText}>Primary Button (52px Target)</Text>
87 [Fixtures and seeds] <View style={styles.demoHazardChip}>
88 [Tuning] <AlertTriangle size={16} color="#FFF" />
89 [Fixtures and seeds, Copy candidates] <Text style={styles.demoChipText}>Hazard Warning Chip</Text>
93 [Fixtures and seeds] <View style={styles.demoStatusChip}>
94 [Tuning] <Compass size={16} color="#38BDF8" />
95 [Fixtures and seeds, Copy candidates] <Text style={styles.demoStatusText}>GPS Status Indicator</Text>
101 [Copy candidates] <Text style={styles.closeBigBtnText}>CLOSE DESIGN SYSTEM</Text>
121 [Tuning] borderRadius: 24,
138 [Tuning] fontSize: 15,
150 [Tuning] fontSize: 12,
164 [Tuning] borderRadius: 12,
169 [Tuning] fontSize: 12,
173 [Tuning] fontSize: 11,
179 [Tuning] borderRadius: 14,
201 [Tuning] borderRadius: 14,
211 [Tuning] fontSize: 13,
221 [Tuning] borderRadius: 14,
230 [Tuning] fontSize: 14,
236 [Tuning] borderRadius: 20,
245 [Tuning] fontSize: 12,
253 [Tuning] borderRadius: 20,
262 [Tuning] fontSize: 12,
273 [Tuning] fontSize: 14,
~~~~

### frontend/src/components/family/FamilyActivityTab.tsx

~~~~text
11 [Copy candidates] const journey = familyConnectedUserData?.journey || { from: 'Home', to: 'Hospital', status: 'In Progress', started: '10:15 PM', eta: '10:42 PM' };
12 [Copy candidates] const timeline = familyConnectedUserData?.timeline || [{ time: '10:15 PM', text: 'Journey started' }];
58 [Tuning] <ShieldAlert size={48} color="#E11D48" style={{ marginBottom: 16 }} />
59 [Copy candidates] <Text style={styles.errorTitle}>JOURNEY SHARING DISABLED</Text>
61 [Copy candidates] {familyConnectedUserData?.name || 'The user'} has disabled journey and activity sharing.
73 [Tuning] <PlayCircle size={20} color="#0284C7" />
74 [Copy candidates] <Text style={styles.cardTag}>CURRENT JOURNEY</Text>
81 [Copy candidates] <Text style={styles.waypointLabel}>FROM</Text>
91 [Copy candidates] <Text style={styles.waypointLabel}>TO</Text>
101 [Copy candidates] <Text style={styles.metaLabel}>STARTED</Text>
105 [Copy candidates] <Text style={styles.metaLabel}>EST. ARRIVAL (ETA)</Text>
109 [Copy candidates] <Text style={styles.metaLabel}>STATUS</Text>
119 [Copy candidates] Alert.alert('Simulated Route', `Showing route directions from ${journey.from} to ${journey.to}`);
122 [Copy candidates] <Text style={styles.actionBtnText}>VIEW ROUTE</Text>
129 [Copy candidates] Alert.alert('Simulated Location', `User is currently near ${journey.to}`);
132 [Copy candidates] <Text style={styles.actionBtnOutlineText}>VIEW LOCATION</Text>
142 [Tuning] <Clock size={20} color="#0284C7" />
143 [Copy candidates] <Text style={styles.cardTag}>ACTIVITY TIMELINE</Text>
192 [Tuning] fontSize: 18,
200 [Tuning] fontSize: 14,
206 [Tuning] borderRadius: 24,
213 [Tuning] shadowRadius: 12,
224 [Tuning] fontSize: 12,
239 [Tuning] borderRadius: 5,
243 [Tuning] fontSize: 8,
249 [Tuning] fontSize: 15,
272 [Tuning] fontSize: 9,
279 [Tuning] fontSize: 13,
290 [Tuning] borderRadius: 14,
298 [Tuning] fontSize: 12,
309 [Tuning] fontSize: 12,
326 [Tuning] borderRadius: 7,
336 [Tuning] borderRadius: 3,
350 [Tuning] fontSize: 11,
355 [Tuning] fontSize: 14,
~~~~

### frontend/src/components/family/FamilyAlertsTab.tsx

~~~~text
19 [Copy candidates] Alert.alert('Call Failed', 'User phone number not available.');
29 [Copy candidates] Alert.alert('Alert Acknowledged', 'Emergency state cleared and logged.');
38 [Copy candidates] Alert.alert('Locate User', `User last reported location: ${location}`);
47 [Tuning] <AlertOctagon size={40} color="#FFFFFF" />
48 [Copy candidates] <Text style={styles.alertHeaderTitle}>🚨 EMERGENCY SOS ALERT</Text>
59 [Tuning] <MapPin size={20} color="#E11D48" />
61 [Copy candidates] <Text style={styles.detailLabel}>REPORTED LOCATION</Text>
67 [Tuning] <Calendar size={20} color="#E11D48" />
69 [Copy candidates] <Text style={styles.detailLabel}>TRIGGERED AT</Text>
78 [Tuning] <Phone size={20} color="#FFFFFF" />
79 [Copy candidates] <Text style={styles.btnText}>CALL USER</Text>
84 [Tuning] <MapPin size={20} color="#0284C7" />
85 [Copy candidates] <Text style={[styles.btnText, { color: '#0284C7' }]}>VIEW LOCATION</Text>
91 [Tuning] <ShieldCheck size={20} color="#FFFFFF" />
92 [Copy candidates] <Text style={styles.btnText}>ACKNOWLEDGE ALERT</Text>
99 [Tuning] <ShieldCheck size={48} color="#FFFFFF" fill="#10B981" />
101 [Copy candidates] <Text style={styles.safeTitle}>No Active Alerts</Text>
109 [Copy candidates] <Text style={styles.monitorText}>Real-Time SOS trigger channel active</Text>
113 [Copy candidates] <Text style={styles.monitorText}>GPS position heartbeats active</Text>
117 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
135 [Tuning] borderRadius: 24,
142 [Tuning] shadowRadius: 20,
153 [Tuning] fontSize: 18,
159 [Tuning] borderRadius: 18,
166 [Tuning] fontSize: 16,
173 [Tuning] fontSize: 18,
187 [Tuning] fontSize: 8,
193 [Tuning] fontSize: 14,
206 [Tuning] borderRadius: 16,
216 [Tuning] shadowRadius: 8,
227 [Tuning] fontSize: 13,
234 [Tuning] borderRadius: 16,
242 [Tuning] borderRadius: 24,
250 [Tuning] shadowRadius: 16,
256 [Tuning] borderRadius: 40,
263 [Tuning] shadowRadius: 12,
269 [Tuning] fontSize: 22,
275 [Tuning] fontSize: 14,
284 [Tuning] borderRadius: 16,
298 [Tuning] borderRadius: 3,
303 [Tuning] fontSize: 12,
~~~~

### frontend/src/components/family/FamilyAuthScreen.tsx

~~~~text
21 [Credentials or identity] [REDACTED credential or identity context]
40 [Copy candidates] Alert.alert('Required Fields', 'Please fill in all mandatory fields.');
70 [Copy candidates] name: name || 'Priya Sharma',
71 [Copy candidates] phone: phone || '+91 98765 43210',
72 [Copy candidates] relationship: relationship || 'Family Companion'
103 [Copy candidates] setFamilyConnectedUserPhone('+91 98123 45678');
106 [Copy candidates] Alert.alert('Account Created', 'Your family caregiver account is ready! Please log in.', [
114 [Copy candidates] name: name || 'Priya Sharma',
115 [Copy candidates] phone: phone || '+91 98765 43210',
116 [Copy candidates] relationship: relationship || 'Family Companion'
119 [Copy candidates] setFamilyConnectedUserPhone('+91 98123 45678');
135 [Tuning] <Heart size={26} color="#FFFFFF" fill="#FFFFFF" />
137 [Copy candidates] <Text style={styles.title}>NAVIDOOR FAMILY</Text>
138 [Copy candidates] <Text style={styles.subtitle}>Caregiver Companion Portal</Text>
143 [Copy candidates] <Text style={styles.cardHeader}>{isLogin ? 'Login to Portal' : 'Create Caregiver Account'}</Text>
148 [Copy candidates] <Text style={styles.label}>FULL NAME</Text>
150 [Tuning] <User size={16} color="#0284C7" />
155 [Copy candidates] placeholder="Priya Sharma"
160 [Copy candidates] <Text style={styles.label}>RELATIONSHIP TO USER</Text>
165 [Tuning] <Heart size={16} color="#0284C7" />
167 [Tuning] <ChevronDown size={16} color="#0284C7" />
190 [Copy candidates] <Text style={styles.label}>MOBILE NUMBER</Text>
192 [Tuning] <Phone size={16} color="#0284C7" />
197 [Copy candidates] placeholder="+91 98765 43210"
205 [Copy candidates] <Text style={styles.label}>EMAIL ADDRESS (OPTIONAL)</Text>
207 [Tuning] <Mail size={16} color="#0284C7" />
221 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
223 [Tuning] <Lock size={16} color="#0284C7" />
226 [Credentials or identity] [REDACTED credential or identity context]
227 [Credentials or identity] [REDACTED credential or identity context]
236 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
237 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
246 [Copy candidates] <Text style={styles.submitBtnText}>{isLogin ? 'LOG IN' : 'REGISTER'}</Text>
253 [Copy candidates] {isLogin ? "Don't have an account? Create one" : 'Already have an account? Log in'}
266 [Copy candidates] accessibilityLabel="Back to NAVIDOOR Home"
269 [Copy candidates] <Text style={styles.backRoleText}>← Back to NAVIDOOR Home</Text>
312 [Tuning] borderRadius: 26,
319 [Tuning] shadowRadius: 6,
325 [Tuning] fontSize: 20,
331 [Tuning] fontSize: 11,
339 [Tuning] borderRadius: 20,
346 [Tuning] shadowRadius: 12,
351 [Tuning] fontSize: 16,
358 [Tuning] fontSize: 10,
370 [Tuning] borderRadius: 12,
378 [Tuning] fontSize: 14,
387 [Tuning] fontSize: 14,
394 [Tuning] borderRadius: 12,
406 [Tuning] fontSize: 13,
419 [Tuning] fontSize: 11,
424 [Tuning] borderRadius: 14,
432 [Tuning] shadowRadius: 6,
438 [Tuning] fontSize: 14,
448 [Tuning] fontSize: 12,
457 [Tuning] fontSize: 13,
~~~~

### frontend/src/components/family/FamilyCompanionModal.tsx

~~~~text
5 [Tuning] import { Users, Mic, Volume2, X, ShieldCheck, MessageSquare, QrCode, LogOut } from 'lucide-react-native';
24 [Copy candidates] const companionName = familyConnectedUserData?.userName || familyConnectedUserData?.name || 'Sunita Sharma';
41 [Copy candidates] 'Disconnect Companion',
42 [Copy candidates] `Revoke connection with ${companionName}? They will no longer have access to live location or alerts.`,
64 [Tuning] <Users size={24} color="#0284C7" />
65 [Copy candidates] <Text style={styles.headerTitle}>REMOTE FAMILY COMPANION</Text>
70 [Copy candidates] accessibilityLabel="Close Family Companion Modal"
73 [Tuning] <X size={24} color="#0F172A" />
88 [Tuning] <MessageSquare size={16} color="#0284C7" />
92 [Copy candidates] "I am watching your stream! The entrance is directly to your right, next to the main gate."
96 [Copy candidates] onPress={() => speak(`${companionName} says: The entrance is directly to your right, next to the main gate.`)}
97 [Copy candidates] accessibilityLabel="Listen to voice note from caregiver"
100 [Tuning] <Volume2 size={16} color="#FFFFFF" />
101 [Copy candidates] <Text style={styles.listenBtnText}>Listen Voice Note</Text>
110 [Copy candidates] accessibilityLabel={isAudioConnected ? "Mute companion microphone" : "Unmute companion microphone"}
113 [Tuning] <Mic size={20} color="#FFFFFF" />
114 [Copy candidates] <Text style={styles.ctrlBtnText}>{isAudioConnected ? 'Mic Live' : 'Muted'}</Text>
120 [Copy candidates] accessibilityLabel="Revoke connection with family companion"
123 [Tuning] <LogOut size={20} color="#FFFFFF" />
124 [Copy candidates] <Text style={styles.disconnectBtnText}>Disconnect</Text>
130 [Tuning] <Users size={48} color="#94A3B8" style={{ marginBottom: 10 }} />
131 [Copy candidates] <Text style={styles.notConnectedTitle}>No Companion Connected</Text>
133 [Tuning] Generate a temporary 5-minute QR code so your trusted caregiver can scan and connect with your device.
138 [Copy candidates] accessibilityLabel="Generate pairing QR code for companion"
141 [Tuning] <QrCode size={20} color="#FFFFFF" />
142 [Copy candidates] <Text style={styles.generateQrBtnText}>GENERATE PAIRING QR CODE</Text>
164 [Tuning] borderRadius: 24,
171 [Tuning] shadowRadius: 16,
190 [Tuning] fontSize: 16,
203 [Tuning] borderRadius: 14,
212 [Tuning] borderRadius: 5,
218 [Tuning] fontSize: 13,
222 [Tuning] borderRadius: 16,
237 [Tuning] fontSize: 13,
241 [Tuning] fontSize: 14,
252 [Tuning] borderRadius: 12,
259 [Tuning] fontSize: 12,
278 [Tuning] fontSize: 14,
286 [Tuning] fontSize: 14,
296 [Tuning] fontSize: 16,
302 [Tuning] fontSize: 13,
323 [Tuning] fontSize: 13,
~~~~

### frontend/src/components/family/FamilyHomeTab.tsx

~~~~text
82 [Copy candidates] Alert.alert('Connection Approved', 'The NAVIDOOR User has accepted your request!');
89 [Copy candidates] Alert.alert('Connection Rejected', 'Your connection request was declined.');
98 [Copy candidates] Alert.alert('Disconnected', 'The connection with NAVIDOOR user has been disconnected.');
121 [Copy candidates] const targetPhone = connectPhone.trim() || '+91 98123 45678';
141 [Fixtures and seeds] console.warn('[Connect fallback]: using demo user connection');
148 [Copy candidates] userName: 'Aarav Sharma',
150 [Geography, Tuning, Copy candidates] location: { latitude: 28.6315, longitude: 77.2167, address: 'Block B, Connaught Place, New Delhi' },
151 [Copy candidates] activity: { status: 'Walking safely with AI assist', battery: '85%', speed: '1.2 m/s', mode: 'assist' },
152 [Tuning, Copy candidates] journey: { status: 'In Progress', to: 'AIIMS Hospital', from: 'Connaught Place', started: '10:15 AM', eta: '10:45 AM' },
162 [Copy candidates] if (hrs < 12) return 'Good morning';
163 [Copy candidates] if (hrs < 18) return 'Good afternoon';
164 [Copy candidates] return 'Good evening';
172 [Tuning] <Users size={22} color="#FFFFFF" />
176 [Copy candidates] <Text style={styles.greetNameText}>{familyUser?.name || 'Priya Sharma'}</Text>
184 [Tuning] <Link size={24} color="#0284C7" />
185 [Copy candidates] <Text style={styles.cardTitle}>CONNECT NAVIDOOR USER</Text>
193 [Tuning] <Users size={18} color="#0284C7" />
198 [Copy candidates] placeholder="Enter mobile number (+91 98123 45678)..."
209 [Copy candidates] <Text style={styles.connectBtnText}>Send Connection Request</Text>
221 [Copy candidates] accessibilityLabel="Scan QR code from NAVIDOOR user device"
224 [Tuning] <QrCode size={20} color="#FFFFFF" />
225 [Copy candidates] <Text style={styles.qrBtnText}>Scan QR</Text>
235 [Tuning] <Shield size={24} color="#F59E0B" />
236 [Copy candidates] <Text style={[styles.cardTitle, { color: '#F59E0B' }]}>WAITING FOR APPROVAL</Text>
240 [Copy candidates] A connection request has been sent to <Text style={styles.highlightText}>{familyConnectedUserPhone || 'the NAVIDOOR user'}</Text>.
244 [Tuning] <ActivityIndicator size="large" color="#F59E0B" style={{ marginBottom: 12 }} />
245 [Copy candidates] <Text style={styles.pendingIndicatorText}>Waiting for user approval on their device...</Text>
250 [Copy candidates] <Text style={styles.connectBtnText}>Check Status</Text>
253 [Copy candidates] <Text style={styles.connectBtnText}>Cancel</Text>
263 [Tuning] <Shield size={24} color="#E11D48" />
264 [Copy candidates] <Text style={[styles.cardTitle, { color: '#E11D48' }]}>CONNECTION REJECTED</Text>
272 [Copy candidates] <Text style={styles.connectBtnText}>Try Again</Text>
280 [Copy candidates] userName: 'NAVIDOOR User',
282 [Geography, Tuning, Copy candidates] location: { latitude: 28.6315, longitude: 77.2167, address: 'Connaught Place, New Delhi' },
283 [Copy candidates] activity: { status: 'Assisted Mobility Active', battery: '85%', speed: '1.2 m/s', mode: 'assist' },
284 [Copy candidates] journey: { status: 'Active Navigation', to: 'Safe Destination', from: 'Current Location', started: 'Just now', eta: '15 min' },
287 [Copy candidates] const displayName = userData.name || userData.userName || 'Aarav Sharma';
291 [Copy candidates] const gpsStatusVal = userData.gpsStatus || 'GPS Active';
292 [Copy candidates] const lastUpdatedVal = userData.lastUpdated || 'Just now';
293 [Copy candidates] const locationAddress = userData.location?.address || 'Block B, Connaught Place, New Delhi';
294 [Copy candidates] const journeyDestination = userData.journey?.to || 'AIIMS Hospital';
295 [Copy candidates] const journeyStatus = userData.journey?.status || 'In Progress';
301 [Copy candidates] <Text style={styles.connectedUserCardTag}>CONNECTED NAVIDOOR USER</Text>
319 [Tuning] <Battery size={18} color="#0284C7" />
321 [Copy candidates] <Text style={styles.metricLabel}>BATTERY</Text>
327 [Tuning] <MapPin size={18} color="#0284C7" />
329 [Copy candidates] <Text style={styles.metricLabel}>GPS STATUS</Text>
343 [Tuning] <MapPin size={18} color="#0284C7" />
344 [Copy candidates] <Text style={styles.smallCardTitle}>LOCATION</Text>
352 [Tuning] <Activity size={18} color="#0284C7" />
353 [Copy candidates] <Text style={styles.smallCardTitle}>ACTIVE JOURNEY</Text>
356 [Copy candidates] {journeyStatus === 'In Progress'
358 [Copy candidates] : 'No Active Journey'
372 [Copy candidates] 'Disconnect User',
373 [Copy candidates] `Revoke connection with ${displayName}?`,
384 [Copy candidates] accessibilityLabel="Disconnect from NAVIDOOR user"
387 [Tuning] <LogOut size={18} color="#FFFFFF" />
388 [Copy candidates] <Text style={styles.disconnectCardBtnText}>DISCONNECT FROM NAVIDOOR USER</Text>
416 [Tuning] borderRadius: 23,
423 [Tuning] shadowRadius: 6,
431 [Tuning] fontSize: 13,
437 [Tuning] fontSize: 22,
445 [Tuning] borderRadius: 20,
454 [Tuning] borderRadius: 24,
461 [Tuning] shadowRadius: 12,
473 [Tuning] fontSize: 14,
479 [Tuning] fontSize: 14,
490 [Tuning] borderRadius: 16,
499 [Tuning] fontSize: 14,
509 [Tuning] borderRadius: 16,
516 [Tuning] shadowRadius: 6,
522 [Tuning] fontSize: 14,
527 [Tuning] borderRadius: 16,
537 [Tuning] fontSize: 13,
550 [Tuning] fontSize: 14,
554 [Tuning] borderRadius: 24,
561 [Tuning] shadowRadius: 16,
567 [Tuning] fontSize: 10.5,
580 [Tuning] borderRadius: 24,
587 [Tuning] fontSize: 20,
595 [Tuning] fontSize: 18,
607 [Tuning] borderRadius: 4,
611 [Tuning] fontSize: 12,
630 [Tuning] fontSize: 9,
636 [Tuning] fontSize: 14,
642 [Tuning] fontSize: 11,
654 [Tuning] borderRadius: 20,
661 [Tuning] shadowRadius: 8,
672 [Tuning] fontSize: 10,
678 [Tuning] fontSize: 13,
688 [Tuning] borderRadius: 18,
696 [Tuning] fontSize: 13,
~~~~

### frontend/src/components/family/FamilyLocationTab.tsx

~~~~text
12 [Geography, Tuning, Copy candidates] const location = familyConnectedUserData?.location || { latitude: 28.6315, longitude: 77.2167, address: 'Connaught Place, New Delhi' };
15 [Copy candidates] const lastUpdated = familyConnectedUserData?.lastUpdated || '10:42 PM';
63 [Tuning] <ShieldAlert size={48} color="#E11D48" style={{ marginBottom: 16 }} />
64 [Copy candidates] <Text style={styles.errorTitle}>LOCATION SHARING DISABLED</Text>
66 [Copy candidates] {familyConnectedUserData?.name || 'The user'} has disabled location sharing permissions. Caregivers cannot access location details without active consent.
78 [Copy candidates] <Text style={styles.headerTitle}>LIVE LOCATION</Text>
93 [Copy candidates] <Text style={styles.streetName}>Connaught Place</Text>
96 [Copy candidates] <Text style={[styles.streetName, { transform: [{ rotate: '90deg' }] }]}>Janpath Road</Text>
103 [Tuning] <Navigation size={16} color="#FFFFFF" style={{ transform: [{ rotate: '45deg' }] }} />
112 [Copy candidates] Alert.alert('Map API', `Coordinates: ${location.latitude}, ${location.longitude}\nAddress: ${location.address}`);
115 [Copy candidates] <Text style={styles.fullMapText}>OPEN FULL MAP</Text>
122 [Tuning] <MapPin size={18} color="#0284C7" />
124 [Copy candidates] <Text style={styles.detailLabel}>CURRENT ADDRESS</Text>
133 [Tuning] <Battery size={18} color="#10B981" />
139 [Copy candidates] <Text style={styles.metaVal}>GPS Active</Text>
161 [Tuning] fontSize: 18,
169 [Tuning] fontSize: 14,
179 [Tuning] borderRadius: 18,
194 [Tuning] borderRadius: 4,
199 [Tuning] fontSize: 12,
205 [Tuning] fontSize: 11,
211 [Tuning] borderRadius: 24,
273 [Tuning] fontSize: 10,
288 [Tuning] borderRadius: 30,
296 [Tuning] borderRadius: 16,
305 [Tuning] shadowRadius: 8,
314 [Tuning] borderRadius: 20,
318 [Tuning] shadowRadius: 6,
324 [Tuning] fontSize: 11,
329 [Tuning] borderRadius: 20,
342 [Tuning] fontSize: 9,
348 [Tuning] fontSize: 14,
371 [Tuning] borderRadius: 4,
375 [Tuning] fontSize: 12,
~~~~

### frontend/src/components/family/FamilyModeContainer.tsx

~~~~text
34 [Tuning] { id: 'home', label: 'HOME', icon: (color) => <Home size={22} color={color} /> },
35 [Tuning] { id: 'location', label: 'LOCATION', icon: (color) => <MapPin size={22} color={color} /> },
36 [Tuning] { id: 'activity', label: 'ACTIVITY', icon: (color) => <Activity size={22} color={color} /> },
37 [Tuning] { id: 'alerts', label: 'ALERTS', icon: (color) => <AlertTriangle size={22} color={color} />, isAlert: true },
38 [Tuning] { id: 'profile', label: 'PROFILE', icon: (color) => <User size={22} color={color} /> },
44 [Tuning] const activeIndex = Math.max(0, FAMILY_WHEEL_ITEMS.findIndex((item) => item.id === activeTab));
54 [Tuning] const nextIdx = (activeIndex + 1) % FAMILY_WHEEL_ITEMS.length;
60 [Tuning] const prevIdx = (activeIndex - 1 + FAMILY_WHEEL_ITEMS.length) % FAMILY_WHEEL_ITEMS.length;
237 [Tuning] borderTopLeftRadius: 38,
238 [Tuning] borderTopRightRadius: 38,
248 [Tuning] shadowRadius: 16,
260 [Tuning] borderRadius: 26,
265 [Tuning] fontSize: 11.5,
~~~~

### frontend/src/components/family/FamilyProfileTab.tsx

~~~~text
63 [Tuning] <User size={30} color="#FFFFFF" />
67 [Copy candidates] <Text style={styles.profileRelation}>{familyUser?.relationship || 'Family Companion'}</Text>
73 [Copy candidates] <Text style={styles.cardTag}>ACCOUNT DETAILS</Text>
76 [Copy candidates] <Text style={styles.detailLabel}>Mobile Number</Text>
77 [Copy candidates] <Text style={styles.detailVal}>{familyUser?.phone || 'Not available'}</Text>
82 [Copy candidates] <Text style={styles.detailLabel}>Email Address</Text>
90 [Copy candidates] const displayName = familyConnectedUserData.name || familyConnectedUserData.userName || 'Alex Rivers';
96 [Copy candidates] <Text style={styles.cardTag}>CONNECTED NAVIDOOR USERS</Text>
109 [Tuning] <Check size={14} color="#10B981" />
110 [Copy candidates] <Text style={styles.connectedBadgeText}>Connected</Text>
115 [Copy candidates] <Text style={[styles.cardTag, { marginTop: 18, marginBottom: 8 }]}>ACTIVE SHARING PERMISSIONS</Text>
122 [Copy candidates] { label: 'Location Sharing', key: 'location' },
123 [Copy candidates] { label: 'Journey Monitoring', key: 'journey' },
124 [Copy candidates] { label: 'Activity Timeline', key: 'activity' },
125 [Copy candidates] { label: 'Medicine compliance checkup', key: 'medicine' },
126 [Copy candidates] { label: 'Emergency Alerts', key: 'emergency' },
127 [Copy candidates] { label: 'Camera Remote Assistance', key: 'cameraRemote' },
135 [Tuning] <Check size={12} color="#10B981" />
136 [Copy candidates] <Text style={styles.statusIndicatorTextEnabled}>Enabled</Text>
140 [Tuning] <X size={12} color="#E11D48" />
141 [Copy candidates] <Text style={styles.statusIndicatorTextDisabled}>Disabled</Text>
158 [Tuning] borderRadius: 14,
166 [Copy candidates] 'Revoke Connection',
167 [Copy candidates] `Are you sure you want to disconnect from ${displayName}?`,
179 [Tuning] <LogOut size={16} color="#E11D48" />
180 [Tuning, Copy candidates] <Text style={{ color: '#E11D48', fontWeight: '900', fontSize: 13 }}>Revoke Connection</Text>
188 [Copy candidates] <Text style={styles.cardTag}>PREFERENCES & NOTIFICATIONS</Text>
192 [Copy candidates] <Text style={styles.prefLabel}>Sound SOS Alarm</Text>
193 [Copy candidates] <Text style={styles.prefDesc}>Play warning siren when alert is triggered</Text>
200 [Copy candidates] <Text style={styles.prefLabel}>SMS Notifications</Text>
201 [Copy candidates] <Text style={styles.prefDesc}>Send backup text alerts to mobile number</Text>
216 [Tuning] borderRadius: 16,
222 [Copy candidates] accessibilityLabel="Switch to NAVIDOOR User Home Screen"
225 [Tuning] <User size={18} color="#153E35" />
226 [Tuning, Copy candidates] <Text style={{ color: '#153E35', fontWeight: '900', fontSize: 13 }}>SWITCH TO NAVIDOOR USER HOME</Text>
231 [Tuning] <LogOut size={20} color="#E11D48" />
232 [Copy candidates] <Text style={styles.logoutBtnText}>LOG OUT FROM PORTAL</Text>
253 [Tuning] borderRadius: 24,
261 [Tuning] shadowRadius: 12,
267 [Tuning] borderRadius: 30,
274 [Tuning] fontSize: 20,
279 [Tuning] fontSize: 12,
286 [Tuning] borderRadius: 24,
293 [Tuning] shadowRadius: 8,
299 [Tuning] fontSize: 11,
315 [Tuning] fontSize: 13,
320 [Tuning] fontSize: 14,
328 [Tuning] borderRadius: 16,
341 [Tuning] borderRadius: 20,
348 [Tuning] fontSize: 16,
353 [Tuning] fontSize: 15,
358 [Tuning] fontSize: 12,
368 [Tuning] borderRadius: 10,
373 [Tuning] fontSize: 11,
378 [Tuning] fontSize: 11,
391 [Tuning] borderRadius: 12,
399 [Tuning] fontSize: 13,
408 [Tuning] borderRadius: 8,
418 [Tuning] fontSize: 10,
423 [Tuning] fontSize: 10,
434 [Tuning] fontSize: 14,
439 [Tuning] fontSize: 11,
451 [Tuning] borderRadius: 18,
457 [Tuning] fontSize: 14,
~~~~

### frontend/src/components/family/FamilyQRCodeModal.tsx

~~~~text
1 [Fixtures and seeds] import React, { useState, useEffect, useRef } from 'react';
2 [Fixtures and seeds] import { View, Text, StyleSheet, TouchableOpacity, Modal, ActivityIndicator, Alert, ScrollView } from 'react-native';
3 [Fixtures and seeds] import QRCode from 'react-native-qrcode-svg';
4 [Fixtures and seeds] import { useNavidoorStore } from '../../store/useNavidoorStore';
5 [Fixtures and seeds] import { familyPairingService } from '../../services/familyPairingService';
6 [Fixtures and seeds] import { ACCESSIBILITY } from '../../theme/designSystem';
7 [Tuning, Fixtures and seeds] import { QrCode, RefreshCw, Clock, X, ShieldCheck, CheckCircle2, UserCheck } from 'lucide-react-native';
8 [Fixtures and seeds] import * as Haptics from 'expo-haptics';
10 [Fixtures and seeds] export const FamilyQRCodeModal: React.FC = () => {
11 [Fixtures and seeds] const {
12 [Fixtures and seeds] isFamilyQrModalOpen,
13 [Fixtures and seeds] setIsFamilyQrModalOpen,
14 [Fixtures and seeds] userName,
15 [Fixtures and seeds] userPhone,
16 [Fixtures and seeds] speak
17 [Fixtures and seeds] } = useNavidoorStore();
19 [Fixtures and seeds] const [qrValue, setQrValue] = useState<string>('');
20 [Credentials or identity, Fixtures and seeds] [REDACTED credential or identity context]
21 [Fixtures and seeds] const [secondsRemaining, setSecondsRemaining] = useState<number>(300); // 5 minutes (300s)
22 [Fixtures and seeds] const [loading, setLoading] = useState<boolean>(true);
23 [Fixtures and seeds] const [isClaimed, setIsClaimed] = useState<boolean>(false);
24 [Fixtures and seeds] const [claimedByInfo, setClaimedByInfo] = useState<string>('');
26 [Fixtures and seeds] const timerRef = useRef<NodeJS.Timeout | null>(null);
27 [Fixtures and seeds] const unsubscribeRef = useRef<(() => void) | null>(null);
30 [Credentials or identity, Fixtures and seeds] [REDACTED credential or identity context]
31 [Fixtures and seeds] try {
32 [Fixtures and seeds] Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
33 [Fixtures and seeds] } catch (e) {}
35 [Fixtures and seeds] setLoading(true);
36 [Fixtures and seeds] setIsClaimed(false);
37 [Fixtures and seeds] setClaimedByInfo('');
39 [Fixtures and seeds] if (unsubscribeRef.current) {
40 [Fixtures and seeds] unsubscribeRef.current();
41 [Fixtures and seeds] unsubscribeRef.current = null;
42 [Fixtures and seeds] }
44 [Fixtures and seeds] try {
45 [Credentials or identity, Fixtures and seeds] [REDACTED credential or identity context]
46 [Fixtures and seeds] uid: `nav_${Date.now()}`,
47 [Fixtures and seeds, Copy candidates] name: userName || 'NAVIDOOR User',
48 [Fixtures and seeds] phone: userPhone || '',
49 [Fixtures and seeds] });
51 [Fixtures and seeds] [REDACTED credential or identity context]
52 [Fixtures and seeds] setQrValue(result.qrPayload);
53 [Fixtures and seeds] setSecondsRemaining(300);
54 [Fixtures and seeds] setLoading(false);
56 [Fixtures and seeds, Copy candidates] speak('New pairing QR code generated. It is valid for 5 minutes. Show this screen to your family companion to scan.');
59 [Credentials or identity, Fixtures and seeds] [REDACTED credential or identity context]
60 [Credentials or identity, Fixtures and seeds] [REDACTED credential or identity context]
61 [Fixtures and seeds] try {
62 [Fixtures and seeds] Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
63 [Fixtures and seeds] } catch (e) {}
65 [Fixtures and seeds] setIsClaimed(true);
66 [Credentials or identity, Fixtures and seeds, Copy candidates] [REDACTED credential or identity context]
67 [Fixtures and seeds] setClaimedByInfo(companionMsg);
68 [Fixtures and seeds, Copy candidates] speak('Your pairing QR code was scanned! A connection request has been received.');
69 [Fixtures and seeds] }
70 [Fixtures and seeds] });
71 [Fixtures and seeds] } catch (err: any) {
72 [Fixtures and seeds] console.error('[FamilyQRCodeModal] Generate error:', err);
73 [Fixtures and seeds, Copy candidates] Alert.alert('Error', 'Unable to generate pairing QR code. Please try again.');
74 [Fixtures and seeds, Copy candidates] speak('Could not generate pairing QR code. Please tap regenerate.');
75 [Fixtures and seeds] setLoading(false);
76 [Fixtures and seeds] }
77 [Fixtures and seeds] };
79 [Fixtures and seeds] useEffect(() => {
80 [Fixtures and seeds] if (isFamilyQrModalOpen) {
81 [Fixtures and seeds] [REDACTED credential or identity context]
82 [Fixtures and seeds] } else {
83 [Fixtures and seeds] if (timerRef.current) clearInterval(timerRef.current);
84 [Fixtures and seeds] if (unsubscribeRef.current) {
85 [Fixtures and seeds] unsubscribeRef.current();
86 [Fixtures and seeds] unsubscribeRef.current = null;
87 [Fixtures and seeds] }
88 [Fixtures and seeds] }
90 [Fixtures and seeds] return () => {
91 [Fixtures and seeds] if (timerRef.current) clearInterval(timerRef.current);
92 [Fixtures and seeds] if (unsubscribeRef.current) {
93 [Fixtures and seeds] unsubscribeRef.current();
94 [Fixtures and seeds] unsubscribeRef.current = null;
95 [Fixtures and seeds] }
96 [Fixtures and seeds] };
97 [Fixtures and seeds] }, [isFamilyQrModalOpen]);
100 [Fixtures and seeds] useEffect(() => {
101 [Fixtures and seeds] if (!isFamilyQrModalOpen || loading || isClaimed) return;
103 [Fixtures and seeds] timerRef.current = setInterval(() => {
104 [Fixtures and seeds] setSecondsRemaining((prev) => {
105 [Fixtures and seeds] if (prev <= 1) {
106 [Fixtures and seeds] if (timerRef.current) clearInterval(timerRef.current);
107 [Fixtures and seeds, Copy candidates] speak('Pairing QR code has expired. Please tap regenerate for a new code.');
108 [Fixtures and seeds] return 0;
109 [Fixtures and seeds] }
110 [Fixtures and seeds] return prev - 1;
111 [Fixtures and seeds] });
112 [Fixtures and seeds] }, 1000);
114 [Fixtures and seeds] return () => {
115 [Fixtures and seeds] if (timerRef.current) clearInterval(timerRef.current);
116 [Fixtures and seeds] };
117 [Fixtures and seeds] }, [isFamilyQrModalOpen, loading, isClaimed]);
119 [Fixtures and seeds] if (!isFamilyQrModalOpen) return null;
121 [Fixtures and seeds] const minutes = Math.floor(secondsRemaining / 60);
122 [Fixtures and seeds] const seconds = secondsRemaining % 60;
123 [Fixtures and seeds] const timeFormatted = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
124 [Fixtures and seeds] const isExpired = secondsRemaining === 0;
126 [Fixtures and seeds] return (
127 [Fixtures and seeds] <Modal visible={isFamilyQrModalOpen} transparent statusBarTranslucent animationType="slide">
128 [Fixtures and seeds] <View style={styles.backdrop}>
129 [Fixtures and seeds] <View style={styles.card}>
130 [Fixtures and seeds] {/* Header */}
131 [Fixtures and seeds] <View style={styles.header}>
132 [Fixtures and seeds] <View style={styles.headerTitleGroup}>
133 [Tuning, Fixtures and seeds] <QrCode size={24} color="#0284C7" />
134 [Fixtures and seeds, Copy candidates] <Text style={styles.headerTitle}>PAIR FAMILY COMPANION</Text>
135 [Fixtures and seeds] </View>
136 [Fixtures and seeds] <TouchableOpacity
137 [Fixtures and seeds] onPress={() => setIsFamilyQrModalOpen(false)}
138 [Fixtures and seeds] style={styles.closeBtn}
139 [Fixtures and seeds, Copy candidates] accessibilityLabel="Close pairing QR screen"
140 [Fixtures and seeds] accessibilityRole="button"
141 [Fixtures and seeds] >
142 [Tuning, Fixtures and seeds] <X size={24} color="#0F172A" />
143 [Fixtures and seeds] </TouchableOpacity>
144 [Fixtures and seeds] </View>
146 [Fixtures and seeds] <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
147 [Fixtures and seeds] {/* Instruction */}
148 [Fixtures and seeds] <Text style={styles.instruction}>
149 [Fixtures and seeds] [REDACTED credential or identity context]
150 [Fixtures and seeds] </Text>
152 [Fixtures and seeds] {/* QR Code Container */}
153 [Fixtures and seeds] <View style={styles.qrWrapper}>
154 [Fixtures and seeds] {loading ? (
155 [Fixtures and seeds] <View style={styles.loadingBox}>
156 [Tuning, Fixtures and seeds] <ActivityIndicator size="large" color="#0284C7" />
157 [Fixtures and seeds, Copy candidates] <Text style={styles.loadingText}>Generating secure pairing code...</Text>
158 [Fixtures and seeds] </View>
159 [Fixtures and seeds] ) : isClaimed ? (
160 [Fixtures and seeds] <View style={styles.claimedBox}>
161 [Tuning, Fixtures and seeds] <CheckCircle2 size={56} color="#10B981" />
162 [Fixtures and seeds, Copy candidates] <Text style={styles.claimedTitle}>SCANNED BY COMPANION</Text>
163 [Fixtures and seeds, Copy candidates] <Text style={styles.claimedSub}>{claimedByInfo || 'Connection request waiting for your approval.'}</Text>
164 [Fixtures and seeds] <TouchableOpacity
165 [Fixtures and seeds] style={styles.reviewRequestBtn}
166 [Fixtures and seeds] onPress={() => setIsFamilyQrModalOpen(false)}
167 [Fixtures and seeds, Copy candidates] accessibilityLabel="Review and approve companion request"
168 [Fixtures and seeds] accessibilityRole="button"
169 [Fixtures and seeds] >
170 [Tuning, Fixtures and seeds] <UserCheck size={20} color="#FFFFFF" />
171 [Fixtures and seeds, Copy candidates] <Text style={styles.reviewRequestBtnText}>View Connection Request</Text>
172 [Fixtures and seeds] </TouchableOpacity>
173 [Fixtures and seeds] </View>
174 [Fixtures and seeds] ) : (
175 [Fixtures and seeds] <View style={[styles.qrContainer, isExpired && styles.qrExpired]}>
176 [Fixtures and seeds] {qrValue ? (
177 [Fixtures and seeds] <QRCode
178 [Fixtures and seeds] value={qrValue}
179 [Tuning, Fixtures and seeds] size={220}
180 [Fixtures and seeds] color="#0F172A"
181 [Fixtures and seeds] backgroundColor="#FFFFFF"
182 [Fixtures and seeds] />
183 [Fixtures and seeds] ) : null}
185 [Fixtures and seeds] {isExpired && (
186 [Fixtures and seeds] <View style={styles.expiredOverlay}>
187 [Tuning, Fixtures and seeds] <Clock size={40} color="#E11D48" />
188 [Fixtures and seeds, Copy candidates] <Text style={styles.expiredText}>QR Code Expired</Text>
189 [Fixtures and seeds, Copy candidates] <Text style={styles.expiredSub}>Please generate a new pairing code.</Text>
190 [Fixtures and seeds] </View>
191 [Fixtures and seeds] )}
192 [Fixtures and seeds] </View>
193 [Fixtures and seeds] )}
194 [Fixtures and seeds] </View>
196 [Fixtures and seeds] {/* Direct Pairing Code Box (for manual entry fallback) */}
197 [Fixtures and seeds] [REDACTED credential or identity context]
198 [Fixtures and seeds] <View style={styles.codeBox}>
199 [Fixtures and seeds, Copy candidates] <Text style={styles.codeBoxLabel}>OR ENTER PAIRING CODE MANUALLY:</Text>
200 [Credentials or identity, Fixtures and seeds] [REDACTED credential or identity context]
201 [Fixtures and seeds] </View>
202 [Fixtures and seeds] ) : null}
204 [Fixtures and seeds] {/* 5-Minute Timer Display */}
205 [Fixtures and seeds] {!isClaimed && (
206 [Fixtures and seeds] <View style={[styles.timerBadge, isExpired && styles.timerBadgeExpired]}>
207 [Tuning, Fixtures and seeds] <Clock size={18} color={isExpired ? '#E11D48' : '#0284C7'} />
208 [Fixtures and seeds] <Text style={[styles.timerText, isExpired && styles.timerTextExpired]}>
209 [Fixtures and seeds, Copy candidates] {isExpired ? 'EXPIRED' : `Expires in: ${timeFormatted}`}
210 [Fixtures and seeds] </Text>
211 [Fixtures and seeds] </View>
212 [Fixtures and seeds] )}
214 [Fixtures and seeds] {/* Security Notice */}
215 [Fixtures and seeds] <View style={styles.securityBox}>
216 [Tuning, Fixtures and seeds] <ShieldCheck size={18} color="#0284C7" />
217 [Fixtures and seeds] <Text style={styles.securityText}>
218 [Fixtures and seeds] [REDACTED credential or identity context]
219 [Fixtures and seeds] </Text>
220 [Fixtures and seeds] </View>
222 [Fixtures and seeds] {/* Action Buttons */}
223 [Fixtures and seeds] <View style={styles.buttonRow}>
224 [Fixtures and seeds] <TouchableOpacity
225 [Fixtures and seeds] style={styles.regenerateBtn}
226 [Credentials or identity, Fixtures and seeds] [REDACTED credential or identity context]
227 [Fixtures and seeds] disabled={loading}
228 [Fixtures and seeds, Copy candidates] accessibilityLabel="Regenerate new pairing QR code"
229 [Fixtures and seeds] accessibilityRole="button"
230 [Fixtures and seeds] >
231 [Tuning, Fixtures and seeds] <RefreshCw size={20} color="#FFFFFF" />
232 [Fixtures and seeds, Copy candidates] <Text style={styles.regenerateBtnText}>Regenerate Code</Text>
233 [Fixtures and seeds] </TouchableOpacity>
235 [Fixtures and seeds] <TouchableOpacity
236 [Fixtures and seeds] style={styles.doneBtn}
237 [Fixtures and seeds] onPress={() => setIsFamilyQrModalOpen(false)}
238 [Fixtures and seeds, Copy candidates] accessibilityLabel="Close pairing screen"
239 [Fixtures and seeds] accessibilityRole="button"
240 [Fixtures and seeds] >
241 [Fixtures and seeds, Copy candidates] <Text style={styles.doneBtnText}>Close</Text>
242 [Fixtures and seeds] </TouchableOpacity>
243 [Fixtures and seeds] </View>
244 [Fixtures and seeds] </ScrollView>
245 [Fixtures and seeds] </View>
246 [Fixtures and seeds] </View>
247 [Fixtures and seeds] </Modal>
248 [Fixtures and seeds] );
249 [Fixtures and seeds] };
251 [Fixtures and seeds] const styles = StyleSheet.create({
252 [Fixtures and seeds] backdrop: {
253 [Fixtures and seeds] flex: 1,
254 [Fixtures and seeds] backgroundColor: '#64748B',
255 [Fixtures and seeds] justifyContent: 'center',
256 [Fixtures and seeds] alignItems: 'center',
257 [Fixtures and seeds] padding: 16,
258 [Fixtures and seeds] },
259 [Fixtures and seeds] card: {
260 [Fixtures and seeds] width: '100%',
261 [Fixtures and seeds] maxWidth: 420,
262 [Fixtures and seeds] backgroundColor: '#CBD5E1',
263 [Tuning, Fixtures and seeds] borderRadius: 24,
264 [Fixtures and seeds] borderWidth: 2,
265 [Fixtures and seeds] borderColor: '#0284C7',
266 [Fixtures and seeds] padding: 20,
267 [Fixtures and seeds] maxHeight: '90%',
268 [Fixtures and seeds] shadowColor: '#000000',
269 [Fixtures and seeds] shadowOffset: { width: 0, height: 8 },
270 [Fixtures and seeds] shadowOpacity: 0.25,
271 [Tuning, Fixtures and seeds] shadowRadius: 16,
272 [Fixtures and seeds] elevation: 12,
273 [Fixtures and seeds] },
274 [Fixtures and seeds] header: {
275 [Fixtures and seeds] flexDirection: 'row',
276 [Fixtures and seeds] justifyContent: 'space-between',
277 [Fixtures and seeds] alignItems: 'center',
278 [Fixtures and seeds] marginBottom: 14,
279 [Fixtures and seeds] paddingBottom: 8,
280 [Fixtures and seeds] borderBottomWidth: 1.5,
281 [Fixtures and seeds] borderBottomColor: '#94A3B8',
282 [Fixtures and seeds] },
283 [Fixtures and seeds] headerTitleGroup: {
284 [Fixtures and seeds] flexDirection: 'row',
285 [Fixtures and seeds] alignItems: 'center',
286 [Fixtures and seeds] gap: 10,
287 [Fixtures and seeds] },
288 [Fixtures and seeds] headerTitle: {
289 [Fixtures and seeds] color: '#0F172A',
290 [Tuning, Fixtures and seeds] fontSize: 15,
291 [Fixtures and seeds] fontWeight: '900',
292 [Fixtures and seeds] letterSpacing: 1,
293 [Fixtures and seeds] },
294 [Fixtures and seeds] closeBtn: {
295 [Fixtures and seeds] padding: 6,
296 [Fixtures and seeds] },
297 [Fixtures and seeds] scrollContent: {
298 [Fixtures and seeds] alignItems: 'center',
299 [Fixtures and seeds] paddingBottom: 10,
300 [Fixtures and seeds] },
301 [Fixtures and seeds] instruction: {
302 [Fixtures and seeds] color: '#0F172A',
303 [Tuning, Fixtures and seeds] fontSize: 14,
304 [Fixtures and seeds] lineHeight: 20,
305 [Fixtures and seeds] fontWeight: '700',
306 [Fixtures and seeds] textAlign: 'center',
307 [Fixtures and seeds] marginBottom: 16,
308 [Fixtures and seeds] },
309 [Fixtures and seeds] qrWrapper: {
310 [Fixtures and seeds] alignItems: 'center',
311 [Fixtures and seeds] justifyContent: 'center',
312 [Fixtures and seeds] marginVertical: 10,
313 [Fixtures and seeds] },
314 [Fixtures and seeds] qrContainer: {
315 [Fixtures and seeds] padding: 16,
316 [Fixtures and seeds] backgroundColor: '#FFFFFF',
317 [Tuning, Fixtures and seeds] borderRadius: 20,
318 [Fixtures and seeds] borderWidth: 3,
319 [Fixtures and seeds] borderColor: '#0284C7',
320 [Fixtures and seeds] shadowColor: '#0284C7',
321 [Fixtures and seeds] shadowOffset: { width: 0, height: 4 },
322 [Fixtures and seeds] shadowOpacity: 0.2,
323 [Tuning, Fixtures and seeds] shadowRadius: 10,
324 [Fixtures and seeds] elevation: 6,
325 [Fixtures and seeds] },
326 [Fixtures and seeds] qrExpired: {
327 [Fixtures and seeds] opacity: 0.25,
328 [Fixtures and seeds] },
329 [Fixtures and seeds] expiredOverlay: {
330 [Fixtures and seeds] position: 'absolute',
331 [Fixtures and seeds] top: 0,
332 [Fixtures and seeds] left: 0,
333 [Fixtures and seeds] right: 0,
334 [Fixtures and seeds] bottom: 0,
335 [Fixtures and seeds] backgroundColor: 'rgba(255, 255, 255, 0.92)',
336 [Tuning, Fixtures and seeds] borderRadius: 18,
337 [Fixtures and seeds] justifyContent: 'center',
338 [Fixtures and seeds] alignItems: 'center',
339 [Fixtures and seeds] padding: 16,
340 [Fixtures and seeds] },
341 [Fixtures and seeds] expiredText: {
342 [Fixtures and seeds] color: '#E11D48',
343 [Tuning, Fixtures and seeds] fontSize: 16,
344 [Fixtures and seeds] fontWeight: '900',
345 [Fixtures and seeds] marginTop: 8,
346 [Fixtures and seeds] },
347 [Fixtures and seeds] expiredSub: {
348 [Fixtures and seeds] color: '#334155',
349 [Tuning, Fixtures and seeds] fontSize: 12,
350 [Fixtures and seeds] fontWeight: '700',
351 [Fixtures and seeds] textAlign: 'center',
352 [Fixtures and seeds] marginTop: 4,
353 [Fixtures and seeds] },
354 [Fixtures and seeds] loadingBox: {
355 [Fixtures and seeds] height: 240,
356 [Fixtures and seeds] justifyContent: 'center',
357 [Fixtures and seeds] alignItems: 'center',
358 [Fixtures and seeds] gap: 12,
359 [Fixtures and seeds] },
360 [Fixtures and seeds] loadingText: {
361 [Fixtures and seeds] color: '#0F172A',
362 [Tuning, Fixtures and seeds] fontSize: 13,
363 [Fixtures and seeds] fontWeight: '700',
364 [Fixtures and seeds] },
365 [Fixtures and seeds] claimedBox: {
366 [Fixtures and seeds] height: 240,
367 [Fixtures and seeds] justifyContent: 'center',
368 [Fixtures and seeds] alignItems: 'center',
369 [Fixtures and seeds] padding: 16,
370 [Fixtures and seeds] backgroundColor: '#E2E8F0',
371 [Tuning, Fixtures and seeds] borderRadius: 20,
372 [Fixtures and seeds] borderWidth: 2,
373 [Fixtures and seeds] borderColor: '#10B981',
374 [Fixtures and seeds] gap: 8,
375 [Fixtures and seeds] },
376 [Fixtures and seeds] claimedTitle: {
377 [Fixtures and seeds] color: '#10B981',
378 [Tuning, Fixtures and seeds] fontSize: 16,
379 [Fixtures and seeds] fontWeight: '900',
380 [Fixtures and seeds] letterSpacing: 1,
381 [Fixtures and seeds] marginTop: 6,
382 [Fixtures and seeds] },
383 [Fixtures and seeds] claimedSub: {
384 [Fixtures and seeds] color: '#0F172A',
385 [Tuning, Fixtures and seeds] fontSize: 13,
386 [Fixtures and seeds] fontWeight: '700',
387 [Fixtures and seeds] textAlign: 'center',
388 [Fixtures and seeds] lineHeight: 18,
389 [Fixtures and seeds] },
390 [Fixtures and seeds] reviewRequestBtn: {
391 [Fixtures and seeds] flexDirection: 'row',
392 [Fixtures and seeds] alignItems: 'center',
393 [Fixtures and seeds] backgroundColor: '#10B981',
394 [Fixtures and seeds] paddingVertical: 12,
395 [Fixtures and seeds] paddingHorizontal: 18,
396 [Tuning, Fixtures and seeds] borderRadius: 14,
397 [Fixtures and seeds] gap: 8,
398 [Fixtures and seeds] marginTop: 8,
399 [Fixtures and seeds] },
400 [Fixtures and seeds] reviewRequestBtnText: {
401 [Fixtures and seeds] color: '#FFFFFF',
402 [Fixtures and seeds] fontWeight: '800',
403 [Tuning, Fixtures and seeds] fontSize: 13,
404 [Fixtures and seeds] },
405 [Fixtures and seeds] codeBox: {
406 [Fixtures and seeds] width: '100%',
407 [Fixtures and seeds] backgroundColor: '#E2E8F0',
408 [Tuning, Fixtures and seeds] borderRadius: 12,
409 [Fixtures and seeds] paddingVertical: 10,
410 [Fixtures and seeds] paddingHorizontal: 14,
411 [Fixtures and seeds] alignItems: 'center',
412 [Fixtures and seeds] marginVertical: 8,
413 [Fixtures and seeds] borderWidth: 1,
414 [Fixtures and seeds] borderColor: '#94A3B8',
415 [Fixtures and seeds] },
416 [Fixtures and seeds] codeBoxLabel: {
417 [Fixtures and seeds] color: '#64748B',
418 [Tuning, Fixtures and seeds] fontSize: 11,
419 [Fixtures and seeds] fontWeight: '800',
420 [Fixtures and seeds] letterSpacing: 0.5,
421 [Fixtures and seeds] marginBottom: 4,
422 [Fixtures and seeds] },
423 [Fixtures and seeds] codeBoxValue: {
424 [Fixtures and seeds] color: '#0284C7',
425 [Tuning, Fixtures and seeds] fontSize: 14,
426 [Fixtures and seeds] fontWeight: '900',
427 [Fixtures and seeds] letterSpacing: 1,
428 [Fixtures and seeds] },
429 [Fixtures and seeds] timerBadge: {
430 [Fixtures and seeds] flexDirection: 'row',
431 [Fixtures and seeds] alignItems: 'center',
432 [Fixtures and seeds] backgroundColor: '#E2E8F0',
433 [Fixtures and seeds] paddingVertical: 8,
434 [Fixtures and seeds] paddingHorizontal: 16,
435 [Tuning, Fixtures and seeds] borderRadius: 12,
436 [Fixtures and seeds] borderWidth: 1,
437 [Fixtures and seeds] borderColor: '#0284C7',
438 [Fixtures and seeds] gap: 8,
439 [Fixtures and seeds] marginVertical: 12,
440 [Fixtures and seeds] },
441 [Fixtures and seeds] timerBadgeExpired: {
442 [Fixtures and seeds] borderColor: '#E11D48',
443 [Fixtures and seeds] backgroundColor: '#FFE4E6',
444 [Fixtures and seeds] },
445 [Fixtures and seeds] timerText: {
446 [Fixtures and seeds] color: '#0284C7',
447 [Tuning, Fixtures and seeds] fontSize: 14,
448 [Fixtures and seeds] fontWeight: '800',
449 [Fixtures and seeds] letterSpacing: 0.5,
450 [Fixtures and seeds] },
451 [Fixtures and seeds] timerTextExpired: {
452 [Fixtures and seeds] color: '#E11D48',
453 [Fixtures and seeds] },
454 [Fixtures and seeds] securityBox: {
455 [Fixtures and seeds] flexDirection: 'row',
456 [Fixtures and seeds] alignItems: 'center',
457 [Fixtures and seeds] backgroundColor: '#94A3B8',
458 [Fixtures and seeds] paddingVertical: 10,
459 [Fixtures and seeds] paddingHorizontal: 14,
460 [Tuning, Fixtures and seeds] borderRadius: 14,
461 [Fixtures and seeds] gap: 10,
462 [Fixtures and seeds] marginBottom: 16,
463 [Fixtures and seeds] },
464 [Fixtures and seeds] securityText: {
465 [Fixtures and seeds] flex: 1,
466 [Fixtures and seeds] color: '#0F172A',
467 [Tuning, Fixtures and seeds] fontSize: 11,
468 [Fixtures and seeds] lineHeight: 16,
469 [Fixtures and seeds] fontWeight: '700',
470 [Fixtures and seeds] },
471 [Fixtures and seeds] buttonRow: {
472 [Fixtures and seeds] flexDirection: 'row',
473 [Fixtures and seeds] gap: 12,
474 [Fixtures and seeds] width: '100%',
475 [Fixtures and seeds] },
476 [Fixtures and seeds] regenerateBtn: {
477 [Fixtures and seeds] flex: 2,
478 [Fixtures and seeds] flexDirection: 'row',
479 [Fixtures and seeds] justifyContent: 'center',
480 [Fixtures and seeds] alignItems: 'center',
481 [Fixtures and seeds] backgroundColor: '#0284C7',
482 [Fixtures and seeds] paddingVertical: 14,
483 [Fixtures and seeds] borderRadius: ACCESSIBILITY.borderRadiusButton,
484 [Fixtures and seeds] gap: 8,
485 [Fixtures and seeds] minHeight: ACCESSIBILITY.minTouchTargetSize,
486 [Fixtures and seeds] },
487 [Fixtures and seeds] regenerateBtnText: {
488 [Fixtures and seeds] color: '#FFFFFF',
489 [Tuning, Fixtures and seeds] fontSize: 14,
490 [Fixtures and seeds] fontWeight: '800',
491 [Fixtures and seeds] },
492 [Fixtures and seeds] doneBtn: {
493 [Fixtures and seeds] flex: 1,
494 [Fixtures and seeds] justifyContent: 'center',
495 [Fixtures and seeds] alignItems: 'center',
496 [Fixtures and seeds] backgroundColor: '#64748B',
497 [Fixtures and seeds] paddingVertical: 14,
498 [Fixtures and seeds] borderRadius: ACCESSIBILITY.borderRadiusButton,
499 [Fixtures and seeds] minHeight: ACCESSIBILITY.minTouchTargetSize,
500 [Fixtures and seeds] },
501 [Fixtures and seeds] doneBtnText: {
502 [Fixtures and seeds] color: '#FFFFFF',
503 [Tuning, Fixtures and seeds] fontSize: 14,
504 [Fixtures and seeds] fontWeight: '800',
505 [Fixtures and seeds] },
506 [Fixtures and seeds] });
~~~~

### frontend/src/components/family/FamilyQRScannerModal.tsx

~~~~text
67 [Copy candidates] phone: familyUser?.phone || '+91 98765 43210',
68 [Copy candidates] relationship: familyUser?.relationship || 'Family Companion',
72 [Credentials or identity] [REDACTED credential or identity context]
75 [Copy candidates] setFamilyConnectedUserPhone(connection.navidoorPhone || 'NAVIDOOR User');
77 [Copy candidates] userName: connection.navidoorName || 'NAVIDOOR User',
83 [Copy candidates] 'Request Sent!',
84 [Copy candidates] `Connection request sent to ${connection.navidoorName || 'the NAVIDOOR user'}. Waiting for their approval on their device.`,
89 [Copy candidates] const msg = err.message || 'Failed to validate QR code. Please check that it has not expired and try again.';
91 [Copy candidates] Alert.alert('Pairing Error', msg);
102 [Copy candidates] Alert.alert('Required', 'Please enter a valid pairing code.');
115 [Tuning] <Camera size={22} color="#0284C7" />
116 [Copy candidates] <Text style={styles.headerTitle}>SCAN PAIRING QR CODE</Text>
121 [Copy candidates] accessibilityLabel="Close QR scanner"
124 [Tuning] <X size={24} color="#0F172A" />
135 [Copy candidates] <Text style={styles.manualLabel}>Enter Pairing Code or JSON:</Text>
140 [Copy candidates] placeholder="Paste or enter pairing code (e.g. pair_...)"
154 [Tuning] <Check size={18} color="#FFFFFF" />
155 [Copy candidates] <Text style={styles.submitBtnText}>Verify Code</Text>
164 [Tuning] <AlertTriangle size={36} color="#F59E0B" />
165 [Copy candidates] <Text style={styles.permissionTitle}>Camera Permission Required</Text>
172 [Copy candidates] accessibilityLabel="Grant Camera Permission"
175 [Copy candidates] <Text style={styles.grantBtnText}>Grant Camera Access</Text>
181 [Copy candidates] <Text style={styles.switchManualText}>Or Enter Code Manually</Text>
186 [Tuning] <Camera size={44} color="#0284C7" />
187 [Copy candidates] <Text style={styles.webTitle}>Web QR Scanner</Text>
195 [Tuning] <Keyboard size={18} color="#FFFFFF" />
196 [Copy candidates] <Text style={styles.grantBtnText}>Enter Code Manually</Text>
220 [Copy candidates] accessibilityLabel="Toggle Flashlight"
222 [Tuning] <Flashlight size={20} color="#FFFFFF" />
233 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
240 [Tuning] <AlertTriangle size={16} color="#E11D48" />
256 [Tuning] <Camera size={18} color="#0284C7" />
257 [Copy candidates] <Text style={styles.footerToggleText}>Use Camera Scanner</Text>
261 [Tuning] <Keyboard size={18} color="#0284C7" />
262 [Copy candidates] <Text style={styles.footerToggleText}>Enter Code Manually</Text>
271 [Copy candidates] <Text style={styles.closeFooterBtnText}>Cancel</Text>
292 [Tuning] borderRadius: 24,
299 [Tuning] shadowRadius: 16,
318 [Tuning] fontSize: 15,
327 [Tuning] fontSize: 13,
335 [Tuning] borderRadius: 18,
361 [Tuning] borderRadius: 16,
370 [Tuning] borderRadius: 20,
385 [Tuning] fontSize: 15,
391 [Tuning] fontSize: 12,
401 [Tuning] borderRadius: 14,
408 [Tuning] fontSize: 13,
416 [Tuning] fontSize: 12,
429 [Tuning] fontSize: 16,
434 [Tuning] fontSize: 12,
441 [Tuning] borderRadius: 18,
448 [Tuning] fontSize: 13,
454 [Tuning] borderRadius: 12,
458 [Tuning] fontSize: 13,
470 [Tuning] borderRadius: 12,
475 [Tuning] fontSize: 14,
487 [Tuning] fontSize: 12,
496 [Tuning] borderRadius: 12,
504 [Tuning] fontSize: 12,
521 [Tuning] fontSize: 13,
528 [Tuning] borderRadius: 12,
532 [Tuning] fontSize: 13,
~~~~

### frontend/src/components/family/FamilyRequestReceivedModal.tsx

~~~~text
47 [Copy candidates] familyName: req.companionName || req.familyName || 'Family Caregiver',
48 [Copy candidates] relationship: req.companionRelationship || req.relationship || 'Family Companion',
50 [Copy candidates] speak(`${req.companionName || req.familyName || 'A family companion'} wants to connect with you. Tap the green button to accept, or the red button to reject.`);
68 [Copy candidates] familyName: req.companionName || 'Family Companion',
69 [Copy candidates] relationship: req.companionRelationship || 'Family Companion',
71 [Copy candidates] speak(`${req.companionName || 'A family companion'} wants to connect with you. Tap the green button to accept, or the red button to reject.`);
93 [Copy candidates] relationship: data.relationship || data.companionRelationship || 'Family Companion',
95 [Copy candidates] speak(`${data.familyName || 'A family companion'} wants to connect with you as ${data.relationship || 'companion'}. Tap Accept or Reject.`);
137 [Copy candidates] speak('Connection request accepted. Your family companion is now connected.');
142 [Copy candidates] speak('Connection request declined.');
158 [Copy candidates] speak(approved ? 'Connection accepted.' : 'Connection rejected.');
169 [Tuning] <Users size={32} color="#0284C7" />
170 [Copy candidates] <Text style={styles.title}>CONNECTION REQUEST</Text>
187 [Copy candidates] accessibilityLabel="Accept Connection Request from Family Companion"
190 [Tuning] <Check size={28} color="#FFFFFF" />
191 [Copy candidates] <Text style={styles.btnText}>ACCEPT</Text>
198 [Copy candidates] accessibilityLabel="Reject Connection Request"
201 [Tuning] <X size={28} color="#FFFFFF" />
202 [Copy candidates] <Text style={styles.btnText}>REJECT</Text>
223 [Tuning] borderRadius: 24,
230 [Tuning] shadowRadius: 20,
244 [Tuning] fontSize: 16,
250 [Tuning] fontSize: 18,
261 [Tuning] fontSize: 13,
276 [Tuning] borderRadius: 18,
289 [Tuning] fontSize: 15,
~~~~

### frontend/src/components/header/CameraHeader.tsx

~~~~text
34 [Copy candidates] accessibilityLabel="Go back"
35 [Copy candidates] accessibilityHint="Returns to previous screen or Home"
38 [Tuning] <ArrowLeft size={18} color={COLORS.forestGreenDark} strokeWidth={2.5} />
39 [Copy candidates] <Text style={styles.backPillText}>Back</Text>
48 [Copy candidates] accessibilityLabel="Emergency SOS button"
49 [Copy candidates] accessibilityHint="Tap to broadcast emergency location"
52 [Tuning] <AlertCircle size={22} color="#FFFFFF" />
63 [Copy candidates] accessibilityLabel={`User Profile and Account for ${userName}`}
64 [Copy candidates] accessibilityHint="Tap to view or edit profile, medical ID, language, and role settings"
67 [Tuning] <User size={20} color="#FFFFFF" />
105 [Tuning] borderRadius: 22,
112 [Tuning] shadowRadius: 6,
117 [Tuning] fontSize: 13.5,
123 [Tuning] borderRadius: 22,
130 [Tuning] shadowRadius: 8,
136 [Tuning] borderRadius: 22,
145 [Tuning] shadowRadius: 8,
~~~~

### frontend/src/components/home/HomeDashboard.tsx

~~~~text
43 [Copy candidates] <Svg width={36} height={36} viewBox="0 0 36 36" fill="none">
46 [Copy candidates] d="M5 29C7.5 21 13.5 16.5 21.5 16.5"
55 [Copy candidates] d="M17.5 11.5L15.5 19.5M15.5 19.5L12 29M15.5 19.5L20 29M17.5 13.5L22.5 17L27.5 28.5"
67 [Copy candidates] <Svg width={118} height={106} viewBox="0 0 118 106" fill="none">
72 [Copy candidates] d="M16 104C26 84 68 82 60 66C52 50 86 48 80 36"
78 [Copy candidates] d="M16 104C26 84 68 82 60 66C52 50 86 48 80 36"
81 [Copy candidates] strokeDasharray="4 4"
86 [Copy candidates] d="M80 8C71.7 8 65 14.7 65 23C65 33.8 80 47 80 47C80 47 95 33.8 95 23C95 14.7 88.3 8 80 8Z"
164 [Tuning] const handleModeLaunch = (target: Parameters<typeof setActiveMode>[0]) => {
170 [Tuning] id: Parameters<typeof setActiveMode>[0];
177 [Copy candidates] label: 'Read text',
178 [Copy candidates] accessibilityHint: 'Opens OCR camera to read signs, labels, and documents aloud',
179 [Tuning] icon: <FileText size={26} color={COLORS.forestGreen} strokeWidth={2.2} />,
183 [Copy candidates] label: 'Find a bus',
184 [Copy candidates] accessibilityHint: 'Opens public transport assistant for bus detection and transit',
185 [Tuning] icon: <Bus size={26} color={COLORS.forestGreen} strokeWidth={2.2} />,
189 [Copy candidates] label: 'Medicine assistant',
190 [Copy candidates] accessibilityHint: 'Opens Medicine Assistant to manage schedules, voice reminders, and adherence',
191 [Tuning] icon: <Pill size={26} color={COLORS.forestGreen} strokeWidth={2.2} />,
195 [Copy candidates] label: 'Indoor & vision guide',
196 [Copy candidates] accessibilityHint: 'Opens live AI camera vision for obstacle, stairs, and elevator guidance',
197 [Tuning] icon: <Eye size={26} color={COLORS.forestGreen} strokeWidth={2.2} />,
202 [Tuning] id: Parameters<typeof setActiveMode>[0];
206 [Tuning] { id: 'location', label: 'Nearby & GPS', icon: <MapPin size={16} color={COLORS.forestGreen} /> },
207 [Tuning, Copy candidates] { id: 'medical', label: 'Medical ID', icon: <Activity size={16} color={COLORS.forestGreen} /> },
208 [Tuning, Copy candidates] { id: 'family', label: 'Family Link', icon: <Users size={16} color={COLORS.forestGreen} /> },
209 [Tuning, Copy candidates] { id: 'history', label: 'Scan History', icon: <Clock size={16} color={COLORS.forestGreen} /> },
210 [Tuning, Copy candidates] { id: 'emergency', label: 'Emergency Call', icon: <AlertTriangle size={16} color={COLORS.forestGreen} /> },
211 [Tuning] { id: 'settings', label: 'Settings & Language', icon: <Settings size={16} color={COLORS.forestGreen} /> },
226 [Copy candidates] <Text style={styles.brandName} accessibilityLabel="Navidoor">NAVIDOOR</Text>
227 [Copy candidates] <Text style={styles.brandTagline}>AI Vision Assist</Text>
234 [Copy candidates] accessibilityLabel={`Open user profile and accessibility settings for ${userName}`}
237 [Tuning] <User size={21} color={COLORS.forestGreen} strokeWidth={2.3} />
244 [Tuning] <Text style={[styles.greetingTitle, { fontSize: Math.min(30, fonts.xl + 2) }]}>
247 [Tuning] <Sun size={22} color="#EAB308" />
271 [Copy candidates] accessibilityLabel={isVoiceListening ? 'Stop Navidoor voice assistant' : 'Ask Navidoor by voice'}
272 [Copy candidates] accessibilityHint="Starts or stops hands-free voice assistance for commands, reading, and navigation"
276 [Tuning] <Mic size={18} color={isVoiceListening ? '#FFFFFF' : COLORS.forestGreen} />
280 [Copy candidates] ? 'Listening... tap to stop'
282 [Copy candidates] ? 'Voice assistant active (tap to stop)'
283 [Copy candidates] : 'Ask Navidoor by voice'}
291 [Copy candidates] accessibilityLabel="Start navigation"
292 [Copy candidates] accessibilityHint="Opens full-screen map navigation and route search"
295 [Tuning] <Navigation size={18} color={COLORS.forestGreen} fill={COLORS.forestGreen} />
296 [Copy candidates] <Text style={styles.startNavButtonText}>Start navigation</Text>
302 [Copy candidates] <Text style={[styles.sectionTitle, { fontSize: fonts.lg }]}>Quick assistance</Text>
306 [Copy candidates] accessibilityLabel={showAllModules ? 'Show fewer assistance options' : 'See all assistance features'}
309 [Copy candidates] <Text style={styles.seeAllText}>{showAllModules ? 'Show less' : 'See all →'}</Text>
351 [Copy candidates] <View style={styles.statusPill} accessibilityLabel="Offline AI ready. Works without internet.">
355 [Copy candidates] {backendOnline ? 'Local AI & Offline ready' : 'Offline AI ready'}
358 [Copy candidates] {backendOnline ? 'Vision, OCR, voice & routing connected' : 'Works without internet'}
362 [Tuning] <Check size={14} color="#FFFFFF" strokeWidth={3} />
371 [Copy candidates] accessibilityLabel="Emergency SOS"
372 [Copy candidates] accessibilityHint="Triggers emergency SOS alert and shares live GPS location"
376 [Tuning] <AlertTriangle size={20} color="#FFFFFF" fill="#FFFFFF" stroke="#D9533F" />
377 [Copy candidates] <Text style={styles.sosBarText}>Emergency SOS</Text>
379 [Tuning] <ChevronRight size={20} color="#FFFFFF" />
417 [Tuning] fontSize: 20,
423 [Tuning] fontSize: 11.5,
430 [Tuning] borderRadius: 22,
457 [Tuning] borderRadius: 24,
465 [Tuning] shadowRadius: 16,
475 [Tuning] fontSize: 22,
493 [Tuning] borderRadius: 18,
503 [Tuning] fontSize: 13.5,
512 [Tuning] borderRadius: 999,
519 [Tuning] fontSize: 15.5,
538 [Tuning] fontSize: 13.5,
551 [Tuning] borderRadius: 18,
564 [Tuning] borderRadius: 12,
570 [Tuning] fontSize: 13.5,
587 [Tuning] borderRadius: 14,
593 [Tuning] fontSize: 12.5,
600 [Tuning] borderRadius: 16,
611 [Tuning] borderRadius: 5,
619 [Tuning] fontSize: 13,
624 [Tuning] fontSize: 11.5,
630 [Tuning] borderRadius: 12,
640 [Tuning] borderRadius: 18,
647 [Tuning] shadowRadius: 8,
657 [Tuning] fontSize: 16,
~~~~

### frontend/src/components/navigation/CurrentLocationMap.tsx

~~~~text
22 [Network] const FALLBACK_DEV_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
45 [Tuning] cameraRef.current?.easeTo({ center, zoom: 16, duration: 250 });
55 [Copy candidates] <Text style={styles.waitingText}>Waiting for your GPS location…</Text>
63 [Copy candidates] <View style={styles.container} accessibilityLabel="Map showing your current location">
83 [Copy candidates] <View style={styles.container} accessibilityLabel="Map showing your current location">
103 [Tuning] 'circle-radius': 9,
113 [Tuning] 'text-size': 11,
128 [Copy candidates] <Text style={styles.failureText}>Map tiles unavailable. Check your internet connection.</Text>
132 [Copy candidates] <Text style={styles.attributionText}>© Esri, OpenStreetMap contributors</Text>
143 [Tuning] borderRadius: 12,
154 [Tuning] borderRadius: 12,
159 [Tuning] fontSize: 13,
168 [Tuning] borderRadius: 3,
173 [Tuning] fontSize: 8,
184 [Tuning] fontSize: 13,
~~~~

### frontend/src/components/navigation/CurrentLocationMap.web.tsx

~~~~text
12 [Copy candidates] <View style={styles.container} accessibilityLabel="Native location map is unavailable on web">
14 [Copy candidates] {coordinate ? `Current location: ${label}` : 'Waiting for your GPS location…'}
18 [Tuning] ? `${coordinate.latitude.toFixed(5)}, ${coordinate.longitude.toFixed(5)}`
19 [Copy candidates] : 'Allow location access to see your location.'}
21 [Copy candidates] <Text style={styles.attribution}>Map preview is available in the Android/iOS development build.</Text>
33 [Tuning] borderRadius: 12,
38 [Tuning] fontSize: 13,
45 [Tuning] fontSize: 11,
52 [Tuning] fontSize: 8,
~~~~

### frontend/src/components/navigation/ExpoGoOsmMapFallback.tsx

~~~~text
31 [Tuning] const TILE_SIZE = 256;
35 [Network] 'User-Agent': 'NAVIDOOR/1.0 (https://github.com/rahulYUV/NAVIDOOR; pedestrian-navigation)',
57 [Geography, Tuning] return Math.max(-85.0511, Math.min(85.0511, lat));
61 [Tuning] return ((lon + 180) / 360) * Math.pow(2, zoom) * TILE_SIZE;
75 [Tuning] return (worldX / (Math.pow(2, zoom) * TILE_SIZE)) * 360 - 180;
79 [Tuning] const n = Math.PI - (2 * Math.PI * worldY) / (Math.pow(2, zoom) * TILE_SIZE);
80 [Tuning] return clampLat((180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))));
93 [Tuning] if (!meters || !Number.isFinite(meters) || meters <= 0) return '';
94 [Tuning] if (meters < 1000) return `${Math.round(meters)} m`;
95 [Tuning] return `${(meters / 1000).toFixed(1)} km`;
99 [Geography, Tuning] const metersPerPixel = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
104 [Copy candidates] if (px >= 42 && px <= 105) {
117 [Tuning] function buildHeadingBeamPath(cx: number, cy: number, headingDeg: number, radius = 44): string {
121 [Tuning] const x1 = cx + radius * Math.cos(startRad);
122 [Tuning] const y1 = cy + radius * Math.sin(startRad);
123 [Tuning] const x2 = cx + radius * Math.cos(endRad);
124 [Tuning] const y2 = cy + radius * Math.sin(endRad);
125 [Tuning, Copy candidates] return `M ${cx.toFixed(1)} ${cy.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radius} ${radius} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
153 [Tuning] let minLon = pts[0][0];
154 [Tuning] let maxLon = pts[0][0];
155 [Tuning] let minLat = pts[0][1];
156 [Tuning] let maxLat = pts[0][1];
164 [Tuning] const center: MapCoordinate = [(minLon + maxLon) / 2, (minLat + maxLat) / 2];
189 [Tuning] const [size, setSize] = useState({ width: 390, height: 760 });
196 [Tuning] if (width > 0 && height > 0 && (width !== size.width || height !== size.height)) {
311 [Tuning] const topLeftWorldX = centerWorldX - size.width / 2;
312 [Tuning] const topLeftWorldY = centerWorldY - size.height / 2;
322 [Tuning] const startTileY = Math.max(0, Math.floor(topLeftWorldY / TILE_SIZE));
332 [Network, Assets and models] ? `https://${sub}.tile.openstreetmap.fr/osmfr/${zoom}/${wrappedTx}/${ty}.png`
333 [Network] : `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${ty}/${wrappedTx}`;
424 [Copy candidates] strokeDasharray="6 6"
555 [Copy candidates] accessibilityLabel={`Route option, ${durText}${route.distanceMeters ? `, ${formatCompactDistance(route.distanceMeters)}` : ''}`}
556 [Copy candidates] accessibilityHint="Selects this walking route"
624 [Copy candidates] accessibilityHint="Selects this nearby facility and shows details"
637 [Tuning] { left: Math.max(12, Math.min(size.width - 172, selectedFacilityPt.x - 80)), top: Math.max(12, selectedFacilityPt.y - 48) },
661 [Copy candidates] accessibilityLabel={`Search result ${pin.index}: ${pin.name}`}
662 [Copy candidates] accessibilityHint="Selects this destination and shows route options"
683 [Copy candidates] {useSecondaryTiles ? '© OSM France' : '© Esri World Street Map'}
704 [Tuning] borderRadius: 12,
711 [Tuning] shadowRadius: 4,
724 [Tuning] fontSize: 11,
736 [Tuning] borderRadius: 7,
742 [Tuning] fontSize: 10,
750 [Tuning] borderRadius: 8,
756 [Tuning] shadowRadius: 4,
767 [Tuning] fontSize: 10.5,
774 [Tuning] borderRadius: 13,
782 [Tuning] shadowRadius: 3,
792 [Tuning] fontSize: 10,
801 [Tuning] borderRadius: 9,
807 [Tuning] shadowRadius: 6,
812 [Tuning] fontSize: 11.5,
817 [Tuning] fontSize: 10,
824 [Tuning] borderRadius: 15,
833 [Tuning] shadowRadius: 4,
838 [Tuning] fontSize: 12.5,
847 [Tuning] borderRadius: 8,
853 [Tuning] fontSize: 10.5,
868 [Tuning] borderRadius: 5,
873 [Tuning] fontSize: 9.5,
888 [Tuning] borderRadius: 5,
892 [Tuning] fontSize: 9.5,
~~~~

### frontend/src/components/navigation/NavigationMap.tsx

~~~~text
75 [Copy candidates] <Text style={styles.unavailableText}>Map unavailable. Voice guidance continues.</Text>
87 [Tuning] size = 20,
111 [Tuning] { id: 'pedestrian', label: 'Walk', icon: (active) => <Footprints size={14} color={active ? '#FFFFFF' : '#0F172A'} /> },
112 [Tuning] { id: 'bicycle', label: 'Cycle', icon: (active) => <Bike size={14} color={active ? '#FFFFFF' : '#0F172A'} /> },
113 [Tuning] { id: 'auto', label: 'Drive', icon: (active) => <Car size={14} color={active ? '#FFFFFF' : '#0F172A'} /> },
232 [Tuning] const remainingMeters = navigation.remainingRouteDistanceMeters ?? navigation.route?.distanceMeters ?? 0;
233 [Tuning] const totalRouteMeters = navigation.route?.distanceMeters ?? 0;
234 [Tuning] const progressFraction = totalRouteMeters > 0
235 [Tuning] ? Math.max(0.03, Math.min(1, 1 - remainingMeters / totalRouteMeters))
261 [Geography, Tuning] : { lat: 28.6139, lon: 77.209 };
262 [Tuning] const results = await searchPlaces(trimmed, anchor, { radiusMeters: 50000 });
265 [Copy candidates] setNavigationError(`No starting point found matching "${trimmed}".`);
268 [Copy candidates] setNavigationError(err instanceof Error ? err.message : 'Could not search starting point.');
301 [Tuning] const isWeakGps = accuracyMeters !== null && accuracyMeters > 20;
306 [Copy candidates] <View style={styles.fullScreenRoot} pointerEvents="box-none" accessibilityLabel="Full screen map navigation">
331 [Tuning] accessibilityLabel={`${nextTurn.distanceToTurnMeters <= 5 ? 'Now' : `In ${formatNavDistance(nextTurn.distanceToTurnMeters)}`}, ${nextTurn.instruction}`}
334 [Tuning] <ManeuverIcon type={nextTurn.maneuverType} instruction={nextTurn.instruction} color="#FFFFFF" size={24} />
338 [Tuning] {nextTurn.distanceToTurnMeters <= 5 ? 'Now' : `In ${formatNavDistance(nextTurn.distanceToTurnMeters)}`}
351 [Copy candidates] accessibilityLabel={isVoiceMuted ? 'Unmute voice guidance' : 'Mute voice guidance'}
352 [Copy candidates] accessibilityHint="Toggles spoken turn instructions while keeping haptic vibrations"
356 [Tuning] {isVoiceMuted ? <VolumeX size={18} color="#FFFFFF" /> : <Volume2 size={18} color="#FFFFFF" />}
366 [Copy candidates] accessibilityLabel="Repeat turn instruction"
367 [Copy candidates] accessibilityHint="Speaks the current turn-by-turn instruction again"
370 [Tuning] <RotateCcw size={16} color="#FFFFFF" />
376 [Copy candidates] <Text style={styles.thenTurnLabel}>THEN</Text>
377 [Tuning] <ManeuverIcon type={followingStep.type} instruction={followingStep.instruction} color="#153E35" size={14} />
387 [Tuning] <Search size={18} color="#153E35" />
392 [Copy candidates] placeholder="Search destination or place"
396 [Copy candidates] accessibilityLabel="Search destination or place"
405 [Copy candidates] accessibilityLabel="Clear search input"
408 [Tuning] <X size={16} color="#475569" />
418 [Copy candidates] accessibilityLabel={isVoiceSearchListening ? 'Stop voice search' : 'Search destination by voice'}
421 [Tuning] <Mic size={17} color={isVoiceSearchListening ? '#FFFFFF' : '#153E35'} />
427 [Copy candidates] accessibilityLabel="Search destination"
433 [Tuning] <Navigation size={15} color="#FFFFFF" />
446 [Copy candidates] accessibilityLabel="Choose starting point"
456 [Copy candidates] : 'Current GPS Location'}
471 [Copy candidates] accessibilityLabel="Search nearby facilities"
474 [Tuning] <MapPin size={14} color={showFacilitiesSheet ? '#FFFFFF' : '#153E35'} />
487 [Copy candidates] accessibilityLabel={isVoiceMuted ? 'Unmute voice' : 'Mute voice'}
490 [Tuning] {isVoiceMuted ? <VolumeX size={15} color="#FFFFFF" /> : <Volume2 size={15} color="#153E35" />}
502 [Copy candidates] placeholder="Enter starting address or landmark..."
515 [Copy candidates] <Text style={styles.originSearchText}>Find</Text>
527 [Copy candidates] <Text style={styles.useGpsText}>Use GPS</Text>
541 [Tuning] <MapPin size={14} color="#16A34A" />
556 [Copy candidates] ? 'Listening for destination...'
558 [Tuning] ? `${liveUserPosition.lat.toFixed(4)}, ${liveUserPosition.lon.toFixed(4)}${accuracyMeters !== null ? ` (±${accuracyMeters}m)` : ''}`
559 [Copy candidates] : 'Locating GPS...'}
574 [Copy candidates] accessibilityLabel={`${m.label} travel mode`}
575 [Copy candidates] accessibilityHint={`Switches routing mode to ${m.label}`}
604 [Copy candidates] accessibilityLabel={`Find nearby ${cat.label}`}
605 [Copy candidates] accessibilityHint={`Calculates nearest ${cat.label} from your current GPS location`}
608 [Tuning] <MapPin size={12} color="#153E35" />
619 [Tuning] <AlertTriangle size={15} color="#B91C1C" />
626 [Copy candidates] accessibilityLabel="Dismiss error"
629 [Tuning] <X size={15} color="#B91C1C" />
652 [Copy candidates] accessibilityLabel="Zoom in map"
655 [Tuning] <Plus size={20} color="#0F172A" />
660 [Copy candidates] accessibilityLabel="Zoom out map"
663 [Tuning] <Minus size={20} color="#0F172A" />
668 [Copy candidates] accessibilityLabel="Center map on my live location"
671 [Tuning] <LocateFixed size={20} color={followUser ? '#FFFFFF' : '#2563EB'} />
677 [Copy candidates] accessibilityLabel="Show full route overview"
680 [Tuning] <Compass size={20} color="#0F172A" />
698 [Copy candidates] accessibilityLabel="Close nearby facilities"
701 [Tuning] <X size={18} color="#475569" />
720 [Copy candidates] accessibilityLabel={`Filter nearby ${cat.label}`}
734 [Tuning] <ActivityIndicator size="small" color="#153E35" />
735 [Copy candidates] <Text style={styles.loadingRoutesText}>Calculating nearest facilities...</Text>
788 [Tuning, Copy candidates] accessibilityLabel={`${idx === 0 ? 'Nearest match, ' : ''}${fac.name}, ${fac.categoryLabel}, ${formatNavDistance(fac.distanceMeters)}, about ${fac.estimatedWalkMinutes} minutes walk`}
789 [Copy candidates] accessibilityHint="Highlights this location on the map"
792 [Tuning] <MapPin size={15} color="#FFFFFF" />
799 [Copy candidates] <Text style={styles.nearestBadgeText}>NEAREST</Text>
816 [Copy candidates] accessibilityLabel={`Walk to ${fac.name}`}
817 [Copy candidates] accessibilityHint="Starts walking route calculation to this facility"
820 [Tuning] <Navigation size={13} color="#FFFFFF" />
821 [Copy candidates] <Text style={styles.routesBtnText}>Walk</Text>
837 [Copy candidates] <TouchableOpacity onPress={cancelNavigation} accessibilityLabel="Close destination list">
838 [Tuning] <X size={18} color="#475569" />
862 [Tuning] <Navigation size={13} color="#FFFFFF" />
863 [Copy candidates] <Text style={styles.routesBtnText}>Routes</Text>
875 [Tuning] <MapPin size={17} color="#DC2626" />
887 [Copy candidates] accessibilityLabel="Cancel route preview"
889 [Tuning] <X size={16} color="#475569" />
895 [Tuning] <ActivityIndicator size="small" color="#153E35" />
896 [Copy candidates] <Text style={styles.loadingRoutesText}>Finding safe pedestrian routes...</Text>
954 [Copy candidates] <Text style={styles.previewLandmarksLabel}>Via landmarks:</Text>
969 [Copy candidates] accessibilityLabel="Cancel destination"
971 [Copy candidates] <Text style={styles.cancelActionText}>Back</Text>
980 [Copy candidates] accessibilityLabel="Start navigation on selected route"
986 [Tuning] <Navigation size={15} color="#FFFFFF" />
989 [Copy candidates] ? 'Start Cycling'
991 [Copy candidates] ? 'Start Driving'
992 [Copy candidates] : 'Start Walking'}
1008 [Copy candidates] <Text style={styles.sheetTitle}>TURN-BY-TURN & LANDMARKS</Text>
1010 [Copy candidates] <Text style={styles.hideStepsText}>Hide</Text>
1039 [Tuning] size={15}
1047 [Tuning] {step.distanceMeters > 0 ? formatNavDistance(step.distanceMeters) : 'Destination'}
1048 [Tuning] {step.durationSeconds > 0 ? ` • ${formatNavDuration(step.durationSeconds)}` : ''}
1088 [Copy candidates] accessibilityLabel="Toggle turn-by-turn directions list"
1092 [Tuning] <List size={15} color={showSteps ? '#FFFFFF' : '#2563EB'} />
1104 [Copy candidates] accessibilityLabel="End navigation"
1107 [Copy candidates] <Text style={styles.endNavText}>End</Text>
1117 [Tuning] <CheckCircle2 size={24} color="#FFFFFF" />
1120 [Copy candidates] <Text style={styles.arrivedSub}>You have reached your destination.</Text>
1129 [Copy candidates] accessibilityLabel="Finish navigation"
1132 [Copy candidates] <Text style={styles.arrivedDoneText}>Done</Text>
1166 [Tuning] borderRadius: 28,
1176 [Tuning] shadowRadius: 10,
1182 [Tuning] fontSize: 15,
1192 [Tuning] borderRadius: 17,
1203 [Tuning] borderRadius: 18,
1222 [Tuning] borderRadius: 18,
1231 [Tuning] fontSize: 11.5,
1236 [Tuning] fontSize: 11.5,
1251 [Tuning] borderRadius: 18,
1259 [Tuning] fontSize: 12,
1268 [Tuning] borderRadius: 17,
1281 [Tuning] borderRadius: 14,
1298 [Tuning] borderRadius: 10,
1301 [Tuning] fontSize: 13,
1308 [Tuning] borderRadius: 10,
1314 [Tuning] fontSize: 12,
1321 [Tuning] borderRadius: 10,
1327 [Tuning] fontSize: 12,
1341 [Tuning] fontSize: 12.5,
1358 [Tuning] borderRadius: 18,
1365 [Tuning] borderRadius: 5,
1376 [Tuning] fontSize: 11,
1385 [Tuning] borderRadius: 18,
1395 [Tuning] borderRadius: 14,
1402 [Tuning] fontSize: 11,
1415 [Tuning] borderRadius: 18,
1422 [Tuning] shadowRadius: 12,
1428 [Tuning] borderRadius: 20,
1438 [Tuning] fontSize: 12.5,
1444 [Tuning] fontSize: 14.5,
1451 [Tuning] borderRadius: 18,
1465 [Tuning] borderRadius: 12,
1473 [Tuning] shadowRadius: 6,
1480 [Tuning] fontSize: 9.5,
1484 [Tuning] borderRadius: 5,
1491 [Tuning] fontSize: 12,
1505 [Tuning] borderRadius: 16,
1511 [Tuning] shadowRadius: 3,
1516 [Tuning] fontSize: 11,
1524 [Tuning] borderRadius: 14,
1533 [Tuning] fontSize: 12,
1541 [Tuning] borderRadius: 12,
1545 [Tuning] fontSize: 11.5,
1557 [Tuning] borderRadius: 22,
1566 [Tuning] shadowRadius: 6,
1586 [Tuning] borderRadius: 20,
1594 [Tuning] shadowRadius: 14,
1606 [Tuning] fontSize: 11,
1618 [Tuning] borderRadius: 14,
1628 [Tuning] fontSize: 11.5,
1645 [Tuning] borderRadius: 12,
1655 [Tuning] fontSize: 10.5,
1668 [Tuning] borderRadius: 6,
1674 [Tuning] fontSize: 9,
1679 [Tuning] fontSize: 10.5,
1689 [Tuning] borderRadius: 12,
1702 [Tuning] borderRadius: 14,
1714 [Tuning] borderRadius: 10,
1718 [Tuning] fontSize: 12.5,
1726 [Tuning] borderRadius: 12,
1735 [Tuning] borderRadius: 13,
1742 [Tuning] fontSize: 12,
1750 [Tuning] fontSize: 14,
1755 [Tuning] fontSize: 11.5,
1765 [Tuning] borderRadius: 10,
1769 [Tuning] fontSize: 11.5,
1781 [Tuning] borderRadius: 14,
1794 [Tuning] fontSize: 13,
1804 [Tuning] borderRadius: 14,
1821 [Tuning] borderRadius: 6,
1834 [Tuning] fontSize: 9.5,
1840 [Tuning] fontSize: 16,
1848 [Tuning] fontSize: 12,
1853 [Tuning] fontSize: 10.5,
1861 [Tuning] fontSize: 11,
1867 [Tuning] borderRadius: 2,
1873 [Tuning] borderRadius: 2,
1882 [Tuning] borderRadius: 12,
1888 [Tuning] fontSize: 13,
1898 [Tuning] borderRadius: 12,
1903 [Tuning] fontSize: 13.5,
1915 [Tuning] fontSize: 12,
1928 [Tuning] borderRadius: 10,
1934 [Tuning] fontSize: 11,
1942 [Tuning] borderRadius: 11,
1957 [Tuning] borderRadius: 14,
1970 [Tuning] fontSize: 12.5,
1978 [Tuning] fontSize: 11,
1999 [Tuning] fontSize: 16,
2004 [Tuning] fontSize: 13,
2009 [Tuning] fontSize: 14,
2014 [Tuning] fontSize: 12,
2019 [Tuning] fontSize: 11.5,
2037 [Tuning] borderRadius: 10,
2044 [Tuning] fontSize: 11.5,
2054 [Tuning] borderRadius: 10,
2058 [Tuning] fontSize: 12,
2068 [Tuning] borderRadius: 18,
2074 [Tuning] shadowRadius: 12,
2079 [Tuning] fontSize: 14,
2084 [Tuning] fontSize: 11.5,
2091 [Tuning] borderRadius: 10,
2095 [Tuning] fontSize: 12.5,
2107 [Tuning] fontSize: 13,
~~~~

### frontend/src/components/navigation/NavigationMapView.tsx

~~~~text
20 [Network] const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
29 [Network] 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
31 [Tuning] tileSize: 256,
32 [Copy candidates] attribution: '© Esri, OpenStreetMap contributors',
65 [Tuning] let minLon = coords[0][0];
66 [Tuning] let maxLon = coords[0][0];
67 [Tuning] let minLat = coords[0][1];
68 [Tuning] let maxLat = coords[0][1];
75 [Tuning] const lonPad = Math.max(0.0012, (maxLon - minLon) * 0.14);
76 [Tuning] const latPad = Math.max(0.0012, (maxLat - minLat) * 0.14);
127 [Copy candidates] label: alt.selected ? 'SELECTED ROUTE' : 'ALT ROUTE',
194 [Tuning] pitch: 0,
196 [Tuning] duration: 380,
212 [Tuning] pitch: isNavigating ? 35 : 0,
214 [Tuning] duration: 320,
257 [Tuning] cameraRef.current?.easeTo({ center: latestCenter.current, zoom: next, duration: 220 });
365 [Tuning] 'circle-radius': 9,
376 [Tuning] 'circle-radius': 24,
387 [Tuning] 'circle-radius': 10,
398 [Tuning] 'circle-radius': 10,
410 [Tuning] 'text-size': 11,
425 [Copy candidates] <Text style={styles.attributionText}>© Esri, OpenStreetMap contributors</Text>
429 [Copy candidates] <Text style={styles.failureText}>Map tiles unavailable. Voice guidance continues.</Text>
451 [Tuning] borderRadius: 4,
456 [Tuning] fontSize: 8,
467 [Tuning] fontSize: 13,
~~~~

### frontend/src/components/navigation/NavigationMapView.web.tsx

~~~~text
17 [Network] const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
26 [Network] 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
28 [Tuning] tileSize: 256,
29 [Copy candidates] attribution: '© Esri, OpenStreetMap contributors',
62 [Tuning] .maplibregl-ctrl-attrib { background: rgba(255,255,255,0.85); padding: 0 5px; border-radius: 4px; font-size: 9px; color: #334155; }
82 [Tuning] border-radius: 50%;
103 [Tuning] border-radius: 50%;
153 [Copy candidates] label: alt.selected ? 'SELECTED ROUTE' : 'ALT ROUTE',
309 [Tuning] 'circle-radius': 8,
323 [Tuning] 'circle-radius': 11,
337 [Tuning] 'circle-radius': 7,
351 [Tuning] 'circle-radius': 9,
365 [Tuning] 'circle-radius': 9.5,
379 [Tuning] 'circle-radius': 10,
398 [Tuning] 'text-size': 11.5,
478 [Tuning] duration: 380,
481 [Tuning] map.easeTo({ pitch: 0, bearing: 0, duration: 200 });
560 [Tuning] map.easeTo({ center: currentModel.currentPosition, zoom: 16, duration: 280 });
683 [Tuning] pitch: isNavigating ? 35 : 0,
685 [Tuning] duration: 300,
709 [Tuning] pitch: isNavigating ? 35 : 0,
711 [Tuning] duration: 320,
726 [Tuning] map.zoomIn({ duration: 220 });
728 [Tuning] map.zoomOut({ duration: 220 });
733 [Copy candidates] <View style={styles.container} accessibilityLabel="Interactive OpenStreetMap navigation map">
749 [Copy candidates] <Text style={styles.failureText}>Map tiles unavailable. Voice guidance continues.</Text>
774 [Tuning] fontSize: 13,
~~~~

### frontend/src/components/navigation/RotatingAIModeWheel.tsx

~~~~text
17 [Tuning] export const FOOTER_NAV_BASE_HEIGHT = 68;
32 [Copy candidates] accessibilityHint: 'Opens the main Navidoor Home screen',
34 [Tuning] <Home size={size} color={active ? '#FFFFFF' : '#495E55'} strokeWidth={active ? 2.4 : 2} />
40 [Copy candidates] accessibilityHint: 'Opens Vision assistance including indoor guide, OCR reading, and medicine scanner',
42 [Tuning] <Eye size={size} color={active ? '#FFFFFF' : '#495E55'} strokeWidth={active ? 2.4 : 2} />
48 [Copy candidates] accessibilityHint: 'Opens outdoor navigation map and transport assistance',
50 [Tuning] <Compass size={size} color={active ? '#FFFFFF' : '#495E55'} strokeWidth={active ? 2.4 : 2} />
56 [Copy candidates] accessibilityHint: 'Opens app, voice, accessibility, and language settings',
58 [Tuning] <Settings size={size} color={active ? '#FFFFFF' : '#495E55'} strokeWidth={active ? 2.4 : 2} />
79 [Tuning] const isWideViewport = width > 540;
82 [Tuning] const iconSize = isCompactMobile ? 19 : 21;
179 [Tuning] shadowRadius: 10,
185 [Tuning] borderTopLeftRadius: 20,
186 [Tuning] borderTopRightRadius: 20,
206 [Tuning] borderRadius: 2,
220 [Tuning] borderRadius: 15,
227 [Tuning] borderRadius: 14,
234 [Tuning] fontSize: 11.5,
239 [Tuning] fontSize: 10.5,
~~~~

### frontend/src/components/onboarding/RoleSelectionScreen.tsx

~~~~text
21 [Copy candidates] speak('Selected Navidoor User mode. Loading setup onboarding.');
41 [Tuning] <Sparkles size={22} color="#FFFFFF" />
43 [Copy candidates] <Text style={styles.brandTitleLeft}>NAVIDOOR</Text>
45 [Copy candidates] <Text style={styles.brandSubLeft}>AI MOBILITY & SAFETY</Text>
50 [Copy candidates] <Text style={styles.welcomeTitleCenter}>Welcome</Text>
51 [Copy candidates] <Text style={styles.welcomeSubtitleCenter}>Select your role to proceed:</Text>
62 [Copy candidates] accessibilityLabel="Access as NAVIDOOR User. Voice guidance and camera assist."
66 [Tuning] <Eye size={22} color="#FFFFFF" />
70 [Copy candidates] <Text style={styles.roleTitle}>NAVIDOOR USER</Text>
71 [Copy candidates] <Text style={styles.cardDescription}>Voice navigation & camera vision</Text>
74 [Tuning] <ChevronRight size={20} color="#153E35" />
82 [Copy candidates] accessibilityLabel="Access as Family Companion. Live tracking and emergency alerts."
86 [Tuning] <Heart size={22} color="#FFFFFF" />
90 [Copy candidates] <Text style={styles.roleTitle}>FAMILY MEMBER</Text>
91 [Copy candidates] <Text style={styles.cardDescription}>Live tracking & emergency alerts</Text>
94 [Tuning] <ChevronRight size={20} color="#2E6F5E" />
101 [Tuning] <ShieldCheck size={16} color="#2E6F5E" />
102 [Copy candidates] <Text style={styles.footerText}>Secure Encrypted Link</Text>
150 [Tuning] borderRadius: 20,
157 [Tuning] shadowRadius: 4,
162 [Tuning] fontSize: 24,
168 [Tuning] fontSize: 10,
182 [Tuning] fontSize: 26,
189 [Tuning] fontSize: 13.5,
201 [Tuning] borderRadius: 20,
209 [Tuning] shadowRadius: 8,
221 [Tuning] borderRadius: 12,
231 [Tuning] fontSize: 15,
238 [Tuning] fontSize: 12,
250 [Tuning] fontSize: 11.5,
~~~~

### frontend/src/components/onboarding/VoiceOnboardingModal.tsx

~~~~text
77 [Copy candidates] speak('Starting live AI vision assist.');
95 [Copy candidates] if (answer.includes('back') || answer.includes('previous') || answer.includes('go back') || answer.includes('पीछे') || answer.includes('मागे')) {
107 [Copy candidates] speak(`Language selected: ${matchedLang.name}. Moving to Step 2.`);
109 [Copy candidates] speak(`Language set to English. Moving to Step 2.`);
117 [Copy candidates] speak(`Name set to ${finalName}. Moving to Step 3.`);
122 [Copy candidates] speak(`Phone number saved. Moving to Step 4.`);
125 [Copy candidates] speak(`Emergency contact confirmed. Moving to Step 5.`);
128 [Copy candidates] speak(`Medicine schedule confirmed. Setup complete.`);
133 [Copy candidates] speak('Starting live AI vision assist.');
136 [Copy candidates] speak('No speech detected. Please tap the microphone and speak your setup answer.');
146 [Copy candidates] if (answer.includes('back') || answer.includes('previous') || answer.includes('go back') || answer.includes('पीछे') || answer.includes('मागे')) {
158 [Copy candidates] speak(`Language selected: ${matchedLang.name}. Moving to Step 2.`);
160 [Copy candidates] speak(`Language set to English. Moving to Step 2.`);
168 [Copy candidates] speak(`Name set to ${finalName}. Moving to Step 3.`);
173 [Copy candidates] speak(`Phone number saved. Moving to Step 4.`);
176 [Copy candidates] speak(`Emergency contact confirmed. Moving to Step 5.`);
179 [Copy candidates] speak(`Medicine schedule confirmed. Setup complete.`);
184 [Copy candidates] speak('Starting live AI vision assist.');
192 [Locales] const isMr = activeLanguageCode === 'mr';
193 [Locales] const isHi = activeLanguageCode === 'hi';
194 [Locales] const isGu = activeLanguageCode === 'gu';
198 [Copy candidates] if (isMr) speak('नवीडोअर एआय व्हिजन असिस्टंटमध्ये आपले स्वागत आहे. चला तुमचे प्रोफाईल सेट करूया. टप्पा १: तुमची भाषा निवडा.');
199 [Copy candidates] else if (isHi) speak('नेविडोर एआई विज़न असिस्टेंट में आपका स्वागत है। आइए आपका प्रोफाइल सेट करें। चरण 1: अपनी पसंदीदा भाषा चुनें।');
200 [Copy candidates] else if (isGu) speak('નવીડોર એઆઈ આસિસ્ટન્ટમાં આપનું સ્વાગત છે. ચાલો તમારી પ્રોફાઇલ સેટ કરીએ. પગલું 1: તમારી ભાષા પસંદ કરો.');
201 [Copy candidates] else speak(`Welcome to NAVIDOOR AI Vision Assist. Let's set up your profile. Step 1: Select your preferred voice language.`);
204 [Copy candidates] if (isMr) speak(`टप्पा २: तुमचे नाव काय आहे? तुमचे नाव बोला किंवा टाइप करा.`);
205 [Copy candidates] else if (isHi) speak(`चरण 2: आपका नाम क्या है? अपना नाम बोलें या नीचे टाइप करें।`);
206 [Copy candidates] else if (isGu) speak(`પગલું 2: તમારું નામ શું છે? તમારું નામ બોલો અથવા નીચે ટાઇપ કરો.`);
207 [Copy candidates] else speak(`Step 2: What is your name? Current name set to ${inputName}.`);
210 [Copy candidates] if (isMr) speak(`नमस्कार ${inputName}. टप्पा ३: आणीबाणीच्या संदेशांसाठी तुमचा फोन नंबर प्रविष्ट करा.`);
211 [Copy candidates] else if (isHi) speak(`नमस्ते ${inputName}। चरण 3: आपातकालीन अलर्ट के लिए अपना फोन नंबर दर्ज करें।`);
212 [Copy candidates] else if (isGu) speak(`નમસ્તે ${inputName}. પગલું 3: ઈમરજન્સી એલર્ટ માટે તમારો ફોન નંબર દાખલ કરો.`);
213 [Copy candidates] else speak(`Hello ${inputName}. Step 3: Enter your personal phone number for emergency notifications.`);
216 [Copy candidates] if (isMr) speak(`टप्पा ४: तुमचा प्राथमिक आणीबाणी संपर्क निश्चित करा.`);
217 [Copy candidates] else if (isHi) speak(`चरण 4: अपने प्राथमिक आपातकालीन संपर्क की पुष्टि करें।`);
218 [Copy candidates] else if (isGu) speak(`પગલું 4: તમારા પ્રાથમિક ઈમરજન્સી સંપર્કની પુષ્ટિ કરો.`);
219 [Copy candidates] else speak(`Step 4: Confirm your primary emergency contact.`);
222 [Copy candidates] if (isMr) speak(`टप्पा ५: औषध ट्रॅकर सेटअप. औषधांचे वेळापत्रक जतन करा.`);
223 [Copy candidates] else if (isHi) speak(`चरण 5: दवा ट्रैकर सेटअप। दवा की समयसारिणी की पुष्टि करें।`);
224 [Copy candidates] else if (isGu) speak(`પગલું 5: દવા ટ્રેકર સેટઅપ. દવાની સમયપત્રકની પુષ્ટિ કરો.`);
225 [Copy candidates] else speak(`Step 5: Medicine tracker setup. Confirm prescription schedule.`);
228 [Copy candidates] if (isMr) speak(`सेटअप पूर्ण झाला आहे! नवीडोअर एआय व्हिजन असिस्टंट आता चालू झाला आहे.`);
229 [Copy candidates] else if (isHi) speak(`सेटअप पूरा हो गया है! नेविडोर एआई विज़न असिस्टेंट अब सक्रिय है।`);
230 [Copy candidates] else if (isGu) speak(`સેટઅપ પૂર્ણ થયું! નવીડોર એઆઈ વિઝન આસિસ્ટન્ટ હવે સક્રિય છે.`);
231 [Copy candidates] else speak(`Setup complete! NAVIDOOR AI Vision Assist is now active.`);
252 [Tuning] <Sparkles size={24} color="#0284C7" />
253 [Copy candidates] <Text style={styles.brandTitle}>NAVIDOOR AI SETUP</Text>
263 [Copy candidates] accessibilityLabel="Tap to speak setup answer"
269 [Tuning] size={68}
276 [Copy candidates] <Text style={styles.stepTag}>STEP 1 OF 6 • VOICE LANGUAGE (OFFLINE ENGINE)</Text>
277 [Copy candidates] <Text style={styles.stepTitle}>Select Preferred Language</Text>
290 [Copy candidates] speak(`Language selected: ${lang.name}`);
292 [Copy candidates] accessibilityLabel={`Select language ${lang.name}`}
294 [Tuning] <Text style={{ fontSize: 16 }}>{lang.flag}</Text>
306 [Copy candidates] <Text style={styles.stepTag}>STEP 2 OF 6 • USER PROFILE</Text>
307 [Copy candidates] <Text style={styles.stepTitle}>What is your name?</Text>
308 [Copy candidates] <Text style={styles.stepDesc}>Speak your full name into the microphone or type below.</Text>
311 [Tuning] <User size={20} color="#0284C7" />
316 [Copy candidates] placeholder="Enter your name..."
326 [Copy candidates] <Text style={styles.stepTag}>STEP 3 OF 6 • CONTACT INFO</Text>
327 [Copy candidates] <Text style={styles.stepTitle}>Your Phone Number</Text>
328 [Copy candidates] <Text style={styles.stepDesc}>Used for emergency SMS alerts and family caregiver connection.</Text>
331 [Tuning] <Phone size={20} color="#0284C7" />
337 [Copy candidates] placeholder="Enter phone number..."
347 [Copy candidates] <Text style={styles.stepTag}>STEP 4 OF 6 • EMERGENCY CONTACT</Text>
348 [Copy candidates] <Text style={styles.stepTitle}>Primary Contact Confirmed</Text>
352 [Tuning] <ShieldAlert size={20} color="#E11D48" />
357 [Tuning] <Check size={20} color="#0284C7" />
366 [Copy candidates] <Text style={styles.stepTag}>STEP 5 OF 6 • MEDICINE TRACKER & DOSAGE</Text>
367 [Copy candidates] <Text style={styles.stepTitle}>Prescription Schedule</Text>
371 [Tuning] <Pill size={20} color="#0284C7" />
376 [Tuning] <Check size={20} color="#0284C7" />
385 [Copy candidates] <Text style={styles.stepTag}>STEP 6 OF 6 • SETUP COMPLETE</Text>
386 [Copy candidates] <Text style={styles.stepTitle}>Ready for AI Vision Assist</Text>
402 [Copy candidates] accessibilityLabel="Go back to previous setup step"
403 [Copy candidates] accessibilityHint="Tap to return to the previous setup step"
405 [Tuning] <ArrowLeft size={18} color="#0284C7" />
406 [Copy candidates] <Text style={styles.prevBtnText}>BACK</Text>
416 [Copy candidates] accessibilityLabel="Advance setup step"
419 [Copy candidates] {step === 6 ? 'START AI ASSIST' : 'CONTINUE'}
421 [Tuning] <ArrowRight size={20} color="#FFFFFF" />
468 [Tuning] fontSize: 16,
479 [Tuning] borderRadius: 24,
487 [Tuning] shadowRadius: 12,
492 [Tuning] fontSize: 11,
499 [Tuning] fontSize: 22,
505 [Tuning] fontSize: 14,
510 [Tuning] fontSize: 14,
526 [Tuning] borderRadius: 14,
537 [Tuning] fontSize: 13,
546 [Tuning] borderRadius: 16,
557 [Tuning] fontSize: 16,
565 [Tuning] borderRadius: 16,
577 [Tuning] fontSize: 15,
581 [Tuning] fontSize: 13,
589 [Tuning] borderRadius: 16,
613 [Tuning] borderRadius: 20,
619 [Tuning] fontSize: 14,
630 [Tuning] borderRadius: 20,
637 [Tuning] fontSize: 15,
~~~~

### frontend/src/components/overlays/SectionToastNotification.tsx

~~~~text
25 [Copy candidates] title: 'NAVIDOOR HOME',
26 [Tuning] icon: <Home size={44} color="#FFFFFF" />,
29 [Copy candidates] title: 'AI VISION ASSIST',
30 [Tuning] icon: <Home size={44} color="#FFFFFF" />,
33 [Copy candidates] title: 'SPATIAL NAVIGATION',
34 [Tuning] icon: <Compass size={44} color="#FFFFFF" />,
37 [Copy candidates] title: 'READ & OCR SCANNER',
38 [Tuning] icon: <BookOpen size={44} color="#FFFFFF" />,
41 [Copy candidates] title: 'MEDICINE DOSAGE SCAN',
42 [Tuning] icon: <Pill size={44} color="#FFFFFF" />,
45 [Copy candidates] title: 'PUBLIC TRANSIT ASSIST',
46 [Tuning] icon: <Bus size={44} color="#FFFFFF" />,
49 [Copy candidates] title: 'EMERGENCY SOS',
50 [Tuning] icon: <ShieldAlert size={44} color="#FFFFFF" />,
53 [Copy candidates] title: 'FAMILY REMOTE ASSIST',
54 [Tuning] icon: <Users size={44} color="#FFFFFF" />,
57 [Copy candidates] title: 'SCAN HISTORY & LOGS',
58 [Tuning] icon: <Clock size={44} color="#FFFFFF" />,
61 [Copy candidates] title: 'VOICE LANGUAGE SELECT',
62 [Tuning] icon: <Globe size={44} color="#FFFFFF" />,
65 [Copy candidates] title: 'SYSTEM SETTINGS',
66 [Tuning] icon: <Settings size={44} color="#FFFFFF" />,
69 [Copy candidates] title: 'LIVE LOCATION & GPS',
70 [Tuning] icon: <Compass size={44} color="#FFFFFF" />,
74 [Tuning] icon: <Pill size={44} color="#FFFFFF" />,
105 [Tuning] duration: 300,
111 [Tuning] duration: 300,
122 [Tuning] duration: 400,
128 [Tuning] duration: 400,
193 [Tuning] borderRadius: 48,
202 [Tuning] shadowRadius: 18,
211 [Tuning] borderRadius: 18,
216 [Tuning] shadowRadius: 8,
221 [Tuning] fontSize: 15,
~~~~

### frontend/src/components/overlays/SectionViewPanel.tsx

~~~~text
20 [Copy candidates] emergency: 'EMERGENCY CONTACTS',
21 [Copy candidates] medical: 'MEDICAL ID & MEDICINES',
22 [Copy candidates] medicine: 'MEDICINE ASSISTANT',
23 [Copy candidates] languages: 'VOICE LANGUAGE',
24 [Copy candidates] history: 'SCAN HISTORY',
25 [Copy candidates] location: 'NEARBY & LIVE GPS',
26 [Copy candidates] family: 'FAMILY COMPANION',
107 [Tuning] borderRadius: 16,
113 [Tuning] fontSize: 12,
~~~~

### frontend/src/components/overlays/panels/EmergencyPanel.tsx

~~~~text
15 [Copy candidates] speak(`Do you want to call ${name}? Say yes or no.`);
19 [Copy candidates] useNavidoorStore.setState({ lastAnnouncement: `🎤 Listening... Say Yes to call ${name}` });
30 [Copy candidates] speak('Call cancelled.');
47 [Copy candidates] speak('Call cancelled.');
51 [Copy candidates] speak('Who do you want to call? Please say their name.');
53 [Copy candidates] useNavidoorStore.setState({ lastAnnouncement: '🎤 Listening... Say a contact name' });
63 [Copy candidates] speak('I did not catch a name. Cancelled.');
71 [Tuning] <ShieldAlert size={18} color="#E11D48" />
72 [Copy candidates] <Text style={styles.title}>EMERGENCY CONTACT CALLING</Text>
77 [Copy candidates] accessibilityLabel="Voice call someone"
79 [Tuning] <Mic size={20} color="#FFFFFF" />
80 [Copy candidates] <Text style={styles.voiceCommandText}>VOICE CALL SOMEONE</Text>
95 [Tuning] <Phone size={20} color="#FFFFFF" />
110 [Copy candidates] <Text style={styles.modalBtnNoText}>NO</Text>
116 [Copy candidates] <Text style={styles.modalBtnYesText}>YES</Text>
133 [Copy candidates] <Text style={styles.activeCallStatus}>Calling...</Text>
139 [Copy candidates] speak('Call ended.');
142 [Copy candidates] accessibilityLabel="End Call"
144 [Tuning] <Phone size={28} color="#FFFFFF" style={{ transform: [{ rotate: '135deg' }] }} />
156 [Tuning] borderRadius: 24,
170 [Tuning] fontSize: 12,
180 [Tuning] borderRadius: 16,
185 [Tuning] shadowRadius: 8,
193 [Tuning] fontSize: 16,
198 [Tuning] fontSize: 14,
204 [Tuning] borderRadius: 20,
212 [Tuning] borderRadius: 16,
219 [Tuning] fontSize: 14,
231 [Tuning] borderRadius: 24,
238 [Tuning] shadowRadius: 16,
243 [Tuning] fontSize: 18,
251 [Tuning] fontSize: 14,
266 [Tuning] borderRadius: 12,
273 [Tuning] fontSize: 14,
278 [Tuning] borderRadius: 12,
285 [Tuning] fontSize: 14,
301 [Tuning] borderRadius: 60,
311 [Tuning] fontSize: 42,
316 [Tuning] fontSize: 28,
323 [Tuning] fontSize: 18,
331 [Tuning] borderRadius: 36,
337 [Tuning] shadowRadius: 16,
~~~~

### frontend/src/components/overlays/panels/FamilyPanel.tsx

~~~~text
27 [Copy candidates] speak('Opening pairing QR code. It will be valid for 5 minutes.');
35 [Copy candidates] speak('Opening Family Companion controls.');
44 [Copy candidates] 'Disconnect Companion',
45 [Copy candidates] 'Are you sure you want to disconnect your family companion?',
62 [Tuning] <Users size={22} color="#0284C7" />
63 [Copy candidates] <Text style={styles.title}>FAMILY COMPANION PORTAL</Text>
75 [Copy candidates] ? `Connected: ${familyConnectedUserData?.userName || 'Sunita Sharma'} (${familyConnectedUserData?.relationship || 'Daughter'})`
76 [Copy candidates] : 'No Active Family Companion Paired'}
82 [Tuning] {/* 1. Generate QR Code Button */}
86 [Copy candidates] accessibilityLabel="Show Pairing QR Code for family companion to scan"
89 [Tuning] <QrCode size={22} color="#FFFFFF" />
90 [Copy candidates] <Text style={styles.qrBtnText}>SHOW PAIRING QR CODE</Text>
97 [Copy candidates] accessibilityLabel="Open Family Companion controls and remote voice notes"
100 [Tuning] <Heart size={20} color="#FFFFFF" />
101 [Copy candidates] <Text style={styles.familyBtnText}>OPEN COMPANION CONTROLS</Text>
111 [Copy candidates] accessibilityLabel="Open Family Member Caregiver Portal"
114 [Tuning] <Users size={20} color="#153E35" />
115 [Copy candidates] <Text style={styles.caregiverPortalBtnText}>SWITCH TO FAMILY CAREGIVER PORTAL</Text>
123 [Copy candidates] accessibilityLabel="Disconnect active family companion"
126 [Tuning] <LogOut size={18} color="#FFFFFF" />
127 [Copy candidates] <Text style={styles.disconnectBtnText}>DISCONNECT COMPANION</Text>
138 [Tuning] borderRadius: 24,
145 [Tuning] shadowRadius: 16,
157 [Tuning] fontSize: 15,
163 [Tuning] fontSize: 13,
173 [Tuning] borderRadius: 14,
190 [Tuning] borderRadius: 5,
194 [Tuning] fontSize: 12,
212 [Tuning] fontSize: 14,
228 [Tuning] fontSize: 13,
246 [Tuning] fontSize: 13,
262 [Tuning] fontSize: 13,
~~~~

### frontend/src/components/overlays/panels/HistoryPanel.tsx

~~~~text
7 [Copy candidates] medicine_label: 'Medicine Mode',
8 [Copy candidates] bus_board: 'Transit Mode',
9 [Copy candidates] hospital_department: 'Hospital Sign',
10 [Copy candidates] door_label: 'Door Label',
15 [Copy candidates] product_label: 'Product Label',
19 [Copy candidates] if (!isoDate) return 'Saved Scan';
24 [Copy candidates] return 'Saved Scan';
38 [Copy candidates] accessibilityLabel="Sync reading history from server"
40 [Tuning] <RefreshCw size={15} color="#0284C7" />
47 [Copy candidates] const catLabel = CATEGORY_LABELS[item.category] || item.category || 'Read Mode';
48 [Copy candidates] const title = item.spokenSummary || item.rawText || 'Scanned Text';
54 [Copy candidates] accessibilityLabel={`Replay scan: ${title}`}
56 [Tuning] <Bookmark size={18} color="#0284C7" />
70 [Tuning] <Bookmark size={24} color="#64748B" />
71 [Copy candidates] <Text style={styles.emptyTitle}>No saved scans yet</Text>
84 [Tuning] borderRadius: 24,
91 [Tuning] shadowRadius: 16,
103 [Tuning] fontSize: 12,
114 [Tuning] borderRadius: 12,
120 [Tuning] fontSize: 11,
128 [Tuning] borderRadius: 16,
140 [Tuning] fontSize: 14,
144 [Tuning] fontSize: 12,
154 [Tuning] fontSize: 14,
159 [Tuning] fontSize: 12,
~~~~

### frontend/src/components/overlays/panels/LanguagesPanel.tsx

~~~~text
29 [Copy candidates] accessibilityLabel={`Set language to ${lang.name}`}
31 [Tuning] <Text style={{ fontSize: 20 }}>{lang.flag}</Text>
35 [Tuning] {isActive && <Check size={18} color="#FFFFFF" />}
47 [Tuning] borderRadius: 24,
54 [Tuning] shadowRadius: 16,
66 [Tuning] borderRadius: 16,
78 [Tuning] fontSize: 15,
~~~~

### frontend/src/components/overlays/panels/LocationPanel.tsx

~~~~text
11 [Copy candidates] { id: 'c1', name: 'John Doe', phone: '+1 555-0101' },
12 [Copy candidates] { id: 'c2', name: 'Alice Smith', phone: '+1 555-0102' },
13 [Copy candidates] { id: 'c3', name: 'Michael Johnson', phone: '+1 555-0103' },
14 [Copy candidates] { id: 'c4', name: 'Emma Brown', phone: '+1 555-0104' },
36 [Copy candidates] const [liveAddress, setLiveAddress] = React.useState<string>('Detecting exact location...');
47 [Copy candidates] if (isMounted) setLiveAddress('Location access denied. Please enable in Settings.');
65 [Copy candidates] const name = g.name || (g.streetNumber ? `${g.streetNumber} ${g.street}` : g.street) || 'Unknown Place';
72 [Network] `https://photon.komoot.io/reverse?lat=${encodeURIComponent(String(initialLoc.coords.latitude))}&lon=${encodeURIComponent(String(initialLoc.coords.longitude))}`,
87 [Copy candidates] if (isMounted) setLiveAddress('Current GPS coordinates active');
93 [Tuning] { accuracy: Location.Accuracy.High, distanceInterval: 5, timeInterval: 4000 },
99 [Copy candidates] if (isMounted) setLiveAddress('Error acquiring location signal.');
112 [Copy candidates] const contactName = emergencyContacts[0]?.name || 'your emergency contacts';
113 [Copy candidates] const msg = `Live location shared directly with ${contactName}. Broadcasting your route.`;
118 [Tuning] setTimeout(() => setSuccessModalText(''), 4000);
123 [Copy candidates] speak(`Accessing contacts. Live location shared with ${manualContactName}.`);
130 [Copy candidates] setSuccessModalText(`Live location shared with ${manualContactName}. Link sent.`);
132 [Tuning] setTimeout(() => setSuccessModalText(''), 4000);
137 [Copy candidates] speak('Who would you like to share your location with? Please speak their name now.');
139 [Copy candidates] useNavidoorStore.setState({ lastAnnouncement: '🎤 Listening... Who to share with?' });
146 [Copy candidates] const msg = `Okay, sharing live location with ${name}. Link sent.`;
154 [Tuning] setTimeout(() => setSuccessModalText(''), 4000);
158 [Copy candidates] speak('I did not catch a name. Share cancelled.');
163 [Copy candidates] speak('Microphone unavailable. Please check microphone permission or pick a contact from the list.');
169 [Copy candidates] speak('You are already sharing your location. Do you want to share it to both types of contacts? Say yes or no.');
171 [Copy candidates] useNavidoorStore.setState({ lastAnnouncement: '🎤 Listening... Say Yes or No' });
182 [Copy candidates] speak('Okay, cancelled additional location sharing.');
209 [Copy candidates] speak('Okay, cancelled additional location sharing.');
214 [Copy candidates] const msg = 'Emergency location sharing stopped.';
219 [Tuning] setTimeout(() => setCancelModalText(''), 4000);
231 [Copy candidates] const msg = 'Other contact location sharing stopped.';
256 [Tuning] <MapPin size={18} color="#0284C7" />
257 [Copy candidates] <Text style={styles.subSectionTitle}>LIVE LOCATION SHARING</Text>
263 [Copy candidates] accessibilityLabel="Share location with Emergency Contacts"
265 [Tuning] <ShieldAlert size={20} color="#FFFFFF" />
267 [Copy candidates] <Text style={styles.locationBtnTitle}>{sharedEmergency ? 'SHARED TO EMERGENCY' : 'EMERGENCY CONTACTS'}</Text>
268 [Copy candidates] <Text style={styles.locationBtnSub}>{sharedEmergency ? 'Live tracking active' : 'Share immediately with primary contacts'}</Text>
274 [Tuning] style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}
276 [Copy candidates] accessibilityLabel="Share location with a normal contact"
278 [Tuning] <UserPlus size={20} color={sharedOther ? "#FFFFFF" : "#0F172A"} />
281 [Copy candidates] {sharedOther && sharedOtherName ? `SHARED: ${sharedOtherName.toUpperCase()}` : 'OTHER CONTACT'}
284 [Copy candidates] {sharedOther ? 'Live tracking active' : 'Choose a specific person via voice'}
292 [Copy candidates] accessibilityLabel="Toggle contact list"
294 [Tuning] {showContactList ? <ChevronUp size={24} color={sharedOther ? "#FFFFFF" : "#0F172A"} /> : <ChevronDown size={24} color={sharedOther ? "#FFFFFF" : "#0F172A"} />}
336 [Tuning] <Phone size={18} color={(isSelected || isCancelled) ? "#FFFFFF" : "#0284C7"} />
345 [Tuning] <MapPin size={14} color="#0284C7" />
346 [Copy candidates] <Text style={styles.currentLocationTitle}>YOUR CURRENT LOCATION</Text>
358 [Tuning] ? `Lat: ${Math.abs(liveCoords.latitude).toFixed(5)}° ${liveCoords.latitude >= 0 ? 'N' : 'S'}, Lon: ${Math.abs(liveCoords.longitude).toFixed(5)}° ${liveCoords.longitude >= 0 ? 'E' : 'W'}`
359 [Copy candidates] : 'Acquiring GPS signal...'}
365 [Copy candidates] {(sharedEmergency || sharedOther) ? '🟢 Live broadcasting active' : '⚪ Not broadcasting'}
375 [Tuning] <Check size={42} color="#FFFFFF" />
377 [Copy candidates] <Text style={styles.successModalTitle}>LOCATION SHARED</Text>
388 [Tuning] <X size={42} color="#FFFFFF" />
390 [Copy candidates] <Text style={styles.cancelModalTitle}>SHARING STOPPED</Text>
400 [Copy candidates] <Text style={styles.promptModalTitle}>SHARE TO BOTH?</Text>
406 [Copy candidates] <Text style={styles.promptBtnNoText}>NO</Text>
409 [Copy candidates] <Text style={styles.promptBtnYesText}>YES</Text>
425 [Tuning] borderRadius: 24,
432 [Tuning] shadowRadius: 16,
444 [Tuning] fontSize: 12,
453 [Tuning] borderRadius: 16,
460 [Tuning] shadowRadius: 8,
467 [Tuning] borderRadius: 16,
477 [Tuning] fontSize: 14,
482 [Tuning] fontSize: 12,
488 [Tuning] fontSize: 14,
493 [Tuning] fontSize: 12,
498 [Tuning] borderRadius: 16,
515 [Tuning] borderRadius: 18,
523 [Tuning] fontSize: 13,
531 [Tuning] fontSize: 14,
535 [Tuning] fontSize: 12,
540 [Tuning] borderRadius: 16,
554 [Tuning] fontSize: 12,
560 [Tuning] fontSize: 14,
566 [Tuning] fontSize: 12,
570 [Tuning] fontSize: 12,
582 [Tuning] borderRadius: 24,
589 [Tuning] shadowRadius: 16,
595 [Tuning] borderRadius: 40,
603 [Tuning] fontSize: 18,
611 [Tuning] fontSize: 14,
618 [Tuning] borderRadius: 24,
625 [Tuning] shadowRadius: 16,
631 [Tuning] borderRadius: 40,
639 [Tuning] fontSize: 18,
647 [Tuning] borderRadius: 24,
654 [Tuning] shadowRadius: 16,
659 [Tuning] fontSize: 18,
675 [Tuning] borderRadius: 12,
682 [Tuning] fontSize: 14,
687 [Tuning] borderRadius: 12,
694 [Tuning] fontSize: 14,
~~~~

### frontend/src/components/overlays/panels/MedicalInfoPanel.tsx

~~~~text
4 [Tuning] import { Activity, Share2, Droplet, AlertTriangle, Pill, Check, Trash2, Plus, ShieldAlert, UserPlus, Phone, X } from 'lucide-react-native';
8 [Copy candidates] { id: 'c1', name: 'John Doe', phone: '+1 555-0101' },
9 [Copy candidates] { id: 'c2', name: 'Alice Smith', phone: '+1 555-0102' },
10 [Copy candidates] { id: 'c3', name: 'Michael Johnson', phone: '+1 555-0103' },
11 [Copy candidates] { id: 'c4', name: 'Emma Brown', phone: '+1 555-0104' },
25 [Copy candidates] speak('Who would you like to share your medical info with?');
30 [Copy candidates] const targetName = emergencyContacts[0]?.name || 'your emergency contacts';
33 [Copy candidates] speak(`Medical report sent to ${targetName}.`);
43 [Copy candidates] speak('Select a contact from your list.');
50 [Copy candidates] speak(`Medical report sent to ${name}.`);
62 [Copy candidates] speak('Sharing cancelled.');
67 [Copy candidates] speak(`Dose confirmed and logged for ${name}.`);
81 [Copy candidates] speak(`Added medication ${name}.`);
92 [Tuning] <Activity size={22} color="#0284C7" />
93 [Copy candidates] <Text style={styles.title}>EMERGENCY MEDICAL ID & INFO</Text>
101 [Tuning] <Droplet size={18} color="#E11D48" />
104 [Copy candidates] <Text style={styles.infoLabel}>Blood Type</Text>
105 [Copy candidates] <Text style={styles.infoValue}>{medicalProfile?.bloodGroup || 'O Positive (O+)'}</Text>
113 [Tuning] <AlertTriangle size={18} color="#D97706" />
116 [Copy candidates] <Text style={styles.infoLabel}>Allergies & Sensitivities</Text>
118 [Copy candidates] {medicalProfile?.allergies?.length ? medicalProfile.allergies.join(', ') : 'None listed'}
129 [Tuning] <Pill size={18} color="#059669" />
140 [Copy candidates] accessibilityLabel="Add Medicine"
142 [Tuning] {showAddForm ? <X size={15} color="#64748B" /> : <Plus size={15} color="#FFFFFF" />}
156 [Copy candidates] placeholder="Enter medicine (e.g. Paracetamol 10mg)"
161 [Tuning] <Check size={16} color="#FFFFFF" />
162 [Copy candidates] <Text style={styles.saveMedBtnText}>SAVE</Text>
175 [Copy candidates] {med.dosage || '1 Pill'} • {med.instructions || 'Daily'}
187 [Copy candidates] accessibilityLabel={`Confirm dose for ${med.name}`}
189 [Tuning] <Check size={14} color="#FFFFFF" />
190 [Copy candidates] <Text style={styles.confirmDoseText}>TAKEN</Text>
198 [Tuning] <Trash2 size={16} color="#E11D48" />
205 [Tuning] <Pill size={28} color="#94A3B8" />
206 [Copy candidates] <Text style={styles.noMedText}>No medications logged yet.</Text>
207 [Copy candidates] <Text style={styles.noMedSubText}>Tap "+ ADD" above or say "Add Paracetamol 10mg"</Text>
217 [Copy candidates] accessibilityLabel="Share medical info"
219 [Tuning] <Share2 size={20} color="#FFFFFF" />
220 [Copy candidates] <Text style={styles.shareBtnText}>SHARE MEDICAL REPORT</Text>
229 [Copy candidates] <Text style={styles.modalTitle}>SHARE WITH WHO?</Text>
236 [Tuning] <ShieldAlert size={20} color="#FFFFFF" />
237 [Copy candidates] <Text style={styles.emergencyChoiceText}>EMERGENCY CONTACTS</Text>
241 [Tuning] <UserPlus size={20} color="#0F172A" />
242 [Copy candidates] <Text style={styles.otherChoiceText}>OTHER CONTACT</Text>
246 [Copy candidates] <Text style={styles.cancelLinkText}>CANCEL</Text>
254 [Tuning] <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: 16 }}>
255 [Copy candidates] <Text style={styles.modalTitle}>SELECT CONTACT</Text>
257 [Tuning] <X size={24} color="#64748B" />
280 [Tuning] <Phone size={18} color="#0284C7" />
290 [Tuning] <Check size={42} color="#FFFFFF" />
292 [Copy candidates] <Text style={styles.modalTitle}>REPORT SENT</Text>
308 [Tuning] borderRadius: 24,
316 [Tuning] shadowRadius: 16,
332 [Tuning] fontSize: 13,
338 [Tuning] borderRadius: 16,
352 [Tuning] borderRadius: 18,
361 [Tuning] fontSize: 11,
368 [Tuning] fontSize: 14,
378 [Tuning] borderRadius: 16,
396 [Tuning] fontSize: 13,
407 [Tuning] borderRadius: 10,
414 [Tuning] fontSize: 11,
428 [Tuning] borderRadius: 12,
435 [Tuning] fontSize: 13,
447 [Tuning] borderRadius: 8,
451 [Tuning] fontSize: 12,
460 [Tuning] borderRadius: 14,
467 [Tuning] shadowRadius: 4,
476 [Tuning] fontSize: 14,
481 [Tuning] fontSize: 12,
490 [Tuning] fontSize: 11,
495 [Tuning] borderRadius: 6,
510 [Tuning] borderRadius: 8,
514 [Tuning] fontSize: 11,
520 [Tuning] borderRadius: 8,
531 [Tuning] fontSize: 14,
537 [Tuning] fontSize: 12,
546 [Tuning] borderRadius: 16,
552 [Tuning] fontSize: 14,
564 [Tuning] borderRadius: 24,
571 [Tuning] shadowRadius: 16,
577 [Tuning] borderRadius: 40,
585 [Tuning] fontSize: 18,
593 [Tuning] fontSize: 14,
610 [Tuning] borderRadius: 16,
616 [Tuning] fontSize: 14,
624 [Tuning] borderRadius: 16,
630 [Tuning] fontSize: 14,
640 [Tuning] fontSize: 13,
644 [Tuning] borderRadius: 16,
661 [Tuning] borderRadius: 18,
669 [Tuning] fontSize: 13,
677 [Tuning] fontSize: 14,
681 [Tuning] fontSize: 12,
~~~~

### frontend/src/components/overlays/panels/MedicineAssistantPanel.tsx

~~~~text
81 [Copy candidates] dosage: '1 tablet',
88 [Tuning] endDate: computeEndDateFromDuration(today, 7, false) || '',
89 [Copy candidates] instructions: 'After food',
164 [Copy candidates] dosage: med.dosage || '1 tablet',
193 [Copy candidates] dosage: med.dosage || '1 tablet',
203 [Copy candidates] instructions: med.instructions || 'After food',
225 [Copy candidates] setFormError('Enter a valid time like 09:30 or 9:30 AM.');
252 [Copy candidates] setFormError('Please enter the medicine name.');
257 [Copy candidates] setFormError('Start date must use YYYY-MM-DD format.');
262 [Copy candidates] setFormError('Add at least one reminder time for scheduled medicine.');
267 [Tuning] const parsedDuration = form.isOngoing ? null : Math.max(1, parseInt(form.durationDays, 10) || 7);
272 [Copy candidates] setFormError('End date cannot be earlier than start date.');
279 [Copy candidates] dosage: form.dosage.trim() || '1 tablet',
286 [Copy candidates] instructions: form.instructions.trim() || 'After food',
289 [Copy candidates] prescribedFor: form.prescribedFor.trim() || 'General Health',
290 [Copy candidates] nextScheduledTime: form.reminderTimes[0] || 'As needed',
334 [Tuning] <Pill size={20} color="#FFFFFF" />
354 [Copy candidates] accessibilityLabel="Refresh medicines from database"
359 [Tuning] <RefreshCw size={16} color={COLORS.forestGreen} />
366 [Copy candidates] accessibilityLabel={showForm ? 'Close medicine form' : 'Add new medicine'}
368 [Tuning] {showForm ? <X size={16} color="#FFFFFF" /> : <Plus size={16} color="#FFFFFF" />}
378 [Tuning] <Bell size={16} color={COLORS.forestGreen} />
380 [Tuning] <BellOff size={16} color="#64748B" />
382 [Copy candidates] <Text style={styles.reminderPrefText}>Voice Reminders</Text>
392 [Copy candidates] accessibilityLabel="Medicine voice reminders"
402 [Copy candidates] accessibilityLabel="Enable browser fallback notifications"
404 [Tuning] <Bell size={14} color="#1D4ED8" />
413 [Tuning] <AlertTriangle size={14} color="#B45309" />
423 [Tuning] <Bell size={18} color="#FFFFFF" />
430 [Copy candidates] accessibilityLabel="Repeat voice reminder"
432 [Tuning] <Volume2 size={18} color="#FFFFFF" />
443 [Copy candidates] accessibilityLabel={`Mark ${activeMedicineReminder.medicationName} as taken`}
445 [Tuning] <Check size={14} color="#FFFFFF" />
446 [Copy candidates] <Text style={styles.doseActionWhiteText}>Take</Text>
454 [Tuning] <SkipForward size={14} color="#0F172A" />
455 [Copy candidates] <Text style={styles.doseActionDarkText}>Skip</Text>
461 [Copy candidates] accessibilityLabel={`Remind me in 15 minutes for ${activeMedicineReminder.medicationName}`}
463 [Tuning] <Clock size={14} color="#5B21B6" />
464 [Copy candidates] <Text style={styles.snoozeActionText}>Later (15m)</Text>
474 [Copy candidates] {form.editingId ? 'EDIT MEDICINE' : 'ADD NEW MEDICINE'}
483 [Copy candidates] <Text style={styles.fieldLabel}>Medicine Name *</Text>
488 [Copy candidates] placeholder="e.g., Paracetamol 500 mg"
490 [Copy candidates] accessibilityLabel="Medicine name"
495 [Copy candidates] <Text style={styles.fieldLabel}>Dosage</Text>
500 [Copy candidates] placeholder="e.g., 1 tablet, 500 mg"
506 [Copy candidates] <Text style={styles.fieldLabel}>Pills / Stock</Text>
514 [Copy candidates] accessibilityLabel="Remaining pills count"
519 [Copy candidates] <Text style={styles.fieldLabel}>Frequency</Text>
541 [Copy candidates] <Text style={styles.fieldLabel}>Reminder Times</Text>
548 [Copy candidates] accessibilityLabel={`Remove reminder time ${formatDisplayTime(t)}`}
550 [Tuning] <Clock size={12} color="#153E35" />
552 [Tuning] <X size={12} color="#64748B" />
561 [Copy candidates] placeholder="Add time (e.g., 14:30 or 2:30 PM)"
563 [Copy candidates] accessibilityLabel="Add reminder time"
569 [Copy candidates] accessibilityLabel="Add reminder time slot"
571 [Tuning] <Plus size={16} color="#FFFFFF" />
577 [Copy candidates] <Text style={styles.fieldLabel}>Duration</Text>
606 [Copy candidates] <Text style={styles.fieldLabel}>Start Date (YYYY-MM-DD)</Text>
613 [Copy candidates] accessibilityLabel="Start date"
618 [Copy candidates] <Text style={styles.fieldLabel}>Days</Text>
633 [Copy candidates] accessibilityLabel="Duration in days"
641 [Copy candidates] <Text style={styles.fieldLabel}>End Date (YYYY-MM-DD)</Text>
648 [Copy candidates] accessibilityLabel="End date"
653 [Copy candidates] <Text style={styles.fieldLabel}>Instructions</Text>
674 [Copy candidates] placeholder="e.g., After food with water"
679 [Copy candidates] <Text style={styles.fieldLabel}>Additional Notes (optional)</Text>
684 [Copy candidates] placeholder="Doctor advice, refill note, etc."
686 [Copy candidates] accessibilityLabel="Additional notes"
694 [Copy candidates] accessibilityLabel="Cancel medicine form"
696 [Copy candidates] <Text style={styles.cancelBtnText}>Cancel</Text>
702 [Copy candidates] accessibilityLabel="Save medicine"
704 [Tuning] <Check size={16} color="#FFFFFF" />
705 [Copy candidates] <Text style={styles.saveBtnText}>{form.editingId ? 'Update Medicine' : 'Save Medicine'}</Text>
713 [Copy candidates] <Text style={styles.sectionHeading}>ADHERENCE & CONSISTENCY</Text>
717 [Copy candidates] <Text style={styles.statLabel}>Today</Text>
724 [Copy candidates] <Text style={styles.statLabel}>7-Day Weekly</Text>
730 [Copy candidates] <View style={styles.progressTrack} accessibilityLabel={`Weekly medication adherence ${adherence.weekly.adherencePercent} percent`}>
744 [Tuning] <AlertTriangle size={17} color="#B91C1C" />
759 [Copy candidates] accessibilityLabel={`Mark missed dose of ${slot.medicationName} as skipped`}
761 [Copy candidates] <Text style={styles.doseActionDarkText}>Acknowledge / Skip</Text>
780 [Copy candidates] accessibilityLabel="Toggle medication history"
782 [Tuning] <History size={14} color={COLORS.forestGreen} />
784 [Copy candidates] {showHistory ? 'Hide History' : `History (${recentHistory.length})`}
791 [Tuning] <Calendar size={24} color="#64748B" />
792 [Copy candidates] <Text style={styles.emptyTitle}>No doses scheduled today</Text>
824 [Copy candidates] accessibilityLabel={`Speak reminder for ${slot.medicationName}`}
826 [Tuning] <Volume2 size={15} color={COLORS.forestGreen} />
837 [Copy candidates] accessibilityLabel={`Mark ${slot.medicationName} at ${formatDisplayTime(slot.scheduledTime)} as taken`}
839 [Tuning] <Check size={14} color="#FFFFFF" />
840 [Copy candidates] <Text style={styles.doseActionWhiteText}>Mark Taken</Text>
848 [Tuning] <SkipForward size={14} color="#0F172A" />
849 [Copy candidates] <Text style={styles.doseActionDarkText}>Skip</Text>
855 [Copy candidates] accessibilityLabel={`Remind me later for ${slot.medicationName}`}
857 [Tuning] <Clock size={14} color="#5B21B6" />
858 [Copy candidates] <Text style={styles.snoozeActionText}>Later</Text>
870 [Copy candidates] <Text style={styles.subHeading}>MEDICATION & MISSED DOSE HISTORY</Text>
872 [Copy candidates] <Text style={styles.emptySub}>No dose history recorded yet.</Text>
900 [Tuning] <Pill size={24} color="#64748B" />
901 [Copy candidates] <Text style={styles.emptyTitle}>No medicines added yet</Text>
936 [Tuning] <Edit3 size={16} color={COLORS.forestGreen} />
944 [Tuning] <Trash2 size={16} color="#E11D48" />
964 [Tuning] borderRadius: 20,
985 [Tuning] borderRadius: 19,
992 [Tuning] fontSize: 18,
997 [Tuning] fontSize: 12,
1008 [Tuning] borderRadius: 18,
1020 [Tuning] borderRadius: 18,
1024 [Tuning] fontSize: 13,
1034 [Tuning] borderRadius: 12,
1043 [Tuning] fontSize: 13,
1055 [Tuning] borderRadius: 10,
1060 [Tuning] fontSize: 12,
1070 [Tuning] borderRadius: 10,
1075 [Tuning] fontSize: 12,
1080 [Tuning] borderRadius: 18,
1094 [Tuning] fontSize: 13,
1099 [Tuning] fontSize: 15,
1104 [Tuning] borderRadius: 20,
1118 [Tuning] fontSize: 12,
1124 [Tuning] fontSize: 11,
1136 [Tuning] borderRadius: 14,
1143 [Tuning] fontSize: 22,
1148 [Tuning] fontSize: 12.5,
1153 [Tuning] fontSize: 11,
1159 [Tuning] borderRadius: 4,
1166 [Tuning] borderRadius: 4,
1170 [Tuning] borderRadius: 18,
1183 [Tuning] fontSize: 12,
1189 [Tuning] borderRadius: 12,
1197 [Tuning] fontSize: 12.5,
1212 [Tuning] borderRadius: 12,
1216 [Tuning] fontSize: 11.5,
1224 [Tuning] borderRadius: 14,
1242 [Tuning] fontSize: 12,
1247 [Tuning] fontSize: 15,
1252 [Tuning] fontSize: 12.5,
1257 [Tuning] borderRadius: 8,
1262 [Tuning] fontSize: 11,
1268 [Tuning] borderRadius: 15,
1285 [Tuning] borderRadius: 10,
1289 [Tuning] fontSize: 12,
1299 [Tuning] borderRadius: 10,
1303 [Tuning] fontSize: 12,
1313 [Tuning] borderRadius: 10,
1317 [Tuning] fontSize: 12,
1337 [Tuning] fontSize: 12.5,
1342 [Tuning] fontSize: 11,
1351 [Tuning] borderRadius: 14,
1361 [Tuning] fontSize: 11.5,
1367 [Tuning] fontSize: 11,
1379 [Tuning] borderRadius: 10,
1387 [Tuning] borderRadius: 10,
1399 [Tuning] fontSize: 14,
1404 [Tuning] fontSize: 12,
1410 [Tuning] borderRadius: 10,
1415 [Tuning] fontSize: 12,
1420 [Tuning] fontSize: 12,
1428 [Tuning] borderRadius: 10,
1432 [Tuning] fontSize: 14,
1452 [Tuning] borderRadius: 12,
1462 [Tuning] fontSize: 12,
1473 [Tuning] borderRadius: 12,
1479 [Tuning] fontSize: 12,
1490 [Tuning] borderRadius: 10,
1504 [Tuning] borderRadius: 12,
1509 [Tuning] fontSize: 13.5,
1520 [Tuning] borderRadius: 12,
1524 [Tuning] fontSize: 13.5,
~~~~

### frontend/src/components/overlays/panels/SettingsPanel.tsx

~~~~text
30 [Tuning] <Sliders size={18} color="#0284C7" />
31 [Copy candidates] <Text style={styles.subSectionTitle}>SYSTEM & VOICE AUDIO</Text>
35 [Copy candidates] <Text style={styles.settingLabel}>Voice Speech Speed</Text>
42 [Tuning] const isActive = Math.abs(speechRate - item.val) < 0.05;
50 [Copy candidates] speak(`Speech rate ${item.label}`);
54 [Copy candidates] accessibilityLabel={`Voice speed ${item.label}`}
55 [Copy candidates] accessibilityHint="Changes how fast spoken navigation and assistant voices speak"
67 [Copy candidates] <Text style={styles.settingLabel}>Spatial Audio Beeps</Text>
76 [Copy candidates] accessibilityLabel="Spatial Audio Beeps"
77 [Copy candidates] accessibilityHint="Plays audio alert tones for obstacles and hazards"
86 [Tuning] <Eye size={18} color="#0284C7" />
87 [Copy candidates] <Text style={styles.subSectionTitle} accessibilityRole="header">ACCESSIBILITY PREFERENCES</Text>
91 [Copy candidates] <Text style={styles.settingLabel}>Text Font Scaling</Text>
102 [Copy candidates] speak(`Font size ${scale}`);
106 [Copy candidates] accessibilityLabel={`Text font size ${scale}`}
107 [Copy candidates] accessibilityHint="Adjusts text readability size across screens"
119 [Copy candidates] <Text style={styles.settingLabel}>High Contrast Theme</Text>
128 [Copy candidates] accessibilityLabel="High Contrast Theme"
129 [Copy candidates] accessibilityHint="Switches interface to high-contrast colors for low vision"
135 [Copy candidates] <Text style={styles.settingLabel}>Haptic Turn & Alert Feedback</Text>
141 [Copy candidates] accessibilityLabel="Haptic Turn and Alert Feedback"
142 [Copy candidates] accessibilityHint="Vibrates distinct left, right, arrival, and warning patterns during walking navigation"
151 [Copy candidates] speak('Testing physical vibration feedback.');
154 [Copy candidates] accessibilityLabel="Test physical vibration"
155 [Copy candidates] accessibilityHint="Triggers a strong vibration pulse right now to check device support"
157 [Copy candidates] <Text style={styles.testVibrateText}>Test Vibration Pulse</Text>
164 [Tuning] <Globe size={18} color="#153E35" />
165 [Copy candidates] <Text style={styles.subSectionTitle}>VOICE & APP LANGUAGE</Text>
179 [Copy candidates] accessibilityLabel={`Select language ${lang.name}`}
180 [Copy candidates] accessibilityHint="Sets voice guidance and app language"
184 [Tuning] <Text style={{ fontSize: 18 }}>{lang.flag}</Text>
188 [Tuning] {isActive && <Check size={16} color="#FFFFFF" />}
201 [Tuning] borderRadius: 24,
208 [Tuning] shadowRadius: 16,
229 [Tuning] fontSize: 12,
246 [Tuning] fontSize: 14,
258 [Tuning] borderRadius: 14,
267 [Tuning] fontSize: 13,
277 [Tuning] borderRadius: 12,
282 [Tuning] fontSize: 13,
298 [Tuning] borderRadius: 12,
308 [Tuning] fontSize: 13,
~~~~

### frontend/src/components/profile/UserProfileModal.tsx

~~~~text
96 [Copy candidates] speak(`Profile open for ${userName}. Tap Edit to update your personal, language, medical, or role details.`);
128 [Copy candidates] setFormError('Please enter your name before saving.');
129 [Copy candidates] speak('Please enter your name before saving.');
130 [Copy candidates] Alert.alert('Name required', 'Please enter your name before saving.');
160 [Copy candidates] speak(`Profile saved for ${trimmedName}.`);
167 [Copy candidates] Alert.alert('Missing details', 'Please enter a contact name and phone number.');
180 [Copy candidates] speak(`Added ${name} to emergency contacts.`);
187 [Copy candidates] speak('Live location sharing activated. Broadcasting to your emergency contacts.');
189 [Copy candidates] speak('Live location sharing deactivated.');
200 [Copy candidates] ? `Switching to Family Caregiver Portal for ${familyUser.name}.`
201 [Copy candidates] : 'Opening Family Member login portal.'
214 [Copy candidates] speak('No speech detected. Tap the microphone to speak a name update.');
231 [Copy candidates] speak(`Profile name updated to ${formatted}.`);
250 [Copy candidates] speak('Could not process voice update. Please try again.');
276 [Tuning] ? `Broadcasting: ${liveUserAddress ? `${liveUserAddress} (` : ''}${liveUserPosition.lat.toFixed(4)}, ${liveUserPosition.lon.toFixed(4)}${liveUserAddress ? ')' : ''}`
277 [Copy candidates] : 'Broadcasting live GPS coordinates';
280 [Copy candidates] medicalProfile.bloodGroup ? `Blood Group ${medicalProfile.bloodGroup}` : null,
283 [Copy candidates] : 'No allergies listed',
296 [Tuning] size={64}
297 [Copy candidates] labelOverride={voiceState === 'idle' ? 'VOICE PROFILE' : undefined}
306 [Tuning] <User size={18} color="#FFFFFF" />
308 [Copy candidates] <Text style={styles.headerTitle}>PROFILE & PREFERENCES</Text>
314 [Copy candidates] accessibilityLabel={isEditing ? 'Save profile changes' : 'Edit profile'}
317 [Tuning] {isEditing ? <Check size={16} color="#FFFFFF" /> : <Edit2 size={15} color={COLORS.forestGreen} />}
325 [Copy candidates] accessibilityLabel="Close Profile"
328 [Tuning] <X size={22} color={COLORS.forestGreenDark} />
342 [Copy candidates] <Text style={styles.rolePillText}>NAVIDOOR User</Text>
354 [Copy candidates] <Text style={styles.sectionTag}>PERSONAL & LANGUAGE SETUP</Text>
359 [Copy candidates] <Text style={styles.fieldLabel}>Full Name</Text>
364 [Copy candidates] placeholder="Enter your full name"
366 [Copy candidates] accessibilityLabel="Full Name"
369 [Copy candidates] <Text style={styles.fieldLabel}>Phone Number</Text>
375 [Copy candidates] placeholder="Enter phone number"
377 [Copy candidates] accessibilityLabel="Phone Number"
380 [Copy candidates] <Text style={styles.fieldLabel}>Preferred Voice Language</Text>
389 [Copy candidates] accessibilityLabel={`Select language ${lang.name}`}
404 [Tuning] <User size={16} color={COLORS.forestGreen} />
408 [Tuning] <Phone size={16} color={COLORS.forestGreen} />
412 [Tuning] <Globe size={16} color={COLORS.forestGreen} />
422 [Copy candidates] <Text style={styles.sectionTag}>EMERGENCY MEDICAL ID</Text>
424 [Copy candidates] <Text style={styles.inlineLink}>Open Medical Panel</Text>
430 [Copy candidates] <Text style={styles.fieldLabel}>Blood Group</Text>
437 [Copy candidates] accessibilityLabel="Blood Group"
439 [Copy candidates] <Text style={styles.fieldLabel}>Allergies (comma separated)</Text>
448 [Copy candidates] <Text style={styles.fieldLabel}>Primary Physician</Text>
453 [Copy candidates] placeholder="Physician name"
455 [Copy candidates] accessibilityLabel="Primary Physician"
460 [Tuning] <ShieldAlert size={18} color={COLORS.coralSos} />
477 [Copy candidates] accessibilityLabel="Cancel profile changes"
480 [Copy candidates] <Text style={styles.cancelEditText}>Cancel</Text>
485 [Copy candidates] accessibilityLabel="Save profile changes"
488 [Tuning] <Check size={18} color="#FFFFFF" />
489 [Copy candidates] <Text style={styles.saveEditText}>Save Profile</Text>
497 [Copy candidates] <Text style={styles.sectionTag}>EMERGENCY CONTACTS</Text>
501 [Copy candidates] accessibilityLabel="Add emergency contact"
504 [Tuning] <Plus size={14} color={COLORS.forestGreen} />
515 [Copy candidates] placeholder="Contact Name"
530 [Copy candidates] placeholder="Phone Number"
534 [Tuning] <Check size={16} color="#FFFFFF" />
535 [Copy candidates] <Text style={styles.saveEditText}>Save Contact</Text>
542 [Tuning] <Phone size={18} color={COLORS.forestGreen} />
555 [Tuning] <Trash2 size={16} color={COLORS.coralSos} />
567 [Copy candidates] <Text style={styles.inlineLink}>Manage</Text>
572 [Tuning] <Pill size={18} color={COLORS.forestGreen} />
586 [Copy candidates] <Text style={styles.sectionTag}>ACCESSIBILITY PREFERENCES</Text>
588 [Copy candidates] <Text style={styles.inlineLink}>Adjust</Text>
594 [Copy candidates] accessibilityLabel="Open accessibility and speech settings"
597 [Tuning] <Sliders size={16} color={COLORS.forestGreen} />
606 [Copy candidates] <Text style={styles.sectionTag}>EMERGENCY LOCATION SHARING</Text>
610 [Copy candidates] accessibilityLabel="Toggle Live Location Sharing"
613 [Tuning] <MapPin size={18} color={isLocationSharing ? '#FFFFFF' : COLORS.forestGreen} />
616 [Copy candidates] {isLocationSharing ? 'Live Tracking Active' : 'Share Live Location'}
619 [Copy candidates] {isLocationSharing ? liveFixText : 'Tap to broadcast location to emergency contacts'}
627 [Copy candidates] <Text style={styles.sectionTag}>ACCOUNT ROLE & FAMILY PORTAL</Text>
631 [Copy candidates] accessibilityLabel="Switch to Family Member Mode"
632 [Copy candidates] accessibilityHint="Opens the Family Caregiver login and monitoring portal"
635 [Tuning] <Users size={20} color="#FFFFFF" />
638 [Copy candidates] {familyUser ? `Open Family Portal (${familyUser.name})` : 'Switch to Family Member Mode'}
669 [Tuning] borderTopLeftRadius: 28,
670 [Tuning] borderTopRightRadius: 28,
678 [Tuning] shadowRadius: 16,
698 [Tuning] borderRadius: 16,
705 [Tuning] fontSize: 14,
723 [Tuning] borderRadius: 14,
731 [Tuning] fontSize: 13,
740 [Tuning] borderRadius: 18,
757 [Tuning] borderRadius: 20,
762 [Tuning] borderRadius: 27,
769 [Tuning] fontSize: 22,
778 [Tuning] fontSize: 19,
786 [Tuning] borderRadius: 10,
790 [Tuning] fontSize: 11,
795 [Tuning] fontSize: 12.5,
810 [Tuning] fontSize: 11,
817 [Tuning] fontSize: 12.5,
833 [Tuning] borderRadius: 14,
840 [Tuning] fontSize: 14.5,
848 [Tuning] borderRadius: 16,
854 [Tuning] fontSize: 11.5,
860 [Tuning] borderRadius: 12,
865 [Tuning] fontSize: 14.5,
882 [Tuning] borderRadius: 12,
891 [Tuning] fontSize: 14,
895 [Tuning] fontSize: 12,
909 [Tuning] borderRadius: 16,
918 [Tuning] fontSize: 14,
926 [Tuning] borderRadius: 16,
933 [Tuning] fontSize: 14,
941 [Tuning] borderRadius: 14,
948 [Tuning] fontSize: 13.5,
957 [Tuning] borderRadius: 14,
972 [Tuning] fontSize: 14,
976 [Tuning] fontSize: 12.5,
985 [Tuning] borderRadius: 14,
996 [Tuning] borderRadius: 14,
1010 [Tuning] borderRadius: 16,
1018 [Tuning] fontSize: 14.5,
1023 [Tuning] fontSize: 12,
1031 [Tuning] borderRadius: 12,
1038 [Tuning] fontSize: 13,
~~~~

### frontend/src/components/sos/SOSModal.tsx

~~~~text
22 [Copy candidates] speak('Emergency broadcast sent to Sunita Sharma and Emergency Dispatch.');
34 [Copy candidates] speak('Emergency alert cancelled.');
46 [Tuning] <AlertCircle size={28} color="#E11D48" />
47 [Copy candidates] <Text style={styles.headerTitle}>EMERGENCY SOS ALERT</Text>
49 [Copy candidates] <TouchableOpacity onPress={handleCancel} style={styles.closeBtn} accessibilityLabel="Cancel SOS">
50 [Tuning] <X size={24} color="#0F172A" />
57 [Copy candidates] <Text style={styles.warningText}>Broadcasting live GPS location & audio stream in:</Text>
61 [Copy candidates] <Text style={styles.timerUnit}>SECONDS</Text>
64 [Copy candidates] <Text style={styles.contactListHeader}>NOTIFYING PRIMARY CONTACTS:</Text>
67 [Tuning] <Phone size={18} color="#E11D48" />
75 [Copy candidates] accessibilityLabel="Cancel Emergency Alert Now"
77 [Copy candidates] <Text style={styles.cancelBigBtnText}>CANCEL SOS (FALSE ALARM)</Text>
83 [Tuning] <Check size={36} color="#FFFFFF" />
85 [Copy candidates] <Text style={styles.sentTitle}>EMERGENCY DISTRESS BROADCAST ACTIVE</Text>
91 [Tuning] <Radio size={18} color="#0284C7" />
92 [Copy candidates] <Text style={styles.gpsText}>GPS Broadcast: 37.7749° N, 122.4194° W</Text>
96 [Copy candidates] <Text style={styles.cancelBigBtnText}>END EMERGENCY SESSION</Text>
118 [Tuning] borderRadius: 24,
125 [Tuning] shadowRadius: 16,
144 [Tuning] fontSize: 17,
156 [Tuning] fontSize: 15,
164 [Tuning] borderRadius: 55,
174 [Tuning] fontSize: 44,
179 [Tuning] fontSize: 10,
185 [Tuning] fontSize: 12,
197 [Tuning] borderRadius: 14,
207 [Tuning] fontSize: 14,
221 [Tuning] fontSize: 15,
230 [Tuning] borderRadius: 35,
239 [Tuning] fontSize: 16,
245 [Tuning] fontSize: 14,
256 [Tuning] borderRadius: 14,
267 [Tuning] fontSize: 13,
~~~~

### frontend/src/hooks/useMedicineReminders.ts

~~~~text
38 [Credentials or identity] [REDACTED credential or identity context]
54 [Copy candidates] `Medicine Reminder (${formatDisplayTime(slot.scheduledTime)})`,
61 [Copy candidates] `Medicine Reminder (${formatDisplayTime(slot.scheduledTime)})`,
71 [Tuning] const timer = setInterval(checkDueReminders, 20000);
~~~~

### frontend/src/hooks/useNavigationTracking.ts

~~~~text
33 [Tuning] if (prev && distanceBetween(prev, { lat, lon }) < 100) return;
48 [Network] `https://photon.komoot.io/reverse?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`,
86 [Copy candidates] 'Location permission denied. Enable location access in your browser or enter a starting point.',
93 [Tuning] timeout: 10000,
97 [Tuning] { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 },
105 [Copy candidates] 'Location permission denied. Enable location access or select a custom starting point.',
111 [Tuning] timeout: 12000,
147 [Tuning] distanceInterval: 3,
148 [Tuning] timeInterval: 2500,
262 [Tuning] { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 },
278 [Tuning] distanceInterval: 3,
279 [Tuning] timeInterval: 1000,
~~~~

### frontend/src/services/continuousVisionManager.ts

~~~~text
36 [Tuning] targetIntervalMs?: number; // Target frame interval (default 500ms ~ 2 FPS)
37 [Tuning] minIntervalMs?: number;    // Absolute minimum interval between frame captures (default 450ms)
112 [Copy candidates] en: 'Teddy bear', hi: 'खिलौना भालू', mr: 'टेडी बेअर', gu: 'ટેડી રીંછ', pa: 'ਟੈਡੀ ਬੀਅਰ',
116 [Copy candidates] en: 'Mobile phone', hi: 'मोबाइल फोन', mr: 'मोबाईल फोन', gu: 'મોબાઇલ ફોન', pa: 'ਮੋਬਾਈਲ ਫੋਨ',
117 [Copy candidates] bn: 'মোবাইল ফোন', ta: 'கைபேசி', te: 'మొబైల్ ఫోన్', kn: 'ಮೊಬೈಲ್ ಫೋನ್', ml: 'മൊബൈൽ ഫോൺ'
164 [Tuning] const iou = this.calculateIoU(track.bbox, det.bbox || [0, 0, 0, 0]);
170 [Tuning] let score = 0;
171 [Tuning] if (iou >= 0.20) {
172 [Tuning] score = 0.65 * iou + 0.35 * Math.max(0, 1 - dist);
174 [Tuning] score = 0.50 * Math.max(0, 1 - dist);
177 [Tuning] if (score > 0.15) {
224 [Tuning] const rawDist = det.distance_meters || 2.0;
225 [Tuning] const smoothedDist = Math.round((track.distanceMeters * 0.65 + rawDist * 0.35) * 10) / 10;
230 [Tuning] track.confidence = Number((track.confidence * 0.7 + (det.confidence || 0.8) * 0.3).toFixed(2));
257 [Tuning] const dist = Math.round((det.distance_meters || 2.0) * 10) / 10;
263 [Tuning] confidence: det.confidence || 0.8,
273 [Tuning] isConfirmed: (det.confidence || 0) >= 0.45,
309 [Copy candidates] ['cell phone', 'phone', 'mobile phone'],
348 [Tuning] return (isCentered ? 2.0 : 0.0) - centerDist * 3.0 + Math.min(boxArea, 0.4) * 1.5 + t.confidence * 0.5;
443 [Tuning] if (existingPrimary && primary.distanceMeters >= existingPrimary.distanceMeters - 0.4) {
450 [Tuning] const priority: HazardPriority = primary.distanceMeters <= 1.2 ? 'CRITICAL' : (primary.distanceMeters <= 2.5 ? 'WARNING' : 'INFO');
509 [Tuning] const dist = track.distanceMeters.toFixed(1);
511 [Locales] if (lang === 'hi') {
513 [Copy candidates] return useCaution ? `सावधान! ${z} लगभग ${dist} मीटर पर ${name} है।` : `${z} ${dist} मीटर पर ${name} है।`;
515 [Locales] if (lang === 'mr') {
519 [Locales] if (lang === 'gu') {
521 [Copy candidates] return useCaution ? `સાવધાન! ${z} આશરે ${dist} મીટર પર ${name} છે.` : `${z} ${dist} મીટર પર ${name} છે.`;
523 [Locales] if (lang === 'pa') {
525 [Copy candidates] return useCaution ? `ਧਿਆਨ ਦਿਓ! ${z} ਲਗਭਗ ${dist} ਮੀਟਰ 'ਤੇ ${name} ਹੈ।` : `${z} ${dist} ਮੀਟਰ 'ਤੇ ${name} ਹੈ।`;
527 [Locales] if (lang === 'bn') {
531 [Locales] if (lang === 'ta') {
535 [Locales] if (lang === 'te') {
537 [Copy candidates] return useCaution ? `హెచ్చరిక! ${z} దాదాపు ${dist} మీటర్లలో ${name} ఉంది.` : `${z} ${dist} మీటర్ల దూరంలో ${name} ఉంది.`;
539 [Locales] if (lang === 'kn') {
543 [Locales] if (lang === 'ml') {
548 [Copy candidates] const z = track.zone === 'LEFT' ? 'on your left' : (track.zone === 'RIGHT' ? 'on your right' : 'directly ahead');
557 [Copy candidates] en: 'Path appears clear ahead.',
558 [Copy candidates] hi: 'सामने रास्ता साफ लग रहा है।',
559 [Copy candidates] mr: 'समोर चालण्यासाठी वाट मोकळी दिसते.',
560 [Copy candidates] gu: 'સામે રસ્તો સાફ જણાય છે.',
562 [Copy candidates] bn: 'সামনে হাঁটার পথ পরিষ্কার দেখাচ্ছে।',
566 [Copy candidates] ml: 'മുന്നിൽ വഴി വ്യക്തമായി തോന്നുന്നു.',
575 [Copy candidates] en: 'Fog detected ahead. Visibility is reduced.',
576 [Copy candidates] hi: 'आगे कोहरा है। दृश्यता कम है।',
577 [Copy candidates] mr: 'समोर धुके आहे. दृश्यमानता कमी आहे.',
578 [Copy candidates] gu: 'આગળ ધુમ્મસ છે. દૃશ્યતા ઓછી છે.',
579 [Copy candidates] pa: 'ਅੱਗੇ ਧੁੰਦ ਹੈ। ਦਿਖਾਈ ਘੱਟ ਦੇ ਰਿਹਾ ਹੈ।',
582 [Copy candidates] te: 'ముందు పొగమంచు ఉంది. దృశ్యమానత తక్కువగా ఉంది.',
584 [Copy candidates] ml: 'മുന്നിൽ മൂടൽമഞ്ഞുണ്ട്. കാഴ്ച കുറവാണ്.',
589 [Copy candidates] en: 'Low visibility. Lighting is too low or camera view is obscured.',
590 [Copy candidates] hi: 'कम रोशनी। दृश्य स्पष्ट नहीं दिख रहा है।',
591 [Copy candidates] mr: 'कमी प्रकाश. दृश्य स्पष्ट दिसत नाही.',
592 [Copy candidates] gu: 'ઓછો પ્રકાશ. કેમેરા દ્રશ્ય સ્પષ્ટ નથી.',
593 [Copy candidates] pa: 'ਘੱਟ ਰੋਸ਼ਨੀ। ਕੈਮਰਾ ਦ੍ਰਿਸ਼ ਸਾਫ਼ ਨਹੀਂ ਹੈ।',
594 [Copy candidates] bn: 'কম আলো। ক্যামেরা দৃশ্য পরিষ্কার নয়।',
595 [Copy candidates] ta: 'குறைந்த வெளிச்சம். கேமரா காட்சி தெளிவாக இல்லை.',
596 [Copy candidates] te: 'తక్కువ వెలుతురు. కెమెరా దృశ్యం స్పష్టంగా లేదు.',
597 [Copy candidates] kn: 'ಕಡಿಮೆ ಬೆಳಕು. ಕ್ಯಾಮೆರಾ ದೃಶ್ಯ ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ.',
598 [Copy candidates] ml: 'കുറഞ്ഞ വെളിച്ചം. കാഴ്ച വ്യക്തമല്ല.',
606 [Copy candidates] en: 'Caution, wall or door ahead. Please stop.',
607 [Copy candidates] hi: 'सावधान! सामने दीवार या दरवाजा है। कृपया रुकें।',
608 [Copy candidates] mr: 'सावधान! समोर भिंत किंवा दार आहे. कृपया थांबा.',
609 [Copy candidates] gu: 'સાવધાન! સામે દીવાલ કે દરવાજો છે. કૃપા કરીને થોભો.',
610 [Copy candidates] pa: 'ਧਿਆਨ ਦਿਓ! ਸਾਹਮਣੇ ਕੰਧ ਜਾਂ ਦਰਵਾਜ਼ा ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਰੁਕੋ।',
611 [Copy candidates] bn: 'সাবধান! সামনে দেয়াল বা দরজা আছে। অনুগ্রহ করে থামুন।',
613 [Copy candidates] te: 'హెచ్చరిక! ముందు గోడ లేదా తలుపు ఉంది. దయచేసి ఆగండి.',
615 [Copy candidates] ml: 'ശ്രദ്ധിക്കുക! മുന്നിൽ ഭിത്തിയോ വാതിലോ ഉണ്ട്. ദയവായി നിൽക്കൂ.',
623 [Copy candidates] en: 'Obstacle directly ahead.',
625 [Copy candidates] mr: 'समोर अडथळा आहे.',
626 [Copy candidates] gu: 'સામે અવરોધ છે.',
627 [Copy candidates] pa: 'ਸਾਹਮਣੇ ਰੁਕਾਵਟ ਹੈ।',
632 [Copy candidates] ml: 'മുന്നിൽ തടസ്സമുണ്ട്.',
640 [Copy candidates] en: 'No recognized obstacles in view. Path clearance unverified.',
641 [Copy candidates] hi: 'कोई रुकावट नहीं दिखी। रास्ते की पुष्टि नहीं हो सकी।',
642 [Copy candidates] mr: 'कोणताही अडथळा दिसला नाही. वाट सुरक्षित आहे की नाही याची खात्री नाही.',
643 [Copy candidates] gu: 'કોઈ અડચણ દેખાતી નથી. રસ્તાની ખાતરી થઈ નથી.',
644 [Copy candidates] pa: 'ਕੋਈ ਰੁਕਾਵਟ ਨਹੀਂ ਦਿੱਸੀ। ਰਸਤੇ ਦੀ ਪੁਸ਼ਟੀ ਨਹੀਂ ਹੋ ਸਕੀ।',
645 [Copy candidates] bn: 'কোনো বাধা দেখা যায়নি। পথের নিশ্চয়তা পাওয়া যায়নি।',
785 [Tuning] const maxAgeMs = next.priority === 'TURN' ? 15000 : 12000;
812 [Locales] const activeLang = store.activeLanguageCode || 'en';
820 [Tuning] rate: store.speechRate || 1.0,
821 [Tuning] pitch: 1.0,
833 [Tuning] const maxWaitMs = Math.max(5000, item.text.length * 85 + 1500);
873 [Tuning] private targetIntervalMs: number = 500; // ~2 FPS
874 [Tuning] private minIntervalMs: number = 450;
878 [Tuning] private ocrTargetIntervalMs: number = 1400; // ~0.7 FPS prevents overheating & PyTorch thrashing
939 [Tuning] const quality = options?.quality ?? 0.65;
1090 [Tuning] }, Math.max(20, delayMs));
1173 [Tuning] quality: 0.25,
1196 [Locales] store.activeLanguageCode || 'en',
1206 [Copy candidates] if (this.consecutiveErrors > 0) console.log(`[VISION LOOP] Detection recovered after ${this.consecutiveErrors} failed frame(s)`);
1230 [Tuning] let nextDelay = Math.max(this.targetIntervalMs - totalElapsed, 40);
1233 [Tuning] nextDelay = Math.min(nextDelay * (this.consecutiveErrors - 1), 2000);
1255 [Tuning] const captured = await this.captureFrameBase64({ quality: 0.45, maxWidth: 960 });
1278 [Locales] store.activeLanguageCode || 'en',
1348 [Tuning] let nextDelay = Math.max(this.ocrTargetIntervalMs - elapsed, 250);
1350 [Tuning] nextDelay = Math.min(nextDelay * 2, 4000);
1397 [Tuning] confidence: Number(detection.confidence) || 0,
1434 [Locales] scanText = this.announcementManager.formatGuidance(primary, 'INFO', store.activeLanguageCode || 'en');
1437 [Locales] ? this.announcementManager.getSurfaceMessage(store.activeLanguageCode || 'en')
1438 [Locales] : this.announcementManager.getObstacleMessage(store.activeLanguageCode || 'en');
1440 [Locales] scanText = this.announcementManager.getVisibilityMessage(store.activeLanguageCode || 'en', visibilityIssue);
1442 [Locales] scanText = this.announcementManager.getClearPathMessage(store.activeLanguageCode || 'en');
1444 [Locales] scanText = this.announcementManager.getUnknownMessage(store.activeLanguageCode || 'en');
1453 [Locales] store.activeLanguageCode || 'en',
~~~~

### frontend/src/services/familyPairingService.ts

~~~~text
68 [Tuning] if (listeners.size === 0) {
89 [Credentials or identity] [REDACTED credential or identity context]
138 [Credentials or identity] [REDACTED credential or identity context]
141 [Credentials or identity] [REDACTED credential or identity context]
144 [Copy candidates] navidoorName: navidoorUser.name || 'NAVIDOOR User',
164 [Credentials or identity] [REDACTED credential or identity context]
179 [Tuning] const timeoutId = setTimeout(() => controller.abort(), 1200);
180 [Credentials or identity] [REDACTED credential or identity context]
187 [Credentials or identity] [REDACTED credential or identity context]
196 [Credentials or identity] [REDACTED credential or identity context]
197 [Tuning] [REDACTED credential or identity context]
198 [Credentials or identity] [REDACTED credential or identity context]
211 [Credentials or identity] [REDACTED credential or identity context]
215 [Credentials or identity] [REDACTED credential or identity context]
223 [Credentials or identity] [REDACTED credential or identity context]
224 [Credentials or identity] [REDACTED credential or identity context]
227 [Copy candidates] navidoorName: data.navidoorName || 'NAVIDOOR User',
247 [Credentials or identity] [REDACTED credential or identity context]
285 [Credentials or identity] [REDACTED credential or identity context]
289 [Credentials or identity] [REDACTED credential or identity context]
291 [Credentials or identity] [REDACTED credential or identity context]
293 [Credentials or identity] [REDACTED credential or identity context]
305 [Copy candidates] throw new Error('This pairing QR code has expired. Please ask the NAVIDOOR user to generate a new QR code.');
309 [Credentials or identity] [REDACTED credential or identity context]
311 [Credentials or identity] [REDACTED credential or identity context]
312 [Copy candidates] throw new Error('This pairing QR code has already been used.');
315 [Credentials or identity] [REDACTED credential or identity context]
316 [Copy candidates] throw new Error('This pairing QR code has expired. Please ask the user to generate a new QR code.');
318 [Credentials or identity] [REDACTED credential or identity context]
319 [Copy candidates] throw new Error('You cannot pair with yourself as a family companion.');
323 [Credentials or identity] [REDACTED credential or identity context]
324 [Credentials or identity] [REDACTED credential or identity context]
325 [Credentials or identity] [REDACTED credential or identity context]
327 [Credentials or identity] [REDACTED credential or identity context]
337 [Copy candidates] companionRelationship: companion.relationship || 'Family Companion',
352 [Credentials or identity] [REDACTED credential or identity context]
353 [Credentials or identity] [REDACTED credential or identity context]
362 [Credentials or identity] [REDACTED credential or identity context]
363 [Credentials or identity, Tuning] [REDACTED credential or identity context]
365 [Tuning] await promiseWithTimeout(setDoc(connRef, newConnection), 1000, null);
375 [Tuning] const timeoutId = setTimeout(() => controller.abort(), 2000);
376 [Credentials or identity] [REDACTED credential or identity context]
392 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
408 [Credentials or identity] [REDACTED credential or identity context]
411 [Credentials or identity] [REDACTED credential or identity context]
413 [Credentials or identity, Copy candidates] [REDACTED credential or identity context]
416 [Credentials or identity] [REDACTED credential or identity context]
418 [Copy candidates] throw new Error('This pairing QR code has already been used.');
421 [Credentials or identity] [REDACTED credential or identity context]
422 [Copy candidates] throw new Error('This pairing QR code has expired. Please generate a new one.');
425 [Copy candidates] throw new Error('You cannot pair with yourself as a family companion.');
446 [Copy candidates] companionRelationship: companion.relationship || 'Family Companion',
476 [Credentials or identity] [REDACTED credential or identity context]
483 [Copy candidates] navidoorName: 'NAVIDOOR User',
487 [Copy candidates] companionRelationship: companion.relationship || 'Family Companion',
504 [Copy candidates] throw new Error('Invalid pairing code. Please ask the user to regenerate the QR code.');
532 [Copy candidates] navidoorName: data.navidoorName || 'NAVIDOOR User',
536 [Copy candidates] companionRelationship: data.relationship || data.companionRelationship || 'Family Companion',
610 [Tuning] const timeoutId = setTimeout(() => controller.abort(), 1500);
623 [Tuning] await promiseWithTimeout(updateDoc(connRef, { status: 'connected', updatedAt: now }), 1500, null);
647 [Tuning] const timeoutId = setTimeout(() => controller.abort(), 1500);
659 [Tuning] await promiseWithTimeout(updateDoc(connRef, { status: 'rejected', updatedAt: now }), 1500, null);
683 [Tuning] const timeoutId = setTimeout(() => controller.abort(), 1500);
695 [Tuning] await promiseWithTimeout(updateDoc(connRef, { status: 'disconnected', updatedAt: now }), 1500, null);
~~~~

### frontend/src/services/firebase.ts

~~~~text
19 [Credentials or identity, Fixtures and seeds] [REDACTED credential or identity context]
20 [Credentials or identity] [REDACTED credential or identity context]
23 [Credentials or identity] messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "[REDACTED phone]",
24 [Credentials or identity] appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || "1:[REDACTED phone]:web:abcd1234efgh5678"
59 [Copy candidates] displayName: 'NAVIDOOR Device User',
81 [Credentials or identity] [REDACTED credential or identity context]
~~~~

### frontend/src/services/medicine/medicineSchedule.test.ts

~~~~text
12 [Copy candidates] test('builds today schedule, detects missed doses without doubling advice, and tracks adherence', () => {
15 [Copy candidates] name: 'Paracetamol 500 mg',
16 [Copy candidates] dosage: '1 tablet',
21 [Copy candidates] instructions: 'After food',
54 [Copy candidates] test('formats voice reminder text and evaluates due window accurately', () => {
57 [Copy candidates] name: 'Vitamin D3',
58 [Copy candidates] dosage: '1 capsule',
63 [Copy candidates] instructions: 'With lunch',
77 [Copy candidates] assert.equal(spoken, "It's time to take your Vitamin D3, 1 capsule. With lunch.");
~~~~

### frontend/src/services/medicine/medicineSchedule.ts

~~~~text
15 [Copy candidates] { id: 'once_daily', label: 'Once daily', defaultTimes: ['08:00'] },
16 [Copy candidates] { id: 'twice_daily', label: 'Twice daily', defaultTimes: ['08:00', '20:00'] },
17 [Copy candidates] { id: 'thrice_daily', label: '3 times daily', defaultTimes: ['08:00', '14:00', '20:00'] },
18 [Copy candidates] { id: 'four_times_daily', label: '4 times daily', defaultTimes: ['08:00', '12:00', '16:00', '20:00'] },
19 [Copy candidates] { id: 'as_needed', label: 'As needed', defaultTimes: [] },
24 [Copy candidates] 'After food',
25 [Copy candidates] 'Before food',
26 [Copy candidates] 'With water',
27 [Copy candidates] 'With breakfast',
28 [Copy candidates] 'Before sleep',
29 [Copy candidates] 'Empty stomach',
32 [Tuning] export const MISSED_GRACE_MINUTES = 45;
89 [Copy candidates] return FREQUENCY_OPTIONS.find((f) => f.id === frequency)?.label || 'Once daily';
157 [Copy candidates] dosage: med.dosage || '1 Tablet',
158 [Copy candidates] instructions: med.instructions || 'Take as prescribed',
174 [Copy candidates] return `Missed ${formatDisplayTime(slot.scheduledTime)} dose of ${slot.medicationName} (${slot.dosage}). Do not double your next dose; follow your prescription or consult a doctor or pharmacist.`;
179 [Copy candidates] return `It's time to take your ${slot.medicationName}, ${slot.dosage}${instr}`;
188 [Tuning] return now.getTime() >= snoozeMs && now.getTime() <= snoozeMs + MISSED_GRACE_MINUTES * 60000;
~~~~

### frontend/src/services/navigation/navIntent.ts

~~~~text
59 [Copy candidates] const affirmative = new Set(['yes', 'yeah', 'yep', 'yup', 'correct', 'हाँ', 'हां', 'जी हाँ', 'जी हां', 'सही', 'ठीक है']);
62 [Copy candidates] ['one', 1], ['1', 1], ['first', 1], ['first one', 1], ['the first one', 1],
63 [Copy candidates] ['number one', 1], ['option one', 1], ['पहला', 1], ['पहली', 1], ['पहला वाला', 1],
65 [Copy candidates] ['two', 2], ['2', 2], ['second', 2], ['second one', 2], ['the second one', 2],
66 [Copy candidates] ['number two', 2], ['option two', 2], ['दूसरा', 2], ['दूसरी', 2], ['दूसरा वाला', 2],
68 [Copy candidates] ['three', 3], ['3', 3], ['third', 3], ['third one', 3], ['the third one', 3],
69 [Copy candidates] ['number three', 3], ['option three', 3], ['तीसरा', 3], ['तीसरी', 3], ['तीसरा वाला', 3],
~~~~

### frontend/src/services/navigation/navMachine.ts

~~~~text
34 [Locales] routeLanguage: 'en' | 'hi' | null;
54 [Locales] language: 'en' | 'hi';
82 [Tuning] navigationProgressMeters: 0,
137 [Tuning] navigationProgressMeters: 0,
193 [Tuning] navigationProgressMeters: 0,
309 [Tuning] ? say({ ...state, status: 'ARRIVED', currentInstruction: null, remainingRouteDistanceMeters: 0 }, 'nearDestination')
~~~~

### frontend/src/services/navigation/navigation.test.ts

~~~~text
16 [Tuning, Copy candidates] { id: 'a', name: 'Test Pharmacy A', area: 'Test North', lat: 12, lon: 77, distanceMeters: 120 },
17 [Tuning, Copy candidates] { id: 'b', name: 'Test Pharmacy B', area: 'Test Central', lat: 13, lon: 78, distanceMeters: 240 },
27 [Tuning] distanceMeters: 300,
29 [Geography, Tuning] shape: [{ lat: 18.52, lon: 73.85 }, { lat: 18.521, lon: 73.851 }],
31 [Copy candidates] { instruction: 'Walk north.', beginShapeIndex: 0, endShapeIndex: 1, bearingAfter: 0, type: 1 },
39 [Copy candidates] test('destination examples preserve stop/exit words as place names', () => {
40 [Copy candidates] assert.deepEqual(parseNavIntent('take me to the bus stop', initialNavigationState), {
41 [Copy candidates] type: 'SET_DESTINATION', query: 'the bus stop',
43 [Copy candidates] assert.deepEqual(parseNavIntent('exit gate', initialNavigationState), {
44 [Copy candidates] type: 'SET_DESTINATION', query: 'exit gate',
46 [Copy candidates] assert.deepEqual(parseNavIntent('take me to exit gate', initialNavigationState), {
47 [Copy candidates] type: 'SET_DESTINATION', query: 'exit gate',
49 [Copy candidates] assert.deepEqual(parseNavIntent('take me emergency ward', initialNavigationState), {
50 [Copy candidates] type: 'SET_DESTINATION', query: 'emergency ward',
52 [Copy candidates] assert.deepEqual(parseNavIntent('navigate to the pharmacy', initialNavigationState), {
53 [Copy candidates] type: 'SET_DESTINATION', query: 'the pharmacy',
55 [Copy candidates] assert.deepEqual(parseNavIntent('मुझे अस्पताल ले चलो', initialNavigationState), {
58 [Copy candidates] assert.deepEqual(parseNavIntent('मुझे आपातकालीन वार्ड ले चलो', initialNavigationState), {
59 [Copy candidates] type: 'SET_DESTINATION', query: 'आपातकालीन वार्ड',
63 [Copy candidates] test('standalone voice exits silence speech without cancelling navigation', () => {
64 [Copy candidates] for (const phrase of ['stop', 'exit', 'quiet', 'रुकें', 'रुको', 'थांबा', 'शांत', 'चुप', 'बाहर निकलें', 'निकास']) {
68 [Copy candidates] for (const phrase of ['please stop here', 'exit gate', 'quiet pharmacy']) {
75 [Copy candidates] test('navigation cancellation phrases cancel active navigation only', () => {
76 [Copy candidates] for (const phrase of ['cancel', 'stop navigation', 'cancel navigation', 'नेविगेशन बंद करो']) {
84 [Copy candidates] test('clear task-help requests do not trigger SOS', () => {
86 [Copy candidates] 'help me find a pharmacy',
87 [Copy candidates] 'can you help me find a pharmacy',
88 [Copy candidates] 'please help me find a pharmacy',
89 [Copy candidates] 'help me read the sign',
90 [Copy candidates] 'help me search for a pharmacy',
91 [Copy candidates] 'help me navigate to a pharmacy',
92 [Copy candidates] 'help me go to a pharmacy',
93 [Copy candidates] 'pharmacy ढूंढने में मुझे मदद चाहिए',
99 [Copy candidates] test('distress phrases and danger signals still trigger SOS', () => {
101 [Copy candidates] 'help me', 'please help me', 'help me I fell',
102 [Copy candidates] 'help me find help, I am hurt',
103 [Copy candidates] 'can you help me find a pharmacy, I fell',
104 [Copy candidates] 'please help me search a pharmacy, I am bleeding',
105 [Copy candidates] 'help me navigate to a pharmacy, someone is attacking me',
106 [Copy candidates] 'pharmacy ढूंढने में मुझे मदद चाहिए, बचाओ',
107 [Copy candidates] 'sos', 'emergency', 'I need help while walking',
108 [Copy candidates] 'बचाओ', 'मुझे मदद चाहिए', 'कृपया मेरी मदद करें', 'call police now',
112 [Copy candidates] assert.equal(parseEmergencyCommand('take me to the emergency ward'), null);
113 [Copy candidates] assert.equal(parseEmergencyCommand('take me emergency ward'), null);
114 [Copy candidates] assert.deepEqual(parseNavIntent('take me to the emergency ward', initialNavigationState), {
115 [Copy candidates] type: 'SET_DESTINATION', query: 'the emergency ward',
117 [Copy candidates] assert.equal(parseEmergencyCommand('take me to the emergency ward, help me')?.action, 'triggerSosAlert');
118 [Copy candidates] assert.equal(parseEmergencyCommand('take me to a pharmacy, SOS')?.action, 'triggerSosAlert');
119 [Copy candidates] assert.equal(parseEmergencyCommand('मुझे अस्पताल ले चलो, बचाओ')?.action, 'triggerSosAlert');
120 [Copy candidates] assert.equal(parseEmergencyCommand('मुझे अस्पताल ले चलो, मुझे मदद चाहिए')?.action, 'triggerSosAlert');
121 [Copy candidates] assert.equal(parseEmergencyCommand('open SOS screen')?.action, 'openSosModal');
124 [Copy candidates] test('repeat and status are navigation intents only while navigation is active', () => {
126 [Copy candidates] assert.equal(parseNavIntent('how far', initialNavigationState), null);
128 [Copy candidates] assert.deepEqual(parseNavIntent('how far', navigatingState), { type: 'STATUS' });
129 [Copy candidates] assert.deepEqual(parseNavIntent('कितनी दूर है', confirmingState), { type: 'STATUS' });
134 [Copy candidates] test('yes, no and ordinal choices are state-aware; digit 2 works in CHOOSING', () => {
147 [Copy candidates] ['first one please', 1], ['पहला वाला', 1], ['पहली वाली', 1],
148 [Copy candidates] ['second one please', 2], ['दूसरा वाला', 2], ['दूसरी वाली', 2],
149 [Copy candidates] ['third one please', 3], ['तीसरा वाला', 3], ['तीसरी वाली', 3],
167 [Copy candidates] test('navigate with no destination remains available to the existing mode command', () => {
169 [Copy candidates] assert.equal(voiceCommandProcessor.parseCommand('navigation mode').targetMode, 'navigate');
172 [Copy candidates] test('unrelated questions do not change any navigation state', () => {
180 [Copy candidates] assert.equal(parseNavIntent('what time is it?', state), null, state.status);
185 [Copy candidates] test('machine handles IDLE, SEARCHING, CHOOSING, CONFIRMING, NAVIGATING and ARRIVED', () => {
197 [Copy candidates] assert.equal(confirming.state.selectedPlace?.name, 'Test Pharmacy B');
206 [Locales] language: 'en',
214 [Copy candidates] name: 'Test Pharmacy B',
215 [Copy candidates] area: 'Test Central',
216 [Tuning] distanceMeters: '300',
223 [Tuning] progressMeters: 10,
224 [Tuning] remainingMeters: 290,
225 [Copy candidates] currentInstruction: 'Walk north.',
234 [Copy candidates] test('SOS during CHOOSING does not consume or mutate navigation state', () => {
235 [Copy candidates] const transcript = 'take me to pharmacy, help me';
244 [Copy candidates] test('one place result is read back and held for confirmation', () => {
245 [Copy candidates] const searching = reduce(initialNavigationState, { type: 'SET_DESTINATION', query: 'single pharmacy' }).state;
247 [Tuning, Copy candidates] id: 'result-1', name: 'Test Pharmacy A', area: 'Test North', lat: 12, lon: 77, distanceMeters: 120,
251 [Copy candidates] assert.equal(confirming.state.selectedPlace?.name, 'Test Pharmacy A');
252 [Tuning] assert.equal(confirming.effects[0].type === 'speak' && confirming.effects[0].values?.distanceMeters, '120');
256 [Copy candidates] test('late results after cancel or a newer search are ignored', () => {
271 [Copy candidates] test('cancel invalidates an in-flight route response and stops route state', () => {
287 [Locales] language: 'en',
291 [Copy candidates] test('location failures return to IDLE with a specific spoken reason', () => {
311 [Copy candidates] test('place search calls the resolved backend and returns its real-result shape', async () => {
313 [Geography, Tuning, Copy candidates] id: 'N-123', name: 'Pune Pharmacy', area: 'Pune', lat: 18.52, lon: 73.85, distanceMeters: 350,
316 [Geography, Tuning] const results = await searchPlaces('फार्मेसी', { lat: 18.52, lon: 73.85 }, {
317 [Network] resolveBackendUrl: async () => 'http://backend.test:5001',
327 [Geography, Tuning] assert.equal(requestUrl?.searchParams.get('lat'), '18.52');
328 [Geography, Tuning] assert.equal(requestUrl?.searchParams.get('lon'), '73.85');
332 [Copy candidates] test('no nearby Photon results are treated as an empty result set for spoken feedback', async () => {
333 [Geography, Tuning] const results = await searchPlaces('pharmacy', { lat: 18.52, lon: 73.85 }, {
334 [Network] resolveBackendUrl: async () => 'http://backend.test:5001',
337 [Copy candidates] error: { code: 'NO_NEARBY_PLACE_FOUND', message: 'No nearby place found.' },
343 [Copy candidates] test('confirmed destination posts a localized route request and parses Valhalla data', async () => {
347 [Tuning] distanceMeters: 300,
349 [Geography, Tuning] shape: [{ lat: 18.52, lon: 73.85 }, { lat: 18.521, lon: 73.851 }],
351 [Copy candidates] instruction: 'Turn left.',
359 [Geography, Tuning] { lat: 18.52, lon: 73.85 },
360 [Geography, Tuning] { lat: 18.521, lon: 73.851 },
361 [Locales] 'hi',
363 [Network] resolveBackendUrl: async () => 'http://backend.test:5001',
374 [Geography, Tuning] origin: { lat: 18.52, lon: 73.85 },
375 [Geography, Tuning] destination: { lat: 18.521, lon: 73.851 },
376 [Locales] language: 'hi',
380 [Locales, Tuning] requestWalkingRoute({ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, 'en', {
381 [Network] resolveBackendUrl: async () => 'http://backend.test:5001',
384 [Tuning, Copy candidates] error: { code: 'ROUTE_TOO_LONG', message: 'This walking route is longer than 10 kilometers.' },
391 [Copy candidates] test('location acquisition reports disabled services, denied permission and timeout', async () => {
395 [Geography, Tuning] getCurrentPositionAsync: async () => ({ coords: { latitude: 18.52, longitude: 73.85 } }),
397 [Geography, Tuning] assert.deepEqual(await getCurrentFix(baseProvider, 3), { lat: 18.52, lon: 73.85 });
413 [Copy candidates] test('recognizes natural direction queries and extracts typed search terms', () => {
414 [Copy candidates] assert.deepEqual(parseNavIntent('directions to central library', initialNavigationState), {
415 [Copy candidates] type: 'SET_DESTINATION', query: 'central library',
417 [Copy candidates] assert.deepEqual(parseNavIntent('how do I get to railway station', initialNavigationState), {
418 [Copy candidates] type: 'SET_DESTINATION', query: 'railway station',
420 [Copy candidates] assert.deepEqual(parseNavIntent('मुझे रेलवे स्टेशन का रास्ता बताओ', initialNavigationState), {
423 [Copy candidates] assert.equal(extractDestinationQuery('get directions to City Hospital'), 'city hospital');
424 [Copy candidates] assert.equal(extractDestinationQuery('City Hospital'), 'City Hospital');
427 [Copy candidates] test('requestRouteOptions parses multiple route suggestions and falls back on 404', async () => {
429 [Geography, Tuning] { lat: 18.52, lon: 73.85 },
430 [Geography, Tuning] { lat: 18.521, lon: 73.851 },
431 [Locales] 'en',
433 [Network] resolveBackendUrl: async () => 'http://backend.test:5001',
436 [Copy candidates] { ...testRoute, id: 'route-1', summaryLabel: 'Via MG Road', tags: ['Fastest'] },
437 [Tuning, Copy candidates] { ...testRoute, distanceMeters: 280, durationSeconds: 260, id: 'route-2', summaryLabel: 'Via FC Road', tags: ['Shortest'] },
~~~~

### frontend/src/services/navigation/navigationMap.test.ts

~~~~text
9 [Copy candidates] name: 'Central Library',
10 [Geography] area: 'Pune',
11 [Geography, Tuning] lat: 18.52,
12 [Geography, Tuning] lon: 73.85,
13 [Tuning] distanceMeters: 400,
17 [Tuning] distanceMeters: 400,
20 [Geography, Tuning] { lat: 18.51, lon: 73.84 },
21 [Geography, Tuning] { lat: 18.52, lon: 73.85 },
24 [Copy candidates] instruction: 'Walk north.',
32 [Copy candidates] test('converts route coordinates from latitude-longitude objects to MapLibre longitude-latitude pairs', () => {
33 [Geography, Tuning] assert.deepEqual(toMapCoordinate({ lat: 18.52, lon: 73.85 }), [73.85, 18.52]);
40 [Geography, Tuning] currentPosition: { lat: 18.515, lon: 73.845 },
49 [Copy candidates] test('map model follows a newly stored reroute and updated current position', () => {
56 [Locales] routeLanguage: 'en' as const,
57 [Geography, Tuning] currentPosition: { lat: 18.515, lon: 73.845 },
61 [Geography, Tuning] origin: { lat: 18.516, lon: 73.846 },
66 [Geography, Tuning] { lat: 18.516, lon: 73.846 },
67 [Geography, Tuning] { lat: 18.518, lon: 73.848 },
68 [Geography, Tuning] { lat: 18.52, lon: 73.85 },
75 [Locales] language: 'en',
76 [Geography, Tuning] currentPosition: { lat: 18.516, lon: 73.846 },
83 [Copy candidates] destinationName: 'Central Library',
87 [Copy candidates] test('map model clears after cancellation and outside navigate mode', () => {
93 [Locales] routeLanguage: 'en' as const,
101 [Copy candidates] test('interactive map model provides live position in IDLE and candidate pins in CHOOSING', () => {
102 [Geography, Tuning] const idleModel = createInteractiveMapModel(initialNavigationState, { lat: 18.51, lon: 73.84 });
112 [Geography, Tuning] const choosingModel = createInteractiveMapModel(choosing, { lat: 18.51, lon: 73.84 });
123 [Copy candidates] { ...firstRoute, id: 'route-1', summaryLabel: 'Via A', tags: ['Fastest' as const] },
124 [Copy candidates] { ...firstRoute, id: 'route-2', summaryLabel: 'Via B', tags: ['Shortest' as const] },
126 [Geography, Tuning] const previewModel = createInteractiveMapModel(confirming, { lat: 18.51, lon: 73.84, heading: 90 }, routeOpts, 'route-2');
~~~~

### frontend/src/services/navigation/nearbyFacilities.ts

~~~~text
2 [Fixtures and seeds] import { findNearestPuneFacilities, isInPuneRegion } from './puneFacilitiesCatalog';
35 [Copy candidates] { id: 'all', label: 'All Nearby', shortLabel: 'All' },
39 [Copy candidates] { id: 'parking', label: 'Parking Areas', shortLabel: 'Parking' },
43 [Copy candidates] { id: 'bus_stop', label: 'Bus Stops', shortLabel: 'Bus' },
44 [Copy candidates] { id: 'railway_station', label: 'Railway Stations', shortLabel: 'Train' },
45 [Copy candidates] { id: 'public_building', label: 'Public Buildings', shortLabel: 'Public' },
58 [Tuning] Math.sin(dLat / 2) ** 2 +
59 [Tuning] Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
65 [Copy candidates] medical: { query: 'pharmacy clinic', label: 'Medical Facility' },
66 [Copy candidates] restroom: { query: 'toilet restroom', label: 'Restroom' },
67 [Copy candidates] parking: { query: 'parking', label: 'Parking Area' },
70 [Copy candidates] atm: { query: 'atm bank', label: 'ATM / Bank' },
71 [Copy candidates] bus_stop: { query: 'bus stop', label: 'Bus Stop' },
72 [Copy candidates] railway_station: { query: 'railway station', label: 'Railway Station' },
73 [Copy candidates] public_building: { query: 'library post office town hall', label: 'Public Building' },
88 [Tuning] hospital: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"~"^(hospital|clinic)$"];`,
89 [Tuning] medical: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"~"^(pharmacy|doctors|clinic|hospital)$"];`,
90 [Tuning] restroom: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"="toilets"];`,
91 [Tuning] parking: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"="parking"];`,
92 [Tuning] restaurant: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"="restaurant"];`,
93 [Tuning] cafe: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"="cafe"];`,
94 [Tuning] atm: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"~"^(atm|bank)$"];`,
95 [Tuning] bus_stop: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["highway"="bus_stop"];`,
96 [Tuning] railway_station: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["railway"~"^(station|halt)$"];`,
97 [Tuning] public_building: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"~"^(townhall|post_office|library|police|courthouse)$"];`,
99 [Tuning, Copy candidates] const ql = `[out:json][timeout:6];(${queries.map((q) => clauses[q]).join('')});out center 40;`;
100 [Network] const res = await fetch('https://overpass-api.de/api/interpreter', {
128 [Tuning] const key = `${cat}|${name.toLowerCase()}|${lat.toFixed(4)},${lon.toFixed(4)}`;
158 [Network, Tuning] const url = `https://photon.komoot.io/api?q=${encodeURIComponent(meta.query)}&lat=${encodeURIComponent(String(origin.lat))}&lon=${encodeURIComponent(String(origin.lon))}&limit=15`;
169 [Tuning] const lon = Number(coords[0]);
170 [Tuning] const lat = Number(coords[1]);
197 [Tuning] function mergeFacilityResults(primary: NearbyFacility[], secondary: NearbyFacility[], limit = 25): NearbyFacility[] {
201 [Tuning] const key = `${item.category}|${item.name.toLowerCase()}|${item.lat.toFixed(3)},${item.lon.toFixed(3)}`;
207 [Tuning] return out.slice(0, limit);
213 [Tuning] radiusMeters = 1500,
220 [Tuning] ? findNearestPuneFacilities(origin, category, Math.max(radiusMeters, 5000), 25)
222 [Tuning] const timeoutMs = dependencies.timeoutMs ?? (puneMatches.length > 0 ? 2000 : 10000);
242 [Copy candidates] throw new Error('Invalid nearby facilities payload');
~~~~

### frontend/src/services/navigation/placeSearch.ts

~~~~text
46 [Tuning] timeoutMs = 12000,
73 [Tuning] if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
74 [Tuning] !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
106 [Tuning] const h = Math.sin(dLat / 2) ** 2 +
107 [Tuning] Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
120 [Network] const url = `https://photon.komoot.io/api?q=${encodeURIComponent(query.trim())}` +
121 [Tuning] `&lat=${encodeURIComponent(String(location.lat))}&lon=${encodeURIComponent(String(location.lon))}&limit=15`;
127 [Copy candidates] if (!response.ok) throw new Error('Place search provider failed.');
136 [Tuning] const lon = Number(coords[0]);
137 [Tuning] const lat = Number(coords[1]);
170 [Tuning] const timeoutMs = dependencies.timeoutMs ?? 12000;
190 [Copy candidates] throw new Error('Place search returned invalid JSON.');
197 [Copy candidates] throw new Error(typeof error?.message === 'string' ? error.message : 'Place search failed. Please try again.');
202 [Copy candidates] throw new Error('Place search returned invalid place data.');
207 [Tuning] return searchPhotonDirect(query, location, dependencies.radiusMeters ?? 10000, timeoutMs);
~~~~

### frontend/src/services/navigation/puneFacilitiesCatalog.ts

~~~~text
2 [Fixtures and seeds] import type { FacilityCategory, NearbyFacility } from './nearbyFacilities';
4 [Fixtures and seeds] export interface PuneFacilitySeed {
5 [Fixtures and seeds] id: string;
6 [Fixtures and seeds] name: string;
7 [Fixtures and seeds] category: Exclude<FacilityCategory, 'all'>;
8 [Fixtures and seeds] categoryLabel: string;
9 [Fixtures and seeds] area: string;
10 [Fixtures and seeds] lat: number;
11 [Fixtures and seeds] lon: number;
12 [Fixtures and seeds] wheelchair: string | null;
13 [Fixtures and seeds] }
15 [Fixtures and seeds] export const PUNE_FACILITIES_CATALOG: PuneFacilitySeed[] = [
16 [Fixtures and seeds] {
17 [Geography, Fixtures and seeds] "id": "pune-hospital-web-sassoon",
18 [Fixtures and seeds, Copy candidates] "name": "Sassoon General Hospital",
19 [Fixtures and seeds] "category": "hospital",
20 [Fixtures and seeds] "categoryLabel": "Hospital",
21 [Geography, Fixtures and seeds, Copy candidates] "area": "Station Road, Agarkar Nagar, Pune",
22 [Geography, Tuning, Fixtures and seeds] "lat": 18.5257,
23 [Geography, Tuning, Fixtures and seeds] "lon": 73.8719,
24 [Fixtures and seeds] "wheelchair": null
25 [Fixtures and seeds] },
26 [Fixtures and seeds] {
27 [Geography, Fixtures and seeds] "id": "pune-hospital-web-noble",
28 [Fixtures and seeds, Copy candidates] "name": "Noble Hospital & Research Centre",
29 [Fixtures and seeds] "category": "hospital",
30 [Fixtures and seeds] "categoryLabel": "Hospital",
31 [Geography, Fixtures and seeds, Copy candidates] "area": "Magarpatta City Road, Hadapsar, Pune",
32 [Geography, Tuning, Fixtures and seeds] "lat": 18.5177,
33 [Geography, Tuning, Fixtures and seeds] "lon": 73.9274,
34 [Fixtures and seeds] "wheelchair": null
35 [Fixtures and seeds] },
36 [Fixtures and seeds] {
37 [Geography, Fixtures and seeds] "id": "pune-restaurant-web-vaishali",
38 [Fixtures and seeds, Copy candidates] "name": "Vaishali Restaurant",
39 [Fixtures and seeds] "category": "restaurant",
40 [Fixtures and seeds] "categoryLabel": "Restaurant",
41 [Geography, Fixtures and seeds, Copy candidates] "area": "FC Road, Shivajinagar, Pune",
42 [Geography, Tuning, Fixtures and seeds] "lat": 18.520833,
43 [Geography, Tuning, Fixtures and seeds] "lon": 73.841111,
44 [Fixtures and seeds] "wheelchair": null
45 [Fixtures and seeds] },
46 [Fixtures and seeds] {
47 [Geography, Fixtures and seeds] "id": "pune-restaurant-web-roopali",
48 [Fixtures and seeds, Copy candidates] "name": "Roopali Restaurant",
49 [Fixtures and seeds] "category": "restaurant",
50 [Fixtures and seeds] "categoryLabel": "Restaurant",
51 [Geography, Fixtures and seeds, Copy candidates] "area": "FC Road, Deccan Gymkhana, Pune",
52 [Geography, Tuning, Fixtures and seeds] "lat": 18.521389,
53 [Geography, Tuning, Fixtures and seeds] "lon": 73.841111,
54 [Fixtures and seeds] "wheelchair": null
55 [Fixtures and seeds] },
56 [Fixtures and seeds] {
57 [Geography, Fixtures and seeds] "id": "pune-cafe-web-german-bakery",
58 [Fixtures and seeds, Copy candidates] "name": "German Bakery",
59 [Fixtures and seeds] "category": "cafe",
60 [Fixtures and seeds] "categoryLabel": "Cafe",
61 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Koregaon Park, Pune",
62 [Geography, Tuning, Fixtures and seeds] "lat": 18.539722,
63 [Geography, Tuning, Fixtures and seeds] "lon": 73.8875,
64 [Fixtures and seeds] "wheelchair": null
65 [Fixtures and seeds] },
66 [Fixtures and seeds] {
67 [Geography, Fixtures and seeds] "id": "pune-restaurant-web-marzorin",
68 [Fixtures and seeds] "name": "Marzorin",
69 [Fixtures and seeds] "category": "restaurant",
70 [Fixtures and seeds] "categoryLabel": "Restaurant",
71 [Geography, Fixtures and seeds, Copy candidates] "area": "MG Road, Camp, Pune",
72 [Geography, Tuning, Fixtures and seeds] "lat": 18.5275,
73 [Geography, Tuning, Fixtures and seeds] "lon": 73.879167,
74 [Fixtures and seeds] "wheelchair": null
75 [Fixtures and seeds] },
76 [Fixtures and seeds] {
77 [Geography, Fixtures and seeds] "id": "pune-restaurant-web-toit",
78 [Geography, Fixtures and seeds, Copy candidates] "name": "Toit Pune",
79 [Fixtures and seeds] "category": "restaurant",
80 [Fixtures and seeds] "categoryLabel": "Restaurant",
81 [Geography, Fixtures and seeds, Copy candidates] "area": "East Avenue, Kalyani Nagar, Pune",
82 [Geography, Tuning, Fixtures and seeds] "lat": 18.553889,
83 [Geography, Tuning, Fixtures and seeds] "lon": 73.905,
84 [Fixtures and seeds] "wheelchair": null
85 [Fixtures and seeds] },
86 [Fixtures and seeds] {
87 [Geography, Fixtures and seeds] "id": "pune-parking-web-pmc",
88 [Fixtures and seeds, Copy candidates] "name": "PMC Building Public Parking",
89 [Fixtures and seeds] "category": "parking",
90 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
91 [Geography, Fixtures and seeds, Copy candidates] "area": "Congress House Road, Shivajinagar, Pune",
92 [Geography, Tuning, Fixtures and seeds] "lat": 18.5196,
93 [Geography, Tuning, Fixtures and seeds] "lon": 73.8554,
94 [Fixtures and seeds] "wheelchair": null
95 [Fixtures and seeds] },
96 [Fixtures and seeds] {
97 [Geography, Fixtures and seeds] "id": "pune-parking-web-modiganapati",
98 [Fixtures and seeds, Copy candidates] "name": "Modi Ganapati Multi-Level Parking",
99 [Fixtures and seeds] "category": "parking",
100 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
101 [Geography, Fixtures and seeds, Copy candidates] "area": "Narayan Peth, Pune",
102 [Geography, Tuning, Fixtures and seeds] "lat": 18.5148,
103 [Geography, Tuning, Fixtures and seeds] "lon": 73.8521,
104 [Fixtures and seeds] "wheelchair": null
105 [Fixtures and seeds] },
106 [Fixtures and seeds] {
107 [Geography, Fixtures and seeds] "id": "pune-parking-web-shaniwarwada",
108 [Fixtures and seeds, Copy candidates] "name": "Shaniwar Wada Public Parking",
109 [Fixtures and seeds] "category": "parking",
110 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
111 [Geography, Fixtures and seeds, Copy candidates] "area": "Shaniwar Peth, Pune",
112 [Geography, Tuning, Fixtures and seeds] "lat": 18.5202,
113 [Geography, Tuning, Fixtures and seeds] "lon": 73.8559,
114 [Fixtures and seeds] "wheelchair": null
115 [Fixtures and seeds] },
116 [Fixtures and seeds] {
117 [Geography, Fixtures and seeds] "id": "pune-parking-web-sarasbaug",
118 [Fixtures and seeds, Copy candidates] "name": "Sarasbaug Parking Lot",
119 [Fixtures and seeds] "category": "parking",
120 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
121 [Geography, Fixtures and seeds] "area": "Sarasbaug, Swargate, Pune",
122 [Geography, Tuning, Fixtures and seeds] "lat": 18.5022,
123 [Geography, Tuning, Fixtures and seeds] "lon": 73.8535,
124 [Fixtures and seeds] "wheelchair": null
125 [Fixtures and seeds] },
126 [Fixtures and seeds] {
127 [Geography, Fixtures and seeds] "id": "pune-parking-web-camp",
128 [Fixtures and seeds, Copy candidates] "name": "Tukaramsheth Shinde Parking Lot",
129 [Fixtures and seeds] "category": "parking",
130 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
131 [Geography, Fixtures and seeds, Copy candidates] "area": "Camp, Pune Station Approach, Pune",
132 [Geography, Tuning, Fixtures and seeds] "lat": 18.523,
133 [Geography, Tuning, Fixtures and seeds] "lon": 73.8785,
134 [Fixtures and seeds] "wheelchair": null
135 [Fixtures and seeds] },
136 [Fixtures and seeds] {
137 [Geography, Fixtures and seeds] "id": "pune-parking-web-punestn",
138 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune Railway Station Parking",
139 [Fixtures and seeds] "category": "parking",
140 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
141 [Geography, Fixtures and seeds, Copy candidates] "area": "Pune Railway Station, Pune",
142 [Geography, Tuning, Fixtures and seeds] "lat": 18.5289,
143 [Geography, Tuning, Fixtures and seeds] "lon": 73.8743,
144 [Fixtures and seeds] "wheelchair": null
145 [Fixtures and seeds] },
146 [Fixtures and seeds] {
147 [Geography, Fixtures and seeds] "id": "pune-parking-web-swargate",
148 [Fixtures and seeds, Copy candidates] "name": "Swargate Multimodal Hub Parking",
149 [Fixtures and seeds] "category": "parking",
150 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
151 [Geography, Fixtures and seeds] "area": "Swargate, Pune",
152 [Geography, Tuning, Fixtures and seeds] "lat": 18.4996,
153 [Geography, Tuning, Fixtures and seeds] "lon": 73.8578,
154 [Fixtures and seeds] "wheelchair": null
155 [Fixtures and seeds] },
156 [Fixtures and seeds] {
157 [Geography, Fixtures and seeds] "id": "pune-parking-web-shivajinagar",
158 [Fixtures and seeds, Copy candidates] "name": "Shivajinagar Station Parking",
159 [Fixtures and seeds] "category": "parking",
160 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
161 [Geography, Fixtures and seeds] "area": "Shivajinagar, Pune",
162 [Geography, Tuning, Fixtures and seeds] "lat": 18.5327,
163 [Geography, Tuning, Fixtures and seeds] "lon": 73.8496,
164 [Fixtures and seeds] "wheelchair": null
165 [Fixtures and seeds] },
166 [Fixtures and seeds] {
167 [Geography, Fixtures and seeds] "id": "pune-parking-web-vanaz",
168 [Fixtures and seeds, Copy candidates] "name": "Vanaz Metro Parking",
169 [Fixtures and seeds] "category": "parking",
170 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
171 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Kothrud, Pune",
172 [Geography, Tuning, Fixtures and seeds] "lat": 18.5085,
173 [Geography, Tuning, Fixtures and seeds] "lon": 73.7932,
174 [Fixtures and seeds] "wheelchair": null
175 [Fixtures and seeds] },
176 [Fixtures and seeds] {
177 [Geography, Fixtures and seeds] "id": "pune-restroom-web-punestn",
178 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune Station Public Restroom",
179 [Fixtures and seeds] "category": "restroom",
180 [Fixtures and seeds] "categoryLabel": "Restroom",
181 [Geography, Fixtures and seeds, Copy candidates] "area": "Pune Railway Station, Agarkar Nagar, Pune",
182 [Geography, Tuning, Fixtures and seeds] "lat": 18.5289,
183 [Geography, Tuning, Fixtures and seeds] "lon": 73.8743,
184 [Fixtures and seeds] "wheelchair": null
185 [Fixtures and seeds] },
186 [Fixtures and seeds] {
187 [Geography, Fixtures and seeds] "id": "pune-restroom-web-shivajinagar",
188 [Fixtures and seeds, Copy candidates] "name": "Shivajinagar Hub Public Restroom",
189 [Fixtures and seeds] "category": "restroom",
190 [Fixtures and seeds] "categoryLabel": "Restroom",
191 [Geography, Fixtures and seeds, Copy candidates] "area": "Shivajinagar Bus & Metro Stand, Pune",
192 [Geography, Tuning, Fixtures and seeds] "lat": 18.5327,
193 [Geography, Tuning, Fixtures and seeds] "lon": 73.8496,
194 [Fixtures and seeds] "wheelchair": null
195 [Fixtures and seeds] },
196 [Fixtures and seeds] {
197 [Geography, Fixtures and seeds] "id": "pune-restroom-web-vanaz",
198 [Fixtures and seeds, Copy candidates] "name": "Vanaz Metro Public Restroom",
199 [Fixtures and seeds] "category": "restroom",
200 [Fixtures and seeds] "categoryLabel": "Restroom",
201 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Kothrud, Pune",
202 [Geography, Tuning, Fixtures and seeds] "lat": 18.5085,
203 [Geography, Tuning, Fixtures and seeds] "lon": 73.7932,
204 [Fixtures and seeds] "wheelchair": null
205 [Fixtures and seeds] },
206 [Fixtures and seeds] {
207 [Geography, Fixtures and seeds] "id": "pune-railway-web-vanaz",
208 [Fixtures and seeds, Copy candidates] "name": "Vanaz Metro Station",
209 [Fixtures and seeds] "category": "railway_station",
210 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
211 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Kothrud, Pune",
212 [Geography, Tuning, Fixtures and seeds] "lat": 18.5085,
213 [Geography, Tuning, Fixtures and seeds] "lon": 73.7932,
214 [Fixtures and seeds] "wheelchair": null
215 [Fixtures and seeds] },
216 [Fixtures and seeds] {
217 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-v-[REDACTED phone]",
218 [Fixtures and seeds, Copy candidates] "name": "Ruby Hall Clinic",
219 [Fixtures and seeds] "category": "hospital",
220 [Fixtures and seeds] "categoryLabel": "Hospital",
221 [Geography, Fixtures and seeds, Copy candidates] "area": "Bund Garden Road, Somwar Peth, Pune",
222 [Geography, Tuning, Fixtures and seeds] "lat": 18.532718,
223 [Geography, Tuning, Fixtures and seeds] "lon": 73.877749,
224 [Fixtures and seeds] "wheelchair": null
225 [Fixtures and seeds] },
226 [Fixtures and seeds] {
227 [Geography, Fixtures and seeds] "id": "pune-hospital-v-207872391",
228 [Fixtures and seeds, Copy candidates] "name": "Deenanath Mangeshkar Hospital",
229 [Fixtures and seeds] "category": "hospital",
230 [Fixtures and seeds] "categoryLabel": "Hospital",
231 [Geography, Fixtures and seeds, Copy candidates] "area": "Maai Mangeshkar Path, Erandwane, Pune",
232 [Geography, Tuning, Fixtures and seeds] "lat": 18.501854,
233 [Geography, Tuning, Fixtures and seeds] "lon": 73.832798,
234 [Fixtures and seeds] "wheelchair": null
235 [Fixtures and seeds] },
236 [Fixtures and seeds] {
237 [Geography, Fixtures and seeds] "id": "pune-hospital-v-331500153",
238 [Fixtures and seeds, Copy candidates] "name": "Jehangir Hospital",
239 [Fixtures and seeds] "category": "hospital",
240 [Fixtures and seeds] "categoryLabel": "Hospital",
241 [Geography, Fixtures and seeds, Copy candidates] "area": "Bund Garden Road, Somwar Peth, Pune",
242 [Geography, Tuning, Fixtures and seeds] "lat": 18.530344,
243 [Geography, Tuning, Fixtures and seeds] "lon": 73.87665,
244 [Fixtures and seeds] "wheelchair": null
245 [Fixtures and seeds] },
246 [Fixtures and seeds] {
247 [Geography, Fixtures and seeds] "id": "pune-hospital-v-215075307",
248 [Fixtures and seeds, Copy candidates] "name": "KEM Hospital",
249 [Fixtures and seeds] "category": "hospital",
250 [Fixtures and seeds] "categoryLabel": "Hospital",
251 [Geography, Fixtures and seeds, Copy candidates] "area": "Jawaharlal Nehru Marg, Somwar Peth, Pune",
252 [Geography, Tuning, Fixtures and seeds] "lat": 18.520149,
253 [Geography, Tuning, Fixtures and seeds] "lon": 73.867025,
254 [Fixtures and seeds] "wheelchair": null
255 [Fixtures and seeds] },
256 [Fixtures and seeds] {
257 [Geography, Fixtures and seeds] "id": "pune-hospital-v-218422372",
258 [Fixtures and seeds, Copy candidates] "name": "Sahyadri Hospital",
259 [Fixtures and seeds] "category": "hospital",
260 [Fixtures and seeds] "categoryLabel": "Hospital",
261 [Geography, Fixtures and seeds, Copy candidates] "area": "Karve Road, Deccan Gymkhana, Pune",
262 [Geography, Tuning, Fixtures and seeds] "lat": 18.512973,
263 [Geography, Tuning, Fixtures and seeds] "lon": 73.839248,
264 [Fixtures and seeds] "wheelchair": null
265 [Fixtures and seeds] },
266 [Fixtures and seeds] {
267 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-v-[REDACTED phone]",
268 [Fixtures and seeds, Copy candidates] "name": "Bharati Vidyapeeth Dental College and Hospital",
269 [Fixtures and seeds] "category": "hospital",
270 [Fixtures and seeds] "categoryLabel": "Hospital",
271 [Geography, Fixtures and seeds, Copy candidates] "area": "Mediacal College Road, Katraj, Pune",
272 [Geography, Tuning, Fixtures and seeds] "lat": 18.457239,
273 [Geography, Tuning, Fixtures and seeds] "lon": 73.855026,
274 [Fixtures and seeds] "wheelchair": null
275 [Fixtures and seeds] },
276 [Fixtures and seeds] {
277 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-v-[REDACTED phone]",
278 [Fixtures and seeds, Copy candidates] "name": "Jupiter Hospital",
279 [Fixtures and seeds] "category": "hospital",
280 [Fixtures and seeds] "categoryLabel": "Hospital",
281 [Geography, Fixtures and seeds, Copy candidates] "area": "Pimple Nilakh Road, Baner, Pune",
282 [Geography, Tuning, Fixtures and seeds] "lat": 18.565664,
283 [Geography, Tuning, Fixtures and seeds] "lon": 73.786009,
284 [Fixtures and seeds] "wheelchair": null
285 [Fixtures and seeds] },
286 [Fixtures and seeds] {
287 [Geography, Fixtures and seeds] "id": "pune-hospital-13644813722",
288 [Fixtures and seeds, Copy candidates] "name": "Dr. Arundhati kale sidhaye's Vision Eye Center",
289 [Fixtures and seeds] "category": "hospital",
290 [Fixtures and seeds] "categoryLabel": "Hospital",
291 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Karve Nagar, Pune",
292 [Geography, Tuning, Fixtures and seeds] "lat": 18.508043,
293 [Geography, Tuning, Fixtures and seeds] "lon": 73.805956,
294 [Fixtures and seeds] "wheelchair": null
295 [Fixtures and seeds] },
296 [Fixtures and seeds] {
297 [Geography, Fixtures and seeds] "id": "pune-hospital-255661295",
298 [Geography, Fixtures and seeds, Copy candidates] "name": "Sanjeevan Hospital, Pune",
299 [Fixtures and seeds] "category": "hospital",
300 [Fixtures and seeds] "categoryLabel": "Hospital",
301 [Geography, Fixtures and seeds, Copy candidates] "area": "Kashibai Amrutrao Khilare Path, Erandwane, Pune",
302 [Geography, Tuning, Fixtures and seeds] "lat": 18.510011,
303 [Geography, Tuning, Fixtures and seeds] "lon": 73.837042,
304 [Fixtures and seeds] "wheelchair": null
305 [Fixtures and seeds] },
306 [Fixtures and seeds] {
307 [Geography, Fixtures and seeds] "id": "pune-hospital-5364499",
308 [Geography, Fixtures and seeds, Copy candidates] "name": "Vinayak Hospital warje pune",
309 [Fixtures and seeds] "category": "hospital",
310 [Fixtures and seeds] "categoryLabel": "Hospital",
311 [Geography, Fixtures and seeds, Copy candidates] "area": "Warje Atul Nagar Road, Warje, Pune",
312 [Geography, Tuning, Fixtures and seeds] "lat": 18.485684,
313 [Geography, Tuning, Fixtures and seeds] "lon": 73.796739,
314 [Fixtures and seeds] "wheelchair": null
315 [Fixtures and seeds] },
316 [Fixtures and seeds] {
317 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
318 [Geography, Fixtures and seeds, Copy candidates] "name": "Krishna Hospital, Pune",
319 [Fixtures and seeds] "category": "hospital",
320 [Fixtures and seeds] "categoryLabel": "Hospital",
321 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Erandwane, Pune",
322 [Geography, Tuning, Fixtures and seeds] "lat": 18.509206,
323 [Geography, Tuning, Fixtures and seeds] "lon": 73.81282,
324 [Fixtures and seeds] "wheelchair": null
325 [Fixtures and seeds] },
326 [Fixtures and seeds] {
327 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
328 [Geography, Fixtures and seeds, Copy candidates] "name": "Naik Hospital, Pune",
329 [Fixtures and seeds] "category": "hospital",
330 [Fixtures and seeds] "categoryLabel": "Hospital",
331 [Geography, Fixtures and seeds, Copy candidates] "area": "Jedhe Prasad Road, Guruwar Peth, Pune",
332 [Geography, Tuning, Fixtures and seeds] "lat": 18.510288,
333 [Geography, Tuning, Fixtures and seeds] "lon": 73.859469,
334 [Fixtures and seeds] "wheelchair": null
335 [Fixtures and seeds] },
336 [Fixtures and seeds] {
337 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
338 [Geography, Fixtures and seeds, Copy candidates] "name": "Shreeyash Hospital, Pune",
339 [Fixtures and seeds] "category": "hospital",
340 [Fixtures and seeds] "categoryLabel": "Hospital",
341 [Geography, Fixtures and seeds, Copy candidates] "area": "Deccan Gymkhana Road, Deccan Gymkhana, Pune",
342 [Geography, Tuning, Fixtures and seeds] "lat": 18.515567,
343 [Geography, Tuning, Fixtures and seeds] "lon": 73.841867,
344 [Fixtures and seeds] "wheelchair": null
345 [Fixtures and seeds] },
346 [Fixtures and seeds] {
347 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
348 [Geography, Fixtures and seeds, Copy candidates] "name": "Samarth Hospital, Pune",
349 [Fixtures and seeds] "category": "hospital",
350 [Fixtures and seeds] "categoryLabel": "Hospital",
351 [Geography, Fixtures and seeds, Copy candidates] "area": "Ganesh Path, Somwar Peth, Pune",
352 [Geography, Tuning, Fixtures and seeds] "lat": 18.519523,
353 [Geography, Tuning, Fixtures and seeds] "lon": 73.862059,
354 [Fixtures and seeds] "wheelchair": null
355 [Fixtures and seeds] },
356 [Fixtures and seeds] {
357 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
358 [Geography, Fixtures and seeds, Copy candidates] "name": "Chatrapati Shivray Hospital Pune",
359 [Fixtures and seeds] "category": "hospital",
360 [Fixtures and seeds] "categoryLabel": "Hospital",
361 [Geography, Fixtures and seeds, Copy candidates] "area": "Kn Studio Road, Ward 15, Pune",
362 [Geography, Tuning, Fixtures and seeds] "lat": 18.562385,
363 [Geography, Tuning, Fixtures and seeds] "lon": 73.89658,
364 [Fixtures and seeds] "wheelchair": null
365 [Fixtures and seeds] },
366 [Fixtures and seeds] {
367 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
368 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune City Eye Hospital",
369 [Fixtures and seeds] "category": "hospital",
370 [Fixtures and seeds] "categoryLabel": "Hospital",
371 [Geography, Fixtures and seeds, Copy candidates] "area": "Bund Garden Road, Somwar Peth, Pune",
372 [Geography, Tuning, Fixtures and seeds] "lat": 18.529863,
373 [Geography, Tuning, Fixtures and seeds] "lon": 73.876087,
374 [Fixtures and seeds] "wheelchair": null
375 [Fixtures and seeds] },
376 [Fixtures and seeds] {
377 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
378 [Geography, Fixtures and seeds, Copy candidates] "name": "Purandare Hospital, Pune",
379 [Fixtures and seeds] "category": "hospital",
380 [Fixtures and seeds] "categoryLabel": "Hospital",
381 [Geography, Fixtures and seeds, Copy candidates] "area": "Shivaji Road, Swargate, Pune",
382 [Geography, Tuning, Fixtures and seeds] "lat": 18.502292,
383 [Geography, Tuning, Fixtures and seeds] "lon": 73.858665,
384 [Fixtures and seeds] "wheelchair": null
385 [Fixtures and seeds] },
386 [Fixtures and seeds] {
387 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
388 [Geography, Fixtures and seeds, Copy candidates] "name": "Zenith Hospital, Pune",
389 [Fixtures and seeds] "category": "hospital",
390 [Fixtures and seeds] "categoryLabel": "Hospital",
391 [Geography, Fixtures and seeds, Copy candidates] "area": "Solapur Road, Pune",
392 [Geography, Tuning, Fixtures and seeds] "lat": 18.502588,
393 [Geography, Tuning, Fixtures and seeds] "lon": 73.92948,
394 [Fixtures and seeds] "wheelchair": null
395 [Fixtures and seeds] },
396 [Fixtures and seeds] {
397 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
398 [Geography, Fixtures and seeds] "name": "K. K. Hospital - Pune",
399 [Fixtures and seeds] "category": "hospital",
400 [Fixtures and seeds] "categoryLabel": "Hospital",
401 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane Number 6, Kharadi, Pune",
402 [Geography, Tuning, Fixtures and seeds] "lat": 18.56263,
403 [Geography, Tuning, Fixtures and seeds] "lon": 73.938148,
404 [Fixtures and seeds] "wheelchair": null
405 [Fixtures and seeds] },
406 [Fixtures and seeds] {
407 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
408 [Geography, Fixtures and seeds, Copy candidates] "name": "Rakshak Hospital, Pune",
409 [Fixtures and seeds] "category": "hospital",
410 [Fixtures and seeds] "categoryLabel": "Hospital",
411 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane Number 5, Kharadi, Pune",
412 [Geography, Tuning, Fixtures and seeds] "lat": 18.562871,
413 [Geography, Tuning, Fixtures and seeds] "lon": 73.937743,
414 [Fixtures and seeds] "wheelchair": null
415 [Fixtures and seeds] },
416 [Fixtures and seeds] {
417 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
418 [Geography, Fixtures and seeds, Copy candidates] "name": "Lodha Hospital, Pune",
419 [Fixtures and seeds] "category": "hospital",
420 [Fixtures and seeds] "categoryLabel": "Hospital",
421 [Geography, Fixtures and seeds, Copy candidates] "area": "2nd Service Road, Warje, Pune",
422 [Geography, Tuning, Fixtures and seeds] "lat": 18.483365,
423 [Geography, Tuning, Fixtures and seeds] "lon": 73.800407,
424 [Fixtures and seeds] "wheelchair": null
425 [Fixtures and seeds] },
426 [Fixtures and seeds] {
427 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
428 [Fixtures and seeds, Copy candidates] "name": "EKANSHI MULTISPECIALITY HOSPITAL",
429 [Fixtures and seeds] "category": "hospital",
430 [Fixtures and seeds] "categoryLabel": "Hospital",
431 [Geography, Fixtures and seeds, Copy candidates] "area": "Handewadi Road, Krushna Nagar, Pune",
432 [Geography, Tuning, Fixtures and seeds] "lat": 18.472769,
433 [Geography, Tuning, Fixtures and seeds] "lon": 73.931651,
434 [Fixtures and seeds] "wheelchair": null
435 [Fixtures and seeds] },
436 [Fixtures and seeds] {
437 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
438 [Fixtures and seeds, Copy candidates] "name": "Vinod Memorial Multispeciality Hospital",
439 [Fixtures and seeds] "category": "hospital",
440 [Fixtures and seeds] "categoryLabel": "Hospital",
441 [Geography, Fixtures and seeds, Copy candidates] "area": "Sant Dyaneshwar Marg, Ward 3, Pune",
442 [Geography, Tuning, Fixtures and seeds] "lat": 18.573212,
443 [Geography, Tuning, Fixtures and seeds] "lon": 73.877472,
444 [Fixtures and seeds] "wheelchair": null
445 [Fixtures and seeds] },
446 [Fixtures and seeds] {
447 [Geography, Fixtures and seeds] "id": "pune-hospital-10172977882",
448 [Fixtures and seeds, Copy candidates] "name": "WEST VALLEY MULTISPECIALITY HOSPITAL PVT LTD",
449 [Fixtures and seeds] "category": "hospital",
450 [Fixtures and seeds] "categoryLabel": "Hospital",
451 [Geography, Fixtures and seeds, Copy candidates] "area": "Dhole Patil Road, Somwar Peth, Pune",
452 [Geography, Tuning, Fixtures and seeds] "lat": 18.535143,
453 [Geography, Tuning, Fixtures and seeds] "lon": 73.876532,
454 [Fixtures and seeds] "wheelchair": null
455 [Fixtures and seeds] },
456 [Fixtures and seeds] {
457 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
458 [Fixtures and seeds, Copy candidates] "name": "Sathe Multispeciality Hospital",
459 [Fixtures and seeds] "category": "hospital",
460 [Fixtures and seeds] "categoryLabel": "Hospital",
461 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Karve Nagar, Pune",
462 [Geography, Tuning, Fixtures and seeds] "lat": 18.506787,
463 [Geography, Tuning, Fixtures and seeds] "lon": 73.803734,
464 [Fixtures and seeds] "wheelchair": null
465 [Fixtures and seeds] },
466 [Fixtures and seeds] {
467 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
468 [Fixtures and seeds, Copy candidates] "name": "Thite Multispeciality Hospital",
469 [Fixtures and seeds] "category": "hospital",
470 [Fixtures and seeds] "categoryLabel": "Hospital",
471 [Geography, Fixtures and seeds, Copy candidates] "area": "Nagar Road, Kharadi, Pune",
472 [Geography, Tuning, Fixtures and seeds] "lat": 18.56293,
473 [Geography, Tuning, Fixtures and seeds] "lon": 73.940015,
474 [Fixtures and seeds] "wheelchair": null
475 [Fixtures and seeds] },
476 [Fixtures and seeds] {
477 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
478 [Fixtures and seeds, Copy candidates] "name": "Imax Multispeciality Hospital",
479 [Fixtures and seeds] "category": "hospital",
480 [Fixtures and seeds] "categoryLabel": "Hospital",
481 [Geography, Fixtures and seeds, Copy candidates] "area": "Nagar Road, Pune",
482 [Geography, Tuning, Fixtures and seeds] "lat": 18.582959,
483 [Geography, Tuning, Fixtures and seeds] "lon": 73.986471,
484 [Fixtures and seeds] "wheelchair": null
485 [Fixtures and seeds] },
486 [Fixtures and seeds] {
487 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
488 [Fixtures and seeds, Copy candidates] "name": "Morya Multispeciality Hospital",
489 [Fixtures and seeds] "category": "hospital",
490 [Fixtures and seeds] "categoryLabel": "Hospital",
491 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Vadgaon Budruk, Pune",
492 [Geography, Tuning, Fixtures and seeds] "lat": 18.46439,
493 [Geography, Tuning, Fixtures and seeds] "lon": 73.815313,
494 [Fixtures and seeds] "wheelchair": null
495 [Fixtures and seeds] },
496 [Fixtures and seeds] {
497 [Geography, Fixtures and seeds] "id": "pune-hospital-10303969823",
498 [Fixtures and seeds, Copy candidates] "name": "Namo Multispeciality Hospital",
499 [Fixtures and seeds] "category": "hospital",
500 [Fixtures and seeds] "categoryLabel": "Hospital",
501 [Geography, Fixtures and seeds, Copy candidates] "area": "Gangadham - Shatrunjay Road, Kondhwa, Pune",
502 [Geography, Tuning, Fixtures and seeds] "lat": 18.45681,
503 [Geography, Tuning, Fixtures and seeds] "lon": 73.878437,
504 [Fixtures and seeds] "wheelchair": null
505 [Fixtures and seeds] },
506 [Fixtures and seeds] {
507 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
508 [Fixtures and seeds, Copy candidates] "name": "Jeevandhara Multispeciality Hospital",
509 [Fixtures and seeds] "category": "hospital",
510 [Fixtures and seeds] "categoryLabel": "Hospital",
511 [Geography, Fixtures and seeds, Copy candidates] "area": "Satara Road, Katraj, Pune",
512 [Geography, Tuning, Fixtures and seeds] "lat": 18.449126,
513 [Geography, Tuning, Fixtures and seeds] "lon": 73.857768,
514 [Fixtures and seeds] "wheelchair": null
515 [Fixtures and seeds] },
516 [Fixtures and seeds] {
517 [Geography, Fixtures and seeds] "id": "pune-hospital-11993232411",
518 [Fixtures and seeds, Copy candidates] "name": "Pulse Multispeciality Hospital",
519 [Fixtures and seeds] "category": "hospital",
520 [Fixtures and seeds] "categoryLabel": "Hospital",
521 [Geography, Fixtures and seeds, Copy candidates] "area": "Katraj - Dehu Road Bypass, Vadgaon Budruk, Pune",
522 [Geography, Tuning, Fixtures and seeds] "lat": 18.459505,
523 [Geography, Tuning, Fixtures and seeds] "lon": 73.823309,
524 [Fixtures and seeds] "wheelchair": null
525 [Fixtures and seeds] },
526 [Fixtures and seeds] {
527 [Geography, Fixtures and seeds] "id": "pune-hospital-13594692099",
528 [Fixtures and seeds, Copy candidates] "name": "Anuja Multispeciality Hospital",
529 [Fixtures and seeds] "category": "hospital",
530 [Fixtures and seeds] "categoryLabel": "Hospital",
531 [Geography, Fixtures and seeds, Copy candidates] "area": "Dhayari Road, Pune",
532 [Geography, Tuning, Fixtures and seeds] "lat": 18.447759,
533 [Geography, Tuning, Fixtures and seeds] "lon": 73.810635,
534 [Fixtures and seeds] "wheelchair": null
535 [Fixtures and seeds] },
536 [Fixtures and seeds] {
537 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
538 [Fixtures and seeds, Copy candidates] "name": "Care Multispeciality Hospital",
539 [Fixtures and seeds] "category": "hospital",
540 [Fixtures and seeds] "categoryLabel": "Hospital",
541 [Geography, Fixtures and seeds, Copy candidates] "area": "Nagar Road, Pune",
542 [Geography, Tuning, Fixtures and seeds] "lat": 18.581328,
543 [Geography, Tuning, Fixtures and seeds] "lon": 73.985162,
544 [Fixtures and seeds] "wheelchair": null
545 [Fixtures and seeds] },
546 [Fixtures and seeds] {
547 [Geography, Fixtures and seeds] "id": "pune-hospital-820943382",
548 [Fixtures and seeds, Copy candidates] "name": "Apple Multispeciality Hospital",
549 [Fixtures and seeds] "category": "hospital",
550 [Fixtures and seeds] "categoryLabel": "Hospital",
551 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Pune",
552 [Geography, Tuning, Fixtures and seeds] "lat": 18.498663,
553 [Geography, Tuning, Fixtures and seeds] "lon": 73.737686,
554 [Fixtures and seeds] "wheelchair": null
555 [Fixtures and seeds] },
556 [Fixtures and seeds] {
557 [Geography, Fixtures and seeds] "id": "pune-hospital-359926124",
558 [Fixtures and seeds, Copy candidates] "name": "ADITYA BIRLA MULTISPECIALITY HOSPITAL",
559 [Fixtures and seeds] "category": "hospital",
560 [Fixtures and seeds] "categoryLabel": "Hospital",
561 [Geography, Fixtures and seeds, Copy candidates] "area": "Pimple Saudagar-Pimpri Link Road, Rahatani, Pune",
562 [Geography, Tuning, Fixtures and seeds] "lat": 18.608121,
563 [Geography, Tuning, Fixtures and seeds] "lon": 73.800842,
564 [Fixtures and seeds] "wheelchair": null
565 [Fixtures and seeds] },
566 [Fixtures and seeds] {
567 [Geography, Fixtures and seeds] "id": "pune-hospital-359483734",
568 [Fixtures and seeds, Copy candidates] "name": "SevaDharm Multispeciality Hospital",
569 [Fixtures and seeds] "category": "hospital",
570 [Fixtures and seeds] "categoryLabel": "Hospital",
571 [Geography, Fixtures and seeds, Copy candidates] "area": "MIDC Road, Pune",
572 [Geography, Tuning, Fixtures and seeds] "lat": 18.654749,
573 [Geography, Tuning, Fixtures and seeds] "lon": 73.839819,
574 [Fixtures and seeds] "wheelchair": null
575 [Fixtures and seeds] },
576 [Fixtures and seeds] {
577 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
578 [Geography, Fixtures and seeds, Copy candidates] "name": "Aditya Eye Clinic, Pune",
579 [Fixtures and seeds] "category": "hospital",
580 [Fixtures and seeds] "categoryLabel": "Hospital",
581 [Geography, Fixtures and seeds, Copy candidates] "area": "Mahatma Gandhi Marg, Pune Cantonment, Pune",
582 [Geography, Tuning, Fixtures and seeds] "lat": 18.516034,
583 [Geography, Tuning, Fixtures and seeds] "lon": 73.879237,
584 [Fixtures and seeds] "wheelchair": null
585 [Fixtures and seeds] },
586 [Fixtures and seeds] {
587 [Geography, Fixtures and seeds] "id": "pune-hospital-10591562594",
588 [Fixtures and seeds, Copy candidates] "name": "Sparsh Clinic",
589 [Fixtures and seeds] "category": "hospital",
590 [Fixtures and seeds] "categoryLabel": "Hospital",
591 [Geography, Fixtures and seeds, Copy candidates] "area": "Kondhwa Main Road, Kondhwa, Pune",
592 [Geography, Tuning, Fixtures and seeds] "lat": 18.46292,
593 [Geography, Tuning, Fixtures and seeds] "lon": 73.890023,
594 [Fixtures and seeds] "wheelchair": null
595 [Fixtures and seeds] },
596 [Fixtures and seeds] {
597 [Geography, Fixtures and seeds] "id": "pune-hospital-13784314517",
598 [Geography, Fixtures and seeds, Copy candidates] "name": "Healing Hands Clinic - Wanowrie, Pune",
599 [Fixtures and seeds] "category": "hospital",
600 [Fixtures and seeds] "categoryLabel": "Hospital",
601 [Geography, Fixtures and seeds, Copy candidates] "area": "Salunkhe Vihar Road, Kondhwa, Pune",
602 [Geography, Tuning, Fixtures and seeds] "lat": 18.481492,
603 [Geography, Tuning, Fixtures and seeds] "lon": 73.901652,
604 [Fixtures and seeds] "wheelchair": null
605 [Fixtures and seeds] },
606 [Fixtures and seeds] {
607 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
608 [Geography, Fixtures and seeds, Copy candidates] "name": "Asian Ortho - Spine Clinic Aundh Pune",
609 [Fixtures and seeds] "category": "hospital",
610 [Fixtures and seeds] "categoryLabel": "Hospital",
611 [Geography, Fixtures and seeds, Copy candidates] "area": "Cosmopolitan Lane, Aundh, Pune",
612 [Geography, Tuning, Fixtures and seeds] "lat": 18.555359,
613 [Geography, Tuning, Fixtures and seeds] "lon": 73.809525,
614 [Fixtures and seeds] "wheelchair": null
615 [Fixtures and seeds] },
616 [Fixtures and seeds] {
617 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-hospital-[REDACTED phone]",
618 [Geography, Fixtures and seeds, Copy candidates] "name": "Jeevan Sadhana Clinic - Pune",
619 [Fixtures and seeds] "category": "hospital",
620 [Fixtures and seeds] "categoryLabel": "Hospital",
621 [Geography, Fixtures and seeds, Copy candidates] "area": "Karve Road, Erandwane, Pune",
622 [Geography, Tuning, Fixtures and seeds] "lat": 18.505219,
623 [Geography, Tuning, Fixtures and seeds] "lon": 73.82402,
624 [Fixtures and seeds] "wheelchair": null
625 [Fixtures and seeds] },
626 [Fixtures and seeds] {
627 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
628 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Fatima Nagar)",
629 [Fixtures and seeds] "category": "medical",
630 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
631 [Geography, Fixtures and seeds, Copy candidates] "area": "Solapur Road, Fatima Nagar, Pune",
632 [Geography, Tuning, Fixtures and seeds] "lat": 18.506394,
633 [Geography, Tuning, Fixtures and seeds] "lon": 73.899074,
634 [Fixtures and seeds] "wheelchair": null
635 [Fixtures and seeds] },
636 [Fixtures and seeds] {
637 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
638 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Erandwane)",
639 [Fixtures and seeds] "category": "medical",
640 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
641 [Geography, Fixtures and seeds, Copy candidates] "area": "Dr. Ketkar Path, Erandwane, Pune",
642 [Geography, Tuning, Fixtures and seeds] "lat": 18.517157,
643 [Geography, Tuning, Fixtures and seeds] "lon": 73.833949,
644 [Fixtures and seeds] "wheelchair": null
645 [Fixtures and seeds] },
646 [Fixtures and seeds] {
647 [Geography, Fixtures and seeds] "id": "pune-medical-10013273577",
648 [Fixtures and seeds, Copy candidates] "name": "Apollo pharmacy (Vishal Nagar)",
649 [Fixtures and seeds] "category": "medical",
650 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
651 [Geography, Fixtures and seeds, Copy candidates] "area": "Wakad Road, Vishal Nagar, Pune",
652 [Geography, Tuning, Fixtures and seeds] "lat": 18.588622,
653 [Geography, Tuning, Fixtures and seeds] "lon": 73.781998,
654 [Fixtures and seeds] "wheelchair": null
655 [Fixtures and seeds] },
656 [Fixtures and seeds] {
657 [Geography, Fixtures and seeds] "id": "pune-medical-13920500451",
658 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Baner)",
659 [Fixtures and seeds] "category": "medical",
660 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
661 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
662 [Geography, Tuning, Fixtures and seeds] "lat": 18.564435,
663 [Geography, Tuning, Fixtures and seeds] "lon": 73.775043,
664 [Fixtures and seeds] "wheelchair": null
665 [Fixtures and seeds] },
666 [Fixtures and seeds] {
667 [Geography, Fixtures and seeds] "id": "pune-medical-11088744073",
668 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Aundh)",
669 [Fixtures and seeds] "category": "medical",
670 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
671 [Geography, Fixtures and seeds, Copy candidates] "area": "Ramchandra Gayakwad Path, Aundh, Pune",
672 [Geography, Tuning, Fixtures and seeds] "lat": 18.560209,
673 [Geography, Tuning, Fixtures and seeds] "lon": 73.804741,
674 [Fixtures and seeds] "wheelchair": null
675 [Fixtures and seeds] },
676 [Fixtures and seeds] {
677 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
678 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Somwar Peth)",
679 [Fixtures and seeds] "category": "medical",
680 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
681 [Geography, Fixtures and seeds, Copy candidates] "area": "Rajarshi Shahu Maharaj Path, Somwar Peth, Pune",
682 [Geography, Tuning, Fixtures and seeds] "lat": 18.535777,
683 [Geography, Tuning, Fixtures and seeds] "lon": 73.876245,
684 [Fixtures and seeds] "wheelchair": null
685 [Fixtures and seeds] },
686 [Fixtures and seeds] {
687 [Geography, Fixtures and seeds] "id": "pune-medical-14023876018",
688 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Ghorpuri)",
689 [Fixtures and seeds] "category": "medical",
690 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
691 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Ghorpuri, Pune",
692 [Geography, Tuning, Fixtures and seeds] "lat": 18.539398,
693 [Geography, Tuning, Fixtures and seeds] "lon": 73.89862,
694 [Fixtures and seeds] "wheelchair": null
695 [Fixtures and seeds] },
696 [Fixtures and seeds] {
697 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
698 [Fixtures and seeds, Copy candidates] "name": "Apollo Pharmacy (Wakad)",
699 [Fixtures and seeds] "category": "medical",
700 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
701 [Geography, Fixtures and seeds, Copy candidates] "area": "Rambhau Kalate path, Wakad, Pune",
702 [Geography, Tuning, Fixtures and seeds] "lat": 18.596196,
703 [Geography, Tuning, Fixtures and seeds] "lon": 73.772089,
704 [Fixtures and seeds] "wheelchair": null
705 [Fixtures and seeds] },
706 [Fixtures and seeds] {
707 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
708 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (road)",
709 [Fixtures and seeds] "category": "medical",
710 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
711 [Geography, Fixtures and seeds] "area": "road, Pune",
712 [Geography, Tuning, Fixtures and seeds] "lat": 18.590605,
713 [Geography, Tuning, Fixtures and seeds] "lon": 73.967224,
714 [Fixtures and seeds] "wheelchair": null
715 [Fixtures and seeds] },
716 [Fixtures and seeds] {
717 [Geography, Fixtures and seeds] "id": "pune-medical-13762832051",
718 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Baner)",
719 [Fixtures and seeds] "category": "medical",
720 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
721 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
722 [Geography, Tuning, Fixtures and seeds] "lat": 18.558509,
723 [Geography, Tuning, Fixtures and seeds] "lon": 73.792299,
724 [Fixtures and seeds] "wheelchair": null
725 [Fixtures and seeds] },
726 [Fixtures and seeds] {
727 [Geography, Fixtures and seeds] "id": "pune-medical-11561312661",
728 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Aundh)",
729 [Fixtures and seeds] "category": "medical",
730 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
731 [Geography, Fixtures and seeds, Copy candidates] "area": "Nagras Road, Aundh, Pune",
732 [Geography, Tuning, Fixtures and seeds] "lat": 18.56556,
733 [Geography, Tuning, Fixtures and seeds] "lon": 73.806352,
734 [Fixtures and seeds] "wheelchair": null
735 [Fixtures and seeds] },
736 [Fixtures and seeds] {
737 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
738 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Aundh)",
739 [Fixtures and seeds] "category": "medical",
740 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
741 [Geography, Fixtures and seeds, Copy candidates] "area": "ITI Road, Aundh, Pune",
742 [Geography, Tuning, Fixtures and seeds] "lat": 18.560365,
743 [Geography, Tuning, Fixtures and seeds] "lon": 73.809374,
744 [Fixtures and seeds] "wheelchair": null
745 [Fixtures and seeds] },
746 [Fixtures and seeds] {
747 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
748 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (More Wasti)",
749 [Fixtures and seeds] "category": "medical",
750 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
751 [Geography, Fixtures and seeds, Copy candidates] "area": "Spine Road, More Wasti, Pune",
752 [Geography, Tuning, Fixtures and seeds] "lat": 18.665243,
753 [Geography, Tuning, Fixtures and seeds] "lon": 73.807968,
754 [Fixtures and seeds] "wheelchair": null
755 [Fixtures and seeds] },
756 [Fixtures and seeds] {
757 [Geography, Fixtures and seeds] "id": "pune-medical-11140231596",
758 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Nigdi)",
759 [Fixtures and seeds] "category": "medical",
760 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
761 [Geography, Fixtures and seeds, Copy candidates] "area": "Svatantryaveer Savarkar Path, Nigdi, Pune",
762 [Geography, Tuning, Fixtures and seeds] "lat": 18.655553,
763 [Geography, Tuning, Fixtures and seeds] "lon": 73.773441,
764 [Fixtures and seeds] "wheelchair": null
765 [Fixtures and seeds] },
766 [Fixtures and seeds] {
767 [Geography, Fixtures and seeds] "id": "pune-medical-11508100532",
768 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Shinde Wasti MIDC Road)",
769 [Fixtures and seeds] "category": "medical",
770 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
771 [Geography, Fixtures and seeds, Copy candidates] "area": "Shinde Wasti MIDC Road, Pune",
772 [Geography, Tuning, Fixtures and seeds] "lat": 18.648231,
773 [Geography, Tuning, Fixtures and seeds] "lon": 73.751075,
774 [Fixtures and seeds] "wheelchair": null
775 [Fixtures and seeds] },
776 [Fixtures and seeds] {
777 [Geography, Fixtures and seeds] "id": "pune-medical-10743366796",
778 [Fixtures and seeds, Copy candidates] "name": "Wellness forever (Pimple Saudagar)",
779 [Fixtures and seeds] "category": "medical",
780 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
781 [Geography, Fixtures and seeds, Copy candidates] "area": "Rahatani Road, Pimple Saudagar, Pune",
782 [Geography, Tuning, Fixtures and seeds] "lat": 18.595618,
783 [Geography, Tuning, Fixtures and seeds] "lon": 73.788104,
784 [Fixtures and seeds] "wheelchair": null
785 [Fixtures and seeds] },
786 [Fixtures and seeds] {
787 [Geography, Fixtures and seeds] "id": "pune-medical-10599713020",
788 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Blue Ridge Town)",
789 [Fixtures and seeds] "category": "medical",
790 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
791 [Geography, Fixtures and seeds, Copy candidates] "area": "Blue Ridge Road, Blue Ridge Town, Pune",
792 [Geography, Tuning, Fixtures and seeds] "lat": 18.579794,
793 [Geography, Tuning, Fixtures and seeds] "lon": 73.735898,
794 [Fixtures and seeds] "wheelchair": null
795 [Fixtures and seeds] },
796 [Fixtures and seeds] {
797 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
798 [Fixtures and seeds, Copy candidates] "name": "Wellness Forever (Wakad)",
799 [Fixtures and seeds] "category": "medical",
800 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
801 [Geography, Fixtures and seeds, Copy candidates] "area": "Rambhau Kalate path, Wakad, Pune",
802 [Geography, Tuning, Fixtures and seeds] "lat": 18.595558,
803 [Geography, Tuning, Fixtures and seeds] "lon": 73.768883,
804 [Fixtures and seeds] "wheelchair": null
805 [Fixtures and seeds] },
806 [Fixtures and seeds] {
807 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
808 [Fixtures and seeds, Copy candidates] "name": "Platinum Medical Store",
809 [Fixtures and seeds] "category": "medical",
810 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
811 [Geography, Fixtures and seeds, Copy candidates] "area": "Pancard Club Road, Baner, Pune",
812 [Geography, Tuning, Fixtures and seeds] "lat": 18.558572,
813 [Geography, Tuning, Fixtures and seeds] "lon": 73.777643,
814 [Fixtures and seeds] "wheelchair": null
815 [Fixtures and seeds] },
816 [Fixtures and seeds] {
817 [Geography, Fixtures and seeds] "id": "pune-medical-359570259",
818 [Fixtures and seeds, Copy candidates] "name": "AIMS Medical Store",
819 [Fixtures and seeds] "category": "medical",
820 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
821 [Geography, Fixtures and seeds, Copy candidates] "area": "AIMS Road, Aundh, Pune",
822 [Geography, Tuning, Fixtures and seeds] "lat": 18.562883,
823 [Geography, Tuning, Fixtures and seeds] "lon": 73.810535,
824 [Fixtures and seeds] "wheelchair": null
825 [Fixtures and seeds] },
826 [Fixtures and seeds] {
827 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
828 [Fixtures and seeds, Copy candidates] "name": "Apple medical store",
829 [Fixtures and seeds] "category": "medical",
830 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
831 [Geography, Fixtures and seeds, Copy candidates] "area": "Uttamnagar road, Bavdhan Budruk, Pune",
832 [Geography, Tuning, Fixtures and seeds] "lat": 18.52199,
833 [Geography, Tuning, Fixtures and seeds] "lon": 73.765509,
834 [Fixtures and seeds] "wheelchair": null
835 [Fixtures and seeds] },
836 [Fixtures and seeds] {
837 [Geography, Fixtures and seeds] "id": "pune-medical-13380877933",
838 [Fixtures and seeds, Copy candidates] "name": "Mauli Genric Medical Store",
839 [Fixtures and seeds] "category": "medical",
840 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
841 [Geography, Fixtures and seeds, Copy candidates] "area": "Ganesh Nagar Road Bopkhel Road, Ganesh Nagar, Pune",
842 [Geography, Tuning, Fixtures and seeds] "lat": 18.588387,
843 [Geography, Tuning, Fixtures and seeds] "lon": 73.862447,
844 [Fixtures and seeds] "wheelchair": null
845 [Fixtures and seeds] },
846 [Fixtures and seeds] {
847 [Geography, Fixtures and seeds] "id": "pune-medical-13380880733",
848 [Fixtures and seeds, Copy candidates] "name": "Girnar Medical Store",
849 [Fixtures and seeds] "category": "medical",
850 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
851 [Geography, Fixtures and seeds, Copy candidates] "area": "Mudaliar Road, Somwar Peth, Pune",
852 [Geography, Tuning, Fixtures and seeds] "lat": 18.520313,
853 [Geography, Tuning, Fixtures and seeds] "lon": 73.864194,
854 [Fixtures and seeds] "wheelchair": null
855 [Fixtures and seeds] },
856 [Fixtures and seeds] {
857 [Geography, Fixtures and seeds] "id": "pune-medical-11811102805",
858 [Fixtures and seeds, Copy candidates] "name": "Maa Bhawani Medical Store",
859 [Fixtures and seeds] "category": "medical",
860 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
861 [Geography, Fixtures and seeds, Copy candidates] "area": "Mundhwa Road, Mundhwa, Pune",
862 [Geography, Tuning, Fixtures and seeds] "lat": 18.533821,
863 [Geography, Tuning, Fixtures and seeds] "lon": 73.929992,
864 [Fixtures and seeds] "wheelchair": null
865 [Fixtures and seeds] },
866 [Fixtures and seeds] {
867 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
868 [Fixtures and seeds, Copy candidates] "name": "Prime Medical General Store",
869 [Fixtures and seeds] "category": "medical",
870 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
871 [Geography, Fixtures and seeds, Copy candidates] "area": "Samartha Path, Karve Nagar, Pune",
872 [Geography, Tuning, Fixtures and seeds] "lat": 18.492998,
873 [Geography, Tuning, Fixtures and seeds] "lon": 73.825634,
874 [Fixtures and seeds] "wheelchair": null
875 [Fixtures and seeds] },
876 [Fixtures and seeds] {
877 [Geography, Fixtures and seeds] "id": "pune-medical-12040210202",
878 [Fixtures and seeds, Copy candidates] "name": "R K Medical Store",
879 [Fixtures and seeds] "category": "medical",
880 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
881 [Geography, Fixtures and seeds, Copy candidates] "area": "Pancard Club Road, Baner, Pune",
882 [Geography, Tuning, Fixtures and seeds] "lat": 18.559186,
883 [Geography, Tuning, Fixtures and seeds] "lon": 73.779255,
884 [Fixtures and seeds] "wheelchair": null
885 [Fixtures and seeds] },
886 [Fixtures and seeds] {
887 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-medical-[REDACTED phone]",
888 [Fixtures and seeds, Copy candidates] "name": "Shridutt Medical Store",
889 [Fixtures and seeds] "category": "medical",
890 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
891 [Geography, Fixtures and seeds, Copy candidates] "area": "Wakad Road, Vishal Nagar, Pune",
892 [Geography, Tuning, Fixtures and seeds] "lat": 18.587837,
893 [Geography, Tuning, Fixtures and seeds] "lon": 73.78408,
894 [Fixtures and seeds] "wheelchair": null
895 [Fixtures and seeds] },
896 [Fixtures and seeds] {
897 [Geography, Fixtures and seeds] "id": "pune-medical-359537135",
898 [Fixtures and seeds, Copy candidates] "name": "Hirai Sitai Medical store",
899 [Fixtures and seeds] "category": "medical",
900 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
901 [Geography, Fixtures and seeds, Copy candidates] "area": "Hinjawadi Road, Wakad Chowk, Pune",
902 [Geography, Tuning, Fixtures and seeds] "lat": 18.589819,
903 [Geography, Tuning, Fixtures and seeds] "lon": 73.751778,
904 [Fixtures and seeds] "wheelchair": null
905 [Fixtures and seeds] },
906 [Fixtures and seeds] {
907 [Geography, Fixtures and seeds] "id": "pune-medical-10690004202",
908 [Fixtures and seeds, Copy candidates] "name": "Wellness Medical Store",
909 [Fixtures and seeds] "category": "medical",
910 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
911 [Geography, Fixtures and seeds, Copy candidates] "area": "Ravet Village Road, Nigdi, Pune",
912 [Geography, Tuning, Fixtures and seeds] "lat": 18.643642,
913 [Geography, Tuning, Fixtures and seeds] "lon": 73.753979,
914 [Fixtures and seeds] "wheelchair": null
915 [Fixtures and seeds] },
916 [Fixtures and seeds] {
917 [Geography, Fixtures and seeds] "id": "pune-medical-10586157632",
918 [Fixtures and seeds, Copy candidates] "name": "Shivsai Medical Store",
919 [Fixtures and seeds] "category": "medical",
920 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
921 [Geography, Fixtures and seeds, Copy candidates] "area": "Gahunje - Mukai Chowk Kiwale - Ravet Road, Pune",
922 [Geography, Tuning, Fixtures and seeds] "lat": 18.657489,
923 [Geography, Tuning, Fixtures and seeds] "lon": 73.722353,
924 [Fixtures and seeds] "wheelchair": null
925 [Fixtures and seeds] },
926 [Fixtures and seeds] {
927 [Geography, Fixtures and seeds] "id": "pune-medical-10790276614",
928 [Fixtures and seeds, Copy candidates] "name": "Prime medical and general store",
929 [Fixtures and seeds] "category": "medical",
930 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
931 [Geography, Fixtures and seeds, Copy candidates] "area": "Sakhare Vasti Road, Hinjawadi, Pune",
932 [Geography, Tuning, Fixtures and seeds] "lat": 18.590439,
933 [Geography, Tuning, Fixtures and seeds] "lon": 73.740689,
934 [Fixtures and seeds] "wheelchair": null
935 [Fixtures and seeds] },
936 [Fixtures and seeds] {
937 [Geography, Fixtures and seeds] "id": "pune-medical-10660530642",
938 [Fixtures and seeds, Copy candidates] "name": "Smart Care Medical Store",
939 [Fixtures and seeds] "category": "medical",
940 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
941 [Geography, Fixtures and seeds, Copy candidates] "area": "Rajyog Colony Road, Nigdi, Pune",
942 [Geography, Tuning, Fixtures and seeds] "lat": 18.644332,
943 [Geography, Tuning, Fixtures and seeds] "lon": 73.757041,
944 [Fixtures and seeds] "wheelchair": null
945 [Fixtures and seeds] },
946 [Fixtures and seeds] {
947 [Geography, Fixtures and seeds] "id": "pune-medical-13404196986",
948 [Fixtures and seeds, Copy candidates] "name": "Shivsai Medical & General store",
949 [Fixtures and seeds] "category": "medical",
950 [Fixtures and seeds, Copy candidates] "categoryLabel": "Medical Facility",
951 [Geography, Fixtures and seeds, Copy candidates] "area": "Gahunje - Mukai Chowk Kiwale - Ravet Road, Pune",
952 [Geography, Tuning, Fixtures and seeds] "lat": 18.658068,
953 [Geography, Tuning, Fixtures and seeds] "lon": 73.721516,
954 [Fixtures and seeds] "wheelchair": null
955 [Fixtures and seeds] },
956 [Fixtures and seeds] {
957 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restroom-v-[REDACTED phone]",
958 [Fixtures and seeds, Copy candidates] "name": "Sulabh Shauchalaya Sankul",
959 [Fixtures and seeds] "category": "restroom",
960 [Fixtures and seeds] "categoryLabel": "Restroom",
961 [Geography, Fixtures and seeds, Copy candidates] "area": "Congress Bhavan Path, Mangalwar Peth, Pune",
962 [Geography, Tuning, Fixtures and seeds] "lat": 18.523169,
963 [Geography, Tuning, Fixtures and seeds] "lon": 73.854766,
964 [Fixtures and seeds] "wheelchair": null
965 [Fixtures and seeds] },
966 [Fixtures and seeds] {
967 [Geography, Fixtures and seeds] "id": "pune-restroom-v-13429998538",
968 [Fixtures and seeds, Copy candidates] "name": "Swargate Public Restroom",
969 [Fixtures and seeds] "category": "restroom",
970 [Fixtures and seeds] "categoryLabel": "Restroom",
971 [Geography, Fixtures and seeds, Copy candidates] "area": "Swargate MSRTC Bus Stand Road, Swargate, Pune",
972 [Geography, Tuning, Fixtures and seeds] "lat": 18.499977,
973 [Geography, Tuning, Fixtures and seeds] "lon": 73.859029,
974 [Fixtures and seeds] "wheelchair": null
975 [Fixtures and seeds] },
976 [Fixtures and seeds] {
977 [Geography, Fixtures and seeds] "id": "pune-restroom-v-53272975",
978 [Fixtures and seeds, Copy candidates] "name": "Sarasbaug Public Restroom",
979 [Fixtures and seeds] "category": "restroom",
980 [Fixtures and seeds] "categoryLabel": "Restroom",
981 [Geography, Fixtures and seeds] "area": "Swargate, Pune",
982 [Geography, Tuning, Fixtures and seeds] "lat": 18.500495,
983 [Geography, Tuning, Fixtures and seeds] "lon": 73.852904,
984 [Fixtures and seeds] "wheelchair": null
985 [Fixtures and seeds] },
986 [Fixtures and seeds] {
987 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restroom-v-[REDACTED phone]",
988 [Fixtures and seeds, Copy candidates] "name": "Sambhaji Park Public Restroom",
989 [Fixtures and seeds] "category": "restroom",
990 [Fixtures and seeds] "categoryLabel": "Restroom",
991 [Geography, Fixtures and seeds, Copy candidates] "area": "Shaniwar Peth, Pune",
992 [Geography, Tuning, Fixtures and seeds] "lat": 18.520666,
993 [Geography, Tuning, Fixtures and seeds] "lon": 73.847215,
994 [Fixtures and seeds] "wheelchair": null
995 [Fixtures and seeds] },
996 [Fixtures and seeds] {
997 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restroom-v-[REDACTED phone]",
998 [Fixtures and seeds, Copy candidates] "name": "Shaniwar Wada Public Restroom",
999 [Fixtures and seeds] "category": "restroom",
1000 [Fixtures and seeds] "categoryLabel": "Restroom",
1001 [Geography, Fixtures and seeds, Copy candidates] "area": "Shivaji Road, Kasba Peth, Pune",
1002 [Geography, Tuning, Fixtures and seeds] "lat": 18.519383,
1003 [Geography, Tuning, Fixtures and seeds] "lon": 73.855357,
1004 [Fixtures and seeds] "wheelchair": null
1005 [Fixtures and seeds] },
1006 [Fixtures and seeds] {
1007 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restroom-v-[REDACTED phone]",
1008 [Fixtures and seeds, Copy candidates] "name": "Kamala Nehru Park Public Restroom",
1009 [Fixtures and seeds] "category": "restroom",
1010 [Fixtures and seeds] "categoryLabel": "Restroom",
1011 [Geography, Fixtures and seeds, Copy candidates] "area": "Deccan Gymkhana, Pune",
1012 [Geography, Tuning, Fixtures and seeds] "lat": 18.517196,
1013 [Geography, Tuning, Fixtures and seeds] "lon": 73.834846,
1014 [Fixtures and seeds] "wheelchair": null
1015 [Fixtures and seeds] },
1016 [Fixtures and seeds] {
1017 [Geography, Fixtures and seeds] "id": "pune-parking-v-217431357",
1018 [Fixtures and seeds, Copy candidates] "name": "Jangli Maharaj Path Parking",
1019 [Fixtures and seeds] "category": "parking",
1020 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
1021 [Geography, Fixtures and seeds, Copy candidates] "area": "Jangli Maharaj Path, Deccan Gymkhana, Pune",
1022 [Geography, Tuning, Fixtures and seeds] "lat": 18.519123,
1023 [Geography, Tuning, Fixtures and seeds] "lon": 73.845096,
1024 [Fixtures and seeds] "wheelchair": null
1025 [Fixtures and seeds] },
1026 [Fixtures and seeds] {
1027 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-parking-v-[REDACTED phone]",
1028 [Fixtures and seeds, Copy candidates] "name": "FC Road Parking",
1029 [Fixtures and seeds] "category": "parking",
1030 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
1031 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Krushna Gokhale Path, Deccan Gymkhana, Pune",
1032 [Geography, Tuning, Fixtures and seeds] "lat": 18.522094,
1033 [Geography, Tuning, Fixtures and seeds] "lon": 73.841219,
1034 [Fixtures and seeds] "wheelchair": null
1035 [Fixtures and seeds] },
1036 [Fixtures and seeds] {
1037 [Geography, Fixtures and seeds] "id": "pune-parking-v-169256025",
1038 [Fixtures and seeds, Copy candidates] "name": "Phoenix Avenue of Stars Parking",
1039 [Fixtures and seeds] "category": "parking",
1040 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
1041 [Geography, Fixtures and seeds, Copy candidates] "area": "Viman Nagar Road, Ward 12, Pune",
1042 [Geography, Tuning, Fixtures and seeds] "lat": 18.562043,
1043 [Geography, Tuning, Fixtures and seeds] "lon": 73.916663,
1044 [Fixtures and seeds] "wheelchair": null
1045 [Fixtures and seeds] },
1046 [Fixtures and seeds] {
1047 [Geography, Fixtures and seeds] "id": "pune-parking-v-168423947",
1048 [Fixtures and seeds, Copy candidates] "name": "Kumar Pacific Mall Parking",
1049 [Fixtures and seeds] "category": "parking",
1050 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
1051 [Geography, Fixtures and seeds, Copy candidates] "area": "Jagannath Shankarsheth Marg, Mukund Nagar, Pune",
1052 [Geography, Tuning, Fixtures and seeds] "lat": 18.501249,
1053 [Geography, Tuning, Fixtures and seeds] "lon": 73.872373,
1054 [Fixtures and seeds] "wheelchair": null
1055 [Fixtures and seeds] },
1056 [Fixtures and seeds] {
1057 [Geography, Fixtures and seeds] "id": "pune-parking-v-5351394",
1058 [Fixtures and seeds, Copy candidates] "name": "Westend Mall Parking",
1059 [Fixtures and seeds] "category": "parking",
1060 [Fixtures and seeds, Copy candidates] "categoryLabel": "Parking Area",
1061 [Geography, Fixtures and seeds, Copy candidates] "area": "Mahadji Shinde Marg, Aundh, Pune",
1062 [Geography, Tuning, Fixtures and seeds] "lat": 18.561655,
1063 [Geography, Tuning, Fixtures and seeds] "lon": 73.806819,
1064 [Fixtures and seeds] "wheelchair": null
1065 [Fixtures and seeds] },
1066 [Fixtures and seeds] {
1067 [Geography, Fixtures and seeds] "id": "pune-restaurant-v-11370975969",
1068 [Fixtures and seeds, Copy candidates] "name": "Durvankur Dining Hall",
1069 [Fixtures and seeds] "category": "restaurant",
1070 [Fixtures and seeds] "categoryLabel": "Restaurant",
1071 [Geography, Fixtures and seeds, Copy candidates] "area": "Lokmanya Tilak Marg, Navi Peth, Pune",
1072 [Geography, Tuning, Fixtures and seeds] "lat": 18.51069,
1073 [Geography, Tuning, Fixtures and seeds] "lon": 73.846116,
1074 [Fixtures and seeds] "wheelchair": null
1075 [Fixtures and seeds] },
1076 [Fixtures and seeds] {
1077 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-v-[REDACTED phone]",
1078 [Fixtures and seeds, Copy candidates] "name": "Sujata Mastani",
1079 [Fixtures and seeds] "category": "restaurant",
1080 [Fixtures and seeds] "categoryLabel": "Restaurant",
1081 [Geography, Fixtures and seeds, Copy candidates] "area": "Ravjimama Kondhakar Path, Shukrawar Peth, Pune",
1082 [Geography, Tuning, Fixtures and seeds] "lat": 18.511737,
1083 [Geography, Tuning, Fixtures and seeds] "lon": 73.852053,
1084 [Fixtures and seeds] "wheelchair": null
1085 [Fixtures and seeds] },
1086 [Fixtures and seeds] {
1087 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-v-[REDACTED phone]",
1088 [Fixtures and seeds, Copy candidates] "name": "Malaka Spice",
1089 [Fixtures and seeds] "category": "restaurant",
1090 [Fixtures and seeds] "categoryLabel": "Restaurant",
1091 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane 5, Ghorpuri, Pune",
1092 [Geography, Tuning, Fixtures and seeds] "lat": 18.537433,
1093 [Geography, Tuning, Fixtures and seeds] "lon": 73.897337,
1094 [Fixtures and seeds] "wheelchair": null
1095 [Fixtures and seeds] },
1096 [Fixtures and seeds] {
1097 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-v-[REDACTED phone]",
1098 [Fixtures and seeds, Copy candidates] "name": "Barbeque Nation",
1099 [Fixtures and seeds] "category": "restaurant",
1100 [Fixtures and seeds] "categoryLabel": "Restaurant",
1101 [Geography, Fixtures and seeds, Copy candidates] "area": "Palace View Road, Kalyani Nagar, Pune",
1102 [Geography, Tuning, Fixtures and seeds] "lat": 18.552494,
1103 [Geography, Tuning, Fixtures and seeds] "lon": 73.899794,
1104 [Fixtures and seeds] "wheelchair": null
1105 [Fixtures and seeds] },
1106 [Fixtures and seeds] {
1107 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-v-[REDACTED phone]",
1108 [Fixtures and seeds, Copy candidates] "name": "Mainland China",
1109 [Fixtures and seeds] "category": "restaurant",
1110 [Fixtures and seeds] "categoryLabel": "Restaurant",
1111 [Geography, Fixtures and seeds, Copy candidates] "area": "Bharatiya Vidyabhavan Marg, Model Colony, Pune",
1112 [Geography, Tuning, Fixtures and seeds] "lat": 18.531427,
1113 [Geography, Tuning, Fixtures and seeds] "lon": 73.829361,
1114 [Fixtures and seeds] "wheelchair": null
1115 [Fixtures and seeds] },
1116 [Fixtures and seeds] {
1117 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-[REDACTED phone]",
1118 [Fixtures and seeds, Copy candidates] "name": "Four Seasons Restaurant & Bar",
1119 [Fixtures and seeds] "category": "restaurant",
1120 [Fixtures and seeds] "categoryLabel": "Restaurant",
1121 [Geography, Fixtures and seeds, Copy candidates] "area": "Narayandas Nagindas Gandhi Path, Erandwane, Pune",
1122 [Geography, Tuning, Fixtures and seeds] "lat": 18.503674,
1123 [Geography, Tuning, Fixtures and seeds] "lon": 73.821561,
1124 [Fixtures and seeds] "wheelchair": null
1125 [Fixtures and seeds] },
1126 [Fixtures and seeds] {
1127 [Geography, Fixtures and seeds] "id": "pune-restaurant-14092938401",
1128 [Fixtures and seeds, Copy candidates] "name": "Flaverse multicuisine restaurant",
1129 [Fixtures and seeds] "category": "restaurant",
1130 [Fixtures and seeds] "categoryLabel": "Restaurant",
1131 [Geography, Fixtures and seeds, Copy candidates] "area": "Gandhibhavan Road, Karve Nagar, Pune",
1132 [Geography, Tuning, Fixtures and seeds] "lat": 18.495451,
1133 [Geography, Tuning, Fixtures and seeds] "lon": 73.811371,
1134 [Fixtures and seeds] "wheelchair": null
1135 [Fixtures and seeds] },
1136 [Fixtures and seeds] {
1137 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-[REDACTED phone]",
1138 [Fixtures and seeds, Copy candidates] "name": "Sudit Su's Chinese Restaurant",
1139 [Fixtures and seeds] "category": "restaurant",
1140 [Fixtures and seeds] "categoryLabel": "Restaurant",
1141 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane 3, Karve Nagar, Pune",
1142 [Geography, Tuning, Fixtures and seeds] "lat": 18.49517,
1143 [Geography, Tuning, Fixtures and seeds] "lon": 73.812367,
1144 [Fixtures and seeds] "wheelchair": null
1145 [Fixtures and seeds] },
1146 [Fixtures and seeds] {
1147 [Geography, Fixtures and seeds] "id": "pune-restaurant-14002239530",
1148 [Fixtures and seeds, Copy candidates] "name": "Acai Kothrud",
1149 [Fixtures and seeds] "category": "restaurant",
1150 [Fixtures and seeds] "categoryLabel": "Restaurant",
1151 [Geography, Fixtures and seeds, Copy candidates] "area": "Uttamchand Mukunddas Gandhi Path, Karve Nagar, Pune",
1152 [Geography, Tuning, Fixtures and seeds] "lat": 18.498898,
1153 [Geography, Tuning, Fixtures and seeds] "lon": 73.820676,
1154 [Fixtures and seeds] "wheelchair": null
1155 [Fixtures and seeds] },
1156 [Fixtures and seeds] {
1157 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-[REDACTED phone]",
1158 [Geography, Fixtures and seeds, Copy candidates] "name": "Toscano Pune Koregaon Park",
1159 [Fixtures and seeds] "category": "restaurant",
1160 [Fixtures and seeds] "categoryLabel": "Restaurant",
1161 [Geography, Fixtures and seeds, Copy candidates] "area": "South Main Road, Ghorpuri, Pune",
1162 [Geography, Tuning, Fixtures and seeds] "lat": 18.532986,
1163 [Geography, Tuning, Fixtures and seeds] "lon": 73.896817,
1164 [Fixtures and seeds] "wheelchair": null
1165 [Fixtures and seeds] },
1166 [Fixtures and seeds] {
1167 [Geography, Fixtures and seeds] "id": "pune-restaurant-11744761288",
1168 [Fixtures and seeds, Copy candidates] "name": "Effingut Koregaon Park",
1169 [Fixtures and seeds] "category": "restaurant",
1170 [Fixtures and seeds] "categoryLabel": "Restaurant",
1171 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane Number 9, Ghorpuri, Pune",
1172 [Geography, Tuning, Fixtures and seeds] "lat": 18.534032,
1173 [Geography, Tuning, Fixtures and seeds] "lon": 73.898504,
1174 [Fixtures and seeds] "wheelchair": null
1175 [Fixtures and seeds] },
1176 [Fixtures and seeds] {
1177 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-[REDACTED phone]",
1178 [Fixtures and seeds, Copy candidates] "name": "The White House Restaurant",
1179 [Fixtures and seeds] "category": "restaurant",
1180 [Fixtures and seeds] "categoryLabel": "Restaurant",
1181 [Geography, Fixtures and seeds, Copy candidates] "area": "Aundh-Baner Link Road, Aundh, Pune",
1182 [Geography, Tuning, Fixtures and seeds] "lat": 18.565356,
1183 [Geography, Tuning, Fixtures and seeds] "lon": 73.799087,
1184 [Fixtures and seeds] "wheelchair": null
1185 [Fixtures and seeds] },
1186 [Fixtures and seeds] {
1187 [Geography, Fixtures and seeds] "id": "pune-restaurant-12871485519",
1188 [Fixtures and seeds, Copy candidates] "name": "Signature Bar and Restaurant",
1189 [Fixtures and seeds] "category": "restaurant",
1190 [Fixtures and seeds] "categoryLabel": "Restaurant",
1191 [Geography, Fixtures and seeds, Copy candidates] "area": "Popatrao Nathuji Kalamkar Path, Baner, Pune",
1192 [Geography, Tuning, Fixtures and seeds] "lat": 18.564484,
1193 [Geography, Tuning, Fixtures and seeds] "lon": 73.783165,
1194 [Fixtures and seeds] "wheelchair": null
1195 [Fixtures and seeds] },
1196 [Fixtures and seeds] {
1197 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-restaurant-[REDACTED phone]",
1198 [Fixtures and seeds, Copy candidates] "name": "Hotel Nilayam Family Restaurant",
1199 [Fixtures and seeds] "category": "restaurant",
1200 [Fixtures and seeds] "categoryLabel": "Restaurant",
1201 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
1202 [Geography, Tuning, Fixtures and seeds] "lat": 18.559645,
1203 [Geography, Tuning, Fixtures and seeds] "lon": 73.790038,
1204 [Fixtures and seeds] "wheelchair": null
1205 [Fixtures and seeds] },
1206 [Fixtures and seeds] {
1207 [Geography, Fixtures and seeds] "id": "pune-restaurant-359809508",
1208 [Fixtures and seeds, Copy candidates] "name": "Green Park Restaurant",
1209 [Fixtures and seeds] "category": "restaurant",
1210 [Fixtures and seeds] "categoryLabel": "Restaurant",
1211 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Aundh, Pune",
1212 [Geography, Tuning, Fixtures and seeds] "lat": 18.550926,
1213 [Geography, Tuning, Fixtures and seeds] "lon": 73.804056,
1214 [Fixtures and seeds] "wheelchair": null
1215 [Fixtures and seeds] },
1216 [Fixtures and seeds] {
1217 [Geography, Fixtures and seeds] "id": "pune-restaurant-13598173720",
1218 [Fixtures and seeds, Copy candidates] "name": "Sindh Colony Baner Road",
1219 [Fixtures and seeds] "category": "restaurant",
1220 [Fixtures and seeds] "categoryLabel": "Restaurant",
1221 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Aundh, Pune",
1222 [Geography, Tuning, Fixtures and seeds] "lat": 18.54813,
1223 [Geography, Tuning, Fixtures and seeds] "lon": 73.814582,
1224 [Fixtures and seeds] "wheelchair": null
1225 [Fixtures and seeds] },
1226 [Fixtures and seeds] {
1227 [Geography, Fixtures and seeds] "id": "pune-restaurant-13629200606",
1228 [Fixtures and seeds, Copy candidates] "name": "Vrundavan Restaurant And SK Mutton Khanaval",
1229 [Fixtures and seeds] "category": "restaurant",
1230 [Fixtures and seeds] "categoryLabel": "Restaurant",
1231 [Geography, Fixtures and seeds, Copy candidates] "area": "Hadapsar - Manjari Road, Gopalpatti, Pune",
1232 [Geography, Tuning, Fixtures and seeds] "lat": 18.504459,
1233 [Geography, Tuning, Fixtures and seeds] "lon": 73.955445,
1234 [Fixtures and seeds] "wheelchair": null
1235 [Fixtures and seeds] },
1236 [Fixtures and seeds] {
1237 [Geography, Fixtures and seeds] "id": "pune-cafe-359811033",
1238 [Fixtures and seeds, Copy candidates] "name": "Comics and Bricks Cafe",
1239 [Fixtures and seeds] "category": "cafe",
1240 [Fixtures and seeds] "categoryLabel": "Cafe",
1241 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Ghorpuri, Pune",
1242 [Geography, Tuning, Fixtures and seeds] "lat": 18.539578,
1243 [Geography, Tuning, Fixtures and seeds] "lon": 73.897543,
1244 [Fixtures and seeds] "wheelchair": null
1245 [Fixtures and seeds] },
1246 [Fixtures and seeds] {
1247 [Geography, Fixtures and seeds] "id": "pune-cafe-11733843877",
1248 [Fixtures and seeds, Copy candidates] "name": "The Burger Barn Cafe",
1249 [Fixtures and seeds] "category": "cafe",
1250 [Fixtures and seeds] "categoryLabel": "Cafe",
1251 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane Number 6/1, Ghorpuri, Pune",
1252 [Geography, Tuning, Fixtures and seeds] "lat": 18.53762,
1253 [Geography, Tuning, Fixtures and seeds] "lon": 73.898815,
1254 [Fixtures and seeds] "wheelchair": null
1255 [Fixtures and seeds] },
1256 [Fixtures and seeds] {
1257 [Geography, Fixtures and seeds] "id": "pune-cafe-10117710443",
1258 [Fixtures and seeds, Copy candidates] "name": "Naughty Angel Cafe",
1259 [Fixtures and seeds] "category": "cafe",
1260 [Fixtures and seeds] "categoryLabel": "Cafe",
1261 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane 8, Ghorpuri, Pune",
1262 [Geography, Tuning, Fixtures and seeds] "lat": 18.536462,
1263 [Geography, Tuning, Fixtures and seeds] "lon": 73.899591,
1264 [Fixtures and seeds] "wheelchair": null
1265 [Fixtures and seeds] },
1266 [Fixtures and seeds] {
1267 [Geography, Fixtures and seeds] "id": "pune-cafe-13955727790",
1268 [Fixtures and seeds, Copy candidates] "name": "Amato Dessert Cafe",
1269 [Fixtures and seeds] "category": "cafe",
1270 [Fixtures and seeds] "categoryLabel": "Cafe",
1271 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane No 7, Ghorpuri, Pune",
1272 [Geography, Tuning, Fixtures and seeds] "lat": 18.537472,
1273 [Geography, Tuning, Fixtures and seeds] "lon": 73.899912,
1274 [Fixtures and seeds] "wheelchair": null
1275 [Fixtures and seeds] },
1276 [Fixtures and seeds] {
1277 [Geography, Fixtures and seeds] "id": "pune-cafe-11726905574",
1278 [Fixtures and seeds, Copy candidates] "name": "Grandmama's Cafe",
1279 [Fixtures and seeds] "category": "cafe",
1280 [Fixtures and seeds] "categoryLabel": "Cafe",
1281 [Geography, Fixtures and seeds, Copy candidates] "area": "South Main Road, Ghorpuri, Pune",
1282 [Geography, Tuning, Fixtures and seeds] "lat": 18.532968,
1283 [Geography, Tuning, Fixtures and seeds] "lon": 73.897863,
1284 [Fixtures and seeds] "wheelchair": null
1285 [Fixtures and seeds] },
1286 [Fixtures and seeds] {
1287 [Geography, Fixtures and seeds] "id": "pune-cafe-10704253285",
1288 [Fixtures and seeds, Copy candidates] "name": "Stories cafe",
1289 [Fixtures and seeds] "category": "cafe",
1290 [Fixtures and seeds] "categoryLabel": "Cafe",
1291 [Geography, Fixtures and seeds, Copy candidates] "area": "South Main Road, Ghorpuri, Pune",
1292 [Geography, Tuning, Fixtures and seeds] "lat": 18.532871,
1293 [Geography, Tuning, Fixtures and seeds] "lon": 73.895533,
1294 [Fixtures and seeds] "wheelchair": null
1295 [Fixtures and seeds] },
1296 [Fixtures and seeds] {
1297 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1298 [Fixtures and seeds, Copy candidates] "name": "Yogi Tree Cafe",
1299 [Fixtures and seeds] "category": "cafe",
1300 [Fixtures and seeds] "categoryLabel": "Cafe",
1301 [Geography, Fixtures and seeds, Copy candidates] "area": "A Lane, Ghorpuri, Pune",
1302 [Geography, Tuning, Fixtures and seeds] "lat": 18.541253,
1303 [Geography, Tuning, Fixtures and seeds] "lon": 73.887653,
1304 [Fixtures and seeds] "wheelchair": null
1305 [Fixtures and seeds] },
1306 [Fixtures and seeds] {
1307 [Geography, Fixtures and seeds] "id": "pune-cafe-11726884922",
1308 [Fixtures and seeds, Copy candidates] "name": "Casa Del Queso - Cafe & Cheese House",
1309 [Fixtures and seeds] "category": "cafe",
1310 [Fixtures and seeds] "categoryLabel": "Cafe",
1311 [Geography, Fixtures and seeds, Copy candidates] "area": "South Main Road, Ghorpuri, Pune",
1312 [Geography, Tuning, Fixtures and seeds] "lat": 18.532764,
1313 [Geography, Tuning, Fixtures and seeds] "lon": 73.897535,
1314 [Fixtures and seeds] "wheelchair": null
1315 [Fixtures and seeds] },
1316 [Fixtures and seeds] {
1317 [Geography, Fixtures and seeds] "id": "pune-cafe-14023892170",
1318 [Fixtures and seeds, Copy candidates] "name": "Wildbean Cafe",
1319 [Fixtures and seeds] "category": "cafe",
1320 [Fixtures and seeds] "categoryLabel": "Cafe",
1321 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Ghorpuri, Pune",
1322 [Geography, Tuning, Fixtures and seeds] "lat": 18.539217,
1323 [Geography, Tuning, Fixtures and seeds] "lon": 73.897658,
1324 [Fixtures and seeds] "wheelchair": null
1325 [Fixtures and seeds] },
1326 [Fixtures and seeds] {
1327 [Geography, Fixtures and seeds] "id": "pune-cafe-14023883938",
1328 [Fixtures and seeds, Copy candidates] "name": "The Voyage Cafe",
1329 [Fixtures and seeds] "category": "cafe",
1330 [Fixtures and seeds] "categoryLabel": "Cafe",
1331 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Ghorpuri, Pune",
1332 [Geography, Tuning, Fixtures and seeds] "lat": 18.539503,
1333 [Geography, Tuning, Fixtures and seeds] "lon": 73.897604,
1334 [Fixtures and seeds] "wheelchair": null
1335 [Fixtures and seeds] },
1336 [Fixtures and seeds] {
1337 [Geography, Fixtures and seeds] "id": "pune-cafe-667287796",
1338 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Ghorpuri)",
1339 [Fixtures and seeds] "category": "cafe",
1340 [Fixtures and seeds] "categoryLabel": "Cafe",
1341 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Ghorpuri, Pune",
1342 [Geography, Tuning, Fixtures and seeds] "lat": 18.539582,
1343 [Geography, Tuning, Fixtures and seeds] "lon": 73.887042,
1344 [Fixtures and seeds] "wheelchair": null
1345 [Fixtures and seeds] },
1346 [Fixtures and seeds] {
1347 [Geography, Fixtures and seeds] "id": "pune-cafe-479980729",
1348 [Fixtures and seeds, Copy candidates] "name": "Waari Cafe",
1349 [Fixtures and seeds] "category": "cafe",
1350 [Fixtures and seeds] "categoryLabel": "Cafe",
1351 [Geography, Fixtures and seeds, Copy candidates] "area": "Pu. Bha. Bhave Path, Erandwane, Pune",
1352 [Geography, Tuning, Fixtures and seeds] "lat": 18.506404,
1353 [Geography, Tuning, Fixtures and seeds] "lon": 73.821082,
1354 [Fixtures and seeds] "wheelchair": null
1355 [Fixtures and seeds] },
1356 [Fixtures and seeds] {
1357 [Geography, Fixtures and seeds] "id": "pune-cafe-12176140939",
1358 [Fixtures and seeds, Copy candidates] "name": "Durga Cafe (Warje)",
1359 [Fixtures and seeds] "category": "cafe",
1360 [Fixtures and seeds] "categoryLabel": "Cafe",
1361 [Geography, Fixtures and seeds, Copy candidates] "area": "Shrikant Thackeray Path, Warje, Pune",
1362 [Geography, Tuning, Fixtures and seeds] "lat": 18.496783,
1363 [Geography, Tuning, Fixtures and seeds] "lon": 73.802281,
1364 [Fixtures and seeds] "wheelchair": null
1365 [Fixtures and seeds] },
1366 [Fixtures and seeds] {
1367 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1368 [Fixtures and seeds, Copy candidates] "name": "Cafe Delight",
1369 [Fixtures and seeds] "category": "cafe",
1370 [Fixtures and seeds] "categoryLabel": "Cafe",
1371 [Geography, Fixtures and seeds, Copy candidates] "area": "Vishwashanti Marg, Erandwane, Pune",
1372 [Geography, Tuning, Fixtures and seeds] "lat": 18.515133,
1373 [Geography, Tuning, Fixtures and seeds] "lon": 73.81543,
1374 [Fixtures and seeds] "wheelchair": null
1375 [Fixtures and seeds] },
1376 [Fixtures and seeds] {
1377 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1378 [Fixtures and seeds, Copy candidates] "name": "Cafe Eastwood",
1379 [Fixtures and seeds] "category": "cafe",
1380 [Fixtures and seeds] "categoryLabel": "Cafe",
1381 [Geography, Fixtures and seeds, Copy candidates] "area": "Kothrud, Karve Nagar, Pune",
1382 [Geography, Tuning, Fixtures and seeds] "lat": 18.498718,
1383 [Geography, Tuning, Fixtures and seeds] "lon": 73.819327,
1384 [Fixtures and seeds] "wheelchair": null
1385 [Fixtures and seeds] },
1386 [Fixtures and seeds] {
1387 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1388 [Fixtures and seeds, Copy candidates] "name": "cafe durga (Erandwane)",
1389 [Fixtures and seeds] "category": "cafe",
1390 [Fixtures and seeds] "categoryLabel": "Cafe",
1391 [Geography, Fixtures and seeds, Copy candidates] "area": "Vishwashanti Marg, Erandwane, Pune",
1392 [Geography, Tuning, Fixtures and seeds] "lat": 18.515505,
1393 [Geography, Tuning, Fixtures and seeds] "lon": 73.815502,
1394 [Fixtures and seeds] "wheelchair": null
1395 [Fixtures and seeds] },
1396 [Fixtures and seeds] {
1397 [Geography, Fixtures and seeds] "id": "pune-cafe-14092921601",
1398 [Fixtures and seeds, Copy candidates] "name": "Cafe Ashlight",
1399 [Fixtures and seeds] "category": "cafe",
1400 [Fixtures and seeds] "categoryLabel": "Cafe",
1401 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane 10, Karve Nagar, Pune",
1402 [Geography, Tuning, Fixtures and seeds] "lat": 18.495658,
1403 [Geography, Tuning, Fixtures and seeds] "lon": 73.810489,
1404 [Fixtures and seeds] "wheelchair": null
1405 [Fixtures and seeds] },
1406 [Fixtures and seeds] {
1407 [Geography, Fixtures and seeds] "id": "pune-cafe-14092906801",
1408 [Fixtures and seeds, Copy candidates] "name": "Durga cafe (Karve Nagar)",
1409 [Fixtures and seeds] "category": "cafe",
1410 [Fixtures and seeds] "categoryLabel": "Cafe",
1411 [Geography, Fixtures and seeds, Copy candidates] "area": "Gandhibhavan Road, Karve Nagar, Pune",
1412 [Geography, Tuning, Fixtures and seeds] "lat": 18.495462,
1413 [Geography, Tuning, Fixtures and seeds] "lon": 73.810266,
1414 [Fixtures and seeds] "wheelchair": null
1415 [Fixtures and seeds] },
1416 [Fixtures and seeds] {
1417 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1418 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Bavdhan)",
1419 [Fixtures and seeds] "category": "cafe",
1420 [Fixtures and seeds] "categoryLabel": "Cafe",
1421 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane 10, Bavdhan, Pune",
1422 [Geography, Tuning, Fixtures and seeds] "lat": 18.50845,
1423 [Geography, Tuning, Fixtures and seeds] "lon": 73.795336,
1424 [Fixtures and seeds] "wheelchair": null
1425 [Fixtures and seeds] },
1426 [Fixtures and seeds] {
1427 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1428 [Fixtures and seeds, Copy candidates] "name": "Community cafe",
1429 [Fixtures and seeds] "category": "cafe",
1430 [Fixtures and seeds] "categoryLabel": "Cafe",
1431 [Geography, Fixtures and seeds, Copy candidates] "area": "Rambaug Colony Road, Erandwane, Pune",
1432 [Geography, Tuning, Fixtures and seeds] "lat": 18.510903,
1433 [Geography, Tuning, Fixtures and seeds] "lon": 73.81554,
1434 [Fixtures and seeds] "wheelchair": null
1435 [Fixtures and seeds] },
1436 [Fixtures and seeds] {
1437 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1438 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Bavdhan)",
1439 [Fixtures and seeds] "category": "cafe",
1440 [Fixtures and seeds] "categoryLabel": "Cafe",
1441 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Bavdhan, Pune",
1442 [Geography, Tuning, Fixtures and seeds] "lat": 18.50811,
1443 [Geography, Tuning, Fixtures and seeds] "lon": 73.78846,
1444 [Fixtures and seeds] "wheelchair": null
1445 [Fixtures and seeds] },
1446 [Fixtures and seeds] {
1447 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1448 [Fixtures and seeds, Copy candidates] "name": "Chaat Cafe",
1449 [Fixtures and seeds] "category": "cafe",
1450 [Fixtures and seeds] "categoryLabel": "Cafe",
1451 [Geography, Fixtures and seeds, Copy candidates] "area": "G. A. Kulkarni Path, Erandwane, Pune",
1452 [Geography, Tuning, Fixtures and seeds] "lat": 18.501322,
1453 [Geography, Tuning, Fixtures and seeds] "lon": 73.822182,
1454 [Fixtures and seeds] "wheelchair": null
1455 [Fixtures and seeds] },
1456 [Fixtures and seeds] {
1457 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1458 [Fixtures and seeds, Copy candidates] "name": "Cafe Durga (Erandwane)",
1459 [Fixtures and seeds] "category": "cafe",
1460 [Fixtures and seeds] "categoryLabel": "Cafe",
1461 [Geography, Fixtures and seeds, Copy candidates] "area": "Pu. Bha. Bhave Path, Erandwane, Pune",
1462 [Geography, Tuning, Fixtures and seeds] "lat": 18.506024,
1463 [Geography, Tuning, Fixtures and seeds] "lon": 73.817776,
1464 [Fixtures and seeds] "wheelchair": null
1465 [Fixtures and seeds] },
1466 [Fixtures and seeds] {
1467 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1468 [Fixtures and seeds, Copy candidates] "name": "Cafe Cofee Day",
1469 [Fixtures and seeds] "category": "cafe",
1470 [Fixtures and seeds] "categoryLabel": "Cafe",
1471 [Geography, Fixtures and seeds, Copy candidates] "area": "Paud Road, Bavdhan, Pune",
1472 [Geography, Tuning, Fixtures and seeds] "lat": 18.508647,
1473 [Geography, Tuning, Fixtures and seeds] "lon": 73.789635,
1474 [Fixtures and seeds] "wheelchair": null
1475 [Fixtures and seeds] },
1476 [Fixtures and seeds] {
1477 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1478 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Erandwane)",
1479 [Fixtures and seeds] "category": "cafe",
1480 [Fixtures and seeds] "categoryLabel": "Cafe",
1481 [Geography, Fixtures and seeds, Copy candidates] "area": "Vishwashanti Marg, Erandwane, Pune",
1482 [Geography, Tuning, Fixtures and seeds] "lat": 18.513701,
1483 [Geography, Tuning, Fixtures and seeds] "lon": 73.815541,
1484 [Fixtures and seeds] "wheelchair": null
1485 [Fixtures and seeds] },
1486 [Fixtures and seeds] {
1487 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1488 [Fixtures and seeds, Copy candidates] "name": "The Brown Cafe",
1489 [Fixtures and seeds] "category": "cafe",
1490 [Fixtures and seeds] "categoryLabel": "Cafe",
1491 [Geography, Fixtures and seeds, Copy candidates] "area": "Gandhibhavan Marg, Warje, Pune",
1492 [Geography, Tuning, Fixtures and seeds] "lat": 18.500938,
1493 [Geography, Tuning, Fixtures and seeds] "lon": 73.80481,
1494 [Fixtures and seeds] "wheelchair": null
1495 [Fixtures and seeds] },
1496 [Fixtures and seeds] {
1497 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1498 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Viman Nagar)",
1499 [Fixtures and seeds] "category": "cafe",
1500 [Fixtures and seeds] "categoryLabel": "Cafe",
1501 [Geography, Fixtures and seeds, Copy candidates] "area": "Viman Nagar Road, Viman Nagar, Pune",
1502 [Geography, Tuning, Fixtures and seeds] "lat": 18.565787,
1503 [Geography, Tuning, Fixtures and seeds] "lon": 73.918066,
1504 [Fixtures and seeds] "wheelchair": null
1505 [Fixtures and seeds] },
1506 [Fixtures and seeds] {
1507 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1508 [Fixtures and seeds, Copy candidates] "name": "durga cafe (Baner)",
1509 [Fixtures and seeds] "category": "cafe",
1510 [Fixtures and seeds] "categoryLabel": "Cafe",
1511 [Geography, Fixtures and seeds, Copy candidates] "area": "Baner Street, Baner, Pune",
1512 [Geography, Tuning, Fixtures and seeds] "lat": 18.551534,
1513 [Geography, Tuning, Fixtures and seeds] "lon": 73.768569,
1514 [Fixtures and seeds] "wheelchair": null
1515 [Fixtures and seeds] },
1516 [Fixtures and seeds] {
1517 [Geography, Fixtures and seeds] "id": "pune-cafe-11832252036",
1518 [Fixtures and seeds, Copy candidates] "name": "Pagdandi Books Chai Cafe",
1519 [Fixtures and seeds] "category": "cafe",
1520 [Fixtures and seeds] "categoryLabel": "Cafe",
1521 [Geography, Fixtures and seeds, Copy candidates] "area": "Baner-Pashan Link Road, Pashan, Pune",
1522 [Geography, Tuning, Fixtures and seeds] "lat": 18.552191,
1523 [Geography, Tuning, Fixtures and seeds] "lon": 73.793118,
1524 [Fixtures and seeds] "wheelchair": null
1525 [Fixtures and seeds] },
1526 [Fixtures and seeds] {
1527 [Geography, Fixtures and seeds] "id": "pune-cafe-12483985301",
1528 [Fixtures and seeds, Copy candidates] "name": "Cafe Peiskos",
1529 [Fixtures and seeds] "category": "cafe",
1530 [Fixtures and seeds] "categoryLabel": "Cafe",
1531 [Geography, Fixtures and seeds, Copy candidates] "area": "Baner-Pashan Link Road, Baner, Pune",
1532 [Geography, Tuning, Fixtures and seeds] "lat": 18.548522,
1533 [Geography, Tuning, Fixtures and seeds] "lon": 73.791046,
1534 [Fixtures and seeds] "wheelchair": null
1535 [Fixtures and seeds] },
1536 [Fixtures and seeds] {
1537 [Geography, Fixtures and seeds] "id": "pune-cafe-11546228263",
1538 [Fixtures and seeds, Copy candidates] "name": "Madras Cafe",
1539 [Fixtures and seeds] "category": "cafe",
1540 [Fixtures and seeds] "categoryLabel": "Cafe",
1541 [Geography, Fixtures and seeds, Copy candidates] "area": "Aundh-Baner Link Road, Aundh, Pune",
1542 [Geography, Tuning, Fixtures and seeds] "lat": 18.565367,
1543 [Geography, Tuning, Fixtures and seeds] "lon": 73.80051,
1544 [Fixtures and seeds] "wheelchair": null
1545 [Fixtures and seeds] },
1546 [Fixtures and seeds] {
1547 [Geography, Fixtures and seeds] "id": "pune-cafe-10044086761",
1548 [Fixtures and seeds, Copy candidates] "name": "Cafe Durga (Baner)",
1549 [Fixtures and seeds] "category": "cafe",
1550 [Fixtures and seeds] "categoryLabel": "Cafe",
1551 [Geography, Fixtures and seeds, Copy candidates] "area": "Baner-Pashan Link Road, Baner, Pune",
1552 [Geography, Tuning, Fixtures and seeds] "lat": 18.552337,
1553 [Geography, Tuning, Fixtures and seeds] "lon": 73.794005,
1554 [Fixtures and seeds] "wheelchair": null
1555 [Fixtures and seeds] },
1556 [Fixtures and seeds] {
1557 [Geography, Fixtures and seeds] "id": "pune-cafe-13920500478",
1558 [Fixtures and seeds, Copy candidates] "name": "Kerala Cafe",
1559 [Fixtures and seeds] "category": "cafe",
1560 [Fixtures and seeds] "categoryLabel": "Cafe",
1561 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
1562 [Geography, Tuning, Fixtures and seeds] "lat": 18.563941,
1563 [Geography, Tuning, Fixtures and seeds] "lon": 73.780105,
1564 [Fixtures and seeds] "wheelchair": null
1565 [Fixtures and seeds] },
1566 [Fixtures and seeds] {
1567 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1568 [Fixtures and seeds, Copy candidates] "name": "Pagdandi cafe",
1569 [Fixtures and seeds] "category": "cafe",
1570 [Fixtures and seeds] "categoryLabel": "Cafe",
1571 [Geography, Fixtures and seeds, Copy candidates] "area": "Baner-Pashan Link Road, Pashan, Pune",
1572 [Geography, Tuning, Fixtures and seeds] "lat": 18.552322,
1573 [Geography, Tuning, Fixtures and seeds] "lon": 73.793164,
1574 [Fixtures and seeds] "wheelchair": null
1575 [Fixtures and seeds] },
1576 [Fixtures and seeds] {
1577 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1578 [Fixtures and seeds, Copy candidates] "name": "Chota Bite by Cafe Goodluck",
1579 [Fixtures and seeds] "category": "cafe",
1580 [Fixtures and seeds] "categoryLabel": "Cafe",
1581 [Geography, Fixtures and seeds, Copy candidates] "area": "Baner-Pashan Link Road, Baner, Pune",
1582 [Geography, Tuning, Fixtures and seeds] "lat": 18.552317,
1583 [Geography, Tuning, Fixtures and seeds] "lon": 73.793829,
1584 [Fixtures and seeds] "wheelchair": null
1585 [Fixtures and seeds] },
1586 [Fixtures and seeds] {
1587 [Geography, Fixtures and seeds] "id": "pune-cafe-13598173698",
1588 [Fixtures and seeds, Copy candidates] "name": "Flipside Cafe & Bar",
1589 [Fixtures and seeds] "category": "cafe",
1590 [Fixtures and seeds] "categoryLabel": "Cafe",
1591 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
1592 [Geography, Tuning, Fixtures and seeds] "lat": 18.559076,
1593 [Geography, Tuning, Fixtures and seeds] "lon": 73.791372,
1594 [Fixtures and seeds] "wheelchair": null
1595 [Fixtures and seeds] },
1596 [Fixtures and seeds] {
1597 [Geography, Fixtures and seeds] "id": "pune-cafe-11276113478",
1598 [Fixtures and seeds, Copy candidates] "name": "White Bells Bakers & Cafe",
1599 [Fixtures and seeds] "category": "cafe",
1600 [Fixtures and seeds] "categoryLabel": "Cafe",
1601 [Geography, Fixtures and seeds, Copy candidates] "area": "Pimple Nilakh Road, Baner, Pune",
1602 [Geography, Tuning, Fixtures and seeds] "lat": 18.564863,
1603 [Geography, Tuning, Fixtures and seeds] "lon": 73.786544,
1604 [Fixtures and seeds] "wheelchair": null
1605 [Fixtures and seeds] },
1606 [Fixtures and seeds] {
1607 [Geography, Fixtures and seeds] "id": "pune-cafe-14333208301",
1608 [Fixtures and seeds, Copy candidates] "name": "Crazy Cheesy Cafe",
1609 [Fixtures and seeds] "category": "cafe",
1610 [Fixtures and seeds] "categoryLabel": "Cafe",
1611 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Aundh, Pune",
1612 [Geography, Tuning, Fixtures and seeds] "lat": 18.552155,
1613 [Geography, Tuning, Fixtures and seeds] "lon": 73.804028,
1614 [Fixtures and seeds] "wheelchair": null
1615 [Fixtures and seeds] },
1616 [Fixtures and seeds] {
1617 [Geography, Fixtures and seeds] "id": "pune-cafe-11111744793",
1618 [Fixtures and seeds, Copy candidates] "name": "Aromas Cafe & Bistro",
1619 [Fixtures and seeds] "category": "cafe",
1620 [Fixtures and seeds] "categoryLabel": "Cafe",
1621 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Aundh, Pune",
1622 [Geography, Tuning, Fixtures and seeds] "lat": 18.554722,
1623 [Geography, Tuning, Fixtures and seeds] "lon": 73.800054,
1624 [Fixtures and seeds] "wheelchair": null
1625 [Fixtures and seeds] },
1626 [Fixtures and seeds] {
1627 [Geography, Fixtures and seeds] "id": "pune-cafe-11576645324",
1628 [Fixtures and seeds, Copy candidates] "name": "K.K's Cafe",
1629 [Fixtures and seeds] "category": "cafe",
1630 [Fixtures and seeds] "categoryLabel": "Cafe",
1631 [Geography, Fixtures and seeds, Copy candidates] "area": "Sus Road, Sus Gaon, Pune",
1632 [Geography, Tuning, Fixtures and seeds] "lat": 18.555327,
1633 [Geography, Tuning, Fixtures and seeds] "lon": 73.764118,
1634 [Fixtures and seeds] "wheelchair": null
1635 [Fixtures and seeds] },
1636 [Fixtures and seeds] {
1637 [Geography, Fixtures and seeds] "id": "pune-cafe-12484073402",
1638 [Fixtures and seeds, Copy candidates] "name": "Cafe Durga (Pashan)",
1639 [Fixtures and seeds] "category": "cafe",
1640 [Fixtures and seeds] "categoryLabel": "Cafe",
1641 [Geography, Fixtures and seeds, Copy candidates] "area": "Pashan-Sus Road, Pashan, Pune",
1642 [Geography, Tuning, Fixtures and seeds] "lat": 18.544454,
1643 [Geography, Tuning, Fixtures and seeds] "lon": 73.782053,
1644 [Fixtures and seeds] "wheelchair": null
1645 [Fixtures and seeds] },
1646 [Fixtures and seeds] {
1647 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1648 [Fixtures and seeds, Copy candidates] "name": "Bhau's Cafe",
1649 [Fixtures and seeds] "category": "cafe",
1650 [Fixtures and seeds] "categoryLabel": "Cafe",
1651 [Geography, Fixtures and seeds, Copy candidates] "area": "Pashan-Sus Road, Pashan, Pune",
1652 [Geography, Tuning, Fixtures and seeds] "lat": 18.544066,
1653 [Geography, Tuning, Fixtures and seeds] "lon": 73.781674,
1654 [Fixtures and seeds] "wheelchair": null
1655 [Fixtures and seeds] },
1656 [Fixtures and seeds] {
1657 [Geography, Fixtures and seeds] "id": "pune-cafe-12101659688",
1658 [Fixtures and seeds, Copy candidates] "name": "Revive Social Rooftop Cafe & Lounge",
1659 [Fixtures and seeds] "category": "cafe",
1660 [Fixtures and seeds] "categoryLabel": "Cafe",
1661 [Geography, Fixtures and seeds, Copy candidates] "area": "Ramchandra Gayakwad Path, Aundh, Pune",
1662 [Geography, Tuning, Fixtures and seeds] "lat": 18.560427,
1663 [Geography, Tuning, Fixtures and seeds] "lon": 73.808052,
1664 [Fixtures and seeds] "wheelchair": null
1665 [Fixtures and seeds] },
1666 [Fixtures and seeds] {
1667 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1668 [Fixtures and seeds, Copy candidates] "name": "Marshall's Book Cafe",
1669 [Fixtures and seeds] "category": "cafe",
1670 [Fixtures and seeds] "categoryLabel": "Cafe",
1671 [Geography, Fixtures and seeds, Copy candidates] "area": "University Road, Aundh, Pune",
1672 [Geography, Tuning, Fixtures and seeds] "lat": 18.563562,
1673 [Geography, Tuning, Fixtures and seeds] "lon": 73.812309,
1674 [Fixtures and seeds] "wheelchair": null
1675 [Fixtures and seeds] },
1676 [Fixtures and seeds] {
1677 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1678 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Aundh)",
1679 [Fixtures and seeds] "category": "cafe",
1680 [Fixtures and seeds] "categoryLabel": "Cafe",
1681 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane No. 6, Aundh, Pune",
1682 [Geography, Tuning, Fixtures and seeds] "lat": 18.555856,
1683 [Geography, Tuning, Fixtures and seeds] "lon": 73.809409,
1684 [Fixtures and seeds] "wheelchair": null
1685 [Fixtures and seeds] },
1686 [Fixtures and seeds] {
1687 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1688 [Fixtures and seeds, Copy candidates] "name": "Nosh Cafe and Kichen",
1689 [Fixtures and seeds] "category": "cafe",
1690 [Fixtures and seeds] "categoryLabel": "Cafe",
1691 [Geography, Fixtures and seeds, Copy candidates] "area": "Shankarao Gaikwad Path, Aundh, Pune",
1692 [Geography, Tuning, Fixtures and seeds] "lat": 18.553307,
1693 [Geography, Tuning, Fixtures and seeds] "lon": 73.807381,
1694 [Fixtures and seeds] "wheelchair": null
1695 [Fixtures and seeds] },
1696 [Fixtures and seeds] {
1697 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1698 [Fixtures and seeds, Copy candidates] "name": "Cafe Coffee Day (Aundh)",
1699 [Fixtures and seeds] "category": "cafe",
1700 [Fixtures and seeds] "categoryLabel": "Cafe",
1701 [Geography, Fixtures and seeds, Copy candidates] "area": "Shankarao Gaikwad Path, Aundh, Pune",
1702 [Geography, Tuning, Fixtures and seeds] "lat": 18.554607,
1703 [Geography, Tuning, Fixtures and seeds] "lon": 73.80474,
1704 [Fixtures and seeds] "wheelchair": null
1705 [Fixtures and seeds] },
1706 [Fixtures and seeds] {
1707 [Geography, Fixtures and seeds] "id": "pune-cafe-10044086791",
1708 [Fixtures and seeds, Copy candidates] "name": "Cafe Durga (Aundh)",
1709 [Fixtures and seeds] "category": "cafe",
1710 [Fixtures and seeds] "categoryLabel": "Cafe",
1711 [Geography, Fixtures and seeds, Copy candidates] "area": "KVP Sapatnekar Marg, Aundh, Pune",
1712 [Geography, Tuning, Fixtures and seeds] "lat": 18.555825,
1713 [Geography, Tuning, Fixtures and seeds] "lon": 73.808741,
1714 [Fixtures and seeds] "wheelchair": null
1715 [Fixtures and seeds] },
1716 [Fixtures and seeds] {
1717 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-cafe-[REDACTED phone]",
1718 [Fixtures and seeds, Copy candidates] "name": "Cafe Old Skool",
1719 [Fixtures and seeds] "category": "cafe",
1720 [Fixtures and seeds] "categoryLabel": "Cafe",
1721 [Geography, Fixtures and seeds, Copy candidates] "area": "Shankarao Gaikwad Path, Aundh, Pune",
1722 [Geography, Tuning, Fixtures and seeds] "lat": 18.553277,
1723 [Geography, Tuning, Fixtures and seeds] "lon": 73.807513,
1724 [Fixtures and seeds] "wheelchair": null
1725 [Fixtures and seeds] },
1726 [Fixtures and seeds] {
1727 [Geography, Fixtures and seeds] "id": "pune-cafe-10250076202",
1728 [Fixtures and seeds, Copy candidates] "name": "Cafe Starboy",
1729 [Fixtures and seeds] "category": "cafe",
1730 [Fixtures and seeds] "categoryLabel": "Cafe",
1731 [Geography, Fixtures and seeds, Copy candidates] "area": "Shankarao Gaikwad Path, Aundh, Pune",
1732 [Geography, Tuning, Fixtures and seeds] "lat": 18.553312,
1733 [Geography, Tuning, Fixtures and seeds] "lon": 73.80718,
1734 [Fixtures and seeds] "wheelchair": null
1735 [Fixtures and seeds] },
1736 [Fixtures and seeds] {
1737 [Geography, Fixtures and seeds] "id": "pune-cafe-12378582777",
1738 [Fixtures and seeds, Copy candidates] "name": "the chefs way cafe",
1739 [Fixtures and seeds] "category": "cafe",
1740 [Fixtures and seeds] "categoryLabel": "Cafe",
1741 [Geography, Fixtures and seeds, Copy candidates] "area": "Breman Chowk - Khadki Bazar Road, Aundh, Pune",
1742 [Geography, Tuning, Fixtures and seeds] "lat": 18.562683,
1743 [Geography, Tuning, Fixtures and seeds] "lon": 73.8318,
1744 [Fixtures and seeds] "wheelchair": null
1745 [Fixtures and seeds] },
1746 [Fixtures and seeds] {
1747 [Geography, Fixtures and seeds] "id": "pune-cafe-11061383054",
1748 [Fixtures and seeds, Copy candidates] "name": "Cafe Durga (Aundh)",
1749 [Fixtures and seeds] "category": "cafe",
1750 [Fixtures and seeds] "categoryLabel": "Cafe",
1751 [Geography, Fixtures and seeds, Copy candidates] "area": "Shrimant Mahadji Shinde Pul, Aundh, Pune",
1752 [Geography, Tuning, Fixtures and seeds] "lat": 18.567104,
1753 [Geography, Tuning, Fixtures and seeds] "lon": 73.807722,
1754 [Fixtures and seeds] "wheelchair": null
1755 [Fixtures and seeds] },
1756 [Fixtures and seeds] {
1757 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1758 [Fixtures and seeds, Copy candidates] "name": "SBI ATM (Model Colony)",
1759 [Fixtures and seeds] "category": "atm",
1760 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1761 [Geography, Fixtures and seeds, Copy candidates] "area": "Senapati Bapat Marg, Model Colony, Pune",
1762 [Geography, Tuning, Fixtures and seeds] "lat": 18.525523,
1763 [Geography, Tuning, Fixtures and seeds] "lon": 73.829549,
1764 [Fixtures and seeds] "wheelchair": null
1765 [Fixtures and seeds] },
1766 [Fixtures and seeds] {
1767 [Geography, Fixtures and seeds] "id": "pune-atm-14335224954",
1768 [Fixtures and seeds, Copy candidates] "name": "SBI ATM (Narayan Peth)",
1769 [Fixtures and seeds] "category": "atm",
1770 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1771 [Geography, Fixtures and seeds, Copy candidates] "area": "Narsimha Chintaman Kelkar Marg, Narayan Peth, Pune",
1772 [Geography, Tuning, Fixtures and seeds] "lat": 18.51626,
1773 [Geography, Tuning, Fixtures and seeds] "lon": 73.848443,
1774 [Fixtures and seeds] "wheelchair": null
1775 [Fixtures and seeds] },
1776 [Fixtures and seeds] {
1777 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1778 [Fixtures and seeds, Copy candidates] "name": "SBI ATM (Karve Nagar)",
1779 [Fixtures and seeds] "category": "atm",
1780 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1781 [Geography, Fixtures and seeds, Copy candidates] "area": "Samartha Path, Karve Nagar, Pune",
1782 [Geography, Tuning, Fixtures and seeds] "lat": 18.492736,
1783 [Geography, Tuning, Fixtures and seeds] "lon": 73.825042,
1784 [Fixtures and seeds] "wheelchair": null
1785 [Fixtures and seeds] },
1786 [Fixtures and seeds] {
1787 [Geography, Fixtures and seeds] "id": "pune-atm-11329207923",
1788 [Fixtures and seeds, Copy candidates] "name": "SBI ATM (Shivane)",
1789 [Fixtures and seeds] "category": "atm",
1790 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1791 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Shivane, Pune",
1792 [Geography, Tuning, Fixtures and seeds] "lat": 18.452467,
1793 [Geography, Tuning, Fixtures and seeds] "lon": 73.79335,
1794 [Fixtures and seeds] "wheelchair": null
1795 [Fixtures and seeds] },
1796 [Fixtures and seeds] {
1797 [Geography, Fixtures and seeds] "id": "pune-atm-10593791966",
1798 [Fixtures and seeds, Copy candidates] "name": "HDFC ATM (Wanawadi)",
1799 [Fixtures and seeds] "category": "atm",
1800 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1801 [Geography, Fixtures and seeds, Copy candidates] "area": "Kondhwa Main Road, Wanawadi, Pune",
1802 [Geography, Tuning, Fixtures and seeds] "lat": 18.471508,
1803 [Geography, Tuning, Fixtures and seeds] "lon": 73.889216,
1804 [Fixtures and seeds] "wheelchair": null
1805 [Fixtures and seeds] },
1806 [Fixtures and seeds] {
1807 [Geography, Fixtures and seeds] "id": "pune-atm-10603256433",
1808 [Fixtures and seeds, Copy candidates] "name": "ICICI atm (Gahunje - Mukai Chowk Kiwale - Ravet Road)",
1809 [Fixtures and seeds] "category": "atm",
1810 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1811 [Geography, Fixtures and seeds, Copy candidates] "area": "Gahunje - Mukai Chowk Kiwale - Ravet Road, Pune",
1812 [Geography, Tuning, Fixtures and seeds] "lat": 18.657558,
1813 [Geography, Tuning, Fixtures and seeds] "lon": 73.722539,
1814 [Fixtures and seeds] "wheelchair": null
1815 [Fixtures and seeds] },
1816 [Fixtures and seeds] {
1817 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1818 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Ganesh Peth)",
1819 [Fixtures and seeds] "category": "atm",
1820 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1821 [Geography, Fixtures and seeds, Copy candidates] "area": "Kasturba Gandhi Road, Ganesh Peth, Pune",
1822 [Geography, Tuning, Fixtures and seeds] "lat": 18.515268,
1823 [Geography, Tuning, Fixtures and seeds] "lon": 73.865917,
1824 [Fixtures and seeds] "wheelchair": null
1825 [Fixtures and seeds] },
1826 [Fixtures and seeds] {
1827 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1828 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Narayan Peth)",
1829 [Fixtures and seeds] "category": "atm",
1830 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1831 [Geography, Fixtures and seeds, Copy candidates] "area": "Bajirao Road, Narayan Peth, Pune",
1832 [Geography, Tuning, Fixtures and seeds] "lat": 18.515786,
1833 [Geography, Tuning, Fixtures and seeds] "lon": 73.853848,
1834 [Fixtures and seeds] "wheelchair": null
1835 [Fixtures and seeds] },
1836 [Fixtures and seeds] {
1837 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1838 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Ganesh Peth)",
1839 [Fixtures and seeds] "category": "atm",
1840 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1841 [Geography, Fixtures and seeds, Copy candidates] "area": "Maharana Pratapsinh Marg, Ganesh Peth, Pune",
1842 [Geography, Tuning, Fixtures and seeds] "lat": 18.513774,
1843 [Geography, Tuning, Fixtures and seeds] "lon": 73.861734,
1844 [Fixtures and seeds] "wheelchair": null
1845 [Fixtures and seeds] },
1846 [Fixtures and seeds] {
1847 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1848 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Kharadi)",
1849 [Fixtures and seeds] "category": "atm",
1850 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1851 [Geography, Fixtures and seeds, Copy candidates] "area": "Lane No 5., Kharadi, Pune",
1852 [Geography, Tuning, Fixtures and seeds] "lat": 18.561879,
1853 [Geography, Tuning, Fixtures and seeds] "lon": 73.930822,
1854 [Fixtures and seeds] "wheelchair": null
1855 [Fixtures and seeds] },
1856 [Fixtures and seeds] {
1857 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1858 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Ghorpuri)",
1859 [Fixtures and seeds] "category": "atm",
1860 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1861 [Geography, Fixtures and seeds, Copy candidates] "area": "North Main Road, Ghorpuri, Pune",
1862 [Geography, Tuning, Fixtures and seeds] "lat": 18.539789,
1863 [Geography, Tuning, Fixtures and seeds] "lon": 73.892277,
1864 [Fixtures and seeds] "wheelchair": null
1865 [Fixtures and seeds] },
1866 [Fixtures and seeds] {
1867 [Geography, Fixtures and seeds] "id": "pune-atm-13920500384",
1868 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Baner)",
1869 [Fixtures and seeds] "category": "atm",
1870 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1871 [Geography, Fixtures and seeds, Copy candidates] "area": "Balewadi Gaon Road, Baner, Pune",
1872 [Geography, Tuning, Fixtures and seeds] "lat": 18.566864,
1873 [Geography, Tuning, Fixtures and seeds] "lon": 73.782324,
1874 [Fixtures and seeds] "wheelchair": null
1875 [Fixtures and seeds] },
1876 [Fixtures and seeds] {
1877 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1878 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Aundh)",
1879 [Fixtures and seeds] "category": "atm",
1880 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1881 [Geography, Fixtures and seeds, Copy candidates] "area": "Shankarao Gaikwad Path, Aundh, Pune",
1882 [Geography, Tuning, Fixtures and seeds] "lat": 18.557601,
1883 [Geography, Tuning, Fixtures and seeds] "lon": 73.8044,
1884 [Fixtures and seeds] "wheelchair": null
1885 [Fixtures and seeds] },
1886 [Fixtures and seeds] {
1887 [Geography, Fixtures and seeds] "id": "pune-atm-10692811456",
1888 [Fixtures and seeds, Copy candidates] "name": "AXIS Bank (Balewadi)",
1889 [Fixtures and seeds] "category": "atm",
1890 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1891 [Geography, Fixtures and seeds, Copy candidates] "area": "Samarth Lane, Balewadi, Pune",
1892 [Geography, Tuning, Fixtures and seeds] "lat": 18.574089,
1893 [Geography, Tuning, Fixtures and seeds] "lon": 73.773884,
1894 [Fixtures and seeds] "wheelchair": null
1895 [Fixtures and seeds] },
1896 [Fixtures and seeds] {
1897 [Geography, Fixtures and seeds] "id": "pune-atm-10692796478",
1898 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Baner)",
1899 [Fixtures and seeds] "category": "atm",
1900 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1901 [Geography, Fixtures and seeds, Copy candidates] "area": "Gopal Hari Deshmukh Marg, Baner, Pune",
1902 [Geography, Tuning, Fixtures and seeds] "lat": 18.568006,
1903 [Geography, Tuning, Fixtures and seeds] "lon": 73.769886,
1904 [Fixtures and seeds] "wheelchair": null
1905 [Fixtures and seeds] },
1906 [Fixtures and seeds] {
1907 [Geography, Fixtures and seeds] "id": "pune-atm-10747814972",
1908 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Dhanori)",
1909 [Fixtures and seeds] "category": "atm",
1910 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1911 [Geography, Fixtures and seeds, Copy candidates] "area": "Khese Park Road, Dhanori, Pune",
1912 [Geography, Tuning, Fixtures and seeds] "lat": 18.59054,
1913 [Geography, Tuning, Fixtures and seeds] "lon": 73.906273,
1914 [Fixtures and seeds] "wheelchair": null
1915 [Fixtures and seeds] },
1916 [Fixtures and seeds] {
1917 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1918 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Model Colony)",
1919 [Fixtures and seeds] "category": "atm",
1920 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1921 [Geography, Fixtures and seeds, Copy candidates] "area": "Gokhale Road, Model Colony, Pune",
1922 [Geography, Tuning, Fixtures and seeds] "lat": 18.533908,
1923 [Geography, Tuning, Fixtures and seeds] "lon": 73.833708,
1924 [Fixtures and seeds] "wheelchair": null
1925 [Fixtures and seeds] },
1926 [Fixtures and seeds] {
1927 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1928 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Manik Baug)",
1929 [Fixtures and seeds] "category": "atm",
1930 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1931 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Manik Baug, Pune",
1932 [Geography, Tuning, Fixtures and seeds] "lat": 18.47798,
1933 [Geography, Tuning, Fixtures and seeds] "lon": 73.824048,
1934 [Fixtures and seeds] "wheelchair": null
1935 [Fixtures and seeds] },
1936 [Fixtures and seeds] {
1937 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1938 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Shivajinagar)",
1939 [Fixtures and seeds] "category": "atm",
1940 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1941 [Geography, Fixtures and seeds, Copy candidates] "area": "Shivajinagar Railway Station Road, Shivajinagar, Pune",
1942 [Geography, Tuning, Fixtures and seeds] "lat": 18.532271,
1943 [Geography, Tuning, Fixtures and seeds] "lon": 73.849237,
1944 [Fixtures and seeds] "wheelchair": null
1945 [Fixtures and seeds] },
1946 [Fixtures and seeds] {
1947 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1948 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Narayan Peth)",
1949 [Fixtures and seeds] "category": "atm",
1950 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1951 [Geography, Fixtures and seeds, Copy candidates] "area": "Appasaheb Bhagwat Path, Narayan Peth, Pune",
1952 [Geography, Tuning, Fixtures and seeds] "lat": 18.516442,
1953 [Geography, Tuning, Fixtures and seeds] "lon": 73.850014,
1954 [Fixtures and seeds] "wheelchair": null
1955 [Fixtures and seeds] },
1956 [Fixtures and seeds] {
1957 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1958 [Fixtures and seeds, Copy candidates] "name": "Axis Bank (Model Colony)",
1959 [Fixtures and seeds] "category": "atm",
1960 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1961 [Geography, Fixtures and seeds, Copy candidates] "area": "Sqn Ldr Sureshchandra Bhagwat Marg, Model Colony, Pune",
1962 [Geography, Tuning, Fixtures and seeds] "lat": 18.530024,
1963 [Geography, Tuning, Fixtures and seeds] "lon": 73.83652,
1964 [Fixtures and seeds] "wheelchair": null
1965 [Fixtures and seeds] },
1966 [Fixtures and seeds] {
1967 [Geography, Fixtures and seeds] "id": "pune-atm-234754530",
1968 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Model Colony)",
1969 [Fixtures and seeds] "category": "atm",
1970 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1971 [Geography, Fixtures and seeds, Copy candidates] "area": "Lakaki Road, Model Colony, Pune",
1972 [Geography, Tuning, Fixtures and seeds] "lat": 18.530234,
1973 [Geography, Tuning, Fixtures and seeds] "lon": 73.837602,
1974 [Fixtures and seeds] "wheelchair": null
1975 [Fixtures and seeds] },
1976 [Fixtures and seeds] {
1977 [Geography, Fixtures and seeds] "id": "pune-atm-360458832",
1978 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Sahakar Nagar)",
1979 [Fixtures and seeds] "category": "atm",
1980 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1981 [Geography, Fixtures and seeds, Copy candidates] "area": "Swami Vivekanand Marg, Sahakar Nagar, Pune",
1982 [Geography, Tuning, Fixtures and seeds] "lat": 18.480696,
1983 [Geography, Tuning, Fixtures and seeds] "lon": 73.860992,
1984 [Fixtures and seeds] "wheelchair": null
1985 [Fixtures and seeds] },
1986 [Fixtures and seeds] {
1987 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1988 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Karve Nagar)",
1989 [Fixtures and seeds] "category": "atm",
1990 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
1991 [Geography, Fixtures and seeds, Copy candidates] "area": "Karve Road, Karve Nagar, Pune",
1992 [Geography, Tuning, Fixtures and seeds] "lat": 18.501598,
1993 [Geography, Tuning, Fixtures and seeds] "lon": 73.815275,
1994 [Fixtures and seeds] "wheelchair": null
1995 [Fixtures and seeds] },
1996 [Fixtures and seeds] {
1997 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
1998 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Shukrawar Peth)",
1999 [Fixtures and seeds] "category": "atm",
2000 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2001 [Geography, Fixtures and seeds, Copy candidates] "area": "Bajirao Road, Shukrawar Peth, Pune",
2002 [Geography, Tuning, Fixtures and seeds] "lat": 18.513697,
2003 [Geography, Tuning, Fixtures and seeds] "lon": 73.853945,
2004 [Fixtures and seeds] "wheelchair": null
2005 [Fixtures and seeds] },
2006 [Fixtures and seeds] {
2007 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2008 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Erandwane)",
2009 [Fixtures and seeds] "category": "atm",
2010 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2011 [Geography, Fixtures and seeds, Copy candidates] "area": "Dr. Ketkar Path, Erandwane, Pune",
2012 [Geography, Tuning, Fixtures and seeds] "lat": 18.516075,
2013 [Geography, Tuning, Fixtures and seeds] "lon": 73.834129,
2014 [Fixtures and seeds] "wheelchair": null
2015 [Fixtures and seeds] },
2016 [Fixtures and seeds] {
2017 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2018 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Aundh)",
2019 [Fixtures and seeds] "category": "atm",
2020 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2021 [Geography, Fixtures and seeds, Copy candidates] "area": "University Road, Aundh, Pune",
2022 [Geography, Tuning, Fixtures and seeds] "lat": 18.555019,
2023 [Geography, Tuning, Fixtures and seeds] "lon": 73.823019,
2024 [Fixtures and seeds] "wheelchair": null
2025 [Fixtures and seeds] },
2026 [Fixtures and seeds] {
2027 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2028 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Navi Peth)",
2029 [Fixtures and seeds] "category": "atm",
2030 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2031 [Geography, Fixtures and seeds, Copy candidates] "area": "Lalbahadur Shashtri Marg, Navi Peth, Pune",
2032 [Geography, Tuning, Fixtures and seeds] "lat": 18.508124,
2033 [Geography, Tuning, Fixtures and seeds] "lon": 73.843897,
2034 [Fixtures and seeds] "wheelchair": null
2035 [Fixtures and seeds] },
2036 [Fixtures and seeds] {
2037 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2038 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Aundh)",
2039 [Fixtures and seeds] "category": "atm",
2040 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2041 [Geography, Fixtures and seeds, Copy candidates] "area": "Sanghvi Kesari Road, Aundh, Pune",
2042 [Geography, Tuning, Fixtures and seeds] "lat": 18.560462,
2043 [Geography, Tuning, Fixtures and seeds] "lon": 73.812708,
2044 [Fixtures and seeds] "wheelchair": null
2045 [Fixtures and seeds] },
2046 [Fixtures and seeds] {
2047 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2048 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Somwar Peth)",
2049 [Fixtures and seeds] "category": "atm",
2050 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2051 [Geography, Fixtures and seeds, Copy candidates] "area": "Dhole Patil Road, Somwar Peth, Pune",
2052 [Geography, Tuning, Fixtures and seeds] "lat": 18.534757,
2053 [Geography, Tuning, Fixtures and seeds] "lon": 73.876114,
2054 [Fixtures and seeds] "wheelchair": null
2055 [Fixtures and seeds] },
2056 [Fixtures and seeds] {
2057 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2058 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Shelke Nagar)",
2059 [Fixtures and seeds] "category": "atm",
2060 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2061 [Geography, Fixtures and seeds, Copy candidates] "area": "Narhe Road, Shelke Nagar, Pune",
2062 [Geography, Tuning, Fixtures and seeds] "lat": 18.453982,
2063 [Geography, Tuning, Fixtures and seeds] "lon": 73.820721,
2064 [Fixtures and seeds] "wheelchair": null
2065 [Fixtures and seeds] },
2066 [Fixtures and seeds] {
2067 [Geography, Fixtures and seeds] "id": "pune-atm-13633132632",
2068 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Karve Nagar)",
2069 [Fixtures and seeds] "category": "atm",
2070 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2071 [Geography, Fixtures and seeds, Copy candidates] "area": "Samartha Path, Karve Nagar, Pune",
2072 [Geography, Tuning, Fixtures and seeds] "lat": 18.495374,
2073 [Geography, Tuning, Fixtures and seeds] "lon": 73.826026,
2074 [Fixtures and seeds] "wheelchair": null
2075 [Fixtures and seeds] },
2076 [Fixtures and seeds] {
2077 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2078 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Manik Baug)",
2079 [Fixtures and seeds] "category": "atm",
2080 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2081 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Manik Baug, Pune",
2082 [Geography, Tuning, Fixtures and seeds] "lat": 18.478832,
2083 [Geography, Tuning, Fixtures and seeds] "lon": 73.824041,
2084 [Fixtures and seeds] "wheelchair": null
2085 [Fixtures and seeds] },
2086 [Fixtures and seeds] {
2087 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-atm-[REDACTED phone]",
2088 [Fixtures and seeds, Copy candidates] "name": "Bank of Maharashtra (Erandwane)",
2089 [Fixtures and seeds] "category": "atm",
2090 [Fixtures and seeds] "categoryLabel": "ATM / Bank",
2091 [Geography, Fixtures and seeds, Copy candidates] "area": "Karve Road, Erandwane, Pune",
2092 [Geography, Tuning, Fixtures and seeds] "lat": 18.50293,
2093 [Geography, Tuning, Fixtures and seeds] "lon": 73.81819,
2094 [Fixtures and seeds] "wheelchair": null
2095 [Fixtures and seeds] },
2096 [Fixtures and seeds] {
2097 [Geography, Fixtures and seeds] "id": "pune-bus_stop-11292638607",
2098 [Fixtures and seeds, Copy candidates] "name": "Lagad Mala PMPML Bus Stop",
2099 [Fixtures and seeds] "category": "bus_stop",
2100 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2101 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Vadgaon Budruk, Pune",
2102 [Geography, Tuning, Fixtures and seeds] "lat": 18.458005,
2103 [Geography, Tuning, Fixtures and seeds] "lon": 73.807948,
2104 [Fixtures and seeds] "wheelchair": null
2105 [Fixtures and seeds] },
2106 [Fixtures and seeds] {
2107 [Geography, Fixtures and seeds] "id": "pune-bus_stop-10766095482",
2108 [Fixtures and seeds, Copy candidates] "name": "Kolhewadi / CWPRS Main Gate PMPML Bus Stop",
2109 [Fixtures and seeds] "category": "bus_stop",
2110 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2111 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Pune",
2112 [Geography, Tuning, Fixtures and seeds] "lat": 18.444625,
2113 [Geography, Tuning, Fixtures and seeds] "lon": 73.78517,
2114 [Fixtures and seeds] "wheelchair": null
2115 [Fixtures and seeds] },
2116 [Fixtures and seeds] {
2117 [Geography, Fixtures and seeds] "id": "pune-bus_stop-10766095483",
2118 [Fixtures and seeds, Copy candidates] "name": "Kirkatwadi PMPML Bus Stop",
2119 [Fixtures and seeds] "category": "bus_stop",
2120 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2121 [Geography, Fixtures and seeds, Copy candidates] "area": "Sinhagad Road, Pune",
2122 [Geography, Tuning, Fixtures and seeds] "lat": 18.446301,
2123 [Geography, Tuning, Fixtures and seeds] "lon": 73.78889,
2124 [Fixtures and seeds] "wheelchair": null
2125 [Fixtures and seeds] },
2126 [Fixtures and seeds] {
2127 [Geography, Fixtures and seeds] "id": "pune-bus_stop-678693424",
2128 [Fixtures and seeds, Copy candidates] "name": "Swargate PMPML Depot",
2129 [Fixtures and seeds] "category": "bus_stop",
2130 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2131 [Geography, Fixtures and seeds, Copy candidates] "area": "Jagannath Shankarsheth Marg, Swargate, Pune",
2132 [Geography, Tuning, Fixtures and seeds] "lat": 18.500393,
2133 [Geography, Tuning, Fixtures and seeds] "lon": 73.861338,
2134 [Fixtures and seeds] "wheelchair": null
2135 [Fixtures and seeds] },
2136 [Fixtures and seeds] {
2137 [Geography, Fixtures and seeds] "id": "pune-bus_stop-13429998538",
2138 [Fixtures and seeds] "name": "Swargate",
2139 [Fixtures and seeds] "category": "bus_stop",
2140 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2141 [Geography, Fixtures and seeds, Copy candidates] "area": "Swargate MSRTC Bus Stand Road, Swargate, Pune",
2142 [Geography, Tuning, Fixtures and seeds] "lat": 18.499977,
2143 [Geography, Tuning, Fixtures and seeds] "lon": 73.859029,
2144 [Fixtures and seeds] "wheelchair": null
2145 [Fixtures and seeds] },
2146 [Fixtures and seeds] {
2147 [Geography, Fixtures and seeds] "id": "pune-bus_stop-817474247",
2148 [Fixtures and seeds, Copy candidates] "name": "Swargate MSRTC Bus Stand",
2149 [Fixtures and seeds] "category": "bus_stop",
2150 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2151 [Geography, Fixtures and seeds, Copy candidates] "area": "Swargate MSRTC Bus Stand Road, Swargate, Pune",
2152 [Geography, Tuning, Fixtures and seeds] "lat": 18.499942,
2153 [Geography, Tuning, Fixtures and seeds] "lon": 73.858905,
2154 [Fixtures and seeds] "wheelchair": null
2155 [Fixtures and seeds] },
2156 [Fixtures and seeds] {
2157 [Geography, Fixtures and seeds] "id": "pune-bus_stop-817474249",
2158 [Fixtures and seeds, Copy candidates] "name": "Swargate MSRTC Bus Stand-2",
2159 [Fixtures and seeds] "category": "bus_stop",
2160 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2161 [Geography, Fixtures and seeds, Copy candidates] "area": "Swargate MSRTC Bus Stand Road, Swargate, Pune",
2162 [Geography, Tuning, Fixtures and seeds] "lat": 18.499514,
2163 [Geography, Tuning, Fixtures and seeds] "lon": 73.859714,
2164 [Fixtures and seeds] "wheelchair": null
2165 [Fixtures and seeds] },
2166 [Fixtures and seeds] {
2167 [Geography, Fixtures and seeds] "id": "pune-bus_stop-13556651712",
2168 [Fixtures and seeds] "name": "Katraj",
2169 [Fixtures and seeds] "category": "bus_stop",
2170 [Fixtures and seeds, Copy candidates] "categoryLabel": "Bus Stop",
2171 [Geography, Fixtures and seeds, Copy candidates] "area": "Satara Road, Katraj, Pune",
2172 [Geography, Tuning, Fixtures and seeds] "lat": 18.446762,
2173 [Geography, Tuning, Fixtures and seeds] "lon": 73.859075,
2174 [Fixtures and seeds] "wheelchair": null
2175 [Fixtures and seeds] },
2176 [Fixtures and seeds] {
2177 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-railway_station-[REDACTED phone]",
2178 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune Railway Station",
2179 [Fixtures and seeds] "category": "railway_station",
2180 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2181 [Geography, Fixtures and seeds, Copy candidates] "area": "Raja Bahadur Mill Marg, Mangalwar Peth, Pune",
2182 [Geography, Tuning, Fixtures and seeds] "lat": 18.529759,
2183 [Geography, Tuning, Fixtures and seeds] "lon": 73.872409,
2184 [Fixtures and seeds] "wheelchair": null
2185 [Fixtures and seeds] },
2186 [Fixtures and seeds] {
2187 [Geography, Fixtures and seeds] "id": "pune-railway_station-151720281",
2188 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune Railway Station",
2189 [Fixtures and seeds] "category": "railway_station",
2190 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2191 [Geography, Fixtures and seeds, Copy candidates] "area": "Somwar Peth, Pune",
2192 [Geography, Tuning, Fixtures and seeds] "lat": 18.52783,
2193 [Geography, Tuning, Fixtures and seeds] "lon": 73.868777,
2194 [Fixtures and seeds] "wheelchair": null
2195 [Fixtures and seeds] },
2196 [Fixtures and seeds] {
2197 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-railway_station-[REDACTED phone]",
2198 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune Railway Station",
2199 [Fixtures and seeds] "category": "railway_station",
2200 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2201 [Geography, Fixtures and seeds, Copy candidates] "area": "His Highness The Prince Aga Khan Marg, Somwar Peth, Pune",
2202 [Geography, Tuning, Fixtures and seeds] "lat": 18.528552,
2203 [Geography, Tuning, Fixtures and seeds] "lon": 73.874969,
2204 [Fixtures and seeds] "wheelchair": null
2205 [Fixtures and seeds] },
2206 [Fixtures and seeds] {
2207 [Geography, Fixtures and seeds] "id": "pune-railway_station-11097527713",
2208 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune Railway Station",
2209 [Fixtures and seeds] "category": "railway_station",
2210 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2211 [Geography, Fixtures and seeds, Copy candidates] "area": "Raja Bahadur Mill Marg, Mangalwar Peth, Pune",
2212 [Geography, Tuning, Fixtures and seeds] "lat": 18.529723,
2213 [Geography, Tuning, Fixtures and seeds] "lon": 73.872597,
2214 [Fixtures and seeds] "wheelchair": null
2215 [Fixtures and seeds] },
2216 [Fixtures and seeds] {
2217 [Geography, Fixtures and seeds] "id": "pune-railway_station-763549837",
2218 [Fixtures and seeds] "name": "Shivajinagar",
2219 [Fixtures and seeds] "category": "railway_station",
2220 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2221 [Geography, Fixtures and seeds, Copy candidates] "area": "Shivajinagar Railway Station Road, Shivajinagar, Pune",
2222 [Geography, Tuning, Fixtures and seeds] "lat": 18.532591,
2223 [Geography, Tuning, Fixtures and seeds] "lon": 73.851311,
2224 [Fixtures and seeds] "wheelchair": null
2225 [Fixtures and seeds] },
2226 [Fixtures and seeds] {
2227 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-railway_station-[REDACTED phone]",
2228 [Fixtures and seeds] "name": "Shivajinagar",
2229 [Fixtures and seeds] "category": "railway_station",
2230 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2231 [Geography, Fixtures and seeds, Copy candidates] "area": "Ganeshkhind Road, Shivajinagar, Pune",
2232 [Geography, Tuning, Fixtures and seeds] "lat": 18.53043,
2233 [Geography, Tuning, Fixtures and seeds] "lon": 73.848715,
2234 [Fixtures and seeds] "wheelchair": null
2235 [Fixtures and seeds] },
2236 [Fixtures and seeds] {
2237 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-railway_station-[REDACTED phone]",
2238 [Fixtures and seeds, Copy candidates] "name": "Kasba Peth Metro Station",
2239 [Fixtures and seeds] "category": "railway_station",
2240 [Fixtures and seeds, Copy candidates] "categoryLabel": "Railway Station",
2241 [Geography, Fixtures and seeds, Copy candidates] "area": "Agarwal Marg, Kasba Peth, Pune",
2242 [Geography, Tuning, Fixtures and seeds] "lat": 18.521323,
2243 [Geography, Tuning, Fixtures and seeds] "lon": 73.859513,
2244 [Fixtures and seeds] "wheelchair": null
2245 [Fixtures and seeds] },
2246 [Fixtures and seeds] {
2247 [Credentials or identity, Geography, Fixtures and seeds] "id": "pune-public_building-[REDACTED phone]",
2248 [Fixtures and seeds, Copy candidates] "name": "Model Colony Post Office",
2249 [Fixtures and seeds] "category": "public_building",
2250 [Fixtures and seeds, Copy candidates] "categoryLabel": "Public Building",
2251 [Geography, Fixtures and seeds, Copy candidates] "area": "Mamasaheb Chitale Path, Model Colony, Pune",
2252 [Geography, Tuning, Fixtures and seeds] "lat": 18.52887,
2253 [Geography, Tuning, Fixtures and seeds] "lon": 73.838152,
2254 [Fixtures and seeds] "wheelchair": null
2255 [Fixtures and seeds] },
2256 [Fixtures and seeds] {
2257 [Geography, Fixtures and seeds] "id": "pune-public_building-672223102",
2258 [Geography, Fixtures and seeds, Copy candidates] "name": "Pune General Post Office",
2259 [Fixtures and seeds] "category": "public_building",
2260 [Fixtures and seeds, Copy candidates] "categoryLabel": "Public Building",
2261 [Geography, Fixtures and seeds, Copy candidates] "area": "Sadhu Vaswani Path, Somwar Peth, Pune",
2262 [Geography, Tuning, Fixtures and seeds] "lat": 18.522932,
2263 [Geography, Tuning, Fixtures and seeds] "lon": 73.87565,
2264 [Fixtures and seeds] "wheelchair": null
2265 [Fixtures and seeds] },
2266 [Fixtures and seeds] {
2267 [Geography, Fixtures and seeds] "id": "pune-public_building-885040321",
2268 [Fixtures and seeds, Copy candidates] "name": "A.R.S Inamdar Public library",
2269 [Fixtures and seeds] "category": "public_building",
2270 [Fixtures and seeds, Copy candidates] "categoryLabel": "Public Building",
2271 [Geography, Fixtures and seeds, Copy candidates] "area": "Jagannath Shankarsheth Marg, Pune Cantonment, Pune",
2272 [Geography, Tuning, Fixtures and seeds] "lat": 18.50311,
2273 [Geography, Tuning, Fixtures and seeds] "lon": 73.877267,
2274 [Fixtures and seeds] "wheelchair": null
2275 [Fixtures and seeds] },
2276 [Fixtures and seeds] {
2277 [Geography, Fixtures and seeds] "id": "pune-public_building-11832252044",
2278 [Fixtures and seeds, Copy candidates] "name": "A.R.S. Inamdar Public Library",
2279 [Fixtures and seeds] "category": "public_building",
2280 [Fixtures and seeds, Copy candidates] "categoryLabel": "Public Building",
2281 [Geography, Fixtures and seeds, Copy candidates] "area": "Castellino Marg, Pune Cantonment, Pune",
2282 [Geography, Tuning, Fixtures and seeds] "lat": 18.505454,
2283 [Geography, Tuning, Fixtures and seeds] "lon": 73.878071,
2284 [Fixtures and seeds] "wheelchair": null
2285 [Fixtures and seeds] }
2286 [Fixtures and seeds] ];
2288 [Fixtures and seeds] export function isInPuneRegion(lat: number, lon: number): boolean {
2289 [Geography, Tuning, Fixtures and seeds] return lat >= 18.39 && lat <= 18.70 && lon >= 73.68 && lon <= 74.01;
2290 [Fixtures and seeds] }
2292 [Fixtures and seeds] function haversineMeters(aLat: number, aLon: number, bLat: number, bLon: number): number {
2293 [Fixtures and seeds] const toRad = (deg: number) => (deg * Math.PI) / 180;
2294 [Fixtures and seeds] const dLat = toRad(bLat - aLat);
2295 [Fixtures and seeds] const dLon = toRad(bLon - aLon);
2296 [Fixtures and seeds] const h =
2297 [Tuning, Fixtures and seeds] Math.sin(dLat / 2) ** 2 +
2298 [Tuning, Fixtures and seeds] Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
2299 [Fixtures and seeds] return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
2300 [Fixtures and seeds] }
2302 [Fixtures and seeds] const ESSENTIAL_CATEGORIES: Array<Exclude<FacilityCategory, 'all'>> = [
2303 [Fixtures and seeds] 'hospital',
2304 [Fixtures and seeds] 'medical',
2305 [Fixtures and seeds] 'restroom',
2306 [Fixtures and seeds] 'parking',
2307 [Fixtures and seeds] 'restaurant',
2308 [Fixtures and seeds] 'cafe',
2309 [Fixtures and seeds] 'atm',
2310 [Fixtures and seeds] ];
2312 [Fixtures and seeds] export function findNearestPuneFacilities(
2313 [Fixtures and seeds] origin: { lat: number; lon: number },
2314 [Fixtures and seeds] category: FacilityCategory = 'all',
2315 [Tuning, Fixtures and seeds] radiusMeters = 5000,
2316 [Tuning, Fixtures and seeds] limit = 25,
2317 [Fixtures and seeds] ): NearbyFacility[] {
2318 [Fixtures and seeds] if (!isInPuneRegion(origin.lat, origin.lon)) return [];
2320 [Fixtures and seeds] const scored = PUNE_FACILITIES_CATALOG
2321 [Fixtures and seeds] .filter((entry) => category === 'all' || entry.category === category)
2322 [Fixtures and seeds] .map((entry) => {
2323 [Fixtures and seeds] const dist = haversineMeters(origin.lat, origin.lon, entry.lat, entry.lon);
2324 [Fixtures and seeds] return {
2325 [Fixtures and seeds] ...entry,
2326 [Fixtures and seeds] distanceMeters: dist,
2327 [Fixtures and seeds] estimatedWalkMinutes: Math.max(1, Math.round(dist / 78)),
2328 [Fixtures and seeds] };
2329 [Fixtures and seeds] })
2330 [Fixtures and seeds] .sort((a, b) => a.distanceMeters - b.distanceMeters);
2332 [Fixtures and seeds] const withinRadius = scored.filter((item) => item.distanceMeters <= radiusMeters);
2333 [Fixtures and seeds] if (category === 'all') {
2335 [Fixtures and seeds] const picked = new Map<string, NearbyFacility>();
2336 [Fixtures and seeds] for (const cat of ESSENTIAL_CATEGORIES) {
2337 [Tuning, Fixtures and seeds] const closest = scored.find((item) => item.category === cat && item.distanceMeters <= 12000);
2338 [Fixtures and seeds] if (closest) picked.set(closest.id, closest);
2339 [Fixtures and seeds] }
2340 [Fixtures and seeds] for (const item of withinRadius) {
2341 [Fixtures and seeds] if (picked.size >= limit) break;
2342 [Fixtures and seeds] if (!picked.has(item.id)) picked.set(item.id, item);
2343 [Fixtures and seeds] }
2344 [Tuning, Fixtures and seeds] if (picked.size < Math.min(10, limit)) {
2345 [Fixtures and seeds] for (const item of scored) {
2346 [Tuning, Fixtures and seeds] if (picked.size >= Math.min(12, limit)) break;
2347 [Tuning, Fixtures and seeds] if (!picked.has(item.id) && item.distanceMeters <= 12000) picked.set(item.id, item);
2348 [Fixtures and seeds] }
2349 [Fixtures and seeds] }
2350 [Tuning, Fixtures and seeds] return Array.from(picked.values()).sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, limit);
2351 [Fixtures and seeds] }
2353 [Tuning, Fixtures and seeds] if (withinRadius.length >= 3) {
2354 [Tuning, Fixtures and seeds] return withinRadius.slice(0, limit);
2355 [Fixtures and seeds] }
2357 [Tuning, Fixtures and seeds] const expanded = scored.filter((item) => item.distanceMeters <= 12000);
2358 [Tuning, Fixtures and seeds] return (expanded.length > 0 ? expanded : scored.slice(0, 3)).slice(0, limit);
2359 [Fixtures and seeds] }
~~~~

### frontend/src/services/navigation/routeService.ts

~~~~text
3 [Locales] export type RouteLanguage = 'en' | 'hi';
89 [Tuning] return typeof route.distanceMeters === 'number' && Number.isFinite(route.distanceMeters) && route.distanceMeters >= 0 &&
94 [Tuning] (point as LocationCoordinates).lat >= -90 && (point as LocationCoordinates).lat <= 90 &&
97 [Tuning] (point as LocationCoordinates).lon >= -180 && (point as LocationCoordinates).lon <= 180) &&
109 [Tuning] let lat = 0;
110 [Tuning] let lon = 0;
125 [Tuning] points.push({ lat: lat / 1e6, lon: lon / 1e6 });
135 [Copy candidates] return idx === 0 ? 'Recommended Route' : `Route ${idx + 1}`;
163 [Tuning] timeoutMs = 15000,
165 [Tuning] const maxMeters = mode === 'pedestrian' ? 10000 : mode === 'bicycle' ? 50000 : 200000;
171 [Network] const res = await fetch('https://valhalla1.openstreetmap.de/route', {
195 [Locales] language: language === 'hi' ? 'hi-IN' : 'en-US',
205 [Tuning] const distMeters = Math.round(Number(trip.summary?.length || 0) * 1000);
226 [Tuning] distanceMeters: Math.max(1, distMeters),
236 [Copy candidates] note: 'Walkways & sidewalks prioritized via OpenStreetMap; verify crossings locally.',
255 [Network, Tuning] const osrmUrl = `https://router.project-osrm.org/route/v1/${profile}/${origin.lon},${origin.lat};${destination.lon},${destination.lat}` +
258 [Copy candidates] if (!res.ok) throw new RouteRequestError('ROUTE_PROVIDER_ERROR', 'Route provider returned an error.', res.status);
261 [Copy candidates] throw new RouteRequestError('ROUTE_NOT_FOUND', 'No route was found for this destination.', 404);
266 [Tuning] const distanceMeters = Math.max(1, Math.round(Number(r.distance) || 0));
268 [Tuning, Copy candidates] throw new RouteRequestError('ROUTE_TOO_LONG', 'This route exceeds the distance limit.', 422);
271 [Tuning] ? Math.max(1, Math.round(distanceMeters / 1.35))
273 [Tuning] ? Math.max(1, Math.round(distanceMeters / 4.2))
274 [Tuning] : Math.max(1, Math.round(Number(r.duration) || distanceMeters / 10));
290 [Copy candidates] ? 'Arrive at your destination.'
308 [Copy candidates] maneuvers.push({ instruction: 'Walk toward your destination.', beginShapeIndex: 0, endShapeIndex: shape.length - 1, bearingAfter: null, type: 1 });
321 [Copy candidates] note: 'Backup foot route (OSRM); sidewalk and crossing safety details are unavailable.',
328 [Copy candidates] if (parsed.length === 0) throw new RouteRequestError('ROUTE_NOT_FOUND', 'No route was found.', 404);
344 [Tuning] const timeoutMs = dependencies.timeoutMs ?? 15000;
363 [Copy candidates] throw new Error('Walking route request returned invalid JSON.');
371 [Copy candidates] typeof error?.message === 'string' ? error.message : 'Walking route request failed. Please try again.',
375 [Copy candidates] if (!isRoute(payload)) throw new Error('Walking route request returned invalid route data.');
378 [Tuning] const isClientValidationOrLimit = err instanceof RouteRequestError && (err.status === 400 || err.status === 422);
413 [Tuning] const timeoutMs = dependencies.timeoutMs ?? 15000;
433 [Copy candidates] summaryLabel: 'Recommended Route',
441 [Copy candidates] throw new Error('Route suggestions request returned invalid JSON.');
449 [Copy candidates] typeof error?.message === 'string' ? error.message : 'Route suggestions request failed. Please try again.',
455 [Copy candidates] throw new Error('Route suggestions request returned invalid route data.');
459 [Tuning] const isClientValidationOrLimit = err instanceof RouteRequestError && (err.status === 400 || err.status === 422);
~~~~

### frontend/src/services/navigation/routeTracker.test.ts

~~~~text
15 [Geography, Tuning] const start = { lat: 18.52, lon: 73.85 };
16 [Tuning] const metersPerLongitudeDegree = 111320 * Math.cos(start.lat * Math.PI / 180);
17 [Tuning] const atMeters = (east: number, north = 0) => ({
18 [Tuning] lat: start.lat + north / 111320,
22 [Tuning] distanceMeters: 300,
24 [Tuning] shape: [atMeters(0), atMeters(100), atMeters(200), atMeters(300)],
26 [Copy candidates] { instruction: 'Walk east.', beginShapeIndex: 0, endShapeIndex: 1, bearingAfter: 90, type: 1 },
27 [Copy candidates] { instruction: 'Turn left.', beginShapeIndex: 2, endShapeIndex: 3, bearingAfter: 0, type: 15 },
28 [Copy candidates] { instruction: 'Arrive at your destination.', beginShapeIndex: 3, endShapeIndex: 3, bearingAfter: 0, type: 4 },
36 [Copy candidates] test('normal GPS walk announces a turn at 30 m and 10 m once each', () => {
44 [Copy candidates] assert.deepEqual(thirty.events, [{ type: 'turn', stage: 30, instruction: 'Turn left.' }]);
48 [Copy candidates] assert.deepEqual(ten.events, [{ type: 'turn', stage: 10, instruction: 'Turn left.' }]);
52 [Copy candidates] test('jitter does not move progress backwards or repeat a turn prompt', () => {
63 [Copy candidates] test('weak or stale GPS reports a warning and emits no turn prompts', () => {
76 [Copy candidates] test('three consecutive off-route fixes trigger one reroute, subject to cooldown', () => {
92 [Tuning] const afterCooldown = updateRouteTracker(route, state, fix(100, 34000, 60), 34000);
96 [Copy candidates] test('arrival within 15 m emits a single near-destination event', () => {
103 [Copy candidates] test('initial direction uses a reliable compass heading and rejects unreliable heading', () => {
109 [Copy candidates] test('computes turn-by-turn steps, next turn distance, and ETA formatting', () => {
118 [Copy candidates] assert.equal(nextTurn.instruction, 'Turn left.');
119 [Tuning] assert.ok(nextTurn.distanceToTurnMeters >= 45 && nextTurn.distanceToTurnMeters <= 55);
122 [Copy candidates] assert.equal(formatNavDistance(420), '420 m');
123 [Copy candidates] assert.equal(formatNavDistance(1460), '1.5 km');
124 [Tuning, Copy candidates] assert.equal(formatNavDuration(240), '4 min');
125 [Tuning, Copy candidates] assert.equal(formatNavDuration(3900), '1 hr 5 min');
~~~~

### frontend/src/services/navigation/routeTracker.ts

~~~~text
32 [Tuning] const EARTH_RADIUS_METERS = 6371000;
33 [Tuning] const MAX_ACCURACY_METERS = 20;
34 [Tuning] const MAX_FIX_AGE_MS = 10000;
35 [Tuning] const OFF_ROUTE_METERS = 35;
37 [Tuning] const REROUTE_COOLDOWN_MS = 30000;
53 [Tuning] Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(lonDelta / 2) ** 2;
54 [Tuning] return EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
58 [Tuning] const cumulativeMeters = [0];
61 [Tuning] cumulativeMeters[index - 1] + distanceBetween(route.shape[index - 1], route.shape[index]),
64 [Tuning] return { cumulativeMeters, totalMeters: cumulativeMeters[cumulativeMeters.length - 1] };
81 [Tuning] const meanLatitude = radians((start.lat + end.lat + fix.lat) / 3);
90 [Tuning] : Math.max(0, Math.min(1, (((fix.lon * xScale - startX) * dx) +
98 [Tuning] (metrics.cumulativeMeters[index + 1] - metrics.cumulativeMeters[index]) * projection;
99 [Tuning] const backwardsPenalty = Math.max(0, previousProgress - progressMeters - 3) * 2;
126 [Tuning] cumulativeMeters[maneuver.beginShapeIndex] - progressMeters >= -1,
141 [Tuning] progressMeters: 0,
157 [Tuning] const remainingMeters = Math.max(0, metrics.totalMeters - state.progressMeters);
162 [Tuning] return { state, events, remainingMeters, currentInstruction: instruction, crossTrackMeters: 0 };
168 [Tuning] !Number.isFinite(fixAge) || fixAge > MAX_FIX_AGE_MS || fixAge < -5000;
198 [Tuning] nextState = { ...nextState, offRouteFixes: 0, progressMeters: nearest.progressMeters };
199 [Tuning] const updatedRemaining = Math.max(0, metrics.totalMeters - nextState.progressMeters);
260 [Tuning] const safeProgress = Math.max(0, progressMeters);
264 [Tuning] const startMeters = cumulativeMeters[maneuver.beginShapeIndex] ?? 0;
266 [Tuning] const distanceMeters = Math.max(0, Math.round(endMeters - startMeters));
267 [Tuning] const durationSeconds = totalMeters > 0
268 [Tuning] ? Math.max(0, Math.round(route.durationSeconds * ((endMeters - startMeters) / totalMeters)))
272 [Tuning] if (!isLast && safeProgress >= endMeters - 1 && endMeters > 0) {
304 [Tuning] step.startMeters - progressMeters >= -1,
308 [Tuning] ? Math.max(0, Math.round(nextTurnStep.startMeters - progressMeters))
309 [Tuning] : Math.max(0, Math.round(currentStep.endMeters - progressMeters));
320 [Tuning] const safeRemaining = Math.max(0, remainingMeters);
321 [Tuning] if (route.distanceMeters <= 0) return 0;
322 [Tuning] const ratio = Math.min(1, safeRemaining / route.distanceMeters);
327 [Tuning] const safeMeters = Math.max(0, meters);
328 [Tuning] if (safeMeters < 1000) {
331 [Tuning] return `${(safeMeters / 1000).toFixed(1)} km`;
336 [Copy candidates] if (safeSeconds <= 0) return '0 min';
337 [Copy candidates] if (safeSeconds < 60) return '< 1 min';
346 [Tuning] const etaDate = new Date(nowMs + Math.max(0, remainingSeconds) * 1000);
362 [Tuning] const lat1 = radians(first.lat);
363 [Tuning] const lat2 = radians(next.lat);
~~~~

### frontend/src/services/ocrDeduplication.ts

~~~~text
8 [Tuning] export function computeFrameSignature(base64: string): string {
11 [Fixtures and seeds] const sampleCount = 32;
14 [Fixtures and seeds] for (let i = 0; i < len && sample.length < sampleCount; i += step) {
17 [Fixtures and seeds] return `${len}:${sample}`;
25 [Fixtures and seeds] const [prevLenStr, prevSample = ''] = prevSig.split(':');
26 [Fixtures and seeds] const [nextLenStr, nextSample = ''] = nextSig.split(':');
58 [Credentials or identity] [REDACTED credential or identity context]
59 [Credentials or identity] [REDACTED credential or identity context]
60 [Credentials or identity, Tuning] [REDACTED credential or identity context]
66 [Credentials or identity] [REDACTED credential or identity context]
75 [Tuning] constructor(cooldownMs: number = 9000) {
86 [Tuning] if (sim >= 0.78 && elapsed < this.cooldownMs) {
~~~~

### frontend/src/services/ocrVisionService.ts

~~~~text
27 [Locales] language: SupportedLanguageCode = 'en',
43 [Copy candidates] error: 'Scan already in progress'
49 [Tuning] const timeoutMs = fastGlance ? 12000 : 30000;
96 [Copy candidates] error: busyData.error || 'OCR engine busy'
101 [Copy candidates] throw new Error(`OCR backend error: ${response.status}`);
115 [Copy candidates] error: 'OCR scan cancelled'
124 [Copy candidates] spokenSummary: 'Unable to read text from frame. Please hold steady and try again.',
138 [Locales] language: SupportedLanguageCode = 'en'
145 [Locales] language: SupportedLanguageCode = 'en',
153 [Locales] language: SupportedLanguageCode = 'en'
161 [Tuning] signal: AbortSignal.timeout(20000)
164 [Copy candidates] if (!response.ok) throw new Error(`Read aloud error: ${response.status}`);
~~~~

### frontend/src/services/offlineSyncService.ts

~~~~text
59 [Assets and models] const file = new File(Paths.document, `${key}.json`);
84 [Assets and models] const file = new File(Paths.document, `${key}.json`);
149 [Tuning] const timer = setTimeout(() => controller.abort(), 5000);
195 [Tuning] const timer = setTimeout(() => controller.abort(), 5000);
231 [Tuning] const timer = setTimeout(() => controller.abort(), 6000);
244 [Tuning] async fetchOcrHistory(phone: string, limit = 25): Promise<OcrHistoryEntry[] | null> {
248 [Tuning] const timer = setTimeout(() => controller.abort(), 6000);
~~~~

### frontend/src/services/socketClient.ts

~~~~text
47 [Copy candidates] emitEmergencySOS(locationInfo: string = 'Oak Lane') {
~~~~

### frontend/src/services/voiceAssistantBackend.ts

~~~~text
18 [Network, Tuning] if (match && match[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
24 [Tuning] const hostUri = Constants.expoConfig?.hostUri || (Constants.manifest as any)?.debuggerHost || (Constants as any)?.manifest2?.extra?.expoClient?.hostUri;
26 [Tuning] const rawHost = hostUri.split(':')[0];
27 [Network, Tuning] if (rawHost && rawHost !== 'localhost' && rawHost !== '127.0.0.1') {
35 [Network, Tuning] if (match && match[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
43 [Network, Tuning] if (webHost && webHost !== 'localhost' && webHost !== '127.0.0.1') {
56 [Network, Tuning] list.push(`http://${dynamicHost}:5001`);
61 [Network] list.push('http://10.0.2.2:5001');
65 [Network, Tuning] list.push('http://localhost:5001');
66 [Network] list.push('http://127.0.0.1:5001');
81 [Tuning] const pingRes = await fetchWithTimeout(`${url}/api/ping`, {}, 1500);
88 [Tuning] const res = await fetchWithTimeout(`${url}/api/health`, {}, 2500);
101 [Network, Tuning] : (candidates.find(u => !u.includes('localhost') && !u.includes('127.0.0.1')) || candidates[0]);
114 [Tuning] const fetchWithTimeout = async (url: string, options: any = {}, timeoutMs = 60000): Promise<Response> => {
128 [Locales] { code: 'en', name: 'English', nativeName: 'English (US)', flag: '🇬🇧', whisperLang: 'en' },
129 [Locales] { code: 'hi', name: 'Hindi', nativeName: 'हिंदी', flag: '🇮🇳', whisperLang: 'hi' },
130 [Locales] { code: 'mr', name: 'Marathi', nativeName: 'मराठी', flag: '🇮🇳', whisperLang: 'mr' },
131 [Locales] { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', flag: '🇮🇳', whisperLang: 'gu' },
132 [Locales] { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', flag: '🇮🇳', whisperLang: 'pa' },
133 [Locales] { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', flag: '🇮🇳', whisperLang: 'bn' },
134 [Locales] { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', flag: '🇮🇳', whisperLang: 'ta' },
135 [Locales] { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', flag: '🇮🇳', whisperLang: 'te' },
136 [Locales] { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', flag: '🇮🇳', whisperLang: 'kn' },
137 [Locales] { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', flag: '🇮🇳', whisperLang: 'ml' }
143 [Tuning] const res = await fetchWithTimeout(`${baseUrl}/api/health`, {}, 3000);
144 [Copy candidates] if (!res.ok) throw new Error('Backend healthcheck failed');
149 [Locales] activeLanguage: 'en',
156 [Locales] activeLanguage: 'en',
178 [Locales] export async function queryAIAssistant(query: string, language: SupportedLanguageCode = 'en', context = {}): Promise<{ answer: string; intent?: any }> {
192 [Copy candidates] throw new Error(`AI backend returned HTTP ${res.status}: ${errorText}`);
197 [Copy candidates] throw new Error('AI backend returned an empty answer');
213 [Tuning] const uploadFormDataXHR = (url: string, formData: FormData, timeoutMs = 20000): Promise<any> => {
226 [Copy candidates] const error: any = new Error(`Server returned HTTP ${xhr.status}: ${xhr.responseText}`);
232 [Copy candidates] xhr.onerror = () => reject(new Error('Network error uploading audio file'));
233 [Copy candidates] xhr.ontimeout = () => reject(new Error('Audio upload request timed out'));
238 [Locales] export async function requestWhisperSTT(audioBlob: Blob | null, languageCode: SupportedLanguageCode = 'en', sourceUri: string = 'device_mic'): Promise<string | null> {
258 [Assets and models] formData.append('audio', audioBlob, 'real_microphone_recording.wav');
281 [Locales, Tuning] export async function requestIndicF5TTS(text: string, languageCode: SupportedLanguageCode = 'en'): Promise<ArrayBuffer | null> {
295 [Tuning] console.log(`[VoiceAssistantBackend] IndicF5 TTS audio received: ${audioBuffer.byteLength} bytes`);
~~~~

### frontend/src/services/voiceCommandProcessor.ts

~~~~text
60 [Locales] code: 'mr',
63 [Copy candidates] confirmationMsg: 'Language changed to Marathi. भाषा मराठी मध्ये बदलली आहे.'
66 [Locales] code: 'hi',
69 [Copy candidates] confirmationMsg: 'Language changed to Hindi. भाषा हिंदी में बदल दी गई है।'
72 [Locales] code: 'en',
74 [Copy candidates] keywords: ['english', 'अंग्रेजी', 'इंग्रजी', 'इंग्लिश', 'in english'],
75 [Copy candidates] confirmationMsg: 'Language changed to English.'
78 [Locales] code: 'gu',
81 [Copy candidates] confirmationMsg: 'Language changed to Gujarati. ભાષા ગુજરાતીમાં બદલાઈ ગઈ છે.'
84 [Locales] code: 'pa',
87 [Copy candidates] confirmationMsg: 'Language changed to Punjabi. ਭਾਸ਼ਾ ਪੰਜਾਬੀ ਵਿੱਚ ਬਦਲ ਗਈ ਹੈ।'
90 [Locales] code: 'bn',
93 [Copy candidates] confirmationMsg: 'Language changed to Bengali. ভাষা বাংলায় পরিবর্তিত হয়েছে।'
96 [Locales] code: 'ta',
99 [Copy candidates] confirmationMsg: 'Language changed to Tamil. மொழி தமிழுக்கு மாற்றப்பட்டது.'
102 [Locales] code: 'te',
105 [Copy candidates] confirmationMsg: 'Language changed to Telugu. భాష తెలుగులోకి మార్చబడింది.'
108 [Locales] code: 'kn',
111 [Copy candidates] confirmationMsg: 'Language changed to Kannada. ಭಾಷೆಯನ್ನು ಕನ್ನಡಕ್ಕೆ ಬದಲಾಯಿಸಲಾಗಿದೆ.'
114 [Locales] code: 'ml',
117 [Copy candidates] confirmationMsg: 'Language changed to Malayalam. ഭാഷ മലയാളത്തിലേക്ക് മാറ്റി.'
127 [Copy candidates] 'thank you', 'thanks for watching', 'subtitles by', 'amara.org',
152 [Copy candidates] 'help me', 'i need help', 'मुझे मदद चाहिए', 'मदद करो', 'मदत करा', 'मेरी मदद करें', 'मेरी मदद करो',
159 [Copy candidates] 'sos', 'help me', 'call help', 'i need help', 'save me', 'emergency help',
160 [Copy candidates] 'आणीबाणी', 'मदत करा', 'वाचवा', 'आपातकालीन मदद', 'मदद करो', 'बचाओ', 'मुझे मदद चाहिए', 'मेरी मदद करें', 'मेरी मदद करो', 'एसओएस',
162 [Copy candidates] const openSosRequest = /(?:open|show).*sos/.test(normalized) || normalized === 'sos screen';
216 [Copy candidates] q === 'stop' || q === 'halt' || q === 'shut up' || q === 'quiet' || q === 'pause' ||
229 [Copy candidates] q.startsWith('close') || q === 'back' || q.includes('go back') || q.includes('dismiss') ||
236 [Copy candidates] feedbackPrompt: 'Closing screen.'
245 [Copy candidates] q.includes('പ്രൊഫൈൽ') || q.includes('প্রোফাইল') || q.includes('ਪ੍ਰੋਫਾਈਲ') || q.includes('my account') || q.includes('user account') ||
246 [Copy candidates] q.includes('edit profile') || q.includes('open profile') || q.includes('update profile')
251 [Copy candidates] feedbackPrompt: 'Opening User Profile and Medical ID.'
256 [Copy candidates] if (q.includes('logout') || q.includes('log out') || q.includes('reset profile') || q.includes('restart setup') || q.includes('start setup again')) {
260 [Copy candidates] feedbackPrompt: 'Logged out. Starting voice profile setup again.'
280 [Copy candidates] q.includes('name is') || q.includes('change name') || q.includes('set name') || q.includes('update name') || q.includes('call me') ||
281 [Copy candidates] q.includes('मेरा नाम') || q.includes('नाम रखो') || q.includes('नाम बदलो') ||
282 [Copy candidates] q.includes('माझं नाव') || q.includes('माझे नाव') || q.includes('नाव ठेवा') || q.includes('नाव बदला') || q.includes('नाव सेट')
300 [Copy candidates] q.includes('phone number') || q.includes('my phone is') || q.includes('change phone') || q.includes('update phone') ||
301 [Copy candidates] q.includes('मेरा फोन') || q.includes('नंबर बदलो') || q.includes('माझा फोन') || q.includes('नंबर बदला')
318 [Copy candidates] q.includes('add medicine') || q.includes('add medication') || q.includes('new medicine') || q.includes('add pill') ||
319 [Copy candidates] q.includes('दवा जोड़ो') || q.includes('नई दवा') || q.includes('गोली जोड़ो') ||
320 [Copy candidates] q.includes('औषध जोडा') || q.includes('नवीन औषध') || q.includes('गोळी जोडा') || q.includes('औषध ऍड') ||
334 [Copy candidates] valueString: medName || 'Daily Medication'
340 [Copy candidates] q.includes('delete medicine') || q.includes('remove medicine') || q.includes('delete medication') || q.includes('remove medication') || q.includes('delete pill') || q.includes('remove pill') ||
342 [Copy candidates] q.includes('औषध काढा') || q.includes('औषध हटवा') || q.includes('गोळी काढा');
356 [Copy candidates] if (q.includes('took my medicine') || q.includes('take medicine') || q.includes('confirm pill') || q.includes('medicine taken') || q.includes('दवा ले ली')) {
364 [Copy candidates] if (q.includes('dark mode') || q.includes('dark theme') || q.includes('black theme')) {
367 [Copy candidates] if (q.includes('light mode') || q.includes('light theme') || q.includes('white theme')) {
370 [Copy candidates] if (q.includes('high contrast') || q.includes('contrast mode')) {
373 [Copy candidates] if (q.includes('speak faster') || q.includes('faster voice') || q.includes('increase speed')) {
374 [Tuning] return { isCommand: true, action: 'updateSpeechRate', rateValue: 1.35 };
376 [Copy candidates] if (q.includes('speak slower') || q.includes('slower voice') || q.includes('decrease speed')) {
377 [Tuning] return { isCommand: true, action: 'updateSpeechRate', rateValue: 0.85 };
379 [Copy candidates] if (q.includes('large font') || q.includes('bigger text') || q.includes('large text')) {
382 [Copy candidates] if (q.includes('normal font') || q.includes('normal text') || q.includes('regular font')) {
388 [Copy candidates] q.includes('location') || q.includes('where am i') || q.includes('my location') || q.includes('gps') || q.includes('map') ||
398 [Copy candidates] q.includes('emergency') || q.includes('sos contacts') || q.includes('contacts') || q.includes('urgent') ||
407 [Copy candidates] q.includes('medical') || q.includes('health') || q.includes('medical record') || q.includes('health info') || q.includes('medical id') ||
416 [Copy candidates] q.includes('language') || q.includes('languages') || q.includes('speech language') ||
472 [Copy candidates] q.includes('family') || q.includes('caregiver') || q.includes('companion') || q.includes('family companion') ||
490 [Copy candidates] q === 'home' || q === 'main' || q.includes('home screen') || q.includes('main screen') ||
491 [Copy candidates] q === 'होम' || q === 'मुख्य' || q.includes('होम स्क्रीन') || q.includes('मुख्य स्क्रीन') ||
498 [Copy candidates] q.includes('assist mode') || q.includes('vision mode') ||
507 [Copy candidates] clean === 'prev mode' || clean === 'previous mode' || clean === 'previous section' ||
508 [Copy candidates] q.includes('पिछला मोड') || q.includes('मागचा मोड') || q.includes('मागील विभाग')
516 [Copy candidates] clean === 'next mode' || clean === 'next section' || clean === 'change mode' || clean === 'switch mode' ||
517 [Copy candidates] q.includes('change section') || q.includes('switch section') || q.includes('next section') || q.includes('open section') ||
518 [Copy candidates] q.includes('change mode') || q.includes('switch mode') || q.includes('next mode') || q.includes('open mode') ||
519 [Copy candidates] q.includes('section change') || q.includes('mode change') || q.includes('cycle section') ||
520 [Copy candidates] q.includes('सेक्शन खोलो') || q.includes('विभाग खोलो') || q.includes('सेक्शन उघडा') || q.includes('विभाग उघडा') ||
521 [Copy candidates] q.includes('सेक्शन बदल') || q.includes('विभाग बदल') || q.includes('अगला सेक्शन') || q.includes('पुढील सेक्शन') ||
522 [Copy candidates] q.includes('पुढचा मोड') || q.includes('अगला मोड') || q.includes('सेक्शन चालू') || q.includes('विभाग चालू') ||
523 [Copy candidates] q.includes('ઓપન સેક્શન') || q.includes('સેક્શન ખોલો') || q.includes('સેક્શન બદલો') || q.includes('વિભાગ ખોલો') ||
524 [Copy candidates] q.includes('ओपन सेक्शन') || q.includes('सेक्शन ओपन')
531 [Copy candidates] /open.*sos/i.test(q) || /show.*sos/i.test(q) || clean === 'sos screen'
539 [Copy candidates] q === 'sos' || q === 'help' || q === 'help me' || q.includes('i need help') ||
540 [Copy candidates] q.includes('save me') || q.includes('emergency help') ||
541 [Copy candidates] q.includes('आपातकालीन मदद') || q.includes('एसओएस') || q.includes('बचाओ') ||
542 [Copy candidates] q.includes('मुझे मदद चाहिए') || q.includes('मदत करा') || q.includes('वाचवा')
580 [Copy candidates] q.includes('selfie mode') || q.includes('selfie camera') ||
581 [Copy candidates] clean === 'flip camera' || clean === 'switch camera' || clean === 'change camera' || clean === 'camera' ||
599 [Copy candidates] q === 'scan' || clean === 'scan' || clean === 'yolo scan' ||
603 [Copy candidates] q.includes('स्कॅन करा') || q.includes('स्कैन करो') || q.includes('समोर काय आहे') ||
604 [Copy candidates] q.includes('सामने क्या है') || q.includes('रास्ता साफ है') || q.includes('अडथळा तपासा');
614 [Copy candidates] clean === 'take photo' || clean === 'take picture' ||
615 [Copy candidates] q.includes('फोटो काढा') || q.includes('फोटो खींचो') || q.includes('तस्वीर खींचो');
627 [Copy candidates] q.includes('पुन्हा सांगा') || q.includes('फिर से बोलो') || q.includes('दोहराएं') || q.includes('दोहराओ');
636 [Copy candidates] q.includes('विजन रोको') || q.includes('विजन थांबवा');
639 [Copy candidates] q.includes('विजन शुरू करो') || q.includes('विजन सुरू करा');
647 [Copy candidates] q.includes('spatial audio') || q.includes('3d audio') || q.includes('toggle audio')
~~~~

### frontend/src/services/voiceRecordingService.ts

~~~~text
14 [Locales] en: 'en-US',
15 [Locales] hi: 'hi-IN',
16 [Locales] mr: 'mr-IN',
17 [Locales] gu: 'gu-IN',
18 [Locales] pa: 'pa-IN',
19 [Locales] bn: 'bn-IN',
20 [Locales] ta: 'ta-IN',
21 [Locales] te: 'te-IN',
22 [Locales] kn: 'kn-IN',
23 [Locales] ml: 'ml-IN',
69 [Fixtures and seeds] private pcmSamples: Float32Array[] = [];
70 [Tuning, Fixtures and seeds] private audioSampleRate: number = 44100;
72 [Locales] private activeLangCode: string = 'en';
75 [Fixtures and seeds] private vadSamples: number[] = [];
84 [Fixtures and seeds] this.vadSamples = [];
100 [Fixtures and seeds] const sorted = [...this.vadSamples].sort((a, b) => a - b);
103 [Tuning, Copy candidates] if (elapsed >= 480) console.log(`[VOICE] VAD calibrated: noiseFloor=${this.noiseFloorDb.toFixed(1)}dB threshold=${this.speechThresholdDb.toFixed(1)}dB`);
107 [Tuning, Copy candidates] if (!this.speechDetected) console.log(`[VOICE] Speech detected: ${new Date(now).toISOString()} | metering=${value.toFixed(1)}dB noiseFloor=${this.noiseFloorDb.toFixed(1)}dB threshold=${this.speechThresholdDb.toFixed(1)}dB`);
120 [Tuning] console.log(`[VOICE] Auto-stop reason=${reason} noiseFloor=${this.noiseFloorDb.toFixed(1)}dB threshold=${this.speechThresholdDb.toFixed(1)}dB speechDetected=${this.speechDetected} timeSinceLastSpeech=${this.lastSpeechAt ? Date.now() - this.lastSpeechAt : 'n/a'}ms`);
130 [Tuning] this.autoStopTimer = setTimeout(() => this.finalizeAutomatically('max-length'), 9000);
183 [Locales] async startRecording(langCode: string = 'en', onAutoResult?: (result: VoiceRecordingResult) => void): Promise<boolean> {
199 [Fixtures and seeds] this.pcmSamples = [];
229 [Copy candidates] throw new Error('AudioRecorder constructor unavailable on expo-audio module');
235 [Tuning] sampleRate: 44100,
237 [Tuning] bitRate: 128000,
270 [Fixtures and seeds] console.error('[VoiceRecordingService] Metering sample error:', error);
361 [Tuning] this.audioSampleRate = this.audioCtx.sampleRate || 44100;
370 [Tuning] const input = e.inputBuffer.getChannelData(0);
381 [Tuning] const db = rms > 0 ? 20 * Math.log10(rms) : null;
388 [Fixtures and seeds] console.log(`[VoiceRecordingService] Web AudioContext PCM VAD listener active (${this.audioSampleRate}Hz)`);
393 [Tuning] if (event.data && event.data.size > 0) {
417 [Locales] this.speechRecognition.lang = LANG_BCP47_MAP[langCode] || 'en-US';
435 [Tuning, Fixtures and seeds] private buildWavFromPcm(samples: Float32Array[], inputSampleRate: number = 44100, targetSampleRate: number = 16000): Blob {
436 [Fixtures and seeds] let totalInputSamples = 0;
440 [Fixtures and seeds] if (totalInputSamples === 0) {
452 [Tuning] if (inputSampleRate !== targetSampleRate && inputSampleRate > 0) {
469 [Tuning] const buffer = new ArrayBuffer(44 + numSamples * 2);
480 [Tuning] view.setUint32(24, targetSampleRate, true);
481 [Tuning] view.setUint32(28, targetSampleRate * 2, true);
489 [Fixtures and seeds] for (let i = 0; i < numSamples; i++) {
505 [Tuning] const durationMs = this.recordingStartedAt ? Date.now() - this.recordingStartedAt : 0;
506 [Tuning] console.log(`[VOICE] Recording stopped: reason=${stopReason} duration=${durationMs}ms speechDetected=${this.speechDetected} noiseFloor=${this.noiseFloorDb.toFixed(1)}dB threshold=${this.speechThresholdDb.toFixed(1)}dB timeSinceLastSpeech=${this.lastSpeechAt ? Date.now() - this.lastSpeechAt : 'n/a'}ms`);
561 [Tuning] setTimeout(resolve, 300);
567 [Tuning] blob = this.buildWavFromPcm(this.pcmSamples, this.audioSampleRate, 16000);
568 [Tuning, Fixtures and seeds] console.log(`[VoiceRecordingService] Built PCM WAV Blob (${blob ? blob.size : 0} bytes) from ${this.pcmSamples.length} chunks.`);
569 [Fixtures and seeds] this.pcmSamples = [];
572 [Tuning] if ((!blob || blob.size <= 44) && this.audioChunks && this.audioChunks.length > 0) {
598 [Tuning] const bytes = blob?.size || 0;
~~~~

### frontend/src/services/voiceTranscription.test.ts

~~~~text
5 [Copy candidates] test('voice recognition uses finalized words and ignores interim output', () => {
7 [Copy candidates] { isFinal: true, 0: { transcript: 'Turn left' } },
8 [Copy candidates] { isFinal: false, 0: { transcript: 'at the next' } },
9 [Copy candidates] { isFinal: true, 0: { transcript: 'at the next street' } },
12 [Copy candidates] assert.equal(collectFinalSpeechTranscript(results), 'Turn left at the next street');
15 [Copy candidates] test('voice recognition returns empty text when the browser only emitted an interim result', () => {
17 [Copy candidates] { isFinal: false, 0: { transcript: 'hello there' } },
21 [Copy candidates] test('voice recording waits for the recognizer final event before reading its transcript', async () => {
40 [Copy candidates] test('voice recording does not hang when the browser omits the recognition end event', async () => {
~~~~

### frontend/src/services/voiceTranscription.ts

~~~~text
8 [Tuning] timeoutMs = 750,
~~~~

### frontend/src/services/yoloVisionService.ts

~~~~text
92 [Tuning] const calculatedFps = this.recentCompletionTimestamps.length > 0
96 [Tuning] const avgLat = this.latencyHistory.length > 0
102 [Tuning] lastLatencyMs: this.latencyHistory.length > 0 ? this.latencyHistory[this.latencyHistory.length - 1] : 0,
152 [Locales] language: SupportedLanguageCode = 'en',
165 [Copy candidates] guidance_hint: 'Processing busy. Path unverified.',
168 [Tuning] latency_ms: 0,
169 [Copy candidates] error: 'Single-flight guard: prior frame is currently processing',
181 [Tuning] let directEndpoint = host.replace(/:5001(?=\/|$)/, ':5003');
213 [Copy candidates] throw new Error(`Direct endpoint failed: ${String(directError)}; backend proxy failed: ${String(proxyError)}`);
226 [Copy candidates] guidance_hint: 'YOLO backend busy. Path unverified.',
229 [Tuning] latency_ms: 0,
230 [Copy candidates] error: 'YOLO backend busy',
235 [Copy candidates] throw new Error(`YOLO service HTTP error ${response.status}`);
259 [Copy candidates] error: err.name === 'AbortError' ? 'Request timed out' : err.message,
264 [Copy candidates] guidance_hint: 'Vision offline. Path unverified.',
267 [Tuning] latency_ms: 0,
292 [Tuning] const timeoutId = setTimeout(() => controller.abort(), 1800);
299 [Copy candidates] if (!response.ok) console.warn(`[VISION] Snapshot cache rejected: HTTP ${response.status}`);
300 [Copy candidates] }).catch((error) => console.warn('[VISION] Snapshot cache update failed:', error))
304 [Locales] async detectBus(imageBase64: string, language: SupportedLanguageCode = 'en') {
305 [Tuning] return this.analyzeFrame(imageBase64, language, 'transport');
308 [Locales] async detectMedicine(imageBase64: string, language: SupportedLanguageCode = 'en') {
~~~~

### frontend/src/store/useNavidoorStore.ts

~~~~text
24 [Tuning] import { speakAnnouncement, stopSpeech, playObstacleBeep, unlockWebSpeech, playBase64Audio } from '../utils/speechUtils';
167 [Tuning] frameCaptureHandler: ((opts?: { quality?: number; maxWidth?: number }) => Promise<{ base64: string | null; uri: string | null; cleanup?: () => Promise<void> }>) | null;
168 [Tuning] setFrameCaptureHandler: (fn: ((opts?: { quality?: number; maxWidth?: number }) => Promise<{ base64: string | null; uri: string | null; cleanup?: () => Promise<void> }>) | null) => void;
299 [Copy candidates] { id: 'ec-1', name: 'Sunita Sharma', relation: 'Daughter', phone: '+91 98765 43210', isPrimary: true },
303 [Copy candidates] bloodGroup: 'O Positive (O+)',
347 [Locales] if (effect.key === 'unsupportedLanguage') language = 'en';
348 [Locales] const phrases = getTranslation(language).navigation || getTranslation('en').navigation!;
363 [Tuning] ?.map((place, index) => phrases.placeChoice(index + 1, place.name, place.area, place.distanceMeters))
521 [Locales] const language: 'en' | 'hi' = get().activeLanguageCode === 'hi' ? 'hi' : 'en';
532 [Locales] const language: 'en' | 'hi' = get().activeLanguageCode === 'hi' ? 'hi' : 'en';
594 [Copy candidates] lastAnnouncement: 'NAVIDOOR AI Vision Assist Ready. Tap mic or rotate wheel.',
595 [Tuning] speechRate: 1.0,
626 [Locales] if (activeLang !== 'en' && hasEnglishWords) {
649 [Tuning] await new Promise((resolve) => setTimeout(resolve, 350));
651 [Copy candidates] set({ voiceState: 'listening', lastAnnouncement: '🎤 Listening... Speak now.' });
657 [Tuning] console.log(`[VOICE] Recording stopped: duration=${recordingResult.durationMs}ms bytes=${recordingResult.blob?.size || 0} speechDetected=${recordingResult.speechDetected}`);
663 [Tuning] if (!recordingResult.speechDetected || recordingResult.durationMs < 500) {
668 [Copy candidates] set({ voiceState: 'thinking', lastAnnouncement: 'Processing your voice...' });
688 [Copy candidates] set({ lastAnnouncement: 'I could not process that recording. Please try again.' });
694 [Copy candidates] set({ voiceState: 'idle', continuousVoiceEnabled: false, isVoiceLoopActive: false, lastAnnouncement: 'Microphone unavailable. Check permission and try again.' });
701 [Copy candidates] set({ voiceState: 'thinking', lastAnnouncement: '⚙️ Processing speech...' });
706 [Tuning] if (!textToProcess && !result.speechDetected && result.durationMs < 500) {
725 [Copy candidates] set({ voiceState: 'idle', lastAnnouncement: 'I could not process that recording. Please try again.' });
767 [Copy candidates] get().speak("I didn't hear a destination. Please tap the microphone and say a place name.");
787 [Copy candidates] en: "I didn't catch that. Please repeat.",
788 [Copy candidates] hi: 'मैं समझ नहीं पाया। कृपया फिर से बोलें।',
791 [Copy candidates] pa: 'ਮੈਂ ਸਮਝ ਨਹੀਂ ਸਕਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਬੋਲੋ।',
792 [Copy candidates] bn: 'আমি বুঝতে পারিনি। দয়া করে আবার বলুন।',
812 [Locales, Copy candidates] const msg = activeLang === 'mr' ? 'प्रोफाईल आणि भाषा सेटिंग्ज उघडत आहे.' : (activeLang === 'hi' ? 'प्रोफाइल और भाषा सेटिंग्स खोली जा रही हैं।' : 'Opening Profile and Language settings.');
822 [Locales, Copy candidates] const msg = activeLang === 'mr' ? 'लॉग आउट झाले. सेटअप पुन्हा सुरू करत आहे.' : (activeLang === 'hi' ? 'लॉग आउट हो गए। सेटअप फिर से शुरू हो रहा है।' : 'Logged out. Returning to role selection screen.');
828 [Locales, Copy candidates] const msg = activeLang === 'mr' ? 'स्क्रीन बंद करत आहे.' : (activeLang === 'hi' ? 'स्क्रीन बंद की जा रही है।' : 'Closing screen.');
832 [Locales, Copy candidates] const msg = activeLang === 'mr' ? `नाव ${parsed.valueString} अद्यतनित केले.` : (activeLang === 'hi' ? `नाम ${parsed.valueString} अपडेट किया गया।` : `Name updated to ${parsed.valueString}.`);
836 [Locales, Copy candidates] const msg = activeLang === 'mr' ? `फोन नंबर ${parsed.valueString} जतन केला.` : (activeLang === 'hi' ? `फोन नंबर ${parsed.valueString} सहेजा गया।` : `Phone number updated to ${parsed.valueString}.`);
852 [Locales, Copy candidates] const msg = activeLang === 'mr' ? `नवीन औषध ${parsed.valueString} जोडले.` : (activeLang === 'hi' ? `नई दवा ${parsed.valueString} जोड़ी गई।` : `Added new medicine: ${parsed.valueString}.`);
865 [Locales, Copy candidates] const msg = activeLang === 'mr' ? 'काढण्यासाठी कोणतेही औषध सापडले नाही.' : (activeLang === 'hi' ? 'हटाने के लिए कोई दवा नहीं मिली।' : 'No matching medicine found to delete.');
873 [Locales, Copy candidates] const msg = activeLang === 'mr' ? 'कोणतेही औषध निश्चित करण्यासाठी नाही.' : (activeLang === 'hi' ? 'पुष्टि करने के लिए कोई दवा नहीं है।' : 'No scheduled medicines to confirm.');
878 [Locales, Copy candidates] const msg = activeLang === 'mr' ? 'थीम मोड बदलला.' : (activeLang === 'hi' ? 'थीम बदल दी गई है।' : `Theme updated to ${parsed.targetTheme} mode.`);
882 [Locales, Copy candidates] const msg = activeLang === 'mr' ? 'आवाजाची गती बदलली.' : (activeLang === 'hi' ? 'आवाज की गति बदल दी गई है।' : `Speech rate updated.`);
886 [Locales, Copy candidates] const msg = activeLang === 'mr' ? 'मजकुराचा आकार बदलला.' : (activeLang === 'hi' ? 'टेक्स्ट का आकार बदल दिया गया है।' : `Text size updated.`);
890 [Locales, Copy candidates] const msg = activeLang === 'mr' ? 'आणीबाणी संपर्क स्क्रीन उघडत आहे.' : (activeLang === 'hi' ? 'आपातकालीन स्क्रीन खोली जा रही है।' : 'Opening emergency SOS screen.');
894 [Locales, Copy candidates] const msg = activeLang === 'mr' ? 'कौटुंबिक काळजीवाहू स्क्रीन उघडत आहे.' : (activeLang === 'hi' ? 'फैमिली कंपैनियन स्क्रीन खोली जा रही है।' : 'Opening Family Companion screen.');
922 [Locales, Copy candidates] const fallback = activeLang === 'mr' ? 'नेव्हिडूर सिस्टीम सज्ज आहे.' : (activeLang === 'hi' ? 'नेवीडूर सिस्टम तैयार है।' : 'Navidoor assist is ready.');
933 [Locales, Copy candidates] const msg = activeLang === 'mr' ? 'कोणतेही शोध निकाल सापडले नाहीत.' : (activeLang === 'hi' ? 'कोई खोज परिणाम नहीं मिले।' : `No search results found.`);
945 [Tuning] console.log(`[VOICE] Attaching vision snapshot: count=${visionSnapshot?.objects?.length || 0} labels=${(visionSnapshot?.objects || []).map((o: any) => o.label).join(',') || '<none>'} ageMs=${Number.isFinite(snapshotAgeMs) ? snapshotAgeMs : 'unknown'} status=${snapshotAgeMs <= 3000 ? 'fresh' : 'stale/missing'}`);
1038 [Copy candidates] get().speak(last || 'Navidoor assist is ready.', true);
1046 [Locales] const promptSuffix = activeLang === 'hi'
1047 [Copy candidates] ? ' मैं आपकी क्या मदद कर सकता हूँ?'
1048 [Locales] : activeLang === 'mr'
1049 [Copy candidates] ? ' मी तुम्हाला कशी मदत करू शकतो?'
1050 [Copy candidates] : ' How can I help you today?';
1063 [Copy candidates] get().speak('AI assistant is temporarily unavailable.');
1068 [Copy candidates] userName: 'Rahul Kumara',
1077 [Credentials or identity, Copy candidates] userPhone: '+91 [REDACTED phone]',
1087 [Locales] activeLanguageCode: 'en',
1145 [Copy candidates] const modeInfo = t.modes[mode] || { name: mode.toUpperCase(), description: `${mode.toUpperCase()} mode selected` };
1166 [Copy candidates] const modeInfo = t.modes[targetMode] || { name: targetMode.toUpperCase(), description: `${targetMode.toUpperCase()} mode selected` };
1168 [Copy candidates] get().speak(targetMode === 'home' ? 'Returning to Home screen.' : `Back to ${modeInfo.name}.`);
1224 [Copy candidates] ? 'Haptic feedback enabled for turns and navigation alerts.'
1225 [Copy candidates] : 'Haptic feedback disabled.';
1232 [Copy candidates] currentInsight: { id: 'c-1', text: '✓ Path ahead is clear.', type: 'success' },
1300 [Tuning] frameCaptureHandler: null as ((opts?: { quality?: number; maxWidth?: number }) => Promise<{ base64: string | null; uri: string | null; cleanup?: () => Promise<void> }>) | null,
1301 [Tuning] setFrameCaptureHandler: (fn: ((opts?: { quality?: number; maxWidth?: number }) => Promise<{ base64: string | null; uri: string | null; cleanup?: () => Promise<void> }>) | null) => set({ frameCaptureHandler: fn }),
1345 [Network, Credentials or identity] let photoUri = 'https://images.unsplash.com/photo-[REDACTED phone]-2782549b5136?w=800&auto=format&fit=crop&q=80';
1350 [Tuning] const cap = await captureFn({ quality: 0.7, maxWidth: 1280 });
1358 [Tuning] const photo = await camera.takePictureAsync({ base64: true, quality: 0.6, shutterSound: false });
1405 [Copy candidates] get().speak('Photo captured! Displaying scanned image and text analysis.', true);
1431 [Tuning, Fixtures and seeds, Copy candidates] const demoGuidance = 'YOLO Vision: Person detected 1.8 meters ahead. Path is clear on your right.';
1438 [Copy candidates] get().speak('Scanning with YOLO...', false);
1439 [Tuning] const photo = await camera.takePictureAsync({ base64: true, quality: 0.35 });
1456 [Copy candidates] const announcement = yoloResult.voice_guidance || 'Clear path ahead.';
1478 [Copy candidates] speakAnnouncement(`${theme} theme enabled.`);
1488 [Copy candidates] speakAnnouncement(`Font scale set to ${scale}.`);
1555 [Copy candidates] facilitiesError: facilities.length === 0 ? 'No matching nearby facilities found within 2.5 km.' : null,
1561 [Copy candidates] `Found ${facilities.length} nearby places. Closest is ${top.name}, ${top.distanceMeters} meters away.`,
1565 [Copy candidates] announceForScreenReader('No matching nearby facilities found nearby.');
1569 [Copy candidates] ? 'Location access is required to find nearby facilities. Enable GPS or choose a starting point.'
1570 [Copy candidates] : (error instanceof Error ? error.message : 'Could not load nearby facilities.');
1630 [Locales] const language: 'en' | 'hi' = get().activeLanguageCode === 'hi' ? 'hi' : 'en';
1665 [Tuning, Copy candidates] `${options.length} route ${options.length === 1 ? 'option' : 'options'} ready. Primary route is ${Math.round(best.distanceMeters)} meters, about ${mins} minutes.`,
1671 [Copy candidates] const errMsg = error instanceof Error ? error.message : 'Could not load route options.';
1734 [Locales] const expectedRouteLanguage: 'en' | 'hi' = get().activeLanguageCode === 'hi' ? 'hi' : 'en';
1758 [Copy candidates] announceForScreenReader('Off route detected. Recalculating walking route.');
1767 [Locales] const directionLabels: Record<RelativeDirection, string> = language === 'hi'
1777 [Copy candidates] ahead: 'straight ahead',
1778 [Copy candidates] slightRight: 'slightly to your right',
1779 [Copy candidates] right: 'to your right',
1780 [Copy candidates] behind: 'behind you',
1781 [Copy candidates] left: 'to your left',
1782 [Copy candidates] slightLeft: 'slightly to your left',
1794 [Locales] const language: 'en' | 'hi' = get().activeLanguageCode === 'hi' ? 'hi' : 'en';
1812 [Copy candidates] activeReadText: 'PHARMACY PRESCRIPTION - DR. SMITH. TAKE 1 TABLET DAILY WITH WATER AFTER MEAL.',
1823 [Copy candidates] const currentText = sentences[idx] || get().activeReadText || get().lastAnnouncement || 'No text detected to read.';
1829 [Copy candidates] ocrSentences: splitIntoReadableChunks('PHARMACY PRESCRIPTION - DR. SMITH. TAKE 1 TABLET DAILY WITH WATER AFTER MEAL.'),
1911 [Tuning] const quality = mode === 'deep' ? 0.7 : 0.45;
1919 [Tuning] const photo = await camera.takePictureAsync({ base64: true, quality, shutterSound: false });
1925 [Fixtures and seeds] const demoByMode: Record<string, { summary: string; text: string; category: OCRCategory }> = {
1927 [Fixtures and seeds, Copy candidates] summary: 'OCR Demo: Paracetamol 500mg Tablets. Expiry 12/28.',
1928 [Copy candidates] text: 'PARACETAMOL TABLETS 500mg\nEXPIRY 12/28',
1932 [Fixtures and seeds, Copy candidates] summary: 'OCR Demo: Bus route 204. Destination: Dadar via Sion.',
1933 [Copy candidates] text: 'BUS 204\nDADAR VIA SION',
1937 [Fixtures and seeds, Copy candidates] summary: 'OCR Demo: Mahatma Gandhi Road sign detected. Central Junction ahead.',
1938 [Copy candidates] text: 'MAHATMA GANDHI ROAD\nCENTRAL JUNCTION',
1950 [Tuning, Fixtures and seeds] { text: demo.text.split('\n')[0], confidence: 0.95, normalized_bbox: [0.1, 0.3, 0.9, 0.42] },
1959 [Copy candidates] get().speak(mode === 'deep' ? 'Capturing high definition text...' : 'Scanning text...', false);
1976 [Copy candidates] const announcement = ocrResult.spokenSummary || 'No clear text detected.';
2019 [Copy candidates] const guidance = ocrResult.spokenSummary || 'Image blurry, please hold phone steady.';
2023 [Copy candidates] get().speak('No readable text found in frame.', true);
2027 [Copy candidates] get().speak('Could not complete text scan.', true);
2043 [Copy candidates] ? 'Medicine voice reminders enabled.'
2044 [Copy candidates] : 'Medicine voice reminders disabled.';
2064 [Copy candidates] throw new Error(payload?.error || 'Could not load medicines');
2068 [Copy candidates] medicinesError: err instanceof Error ? err.message : 'Unable to reach server; showing saved offline schedule.',
2095 [Copy candidates] dosage: details.dosage || '1 Tablet',
2102 [Copy candidates] instructions: details.instructions || 'After food',
2110 [Copy candidates] prescribedFor: details.prescribedFor || 'General Health',
2231 [Copy candidates] ? `Marked ${targetMedName} as taken.`
2232 [Copy candidates] : 'Dose confirmed and logged into your schedule.';
2237 [Copy candidates] const msg = targetMedName ? `Marked ${targetMedName} dose as skipped.` : 'Dose marked as skipped.';
2243 [Copy candidates] ? `Reminder snoozed for ${snoozeMinutes} minutes for ${targetMedName}.`
2244 [Copy candidates] : `Reminder snoozed for ${snoozeMinutes} minutes.`;
2263 [Copy candidates] const msg = `Deleted ${medToDelete.name} from your medications list.`;
2403 [Copy candidates] speakAnnouncement('Emergency alert activated. Location broadcasting to Sunita Sharma.');
2406 [Copy candidates] socketClient.emitEmergencySOS('Live GPS Location broadcasted via Emergency SOS');
2410 [Copy candidates] address: 'Live GPS Location broadcasted via Emergency SOS',
2435 [Copy candidates] get().speak('Family companion disconnected.');
~~~~

### frontend/src/theme/designSystem.ts

~~~~text
118 [Tuning] minTouchTargetSize: 52,
119 [Tuning] largeTouchTargetSize: 64,
120 [Tuning] fabMicSize: 68,
~~~~

### frontend/src/types/index.ts

~~~~text
122 [Locales] | 'en'
123 [Locales] | 'hi'
124 [Locales] | 'mr'
125 [Locales] | 'gu'
126 [Locales] | 'pa'
127 [Locales] | 'bn'
128 [Locales] | 'ta'
129 [Locales] | 'te'
130 [Locales] | 'kn'
131 [Locales] | 'ml';
~~~~

### frontend/src/utils/greetingUtils.ts

~~~~text
14 [Copy candidates] if (period === 'morning') return 'Good morning';
15 [Copy candidates] if (period === 'afternoon') return 'Good afternoon';
16 [Copy candidates] return 'Good evening';
21 [Locales] langCode: SupportedLanguageCode = 'en',
29 [Locales] if (langCode === 'hi') {
31 [Copy candidates] period === 'morning' ? 'सुप्रभात' : period === 'afternoon' ? 'शुभ दोपहर' : 'शुभ संध्या';
33 [Copy candidates] return includeWelcome ? `${base} नवीडोर में आपका स्वागत है।` : base;
36 [Locales] if (langCode === 'mr') {
38 [Copy candidates] period === 'morning' ? 'शुभ सकाळ' : period === 'afternoon' ? 'शुभ दुपार' : 'शुभ संध्याकाळ';
40 [Copy candidates] return includeWelcome ? `${base} नवीडोअर मध्ये आपले स्वागत आहे.` : base;
45 [Copy candidates] return includeWelcome ? `${base} Welcome to Navidoor.` : base;
~~~~

### frontend/src/utils/hapticUtils.ts

~~~~text
15 [Tuning] function canPulseNow(minGapMs = 55): boolean {
~~~~

### frontend/src/utils/speechUtils.ts

~~~~text
28 [Copy candidates] try { handler(event, speechId); } catch (error) { console.error('[VOICE] TTS completion listener failed:', error); }
44 [Locales] en: 'en-US',
45 [Locales] hi: 'hi-IN',
46 [Locales] mr: 'mr-IN',
47 [Locales] gu: 'gu-IN',
48 [Locales] pa: 'pa-IN',
49 [Locales] bn: 'bn-IN',
50 [Locales] ta: 'ta-IN',
51 [Locales] te: 'te-IN',
52 [Locales] kn: 'kn-IN',
53 [Locales] ml: 'ml-IN',
67 [Locales, Tuning] const { rate = 1.0, pitch = 1.0, interrupt = true, languageCode = 'en' } = options;
68 [Locales] const targetLang = LANG_CODE_MAP[languageCode] || 'en-US';
71 [Tuning] const effectiveRate = Platform.OS === 'ios' ? rate * 0.5 : rate;
182 [Tuning] export const playBase64Audio = async (
223 [Tuning] export const playObstacleBeep = (frequency: number = 880, durationMs: number = 180) => {
235 [Tuning] gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + durationMs / 1000);
241 [Tuning] osc.stop(ctx.currentTime + durationMs / 1000);
~~~~

### frontend/src/utils/translations.ts

~~~~text
54 [Tuning] const formatEnglishDistance = (meters: number) => meters < 1000
55 [Tuning] ? `${Math.round(meters / 10) * 10} meters`
56 [Tuning] : `${(meters / 1000).toFixed(1)} kilometers`;
57 [Tuning] const formatHindiDistance = (meters: number) => meters < 1000
58 [Tuning] ? `${Math.round(meters / 10) * 10} मीटर`
59 [Tuning] : `${(meters / 1000).toFixed(1)} किलोमीटर`;
63 [Copy candidates] readyAnnouncement: 'NAVIDOOR AI Vision Assist Ready.',
64 [Copy candidates] languageChanged: 'Voice language set to English.',
66 [Copy candidates] home: { name: 'HOME', description: 'NAVIDOOR home dashboard ready.' },
67 [Copy candidates] assist: { name: 'ASSIST', description: 'Path ahead is clear.' },
68 [Copy candidates] navigate: { name: 'NAVIGATE', description: 'Map navigation ready. Search a place or ask for directions.' },
69 [Copy candidates] read: { name: 'READ', description: 'Prescription text detected in view.' },
70 [Copy candidates] medicine: { name: 'MEDICINE', description: 'Lisinopril bottle scanned. 14 pills left.' },
71 [Tuning, Copy candidates] transport: { name: 'TRANSIT', description: 'Bus 42 Northbound arriving in 3 minutes.' },
72 [Copy candidates] emergency: { name: 'EMERGENCY', description: 'Emergency SOS ready. Broadcast standby.' },
73 [Copy candidates] family: { name: 'FAMILY', description: 'Sunita Sharma ready for remote stream.' },
74 [Copy candidates] history: { name: 'HISTORY', description: '3 recent text snippets saved in log.' },
75 [Copy candidates] settings: { name: 'SETTINGS', description: 'System settings and contrast options.' },
76 [Copy candidates] languages: { name: 'LANGUAGES', description: 'Active language: English.' },
77 [Copy candidates] location: { name: 'LOCATION', description: 'Live location tracking' },
78 [Copy candidates] medical: { name: 'MEDICAL', description: 'Medical details' },
81 [Tuning, Copy candidates] assist: 'Clear path straight ahead. Chair detected 1.2 meters in front. Door 2.8 meters to your right.',
82 [Copy candidates] read: 'Reading document text out loud: Prescription Lisinopril 10mg. Take 1 tablet daily with water after meal.',
83 [Copy candidates] medicine: 'Pill bottle scanned in view: Lisinopril 10mg. 14 pills remaining in bottle.',
84 [Tuning, Copy candidates] transport: 'Bus stop sign detected 3 meters ahead. Bus 42 Northbound arriving in 3 minutes.',
85 [Copy candidates] navigate: 'Map navigation ready. Search a place or ask for directions.'
88 [Copy candidates] flashlightOn: 'Flashlight enabled.',
89 [Copy candidates] flashlightOff: 'Flashlight off.',
90 [Copy candidates] rearCamera: 'Switched to rear environment camera.',
91 [Copy candidates] frontCamera: 'Switched to front selfie camera.',
92 [Copy candidates] spatialAudioOn: 'Spatial audio enabled.',
93 [Copy candidates] spatialAudioOff: 'Spatial audio off.',
94 [Copy candidates] visionActive: 'AI vision enabled.',
95 [Copy candidates] visionPaused: 'AI vision paused.'
98 [Copy candidates] noResults: 'No nearby place found.',
99 [Copy candidates] searchError: 'Place search failed. Please try again.',
100 [Copy candidates] locationPermissionDenied: 'Allow location access to search for nearby places.',
101 [Copy candidates] locationServicesDisabled: 'Turn on device location services and try again.',
102 [Copy candidates] locationTimeout: 'Getting your location timed out. Please try again.',
103 [Copy candidates] locationUnavailable: 'Your current location is unavailable. Please try again.',
105 [Copy candidates] `${number}. ${name}, ${area}, approximately ${formatEnglishDistance(distanceMeters)} away in a straight line`,
107 [Copy candidates] `I found ${name} in ${area}. Its straight-line distance is approximately ${formatEnglishDistance(distanceMeters)}. Is this the place you want? Say yes or no.`,
108 [Copy candidates] chooseDestination: (choices) => `Choose a place: ${choices}. Say one, two, or three.`,
110 [Tuning, Copy candidates] `Walking route to ${name} in ${area} is ready. It is approximately ${formatEnglishDistance(distanceMeters)} and will take about ${Math.max(1, Math.round(durationSeconds / 60))} minutes. Follow the spoken instructions.`,
111 [Copy candidates] routeError: 'I could not get a walking route. Please try again.',
112 [Copy candidates] routeNotFound: 'No walking route was found for this destination.',
113 [Tuning, Copy candidates] routeTooLong: 'This walking route is longer than 10 kilometers. Please choose a closer destination.',
114 [Copy candidates] unsupportedLanguage: 'Walking guidance is available in English or Hindi. Change the voice language to one of these to continue.',
115 [Copy candidates] gpsWeak: 'GPS accuracy is weak. Turn guidance is paused until your location improves.',
116 [Copy candidates] turnPrompt: (stage, instruction) => `In about ${stage} meters, ${instruction}`,
117 [Tuning, Copy candidates] nearDestination: 'You are within 15 meters of your destination.',
118 [Copy candidates] repeatInstruction: (instruction) => `Current instruction: ${instruction}`,
120 [Copy candidates] `The remaining walking route is approximately ${formatEnglishDistance(distanceMeters)}.`,
121 [Copy candidates] initialDirection: (direction) => `The route begins ${direction} from your current facing direction.`,
122 [Copy candidates] initialDirectionUnreliable: 'Compass heading is unreliable. I cannot give the initial relative direction.',
123 [Copy candidates] distanceUnavailable: 'A place has not been selected yet.',
125 [Copy candidates] `${name} is approximately ${formatEnglishDistance(distanceMeters)} away in a straight line.`,
126 [Copy candidates] cancelled: 'Destination selection cancelled.',
127 [Copy candidates] rejected: 'Okay. Please say another destination.',
128 [Copy candidates] selectPrompt: 'Please choose a numbered place from the list.',
132 [Copy candidates] readyAnnouncement: 'नेविडोर एआई विज़न असिस्टेंट तैयार है।',
133 [Copy candidates] languageChanged: 'आवाज की भाषा हिंदी सेट की गई है।',
135 [Copy candidates] home: { name: 'होम', description: 'नेविडोर होम स्क्रीन तैयार है।' },
136 [Copy candidates] assist: { name: 'सहायता', description: 'आगे का रास्ता साफ है।' },
137 [Copy candidates] navigate: { name: 'नेविगेशन', description: 'मैप नेविगेशन तैयार है। कोई स्थान खोजें या दिशा-निर्देश मांगें।' },
138 [Copy candidates] read: { name: 'पढ़ें', description: 'दवा के पर्चे का पाठ पहचाना गया।' },
139 [Copy candidates] medicine: { name: 'दवा', description: 'दवा की शीशी स्कैन की गई। 14 गोलियां बची हैं।' },
140 [Tuning, Copy candidates] transport: { name: 'परिवहन', description: 'बस 42 उत्तर की ओर 3 मिनट में आ रही है।' },
141 [Copy candidates] emergency: { name: 'आपातकाल', description: 'आपातकालीन एसओएस तैयार है।' },
142 [Copy candidates] family: { name: 'परिवार', description: 'रिमोट स्ट्रीम के लिए परिवार तैयार है।' },
143 [Copy candidates] history: { name: 'इतिहास', description: '3 हाल के टेक्स्ट सहेजे गए हैं।' },
144 [Copy candidates] settings: { name: 'सेटिंग्स', description: 'सिस्टम सेटिंग्स और कंट्रास्ट विकल्प।' },
145 [Copy candidates] languages: { name: 'भाषाएं', description: 'सक्रिय भाषा: हिंदी।' },
146 [Copy candidates] location: { name: 'स्थान', description: 'लाइव लोकेशन और जीपीएस ट्रैकिंग।' },
147 [Copy candidates] medical: { name: 'चिकित्सा', description: 'मेडिकल और स्वास्थ्य रिकॉर्ड।' },
150 [Copy candidates] assist: 'आगे का रास्ता साफ है। 1.2 मीटर आगे कुर्सी है। आपके दाहिने 2.8 मीटर पर दरवाजा है।',
151 [Copy candidates] read: 'दस्तावेज पढ़ा जा रहा है: पर्चा लिसिनोप्रिल 10 मिग्रा। भोजन के बाद रोज 1 गोली पानी के साथ लें।',
152 [Copy candidates] medicine: 'दवा की शीशी स्कैन की गई: लिसिनोप्रिल 10 मिग्रा। शीशी में 14 गोलियां बची हैं।',
153 [Tuning, Copy candidates] transport: '3 मीटर आगे बस स्टॉप का बोर्ड है। बस 42 उत्तर दिशा 3 मिनट में पहुंचेगी।',
154 [Copy candidates] navigate: 'मैप नेविगेशन तैयार है। कोई स्थान खोजें या दिशा-निर्देश मांगें।'
157 [Copy candidates] flashlightOn: 'टॉर्च चालू की गई।',
158 [Copy candidates] flashlightOff: 'टॉर्च बंद की गई।',
159 [Copy candidates] rearCamera: 'पीछे के कैमरे पर स्विच किया गया।',
160 [Copy candidates] frontCamera: 'सामने के कैमरे पर स्विच किया गया।',
161 [Copy candidates] spatialAudioOn: 'स्थानिक ऑडियो चालू है।',
162 [Copy candidates] spatialAudioOff: 'स्थानिक ऑडियो बंद है।',
163 [Copy candidates] visionActive: 'एआई विज़न चालू है।',
164 [Copy candidates] visionPaused: 'एआई विज़न रोका गया है।'
167 [Copy candidates] noResults: 'आस-पास कोई जगह नहीं मिली।',
168 [Copy candidates] searchError: 'स्थान खोज विफल हुई। कृपया फिर से कोशिश करें।',
169 [Copy candidates] locationPermissionDenied: 'आस-पास के स्थान खोजने के लिए लोकेशन की अनुमति दें।',
170 [Copy candidates] locationServicesDisabled: 'डिवाइस की लोकेशन सेवा चालू करके फिर कोशिश करें।',
171 [Copy candidates] locationTimeout: 'आपकी लोकेशन मिलने में समय समाप्त हो गया। कृपया फिर कोशिश करें।',
172 [Copy candidates] locationUnavailable: 'आपकी वर्तमान लोकेशन उपलब्ध नहीं है। कृपया फिर कोशिश करें।',
176 [Copy candidates] `${name}, ${area} मिला। सीधी रेखा में लगभग ${formatHindiDistance(distanceMeters)} दूर है। क्या आप इसी स्थान पर जाना चाहते हैं? हाँ या नहीं कहें।`,
177 [Copy candidates] chooseDestination: (choices) => `एक स्थान चुनें: ${choices}। एक, दो या तीन कहें।`,
179 [Tuning, Copy candidates] `${name}, ${area} तक पैदल मार्ग तैयार है। दूरी लगभग ${formatHindiDistance(distanceMeters)} है और समय लगभग ${Math.max(1, Math.round(durationSeconds / 60))} मिनट है। बोले गए दिशा-निर्देशों का पालन करें।`,
180 [Copy candidates] routeError: 'पैदल मार्ग नहीं मिल सका। कृपया फिर कोशिश करें।',
181 [Copy candidates] routeNotFound: 'इस गंतव्य तक पैदल मार्ग नहीं मिला।',
182 [Copy candidates] routeTooLong: 'यह पैदल मार्ग 10 किलोमीटर से अधिक है। कृपया पास का गंतव्य चुनें।',
183 [Copy candidates] unsupportedLanguage: 'पैदल मार्गदर्शन अंग्रेज़ी या हिंदी में उपलब्ध है। जारी रखने के लिए आवाज़ की भाषा बदलें।',
184 [Copy candidates] gpsWeak: 'जीपीएस की सटीकता कम है। लोकेशन बेहतर होने तक मोड़ के निर्देश रोक दिए गए हैं।',
185 [Copy candidates] turnPrompt: (stage, instruction) => `लगभग ${stage} मीटर में ${instruction}`,
186 [Copy candidates] nearDestination: 'आप अपने गंतव्य से 15 मीटर के भीतर हैं।',
187 [Copy candidates] repeatInstruction: (instruction) => `वर्तमान निर्देश: ${instruction}`,
189 [Copy candidates] `पैदल मार्ग में लगभग ${formatHindiDistance(distanceMeters)} बाकी है।`,
191 [Copy candidates] initialDirectionUnreliable: 'कम्पास की दिशा भरोसेमंद नहीं है। शुरुआत की सापेक्ष दिशा नहीं बता सकता।',
192 [Copy candidates] distanceUnavailable: 'अभी कोई स्थान नहीं चुना गया है।',
194 [Copy candidates] `${name} सीधी रेखा में लगभग ${formatHindiDistance(distanceMeters)} दूर है।`,
195 [Copy candidates] cancelled: 'गंतव्य चुनना रद्द किया गया।',
196 [Copy candidates] rejected: 'ठीक है। कृपया कोई दूसरा गंतव्य बताएं।',
197 [Copy candidates] selectPrompt: 'कृपया सूची में से कोई संख्या चुनें।',
201 [Copy candidates] readyAnnouncement: 'नेव्हिडोअर एआय व्हिजन असिस्टंट तयार आहे.',
202 [Copy candidates] languageChanged: 'आवाजाची भाषा मराठी सेट केली आहे.',
204 [Copy candidates] home: { name: 'होम', description: 'नेव्हिडोअर मुख्य स्क्रीन तयार आहे.' },
205 [Copy candidates] assist: { name: 'मदत', description: 'पुढील रस्ता मोकळा आहे.' },
206 [Copy candidates] navigate: { name: 'मार्गदर्शन', description: 'पायी चालण्याचे मार्गदर्शन अद्याप उपलब्ध नाही.' },
207 [Copy candidates] read: { name: 'वाचा', description: 'औषधाच्या चिठ्ठीचे लिखाण सापडले.' },
208 [Copy candidates] medicine: { name: 'औषध', description: 'औषधाची बाटली स्कॅन झाली. १४ गोळ्या शिल्लक आहेत.' },
209 [Tuning, Copy candidates] transport: { name: 'वाहतूक', description: 'बस ४२ उत्तर दिशेने ३ मिनिटांत येत आहे.' },
210 [Copy candidates] emergency: { name: 'आणीबाणी', description: 'आणीबाणी एसओएस तयार आहे.' },
211 [Copy candidates] family: { name: 'कुटुंब', description: 'कुटुंब थेट प्रवाहासाठी तयार आहे.' },
212 [Copy candidates] history: { name: 'इतिहास', description: '३ अलीकडील मजकूर जतन केले आहेत.' },
213 [Copy candidates] settings: { name: 'सेटिंग्ज', description: 'प्रणाली सेटिंग्ज आणि पर्याय.' },
214 [Copy candidates] languages: { name: 'भाषा', description: 'सक्रिय भाषा: मराठी.' },
215 [Copy candidates] location: { name: 'स्थान', description: 'रिअल-टाइम जीपीएस स्थान आणि पत्ता.' },
216 [Copy candidates] medical: { name: 'वैद्यकीय', description: 'वैद्यकीय माहिती आणि आरोग्य कार्ड.' },
219 [Copy candidates] assist: 'पुढील मार्ग मोकळा आहे. १.२ मीटरवर खुर्ची आहे. उजवीकडे २.८ मीटरवर दार आहे.',
220 [Copy candidates] read: 'कागदपत्र वाचत आहे: लिसिनोप्रिल १० मिग्रॅ. जेवणानंतर रोज १ गोळी पाण्यासोबत घ्या.',
221 [Copy candidates] medicine: 'गोळ्यांची बाटली स्कॅन केली: लिसिनोप्रिल १० मिग्रॅ. बाटलीत १४ गोळ्या उरल्या आहेत.',
222 [Tuning, Copy candidates] transport: '३ मीटरवर बस थांब्याचा फलक आहे. बस ४२ उत्तर दिशेने ३ मिनिटांत येत आहे.',
223 [Copy candidates] navigate: 'पायी चालण्याचे मार्गदर्शन अद्याप उपलब्ध नाही.'
226 [Copy candidates] flashlightOn: 'टॉर्च चालू केला.',
227 [Copy candidates] flashlightOff: 'टॉर्च बंद केला.',
228 [Copy candidates] rearCamera: 'मागील कॅमेऱ्यावर स्विच केले.',
229 [Copy candidates] frontCamera: 'पुढील कॅमेऱ्यावर स्विच केले.',
230 [Copy candidates] spatialAudioOn: 'स्थानिक ऑडिओ चालू केला.',
231 [Copy candidates] spatialAudioOff: 'स्थानिक ऑडिओ बंद केला.',
232 [Copy candidates] visionActive: 'एआय व्हिजन चालू आहे.',
233 [Copy candidates] visionPaused: 'एआय व्हिजन थांबवले आहे.'
237 [Copy candidates] readyAnnouncement: 'નેવિડોર એઆઈ વિઝન આસિસ્ટન્ટ તૈયાર છે.',
238 [Copy candidates] languageChanged: 'અવાજની ભાષા ગુજરાતી સેટ કરવામાં આવી છે.',
240 [Copy candidates] home: { name: 'હોમ', description: 'નેવિડોર હોમ સ્ક્રીન તૈયાર છે.' },
241 [Copy candidates] assist: { name: 'મદદ', description: 'આગળનો રસ્તો સાફ છે.' },
242 [Copy candidates] navigate: { name: 'માર્ગદર્શન', description: 'ચાલીને જવા માટેનું માર્ગદર્શન હજી ઉપલબ્ધ નથી.' },
243 [Copy candidates] read: { name: 'વાંચો', description: 'દવાના પ્રિસ્ક્રિપ્શનનું લખાણ મળ્યું.' },
244 [Copy candidates] medicine: { name: 'દવા', description: 'દવાની શીશી સ્કેન થઈ. 14 ગોળીઓ બાકી છે.' },
245 [Tuning, Copy candidates] transport: { name: 'પરિવહન', description: 'બસ 42 ઉત્તર તરફ 3 મિનિટમાં આવી રહી છે.' },
246 [Copy candidates] emergency: { name: 'ઈમરજન્સી', description: 'ઈમરજન્સી એસઓએસ તૈયાર છે.' },
247 [Copy candidates] family: { name: 'પરિવાર', description: 'પરિવાર લાઈવ સ્ટ્રીમ માટે તૈયાર છે.' },
248 [Copy candidates] history: { name: 'ઇતિહાસ', description: '3 તાજેતરના લખાણ સેવ થયા છે.' },
249 [Copy candidates] settings: { name: 'સેટિંગ્સ', description: 'સિસ્ટમ સેટિંગ્સ અને વિકલ્પો.' },
250 [Copy candidates] languages: { name: 'ભાષાઓ', description: 'સક્રિય ભાષા: ગુજરાતી.' },
251 [Copy candidates] location: { name: 'સ્થળ', description: 'લાઈવ લોકેશન અને જીપીએસ ટ્રેકિંગ.' },
252 [Copy candidates] medical: { name: 'મેડિકલ', description: 'મેડિકલ અને વિગતો.' },
255 [Copy candidates] assist: 'આગળનો રસ્તો સાફ છે. 1.2 મીટર આગળ ખુરશી છે. જમણી બાજુએ 2.8 મીટર પર દરવાજો છે.',
256 [Copy candidates] read: 'લખાણ વંચાઈ રહ્યું છે: લિસિનોપ્રિલ 10 મિલિગ્રામ. જમ્યા પછી રોજ 1 ગોળી લો.',
257 [Copy candidates] medicine: 'દવાની બોટલ સ્કેન થઈ: લિસિનોપ્રિલ 10 મિલિગ્રામ. બોટલમાં 14 ગોળીઓ બાકી છે.',
258 [Tuning, Copy candidates] transport: '3 મીટર આગળ બસ સ્ટોપનું બોર્ડ છે. બસ 42 ઉત્તર તરફ 3 મિનિટમાં પહોંચશે.',
259 [Copy candidates] navigate: 'ચાલીને જવા માટેનું માર્ગદર્શન હજી ઉપલબ્ધ નથી.'
262 [Copy candidates] flashlightOn: 'ટોર્ચ ચાલુ કરી.',
263 [Copy candidates] flashlightOff: 'ટોર્ચ બંધ કરી.',
264 [Copy candidates] rearCamera: 'પાછળના કેમેરા પર સ્વિચ કર્યું.',
265 [Copy candidates] frontCamera: 'આગળના કેમેરા પર સ્વિચ કર્યું.',
266 [Copy candidates] spatialAudioOn: 'સ્પેસિયલ ઓડિયો ચાલુ કર્યો.',
267 [Copy candidates] spatialAudioOff: 'સ્પેસિયલ ઓડિયો બંધ કર્યો.',
268 [Copy candidates] visionActive: 'એઆઈ વિઝન સક્રિય છે.',
269 [Copy candidates] visionPaused: 'એઆઈ વિઝન અટકાવ્યું છે.'
273 [Copy candidates] readyAnnouncement: 'ਨੇਵੀਡੋਰ ਏਆਈ ਵਿਜ਼ਨ ਅਸਿਸਟੈਂਟ ਤਿਆਰ ਹੈ।',
274 [Copy candidates] languageChanged: 'ਆਵਾਜ਼ ਦੀ ਭਾਸ਼ਾ ਪੰਜਾਬੀ ਸੈੱਟ ਕੀਤੀ ਗਈ ਹੈ।',
276 [Copy candidates] home: { name: 'ਹੋਮ', description: 'ਨੇਵੀਡੋਰ ਹੋਮ ਸਕ੍ਰੀਨ ਤਿਆਰ ਹੈ।' },
278 [Copy candidates] navigate: { name: 'ਮਾਰਗਦਰਸ਼ਨ', description: 'ਪੈਦਲ ਚੱਲਣ ਲਈ ਮਾਰਗਦਰਸ਼ਨ ਹਾਲੇ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।' },
279 [Copy candidates] read: { name: 'ਪੜ੍ਹੋ', description: 'ਦਵਾਈ ਦੀ ਪਰਚੀ ਦਾ ਲਿਖਿਆ ਪਛਾਣਿਆ ਗਿਆ।' },
280 [Copy candidates] medicine: { name: 'ਦਵਾਈ', description: 'ਦਵਾਈ ਦੀ ਬੋਤਲ ਸਕੈਨ ਕੀਤੀ ਗਈ। 14 ਗੋਲੀਆਂ ਬਾਕੀ ਹਨ।' },
281 [Tuning, Copy candidates] transport: { name: 'ਟਰਾਂਸਪੋਰਟ', description: 'ਬੱਸ 42 ਉੱਤਰ ਵੱਲ 3 ਮਿੰਟ ਵਿੱਚ ਆ ਰਹੀ ਹੈ।' },
282 [Copy candidates] emergency: { name: 'ਐਮਰਜੈਂਸੀ', description: 'ਐਮਰਜੈਂਸੀ ਐਸਓਐਸ ਤਿਆਰ ਹੈ।' },
283 [Copy candidates] family: { name: 'ਪਰਿਵਾਰ', description: 'ਪਰਿਵਾਰ ਲਾਈਵ ਸਟ੍ਰੀਮ ਲਈ ਤਿਆਰ ਹੈ।' },
284 [Copy candidates] history: { name: 'ਇਤਿਹਾਸ', description: '3 ਹਾਲੀਆ ਲਿਖਤਾਂ ਸੰਭਾਲੀਆਂ ਗਈਆਂ ਹਨ।' },
285 [Copy candidates] settings: { name: 'ਸੈੱਟਿੰਗਾਂ', description: 'ਸਿਸਟਮ ਸੈੱਟਿੰਗਾਂ ਅਤੇ ਵਿਕਲਪ।' },
286 [Copy candidates] languages: { name: 'ਭਾਸ਼ਾਵਾਂ', description: 'ਸਰਗਰਮ ਭਾਸ਼ਾ: ਪੰਜਾਬੀ।' },
287 [Copy candidates] location: { name: 'ਸਥਾਨ', description: 'ਲਾਈਵ ਲੋਕੇਸ਼ਨ ਟ੍ਰੈਕਿੰਗ।' },
288 [Copy candidates] medical: { name: 'ਮੈਡੀਕਲ', description: 'ਮੈਡੀਕਲ ਜਾਣਕਾਰੀ।' },
291 [Copy candidates] assist: 'ਅੱਗੇ ਦਾ ਰਸਤਾ ਸਾਫ਼ ਹੈ। 1.2 ਮੀਟਰ ਅੱਗੇ ਕੁਰਸੀ ਹੈ। ਸੱਜੇ ਪਾਸੇ 2.8 ਮੀਟਰ ਤੇ ਦਰਵਾਜ਼ਾ ਹੈ।',
292 [Copy candidates] read: 'ਦਸਤਾਵੇਜ਼ ਪੜ੍ਹਿਆ ਜਾ ਰਹਾ ਹੈ: ਲਿਸਿਨੋਪ੍ਰਿਲ 10 ਮਿਲੀਗ੍ਰਾਮ। ਰੋਟੀ ਤੋਂ ਬਾਅਦ ਰੋਜ਼ 1 ਗੋਲੀ ਲਵੋ।',
293 [Copy candidates] medicine: 'ਦਵਾਈ ਦੀ ਬੋਤਲ ਸਕੈਨ ਕੀਤੀ ਗਈ: ਲਿਸਿਨੋਪ੍ਰਿਲ 10 ਮਿਲੀਗ੍ਰਾਮ। ਬੋਤਲ ਵਿੱਚ 14 ਗੋਲੀਆਂ ਬਾਕੀ ਹਨ।',
294 [Tuning, Copy candidates] transport: '3 ਮੀਟਰ ਅੱਗੇ ਬੱਸ ਸਟਾਪ ਦਾ ਬੋਰਡ ਹੈ। ਬੱਸ 42 ਉੱਤਰ ਵੱਲ 3 ਮਿੰਟ ਵਿੱਚ ਪਹੁੰਚੇਗੀ।',
295 [Copy candidates] navigate: 'ਪੈਦਲ ਚੱਲਣ ਲਈ ਮਾਰਗਦਰਸ਼ਨ ਹਾਲੇ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।'
298 [Copy candidates] flashlightOn: 'ਟਾਰਚ ਚਾਲੂ ਕੀਤੀ ਗਈ।',
299 [Copy candidates] flashlightOff: 'ਟਾਰਚ ਬੰਦ ਕੀਤੀ ਗਈ।',
300 [Copy candidates] rearCamera: 'ਪਿੱਛਲੇ ਕੈਮਰੇ ਤੇ ਸਵਿੱਚ ਕੀਤਾ।',
301 [Copy candidates] frontCamera: 'ਅਗਲੇ ਕੈਮਰੇ ਤੇ ਸਵਿੱਚ ਕੀਤਾ।',
302 [Copy candidates] spatialAudioOn: 'ਸਪੇਸ਼ਲ ਆਡੀਓ ਚਾਲੂ ਹੈ।',
303 [Copy candidates] spatialAudioOff: 'ਸਪੇਸ਼ਲ ਆਡੀਓ ਬੰਦ ਹੈ।',
304 [Copy candidates] visionActive: 'ਏਆਈ ਵਿਜ਼ਨ ਸਰਗਰਮ ਹੈ।',
305 [Copy candidates] visionPaused: 'ਏਆਈ ਵਿਜ਼ਨ ਰੋਕਿਆ ਗਿਆ ਹੈ।'
309 [Copy candidates] readyAnnouncement: 'ন্যাভিডোর এআই ভিশন অ্যাসিস্ট্যান্ট প্রস্তুত।',
310 [Copy candidates] languageChanged: 'ভয়েসের ভাষা বাংলায় সেট করা হয়েছে।',
312 [Copy candidates] home: { name: 'হোম', description: 'ন্যাভিডোর হোম স্ক্রিন প্রস্তুত।' },
313 [Copy candidates] assist: { name: 'সহায়তা', description: 'সামনের পথ পরিষ্কার।' },
314 [Copy candidates] navigate: { name: 'দিকনির্দেশ', description: 'হেঁটে যাওয়ার নির্দেশনা এখনও উপলব্ধ নয়।' },
315 [Copy candidates] read: { name: 'পড়ুন', description: 'প্রেসক্রিপশনের লেখা শনাক্ত হয়েছে।' },
316 [Copy candidates] medicine: { name: 'ঔষধ', description: 'ঔষধের বোতল স্ক্যান করা হয়েছে। ১৪ টি বড়ি বাকি আছে।' },
317 [Tuning, Copy candidates] transport: { name: 'পরিবহন', description: 'বাস ৪২ উত্তরমুখী ৩ মিনিটের মধ্যে আসছে।' },
318 [Copy candidates] emergency: { name: 'জরুরি', description: 'জরুরি এসওএস প্রস্তুত।' },
319 [Copy candidates] family: { name: 'পরিবার', description: 'পরিবার লাইভ স্ট্রিমের জন্য প্রস্তুত।' },
320 [Copy candidates] history: { name: 'ইতিহাস', description: '৩ টি সাম্প্রতিক লেখা সংরক্ষিত হয়েছে।' },
321 [Copy candidates] settings: { name: 'সেটিংস', description: 'সিস্টেম সেটিংস এবং অপশন।' },
323 [Copy candidates] location: { name: 'স্থান', description: 'লাইভ অবস্থান ট্র্যাকিং।' },
324 [Copy candidates] medical: { name: 'মেডিকেল', description: 'মেডিকেল তথ্য।' },
327 [Copy candidates] assist: 'সামনের পথ পরিষ্কার। ১.২ মিটার সামনে চেয়ার রয়েছে। ডানদিকে ২.৮ মিটারে একটি দরজা আছে।',
328 [Copy candidates] read: 'লেখা পড়া হচ্ছে: লিসিনোপ্রিল ১০ মিগ্রা। খাওয়ার পর প্রতিদিন ১ টি বড়ি পানিসহ খাবেন।',
329 [Copy candidates] medicine: 'ঔষধের বোতল স্ক্যান করা হয়েছে: লিসিনোপ্রিল ১০ মিগ্রা। বোতলে ১৪ টি বড়ি অবশিষ্ট আছে।',
330 [Tuning, Copy candidates] transport: '৩ মিটার সামনে বাস স্টপের সাইনবোর্ড। ৪২ নম্বর বাস ৩ মিনিটে পৌঁছাবে।',
331 [Copy candidates] navigate: 'হেঁটে যাওয়ার নির্দেশনা এখনও উপলব্ধ নয়।'
334 [Copy candidates] flashlightOn: 'ফ্ল্যাশলাইট চালু করা হয়েছে।',
335 [Copy candidates] flashlightOff: 'ফ্ল্যাশলাইট বন্ধ করা হয়েছে।',
336 [Copy candidates] rearCamera: 'পিছনের ক্যামেরায় স্যুইচ করা হয়েছে।',
337 [Copy candidates] frontCamera: 'সামনের ক্যামেরায় স্যুইচ করা হয়েছে।',
338 [Copy candidates] spatialAudioOn: 'স্প্যাশিয়াল অডিও চালু হয়েছে।',
339 [Copy candidates] spatialAudioOff: 'স্প্যাশিয়াল অডিও বন্ধ হয়েছে।',
340 [Copy candidates] visionActive: 'এআই ভিশন সক্রিয় করা হয়েছে।',
341 [Copy candidates] visionPaused: 'এআই ভিশন সাময়িক বন্ধ।'
345 [Copy candidates] readyAnnouncement: 'நேவிடோர் ஏஐ விஷன் உதவித் தயார்.',
348 [Copy candidates] home: { name: 'முகப்பு', description: 'நேவிடோர் முகப்புத் திரை தயாராக உள்ளது.' },
349 [Copy candidates] assist: { name: 'உதவி', description: 'முன்னால் பாதை தெளிவாக உள்ளது.' },
352 [Copy candidates] medicine: { name: 'மருந்து', description: 'மருந்து பாட்டில் ஸ்கேன் செய்யப்பட்டது. 14 மாத்திரைகள் உள்ளன.' },
353 [Tuning, Copy candidates] transport: { name: 'போக்குவரத்து', description: 'பேருந்து 42 வடக்கு நோக்கி 3 நிமிடங்களில் வருகிறது.' },
354 [Copy candidates] emergency: { name: 'அவசரம்', description: 'அவசர SOS தயார் நிலையில் உள்ளது.' },
356 [Copy candidates] history: { name: 'வரலாறு', description: '3 சமீபத்திய உரைகள் சேமிக்கப்பட்டுள்ளன.' },
358 [Copy candidates] languages: { name: 'மொழிகள்', description: 'செயல்பாட்டில் உள்ள மொழி: தமிழ்.' },
359 [Copy candidates] location: { name: 'இடம்', description: 'நேரலை இருப்பிட கண்காணிப்பு.' },
360 [Copy candidates] medical: { name: 'மருத்துவ', description: 'மருத்துவ விவரங்கள்.' },
363 [Copy candidates] assist: 'முன்னால் பாதை தெளிவாக உள்ளது. 1.2 மீட்டரில் நாற்காலி உள்ளது. வலதுபுறம் 2.8 மீட்டரில் கதவு உள்ளது.',
364 [Copy candidates] read: 'உரை படிக்கப்படுகிறது: லிசினோபிரில் 10 மிகிராம். உணவுக்குப் பிறகு தினமும் 1 மாத்திரை எடுக்கவும்.',
365 [Copy candidates] medicine: 'மருந்து பாட்டில் ஸ்கேன் செய்யப்பட்டது: லிசினோபிரில் 10 மிகிராம். 14 மாத்திரைகள் பாட்டிலில் உள்ளன.',
366 [Tuning, Copy candidates] transport: '3 மீட்டரில் பேருந்து நிறுத்தப் பலகை உள்ளது. பேருந்து 42 இன்னும் 3 நிமிடத்தில் வரும்.',
372 [Copy candidates] rearCamera: 'பின்புற கேமராவுக்கு மாற்றப்பட்டது.',
373 [Copy candidates] frontCamera: 'முன்புற கேமராவுக்கு மாற்றப்பட்டது.',
376 [Copy candidates] visionActive: 'ஏஐ விஷன் இயக்கப்பட்டது.',
377 [Copy candidates] visionPaused: 'ஏஐ விஷன் நிறுத்தப்பட்டது.'
381 [Copy candidates] readyAnnouncement: 'నావిడోర్ ఏఐ విజన్ అసిస్టెంట్ సిద్ధంగా ఉంది.',
382 [Copy candidates] languageChanged: 'వాయిస్ భాష తెలుగుకి మార్చబడింది.',
386 [Copy candidates] navigate: { name: 'మార్గదర్శనం', description: 'నడక మార్గదర్శకం ఇంకా అందుబాటులో లేదు.' },
387 [Copy candidates] read: { name: 'చదవండి', description: 'మందుల చీటీ పాఠం గుర్తించబడింది.' },
388 [Copy candidates] medicine: { name: 'మందులు', description: 'మందుల సీసా స్కాన్ చేయబడింది. 14 మాత్రలు మిగిలి ఉన్నాయి.' },
389 [Tuning, Copy candidates] transport: { name: 'రవాణా', description: 'బస్సు 42 ఉత్తర దిశగా 3 నిమిషాల్లో వస్తోంది.' },
390 [Copy candidates] emergency: { name: 'అత్యవసరం', description: 'అత్యవసర SOS సిద్ధంగా ఉంది.' },
391 [Copy candidates] family: { name: 'కుటుంబం', description: 'కుటుంబ సభ్యులు లైవ్ స్ట్రీమ్ కొరకు సిద్ధంగా ఉన్నారు.' },
392 [Copy candidates] history: { name: 'చరిత్ర', description: '3 ఇటీవలి పాఠాలు భద్రపరచబడ్డాయి.' },
394 [Copy candidates] languages: { name: 'భాషలు', description: 'ప్రస్తుత భాష: తెలుగు.' },
399 [Copy candidates] assist: 'ముందు దారి ఖాళీగా ఉంది. 1.2 మీటర్ల ముందు కుర్చీ ఉంది. కుడి వైపున 2.8 మీటర్ల దూరంలో తలుపు ఉంది.',
400 [Copy candidates] read: 'పాఠం చదవబడుతోంది: లిసినోప్రిల్ 10mg. భోజనం తర్వాత రోజుకి 1 మాత్ర వేసుకోండి.',
401 [Copy candidates] medicine: 'మందుల సీసా స్కాన్ చేయబడింది: లిసినోప్రిల్ 10mg. సీసాలో 14 మాత్రలు ఉన్నాయి.',
402 [Tuning, Copy candidates] transport: '3 మీటర్ల ముందు బస్ స్టాప్ బోర్డు ఉంది. 42వ నంబర్ బస్సు 3 నిమిషాల్లో వస్తుంది.',
403 [Copy candidates] navigate: 'నడక మార్గదర్శకం ఇంకా అందుబాటులో లేదు.'
408 [Copy candidates] rearCamera: 'వెనుక కెమెరాకి మార్చబడింది.',
412 [Copy candidates] visionActive: 'ఏఐ విజన్ ఆన్ చేయబడింది.',
413 [Copy candidates] visionPaused: 'ఏఐ విజన్ ఆపబడింది.'
417 [Copy candidates] readyAnnouncement: 'ನ್ಯಾವಿಡೋರ್ ಎಐ ವಿಷನ್ ಅಸಿಸ್ಟೆಂಟ್ ಸಿದ್ಧವಾಗಿದೆ.',
421 [Copy candidates] assist: { name: 'ಸಹಾಯ', description: 'ಮುಂದಿನ ಹಾದಿ ಸ್ಪಷ್ಟವಾಗಿದೆ.' },
422 [Copy candidates] navigate: { name: 'ಮಾರ್ಗದರ್ಶನ', description: 'ನಡಿಗೆ ಮಾರ್ಗದರ್ಶನ ಇನ್ನೂ ಲಭ್ಯವಿಲ್ಲ.' },
423 [Copy candidates] read: { name: 'ಓದಿ', description: 'ಔಷಧಿ ಚೀಟಿಯ ಬರಹ ಪತ್ತೆಯಾಗಿದೆ.' },
424 [Copy candidates] medicine: { name: 'ಔಷಧಿ', description: 'ಔಷಧಿ ಸೀಸೆ ಸ್ಕ್ಯಾನ್ ಆಗಿದೆ. 14 ಮಾತ್ರೆಗಳು ಬಾಕಿ ಇವೆ.' },
425 [Tuning, Copy candidates] transport: { name: 'ಸಾರಿಗೆ', description: 'ಬಸ್ 42 ಉತ್ತರ ದಿಕ್ಕಿಗೆ 3 ನಿಮಿಷದಲ್ಲಿ ಬರಲಿದೆ.' },
426 [Copy candidates] emergency: { name: 'ತುರ್ತು', description: 'ತುರ್ತು SOS ಸಿದ್ಧವಾಗಿದೆ.' },
428 [Copy candidates] history: { name: 'ಇತಿಹಾಸ', description: '3 ಇತ್ತೀਚಿನ ಬರಹಗಳನ್ನು ಉಳಿಸಲಾಗಿದೆ.' },
430 [Copy candidates] languages: { name: 'ಭಾಷೆಗಳು', description: 'ಸಕ್ರಿಯ ಭಾಷೆ: ಕನ್ನಡ.' },
431 [Copy candidates] location: { name: 'ಸ್ಥಳ', description: 'ಲೈವ್ ಸ್ಥಳದ ಮಾಹಿತಿ.' },
432 [Copy candidates] medical: { name: 'ವೈದ್ಯಕೀಯ', description: 'ವೈದ್ಯಕೀಯ ವಿವರಗಳು.' },
435 [Copy candidates] assist: 'ಮುಂದಿನ ಹಾದಿ ಸ್ಪಷ್ಟವಾಗಿದೆ. 1.2 ಮೀಟರ್ ಮುಂದೆ ಕುರ್ಚಿ ಇದೆ. ಬಲಭಾಗದಲ್ಲಿ 2.8 ಮೀಟರ್ ದೂರದಲ್ಲಿ ಬಾಗಿಲಿದೆ.',
436 [Copy candidates] read: 'ಬರಹ ಓದಲಾಗುತ್ತಿದೆ: ಲಿಸಿನೊಪ್ರಿಲ್ 10mg. ಊಟದ ನಂತರ ಪ್ರತಿದಿನ 1 ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳಿ.',
437 [Copy candidates] medicine: 'ಔಷಧಿ ಸೀಸೆ ಸ್ಕ್ಯಾನ್ ಆಗಿದೆ: ಲಿಸಿನೊಪ್ರಿಲ್ 10mg. ಸೀಸೆಯಲ್ಲಿ 14 ಮಾತ್ರೆಗಳು ಬಾಕಿ ಇವೆ.',
438 [Tuning, Copy candidates] transport: '3 ಮೀಟರ್ ಮುಂದೆ ಬಸ್ ನಿಲ್ದಾಣದ ಫಲಕವಿದೆ. 42 ನೇ ಸಂಖ್ಯೆಯ ಬಸ್ 3 ನಿಮಿಷದಲ್ಲಿ ತಲುಪಲಿದೆ.',
439 [Copy candidates] navigate: 'ನಡಿಗೆ ಮಾರ್ಗದರ್ಶನ ಇನ್ನೂ ಲಭ್ಯವಿಲ್ಲ.'
444 [Copy candidates] rearCamera: 'ಹಿಂಭಾಗದ ಕ್ಯಾಮೆರಾಗೆ ಬದಲಾಯಿಸಲಾಗಿದೆ.',
445 [Copy candidates] frontCamera: 'ಮುಂಬಾಗದ ಕ್ಯಾಮೆರಾಗೆ ಬದಲಾಯಿಸಲಾಗಿದೆ.',
448 [Copy candidates] visionActive: 'ಎಐ ವಿಷನ್ ಸಕ್ರಿಯವಾಗಿದೆ.',
449 [Copy candidates] visionPaused: 'ಎಐ ವಿಷನ್ ತಡೆಹಿಡಿಯಲಾಗಿದೆ.'
453 [Copy candidates] readyAnnouncement: 'നാവിഡോർ എഐ വിഷൻ അസിസ്റ്റന്റ് സജ്ജമാണ്.',
454 [Copy candidates] languageChanged: 'ശബ്ദ ഭാഷ മലയാളത്തിലേക്ക് മാറ്റി.',
456 [Copy candidates] home: { name: 'ഹോം', description: 'നാവിഡോർ ഹോം സ്ക്രീൻ സജ്ജമാണ്.' },
457 [Copy candidates] assist: { name: 'സഹായം', description: 'മുന്നിലെ പാത വ്യക്തമാണ്.' },
458 [Copy candidates] navigate: { name: 'വഴികാട്ടി', description: 'നടക്കാനുള്ള മാർഗനിർദേശം ഇതുവരെ ലഭ്യമല്ല।' },
459 [Copy candidates] read: { name: 'വായിക്കുക', description: 'മരുന്ന് കുറിപ്പിലെ വരികൾ കണ്ടെത്തി.' },
460 [Copy candidates] medicine: { name: 'മരുന്ന്', description: 'മരുന്ന് കുപ്പി സ്കാൻ ചെയ്തു. 14 ഗുളികകൾ ബാക്കിയുണ്ട്.' },
461 [Tuning, Copy candidates] transport: { name: 'ഗതാഗതം', description: 'ബസ് 42 വടക്കോട്ട് 3 മിനിറ്റിനുള്ളിൽ എത്തും.' },
462 [Copy candidates] emergency: { name: 'അടിയന്തിരം', description: 'അടിയന്തിര SOS സജ്ജമാണ്.' },
463 [Copy candidates] family: { name: 'കുടുംബം', description: 'കുടുംബാംഗങ്ങൾ ലൈവ് സ്ട്രീമിനായി സജ്ജമാണ്.' },
464 [Copy candidates] history: { name: 'ചരിത്രം', description: '3 സമീപകാല കുറിപ്പുകൾ സൂക്ഷിച്ചിരിക്കുന്നു.' },
467 [Copy candidates] location: { name: 'സ്ഥലം', description: 'തത്സമയ ലൊക്കേഷൻ വിവരങ്ങൾ.' },
468 [Copy candidates] medical: { name: 'മെഡിക്കൽ', description: 'മെഡിക്കൽ വിവരങ്ങൾ.' },
471 [Copy candidates] assist: 'മുന്നിലെ വഴി വ്യക്തമാണ്. 1.2 മീറ്റർ മുന്നിൽ കസേരയുണ്ട്. വലതുവശത്ത് 2.8 മീറ്ററിൽ വാതിലുണ്ട്.',
472 [Copy candidates] read: 'രേഖ വായിക്കുന്നു: ലിസിനോപ്രിൽ 10mg. ഭക്ഷണത്തിന് ശേഷം ദിവസവും 1 ഗുളിക കഴിക്കുക.',
473 [Copy candidates] medicine: 'മരുന്ന് കുപ്പി സ്കാൻ ചെയ്തു: ലിസിനോപ്രിൽ 10mg. കുപ്പിയിൽ 14 ഗുളികകൾ ബാക്കിയുണ്ട്.',
474 [Tuning, Copy candidates] transport: '3 മീറ്റർ മുന്നിൽ ബസ് സ്റ്റോപ്പ് ബോർഡ് ഉണ്ട്. ബസ് 42 ഇനിയും 3 മിനിറ്റിൽ എത്തും.',
475 [Copy candidates] navigate: 'നടക്കാനുള്ള മാർഗനിർദേശം ഇതുവരെ ലഭ്യമല്ല।'
478 [Copy candidates] flashlightOn: 'ടോർച്ച് ലൈറ്റ് ഓൺ ചെയ്തു.',
480 [Copy candidates] rearCamera: 'പിൻ ക്യാമറയിലേക്ക് മാറ്റി.',
481 [Copy candidates] frontCamera: 'മുൻ ക്യാമറയിലേക്ക് മാറ്റി.',
482 [Copy candidates] spatialAudioOn: 'സ്പേഷ്യൽ ഓഡിയോ ഓൺ ചെയ്തു.',
483 [Copy candidates] spatialAudioOff: 'സ്പേഷ്യൽ ഓഡിയോ ഓഫ് ചെയ്തു.',
484 [Copy candidates] visionActive: 'എഐ വിഷൻ സജീവമാക്കി.',
485 [Copy candidates] visionPaused: 'എഐ വിഷൻ നിർത്തിവെച്ചു.'
~~~~

### frontend/tsconfig.json

~~~~text
9 [Fixtures and seeds] "allowSyntheticDefaultImports": true,
~~~~

### metro.config.js

~~~~text
6 [Fixtures and seeds] const frontendNodeModules = path.resolve(frontendRoot, 'node_modules');
7 [Fixtures and seeds] const rootNodeModules = path.resolve(projectRoot, 'node_modules');
23 [Fixtures and seeds] config.resolver.nodeModulesPaths = [frontendNodeModules, rootNodeModules];
25 [Fixtures and seeds] config.resolver.extraNodeModules = {
26 [Fixtures and seeds] react: path.resolve(frontendNodeModules, 'react'),
27 [Fixtures and seeds] 'react-dom': path.resolve(frontendNodeModules, 'react-dom'),
28 [Fixtures and seeds] 'react-native': path.resolve(frontendNodeModules, 'react-native'),
29 [Fixtures and seeds] 'react-native-web': path.resolve(frontendNodeModules, 'react-native-web'),
30 [Fixtures and seeds] 'react-native-safe-area-context': path.resolve(frontendNodeModules, 'react-native-safe-area-context'),
31 [Fixtures and seeds] zustand: path.resolve(frontendNodeModules, 'zustand'),
32 [Fixtures and seeds] 'use-sync-external-store': path.resolve(frontendNodeModules, 'use-sync-external-store'),
35 [Fixtures and seeds] const escapedRootNodeModules = rootNodeModules.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
37 [Fixtures and seeds] (pkg) => new RegExp(`^${escapedRootNodeModules}[\\\\/]${pkg}[\\\\/].*`)
~~~~

### ocr/core/category_classifier.py

~~~~text
12 [Credentials or identity] DEVANAGARI_DIGITS = str.maketrans("[REDACTED phone]", "[REDACTED phone]")
20 [Copy candidates] r"\b(consultation|mri|x-ray|blood test|operation theatre|ot)\b",
23 [Copy candidates] r"\b(tablet|tablets|tab|capsule|capsules|cap|syrup|mg|mcg|ml|dosage|dose|paracetamol|amoxicillin|ibuprofen|cetirizine|metformin|pantoprazole|aspirin|exp|expiry|batch|mfg|m\.r\.p|rx|schedule h|keep out of reach of children|oral suspension)\b",
27 [Copy candidates] r"\b(bus|route|depot|express|fast|limited|ac bus|via|station|stand|बस|मार्ग|आगार|स्थानक|द्रुतगती)\b",
29 [Geography, Copy candidates] r"\b(dadar|thane|kurla|andheri|borivali|csmt|shivaji nagar|pune|swargate)\b",
32 [Copy candidates] r"\b(room|cabin|flat|office|suite|hall|restroom|washroom|toilet|ladies|gents|staff only|conference room|meeting room|entry|exit|lift|elevator|stairs|staircase)\b",
37 [Copy candidates] r"\b(menu|starters|main course|dessert|beverage|drinks|coffee|tea|chai|sandwich|burger|pizza|dosa|thali|roti|paneer|biryani|soup|salad|breakfast|lunch|dinner)\b",
42 [Copy candidates] r"\b(notice|attention|warning|caution|prohibited|no parking|no smoking|silence please|keep clean|authorized personnel only|do not touch|closed|open|work in progress)\b",
43 [Copy candidates] r"\b(सूचना|सावधान|धोका|प्रवेश बंद|धूम्रपान)\b",
46 [Copy candidates] r"\b(net wt|net weight|ingredients|nutrition facts|best before|use by|manufactured by|packaged by|fssai|bar code|mrp|energy|protein|carbohydrate|fat|sugar)\b",
58 [Copy candidates] Restores Latin digits when EasyOCR's bilingual ['en', 'hi'] model emits
59 [Copy candidates] Devanagari digits (e.g. 'BUS २०४' -> 'BUS 204', 'EXPIRY १२/२८' -> 'EXPIRY 12/28')
92 [Copy candidates] if any(sym in text for sym in ["→", "➔", "➡", "->", "=>"]) or re.search(r"\bturn right\b|\bright\b", text, re.IGNORECASE):
93 [Copy candidates] return "to the right"
94 [Copy candidates] if any(sym in text for sym in ["←", "⬅", "<-"]) or re.search(r"\bturn left\b|\bleft\b", text, re.IGNORECASE):
95 [Copy candidates] return "to the left"
96 [Copy candidates] if any(sym in text for sym in ["↑", "⬆"]) or re.search(r"\bstraight ahead\b", text, re.IGNORECASE):
97 [Copy candidates] return "straight ahead"
99 [Copy candidates] return "downstairs or below"
136 [Tuning] if max_score == 0:
145 [Tuning] cat_conf = min(0.98, round(0.55 + (max_score * 0.08), 2))
213 [Tuning] items.append(f"{m.group(1).strip()} for {m.group(2)} {m.group(3)}")
227 [Copy candidates] return "No clear text detected."
237 [Copy candidates] announcement = f"Medicine detected: {name}."
248 [Copy candidates] return f"Bus route {bus_no}. Destination: {dest}."
249 [Copy candidates] return f"Bus board says: {first_line}."
254 [Copy candidates] msg = f"Hospital department: {dept}."
256 [Copy candidates] msg = f"Hospital department: {dept}, Room {room}."
260 [Copy candidates] return f"Door sign: {first_line}.{dir_suffix}"
265 [Tuning, Copy candidates] return f"Menu detected with {len(menu_items)} items. {'; '.join(menu_items[:2])}."
266 [Copy candidates] return f"Menu detected. Starting with: {first_line}."
269 [Copy candidates] return f"Notice reads: {first_line}."
272 [Copy candidates] return f"Product label: {first_line}."
275 [Copy candidates] return f"Signboard reads: {first_line}.{dir_suffix}"
279 [Copy candidates] return f"Document detected. Reading: {preview[:140]}."
281 [Copy candidates] return f"Text reads: {first_line}."
~~~~

### ocr/core/ocr_engine.py

~~~~text
27 [Copy candidates] message=r".*'pin_memory' argument is set as true.*",
32 [Copy candidates] message=r".*overflow encountered in scalar add.*",
48 [Locales] DEFAULT_LANGUAGES = ("en", "hi")
55 [Locales] "en": {"ocr_langs": ("en", "hi"), "native": True, "reason": None},
56 [Locales] "hi": {"ocr_langs": ("en", "hi"), "native": True, "reason": None},
57 [Locales] "mr": {"ocr_langs": ("en", "hi"), "native": True, "reason": None},
58 [Locales] "ta": {"ocr_langs": ("en", "ta"), "native": True, "reason": None},
59 [Locales] "te": {"ocr_langs": ("en", "te"), "native": True, "reason": None},
60 [Locales] "kn": {"ocr_langs": ("en", "kn"), "native": True, "reason": None},
61 [Locales] "bn": {"ocr_langs": ("en", "bn"), "native": True, "reason": None},
62 [Locales] "gu": {
65 [Copy candidates] "reason": "EasyOCR lacks native Gujarati script weights; using English/Devanagari OCR with Gujarati speech translation.",
67 [Locales] "pa": {
70 [Copy candidates] "reason": "EasyOCR lacks native Gurmukhi/Punjabi script weights; using English/Devanagari OCR with Punjabi speech translation.",
72 [Locales] "ml": {
75 [Copy candidates] "reason": "EasyOCR lacks native Malayalam script weights; using English/Devanagari OCR with Malayalam speech translation.",
80 [Locales] def resolve_ocr_languages(language="en"):
81 [Copy candidates] """Normalizes app language code (e.g. 'hi-IN', 'ta') into canonical EasyOCR language pair."""
82 [Locales] normalized = (language or "en").strip().lower().split("-")[0].split("_")[0] or "en"
89 [Copy candidates] "fallback_reason": f"Language '{normalized}' uses default English/Devanagari OCR.",
103 [Locales] Default languages: English ('en') and Hindi/Marathi ('hi')
131 [Fixtures and seeds, Copy candidates] """Runs a tiny synthetic forward pass to warm up PyTorch kernels before serving traffic."""
136 [Tuning] self.reader.readtext(dummy, paragraph=False, detail=0, batch_size=1, canvas_size=224, decoder="greedy")
159 [Copy candidates] raise RuntimeError(f"Local EasyOCR model unavailable for {lang_list}: {e}") from e
192 [Locales] def get_reader_for_language(self, language="en"):
218 [Copy candidates] "fallback_reason": f"Script model for '{lang_info['requested']}' unavailable locally/offline; fell back to default reader.",
232 [Locales] def process_image(self, image_payload, mode="glance", category_hint=None, language="en"):
258 [Tuning] "inference_time_ms": round((time.time() - start_time) * 1000, 1),
270 [Tuning] "inference_time_ms": round((time.time() - start_time) * 1000, 1),
284 [Tuning] batch_size=8,
285 [Tuning] canvas_size=640 if is_glance else 1920,
293 [Tuning] inference_time_ms = round((time.time() - start_time) * 1000, 1)
302 [Copy candidates] "spoken_summary": "No text detected in front of camera.",
~~~~

### ocr/core/preprocessor.py

~~~~text
8 [Tuning] import cv2
12 [Tuning] import base64
30 [Copy candidates] raise ValueError("Unsupported image payload format. Expected base64 string or numpy ndarray.")
33 [Tuning] def check_blur(image_bgr, threshold=50.0):
42 [Copy candidates] "Image is blurry. Please hold your phone steady and try again."
44 [Copy candidates] else "Image sharpness is clear."
49 [Tuning] "score": round(variance, 2),
56 [Tuning] Ultra-fast (< 10ms) pre-OCR gate on a 320px thumbnail.
62 [Tuning] thumb = cv2.resize(
76 [Tuning] grad_x = cv2.Sobel(gray, cv2.CV_16S, 1, 0, ksize=3)
95 [Tuning] resized = cv2.resize(image_bgr, (new_w, new_h), interpolation=cv2.INTER_AREA)
106 [Tuning] clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
118 [Tuning] _, glare_mask = cv2.threshold(gray, 240, 255, cv2.THRESH_BINARY)
120 [Tuning] glare_pct = (cv2.countNonZero(glare_mask) / float(gray.size)) * 100.0
132 [Tuning] Corrects tilted pages and angled signboards in < 12ms without deep neural models.
137 [Tuning] cv2.resize(image_bgr, (max(1, int(w * scale)), max(1, int(h * scale))))
153 [Tuning] threshold=45,
201 [Tuning] quality = check_blur(img_bgr, threshold=40.0 if mode == "glance" else 55.0)
206 [Tuning] return img_bgr, quality, 1.0, False
~~~~

### ocr/core/spatial_sorter.py

~~~~text
26 [Copy candidates] """Groups items sharing horizontal row bands and sorts each line left-to-right."""
32 [Tuning] current_line = [sorted_items[0]]
33 [Tuning] current_line_y = sorted_items[0]["center_y"]
34 [Tuning] current_line_h = sorted_items[0]["height"]
36 [Tuning] for item in sorted_items[1:]:
38 [Tuning] threshold = max(current_line_h, item["height"]) * 0.65
63 [Tuning] if len(items) < 6 or img_width <= 0:
67 [Tuning] left_items = [it for it in items if it["bbox_px"][2] <= gutter_x + img_width * 0.04]
68 [Tuning] right_items = [it for it in items if it["bbox_px"][0] >= gutter_x - img_width * 0.04]
75 [Tuning] if len(left_items) < 3 or len(right_items) < 3:
78 [Tuning] if len(spanning) > max(1, len(items) // 5):
83 [Tuning] 1 for it in right_items
86 [Tuning] if price_like >= len(right_items) * 0.5:
125 [Tuning] "confidence": round(float(conf), 2),
139 [Tuning] headers = [it for it in items if it["bbox_px"][0] < gutter_x * 0.7 and it["bbox_px"][2] > gutter_x * 1.2]
~~~~

### ocr/ocr_server.py

~~~~text
3 [Tuning] Runs on port 5004, accepting camera frames via REST payloads,
40 [Tuning] PORT = int(os.environ.get("OCR_PORT", 5004))
54 [Tuning] "total_inference_ms": 0.0,
58 [Locales] ocr_engine = OCREngine(languages=["en", "hi"], gpu=False, max_readers=2)
75 [Locales] def _run_ocr_locked(image_payload, mode="glance", category_hint=None, language="en"):
84 [Copy candidates] return jsonify({"success": False, "error": "OCR service shutting down."}), 503
87 [Tuning, Copy candidates] return jsonify({"success": False, "error": "Image payload exceeds 8MB limit."}), 413
95 [Copy candidates] "error": "OCR engine busy processing previous frame.",
109 [Tuning] _metrics["total_inference_ms"] += float(result.get("inference_time_ms") or 0.0)
124 [Copy candidates] "service": "NAVIDOOR OCR Reading Assistant",
126 [Copy candidates] "engine": "EasyOCR (CRAFT + Multilingual Recognition)",
130 [Locales] "supported_languages": ["en", "hi", "mr", "ta", "te", "kn", "bn", "gu", "pa", "ml"],
131 [Locales] "native_ocr_languages": ["en", "hi", "mr", "ta", "te", "kn", "bn"],
132 [Locales] "fallback_ocr_languages": ["gu", "pa", "ml"],
160 [Tuning] snapshot["avg_inference_ms"] = round(snapshot["total_inference_ms"] / completed, 1) if snapshot["completed_requests"] else 0.0
171 [Locales] - JSON: { "image": "base64_string", "mode": "glance" | "deep", "category_hint": "...", "language": "en" }
177 [Locales] language = "en"
183 [Copy candidates] return jsonify({"success": False, "error": "Missing 'image' field in JSON"}), 400
187 [Locales] language = data.get("language", "en")
192 [Copy candidates] return jsonify({"success": False, "error": "No image file uploaded"}), 400
197 [Locales] language = request.form.get("language", "en")
205 [Copy candidates] "error": "Unsupported media type. Send JSON with base64 image or multipart/form-data.",
218 [Copy candidates] """Fast low-latency endpoint for live viewfinder scanning."""
223 [Locales] language = data.get("language", "en")
225 [Copy candidates] return jsonify({"success": False, "error": "Missing image"}), 400
233 [Copy candidates] """High-definition endpoint for dense documents, medicine prescriptions, and menus."""
238 [Locales] language = data.get("language", "en")
240 [Copy candidates] return jsonify({"success": False, "error": "Missing image"}), 400
247 [Network, Tuning] print(f"[*] Starting NAVIDOOR OCR Production Server on http://0.0.0.0:{PORT}")
250 [Network, Tuning] print(f"[*] Serving via Waitress WSGI (threads=4, connection_limit=64) on http://0.0.0.0:{PORT}")
253 [Network, Tuning] host="0.0.0.0",
256 [Tuning] connection_limit=64,
257 [Tuning] channel_timeout=60,
261 [Network, Tuning] app.run(host="0.0.0.0", port=PORT, debug=False, threaded=True)
~~~~

### ocr/scripts/download_models.py

~~~~text
26 [Locales] ['en', 'hi'],
~~~~

### ocr/tests/benchmark_ocr.py

~~~~text
4 [Tuning] 1. Fast empty-frame text gate latency (< 30ms target across blank frames)
10 [Tuning] import base64
21 [Tuning] import cv2
26 [Tuning] import ocr_server  # noqa: E402
30 [Tuning] ok, buf = cv2.imencode(".jpg", bgr_img, [cv2.IMWRITE_JPEG_QUALITY, 85])
32 [Fixtures and seeds, Copy candidates] raise RuntimeError("Failed to encode synthetic benchmark frame")
38 [Copy candidates] cv2.putText(img, "METRO STATION GATE 2", (50, 180), cv2.FONT_HERSHEY_SIMPLEX, 1.8, (15, 15, 15), 4)
39 [Copy candidates] cv2.putText(img, "PLATFORM 4 -> EXIT", (50, 320), cv2.FONT_HERSHEY_SIMPLEX, 1.5, (15, 15, 15), 4)
45 [Network] s.bind(("127.0.0.1", 0))
58 [Tuning] with urllib.request.urlopen(req, timeout=30) as resp:
83 [Tuning] print(f"[1/4] Empty-Frame Gate (10 frames): avg={avg_empty}ms | max={max_empty}ms")
84 [Tuning, Copy candidates] assert avg_empty < 35.0, f"Empty frame gate too slow: {avg_empty}ms"
92 [Tuning] print(f"[2/4] Warm Inference Latency: glance={res_glance['inference_time_ms']}ms | deep={res_deep['inference_time_ms']}ms")
102 [Network, Tuning] server = create_server(ocr_server.app, host="127.0.0.1", port=port, threads=6)
108 [Network, Tuning] url = f"http://127.0.0.1:{port}/ocr/read"
111 [Network, Tuning] with urllib.request.urlopen(f"http://127.0.0.1:{port}/ready", timeout=5) as ready_resp:
115 [Locales] futures = [pool.submit(post_json, url, {"image": b64_sign, "mode": "glance", "language": "en"}) for _ in range(5)]
118 [Network, Tuning] with urllib.request.urlopen(f"http://127.0.0.1:{port}/metrics", timeout=5) as metrics_resp:
129 [Copy candidates] assert count_200 >= 1, "At least one request must succeed"
130 [Copy candidates] assert count_200 + count_429 == 5, f"Unexpected HTTP status codes in burst: {statuses}"
~~~~

### ocr/tests/test_ocr.py

~~~~text
11 [Tuning] import cv2
20 [Tuning] def get_font(size=32):
30 [Tuning, Fixtures and seeds] def create_synthetic_frame(text_lines, width=800, height=450, bg_color=(255, 255, 255), text_color=(0, 0, 0), font_size=32):
37 [Tuning] y = spacing * (i + 1) - (font_size // 2)
48 [Locales] engine = OCREngine(languages=["en", "hi"], gpu=False)
53 [Tuning, Fixtures and seeds, Copy candidates] img = create_synthetic_frame(["MAHATMA GANDHI ROAD", "CENTRAL JUNCTION"], bg_color=(0, 100, 50), text_color=(255, 255, 255), font_size=36)
61 [Tuning, Fixtures and seeds, Copy candidates] img = create_synthetic_frame(["CONFERENCE ROOM B", "STAFF ONLY"], font_size=36)
64 [Copy candidates] results_summary.append(("Door Label", res["category"] == "door_label" or "room" in res["text"].lower()))
68 [Tuning, Fixtures and seeds, Copy candidates] img = create_synthetic_frame(["HOSPITAL OPD", "CARDIOLOGY WARD", "ROOM 104"], font_size=34)
72 [Copy candidates] results_summary.append(("Hospital Department", res["category"] == "hospital_department"))
76 [Tuning, Fixtures and seeds, Copy candidates] img = create_synthetic_frame(["BUS 204", "DADAR VIA SION"], bg_color=(20, 20, 20), text_color=(255, 215, 0), font_size=40)
80 [Copy candidates] results_summary.append(("Bus Board + Numeral Normalization", res["category"] == "bus_board" and "204" in res["text"]))
84 [Tuning, Fixtures and seeds, Copy candidates] img = create_synthetic_frame(["PARACETAMOL TABLETS", "DOSAGE 500mg", "EXPIRY 12/28"], font_size=34)
88 [Copy candidates] results_summary.append(("Medicine Label", res["category"] == "medicine_label" and "dosage" in res["entities"]))
93 [Tuning, Copy candidates] "ANNUAL ACCESSIBILITY REPORT 2026",
94 [Copy candidates] "NAVIDOOR PLATFORM SYSTEM SPECIFICATIONS",
95 [Copy candidates] "THIS SYSTEM PROVIDES REAL TIME VISION ASSISTANCE",
96 [Copy candidates] "ALL DATA IS PROCESSED PRIVATELY ON LOCAL DEVICE",
97 [Copy candidates] "ACCESSIBLE TO ALL BLIND AND ELDERLY USERS WORLDWIDE",
99 [Tuning, Fixtures and seeds] img = create_synthetic_frame(doc_lines, width=900, height=600, font_size=24)
106 [Tuning, Fixtures and seeds, Copy candidates] img = create_synthetic_frame(["NOTICE", "CAUTION NO PARKING", "ENTRY STRICTLY PROHIBITED"], bg_color=(255, 230, 200), font_size=32)
113 [Tuning, Fixtures and seeds, Copy candidates] img = create_synthetic_frame(["MENU", "MASALA DOSA RS 80", "FILTER COFFEE RS 30"], font_size=34)
117 [Tuning] results_summary.append(("Menu", res["category"] == "menu" and len(res["entities"].get("menu_items", [])) >= 1))
121 [Tuning, Fixtures and seeds, Copy candidates] img = create_synthetic_frame(["ORGANIC WHOLE WHEAT", "NET WT 500g", "NUTRITION FACTS INGREDIENTS"], font_size=30)
124 [Copy candidates] results_summary.append(("Product Label", res["category"] == "product_label"))
131 [Copy candidates] results_summary.append(("Blur Guard", res_blur["quality"]["is_blurry"] is True))
135 [Tuning, Fixtures and seeds, Copy candidates] img_compact = create_synthetic_frame(["EXIT GATE 2"], width=480, height=320, font_size=28)
137 [Tuning, Fixtures and seeds, Copy candidates] img_tall = create_synthetic_frame(["EXIT GATE 2"], width=1080, height=1920, font_size=70)
142 [Copy candidates] results_summary.append(("Resolution Invariance", in_bounds))
149 [Tuning] assert res_blank.get("skipped_empty_frame") is True and res_blank["inference_time_ms"] < 150.0
150 [Copy candidates] results_summary.append(("Fast Empty-Frame Gate", res_blank.get("skipped_empty_frame") is True))
154 [Tuning, Fixtures and seeds, Copy candidates] base_sign = create_synthetic_frame(["EMERGENCY EXIT", "CARDIOLOGY OPD"], width=800, height=400, font_size=36)
158 [Tuning] print(f"  > Estimated Skew Angle: {res_tilted['quality'].get('skew_angle_deg')} deg | Text: {res_tilted['text'].replace(chr(10), ' | ')}")
160 [Copy candidates] results_summary.append(("OpenCV Deskewing", "opd" in res_tilted["text"].lower() or "exit" in res_tilted["text"].lower()))
164 [Fixtures and seeds] mock_two_col = [
165 [Copy candidates] ([[40, 80], [260, 80], [260, 110], [40, 110]], "LEFT ONE", 0.95),
166 [Copy candidates] ([[500, 80], [740, 80], [740, 110], [500, 110]], "RIGHT ONE", 0.95),
167 [Copy candidates] ([[40, 150], [260, 150], [260, 180], [40, 180]], "LEFT TWO", 0.95),
168 [Copy candidates] ([[500, 150], [740, 150], [740, 180], [500, 180]], "RIGHT TWO", 0.95),
169 [Copy candidates] ([[40, 220], [260, 220], [260, 250], [40, 250]], "LEFT THREE", 0.95),
170 [Copy candidates] ([[500, 220], [740, 220], [740, 250], [500, 250]], "RIGHT THREE", 0.95),
175 [Copy candidates] assert ordered_lines == ["LEFT ONE", "LEFT TWO", "LEFT THREE", "RIGHT ONE", "RIGHT TWO", "RIGHT THREE"]
176 [Copy candidates] results_summary.append(("2-Column Layout Order", True))
180 [Copy candidates] arrow_cat = classify_text_category("CARDIOLOGY OPD ->\nROOM 205")
182 [Copy candidates] assert arrow_cat["entities"].get("direction") == "to the right"
183 [Copy candidates] results_summary.append(("Directional Arrow Detection", arrow_cat["entities"].get("direction") == "to the right"))
188 [Locales] "en": ("en", "hi"),
189 [Locales] "hi-IN": ("en", "hi"),
190 [Locales] "mr": ("en", "hi"),
191 [Locales] "ta": ("en", "ta"),
192 [Locales] "te": ("en", "te"),
193 [Locales] "kn": ("en", "kn"),
194 [Locales] "bn": ("en", "bn"),
200 [Locales] for unsupported_code in ("gu", "pa", "ml"):
202 [Locales] assert resolved["ocr_languages"] == ("en", "hi") and resolved["native_script_supported"] is False and resolved["fallback_reason"]
204 [Copy candidates] results_summary.append(("10-Language Mapping", True))
210 [Fixtures and seeds] engine._create_easyocr_reader = lambda lang_tuple: f"mock-reader-{lang_tuple}"
212 [Locales] for code in ("ta", "te", "kn", "bn"):
215 [Tuning, Copy candidates] assert stats["active_reader_count"] <= 2, f"Cache exceeded limit: {stats}"
216 [Locales] assert info["ocr_languages"] == ["en", code]
225 [Locales] engine.reader, _ = engine.get_reader_for_language("en")
227 [Copy candidates] results_summary.append(("LRU Reader Bound (<=2)", True))
231 [Tuning, Fixtures and seeds, Copy candidates] img_ml = create_synthetic_frame(["OPEN 24 HOURS", "MEDICAL STORE"], font_size=38)
232 [Locales] res_ml = engine.process_image(img_ml, mode="glance", language="ml")
234 [Locales] assert res_ml["language_info"]["requested"] == "ml"
237 [Locales] res_ta_offline = engine.process_image(img_ml, mode="glance", language="ta")
241 [Copy candidates] results_summary.append(("Offline Language Fallback", True))
~~~~

### package.json

~~~~text
6 [Copy candidates] "dev": "npm --prefix frontend run tunnel",
7 [Copy candidates] "start": "npm --prefix frontend start",
8 [Copy candidates] "go": "npm --prefix frontend run go",
9 [Copy candidates] "go:tunnel": "npm --prefix frontend run go:tunnel",
10 [Copy candidates] "server": "node backend/index.js",
11 [Copy candidates] "backend": "node backend/index.js",
12 [Copy candidates] "tunnel": "npm --prefix frontend run tunnel",
13 [Copy candidates] "frontend": "npm --prefix frontend start",
14 [Copy candidates] "frontend:tunnel": "npm --prefix frontend run tunnel",
15 [Assets and models, Copy candidates] "yolo": "node -e \"const fs=require('fs'),cp=require('child_process');const p=fs.existsSync('.venv/Scripts/python.exe')?'.venv/Scripts/python.exe':'python';process.exit(cp.spawnSync(p,['yolo/run_yolo_server.py'],{stdio:'inherit'}).status??1);\"",
16 [Copy candidates] "android": "npm --prefix frontend run android",
17 [Copy candidates] "ios": "npm --prefix frontend run ios",
18 [Copy candidates] "web": "npm --prefix frontend run web",
19 [Copy candidates] "build:web": "npm --prefix frontend run build:web",
20 [Copy candidates] "lint": "npm --prefix frontend run lint",
21 [Copy candidates] "test": "node --import tsx --test frontend/src/services/navigation/navigation.test.ts frontend/src/services/navigation/routeTracker.test.ts frontend/src/services/navigation/navigationMap.test.ts frontend/src/services/voiceTranscription.test.ts frontend/src/services/medicine/medicineSchedule.test.ts backend/services/aiAssistantService.test.js backend/services/placeSearchService.test.js backend/services/routeService.test.js backend/services/landmarkService.test.js backend/services/nearbyFacilitiesService.test.js backend/services/medicationScheduleService.test.js",
22 [Copy candidates] "ocr": "python ocr/ocr_server.py",
23 [Copy candidates] "test:ocr": "python ocr/tests/test_ocr.py",
24 [Copy candidates] "benchmark:ocr": "python ocr/tests/benchmark_ocr.py",
25 [Copy candidates] "test:ocr-backend": "node backend/test_ocr_backend_verification.js",
26 [Copy candidates] "test:db": "node backend/test_neon_e2e.js"
~~~~

### tsconfig.json

~~~~text
9 [Fixtures and seeds] "allowSyntheticDefaultImports": true,
~~~~

### yolo/core/detector.py

~~~~text
21 [Assets and models] model_name: str = "yolo11n.pt",
22 [Assets and models] staircase_model_name: str = "yolo11n_staircase.pt",
23 [Assets and models] pothole_model_name: str = "yolo11n_pothole.pt",
24 [Assets and models] crosswalk_model_name: str = "yolo11n_crosswalk.pt",
25 [Assets and models] elevator_model_name: str = "yolo11n_elevator.pt",
26 [Assets and models] custom_model_name: str = "yolo11n_custom.pt",
27 [Tuning] confidence_threshold: float = 0.42,
60 [Copy candidates] """Loads primary general model and specialized fine-tuned models."""
66 [Assets and models] print(f"[YOLO DIAG] Primary model loaded successfully: {model_name}")
98 [Copy candidates] """Runs a dummy inference pass at startup so first phone frame doesn't hit cold-start latency."""
104 [Tuning] self.model(dummy, imgsz=480, conf=self.confidence_threshold, verbose=False)
106 [Tuning] self.custom_model(dummy, imgsz=416, conf=0.45, verbose=False)
110 [Tuning] m(dummy, imgsz=320, conf=0.45, verbose=False)
111 [Tuning] print(f"[YOLO DIAG] Model warmup completed in {round((time.time() - t0) * 1000, 1)} ms")
116 [Copy candidates] """When both 'door' and 'elevator' overlap on the same frame, prefer 'door' unless elevator is strongly confident."""
137 [Tuning] if iou >= 0.35 and det["confidence"] < door["confidence"] + 0.15:
196 [Tuning] "confidence": round(conf, 2),
208 [Tuning] lighting is dim (mean brightness 10..85). Normal daylight and pitch-black frames
209 [Tuning] bypass enhancement with ~0ms overhead.
212 [Tuning] import cv2
217 [Tuning] if rgb.ndim != 3 or rgb.size == 0:
239 [Tuning] self._clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
255 [Locales] language: str = "en"
270 [Tuning] print(f"[YOLO DIAG] Running primary inference despite lighting; frame={width}x{height} threshold={self.confidence_threshold:.2f}")
274 [Tuning] imgsz=480,
276 [Tuning] iou=0.45,
286 [Tuning] imgsz=416,
288 [Tuning] iou=0.45,
299 [Tuning] imgsz=320,
301 [Tuning] iou=0.45,
314 [Tuning] imgsz=320,
316 [Tuning] iou=0.45,
328 [Tuning] imgsz=320,
330 [Tuning] iou=0.45,
342 [Tuning] imgsz=320,
344 [Tuning] iou=0.45,
372 [Tuning] metrics["fog_confidence"] = fog_info.get("confidence", 0.0)
377 [Copy candidates] safe_path["guidance_hint"] = "Fog detected ahead. Visibility is reduced."
384 [Tuning] latency_ms = round((time.time() - start_time) * 1000, 1)
~~~~

### yolo/core/distance_estimator.py

~~~~text
3 [Tuning] Calculates real-time distance in meters using Depth Anything V2 (when objects are detected)
21 [Copy candidates] """Classify collision risk for blind / visually impaired navigation."""
22 [Tuning] if distance_meters <= 1.2:
24 [Tuning] if distance_meters <= 2.5:
26 [Tuning] if distance_meters <= 5.0:
51 [Copy candidates] """Lazy-load Depth Anything V2 on first detected frame; falls back cleanly if unavailable."""
90 [Tuning] if depth_map.ndim == 2 and depth_map.size > 0:
108 [Tuning] - Immediately applies the latest cached depth map (if fresh) in <0.5ms.
168 [Tuning] if patch.size == 0:
175 [Tuning] distance_meters = round(max(0.3, min(50.0, median_depth)), 1)
196 [Tuning] real_height = OBJECT_REAL_HEIGHTS_METERS.get(class_name, 1.0)
212 [Tuning] distance_meters = round(max(0.3, min(50.0, raw_distance)), 1)
~~~~

### yolo/core/fog_detector.py

~~~~text
16 [Assets and models] model_filename: str = "mobilenet_v3_small_fog.pth",
17 [Tuning] confidence_threshold: float = 0.85,
31 [Tuning] self._last_result: Dict[str, Any] = {"fog_detected": False, "confidence": 0.0}
34 [Copy candidates] """Lazy-load MobileNetV3-Small only when a hazy candidate frame is seen."""
51 [Assets and models] state = torch.load(self.model_path, map_location="cpu", weights_only=True)
57 [Tuning] transforms.Resize((224, 224)),
59 [Tuning] transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
61 [Assets and models] print(f"[FOG DIAG] MobileNetV3-Small fog classifier loaded: {self.model_path}")
72 [Tuning, Copy candidates] """Fast <0.5ms pre-check: real fog lifts dark-channel floor while washing out contrast & saturation."""
81 [Tuning] if rgb.ndim != 3 or rgb.size == 0:
103 [Copy candidates] """Run MobileNetV3-Small only when the fast haze pre-gate triggers (every Nth frame)."""
105 [Tuning] return {"fog_detected": False, "confidence": 0.0}
113 [Tuning] self._last_result = {"fog_detected": False, "confidence": 0.0}
117 [Tuning] return {"fog_detected": False, "confidence": 0.0}
~~~~

### yolo/core/guidance_generator.py

~~~~text
17 [Locales] language: str = "en"
24 [Locales] lang = language.split("-")[0].lower() if language else "en"
26 [Locales] lang = "en"
37 [Locales] if lang == "hi":
38 [Copy candidates] return "आगे कोहरा है। दृश्यता कम है।"
39 [Locales] elif lang == "mr":
40 [Copy candidates] return "समोर धुके आहे. दृश्यमानता कमी आहे."
42 [Copy candidates] return "Fog detected ahead. Visibility is reduced."
43 [Locales] if lang == "hi":
44 [Copy candidates] return "कम रोशनी। रास्ता स्पष्ट नहीं दिख रहा है।"
45 [Locales] elif lang == "mr":
46 [Copy candidates] return "कमी प्रकाश. वाट स्पष्ट दिसत नाही."
48 [Copy candidates] return "Visibility reduced. Lighting is too low to verify path."
52 [Locales] if lang == "hi":
53 [Copy candidates] return "सावधान! सामने दीवार या दरवाजा है। कृपया रुकें।"
54 [Locales] elif lang == "mr":
55 [Copy candidates] return "सावधान! समोर भिंत किंवा दार आहे. कृपया थांबा."
57 [Copy candidates] return "Caution, wall or door ahead. Please stop."
58 [Locales] if lang == "hi":
60 [Locales] elif lang == "mr":
61 [Copy candidates] return "समोर अडथळा आहे."
63 [Copy candidates] return "Obstacle directly ahead."
77 [Tuning] 0 if d.get("zone") == "CENTER" and d.get("distance_meters", 10.0) <= 2.8 else 1,
80 [Tuning] d.get("distance_meters", 10.0)
87 [Tuning] dist = primary.get("distance_meters", 2.0)
92 [Copy candidates] dir_str = tr.get("on_your_left", "on your left")
94 [Copy candidates] dir_str = tr.get("on_your_right", "on your right")
96 [Copy candidates] dir_str = tr.get("directly_ahead", "directly ahead")
104 [Copy candidates] action_str = " " + tr.get("please_stop", "Please stop.")
106 [Locales] if lang == "hi":
108 [Locales] elif lang == "mr":
110 [Locales] elif lang == "gu":
112 [Locales] elif lang == "pa":
114 [Locales] elif lang == "bn":
116 [Locales] elif lang == "ta":
118 [Locales] elif lang == "te":
120 [Locales] elif lang == "kn":
122 [Locales] elif lang == "ml":
~~~~

### yolo/core/indian_labels.py

~~~~text
18 [Copy candidates] 'traffic light': 1.20,
19 [Copy candidates] 'fire hydrant': 0.75,
20 [Copy candidates] 'stop sign': 0.75,
21 [Copy candidates] 'parking meter': 1.20,
41 [Copy candidates] 'sports ball': 0.22,
43 [Copy candidates] 'baseball bat': 0.85,
44 [Copy candidates] 'baseball glove': 0.30,
47 [Copy candidates] 'tennis racket': 0.70,
49 [Copy candidates] 'wine glass': 0.20,
61 [Copy candidates] 'hot dog': 0.06,
67 [Copy candidates] 'potted plant': 0.60,
69 [Copy candidates] 'dining table': 0.75,
76 [Copy candidates] 'cell phone': 0.15,
86 [Copy candidates] 'teddy bear': 0.35,
87 [Copy candidates] 'hair drier': 0.22,
140 [Copy candidates] 'cell phone': 9,
148 [Copy candidates] 'dining table': 3,  # Background table gets lower spoken priority than foreground objects
155 [Locales] 'en': {
156 [Copy candidates] 'upstair': 'stairs going up',
157 [Copy candidates] 'downstair': 'stairs going down',
162 [Copy candidates] 'auto_rickshaw': 'Auto Rickshaw',
172 [Copy candidates] 'water_puddle': 'Water puddle',
174 [Copy candidates] 'dining table': 'Table',
176 [Copy candidates] 'cell phone': 'Phone',
182 [Copy candidates] 'on_your_left': 'on your left',
183 [Copy candidates] 'on_your_right': 'on your right',
184 [Copy candidates] 'directly_ahead': 'directly ahead',
185 [Copy candidates] 'clear_left': 'Path is clear on your left.',
186 [Copy candidates] 'clear_right': 'Path is clear on your right.',
187 [Copy candidates] 'step_back': 'Warning: Please step back.',
188 [Copy candidates] 'safe_path': 'Clear walking path directly ahead.',
190 [Copy candidates] 'turn_right': 'Step right.',
191 [Copy candidates] 'turn_left': 'Step left.',
192 [Copy candidates] 'please_stop': 'Please stop.',
194 [Locales] 'hi': {
195 [Copy candidates] 'upstair': 'ऊपर की सीढ़ियाँ',
213 [Copy candidates] 'dining table': 'मेज',
215 [Copy candidates] 'cell phone': 'फोन',
223 [Copy candidates] 'directly_ahead': 'बिल्कुल सामने',
224 [Copy candidates] 'clear_left': 'बाईं ओर रास्ता साफ है।',
225 [Copy candidates] 'clear_right': 'दाईं ओर रास्ता साफ है।',
227 [Copy candidates] 'safe_path': 'सामने रास्ता बिल्कुल साफ है।',
229 [Copy candidates] 'turn_right': 'दाईं ओर मुड़ें।',
230 [Copy candidates] 'turn_left': 'बाईं ओर मुड़ें।',
233 [Locales] 'mr': {
234 [Copy candidates] 'upstair': 'वर जाणाऱ्या पायऱ्या',
252 [Copy candidates] 'dining table': 'टेबल',
254 [Copy candidates] 'cell phone': 'फोन',
263 [Copy candidates] 'clear_left': 'डाव्या बाजूने वाट मोकळी आहे.',
264 [Copy candidates] 'clear_right': 'उजव्या बाजूने वाट मोकळी आहे.',
266 [Copy candidates] 'safe_path': 'समोर चालण्यासाठी वाट मोकळी आहे.',
272 [Locales] 'gu': {
273 [Copy candidates] 'upstair': 'ઉપર જતી સીડી',
291 [Copy candidates] 'dining table': 'ટેબલ',
293 [Copy candidates] 'cell phone': 'ફોન',
302 [Copy candidates] 'clear_left': 'ડાબી બાજુ રસ્તો સાફ છે.',
303 [Copy candidates] 'clear_right': 'જમણી બાજુ રસ્તો સાફ છે.',
304 [Copy candidates] 'step_back': 'ચેતવણી: પાછળ હટો.',
305 [Copy candidates] 'safe_path': 'સામે રસ્તો એકદમ સાફ છે.',
311 [Locales] 'pa': {
312 [Copy candidates] 'upstair': 'ਉੱਪਰ ਜਾਣ ਵਾਲੀਆਂ ਪੌੜੀਆਂ',
313 [Copy candidates] 'downstair': 'ਹੇਠਾਂ ਜਾਣ ਵਾਲੀਆਂ ਪੌੜੀਆਂ',
330 [Copy candidates] 'dining table': 'ਮੇਜ਼',
332 [Copy candidates] 'cell phone': 'ਫੋਨ',
340 [Copy candidates] 'directly_ahead': 'ਬਿਲਕੁਲ ਸਾਹਮਣੇ',
344 [Copy candidates] 'safe_path': 'ਸਾਹਮਣੇ ਰਸਤਾ ਬਿਲਕੁਲ ਸਾਫ਼ ਹੈ।',
350 [Locales] 'bn': {
351 [Copy candidates] 'upstair': 'উপরে ওঠার সিঁড়ি',
352 [Copy candidates] 'downstair': 'নিচে নামার সিঁড়ি',
369 [Copy candidates] 'dining table': 'টেবিল',
371 [Copy candidates] 'cell phone': 'ফোন',
378 [Copy candidates] 'on_your_right': 'ডান দিকে',
380 [Copy candidates] 'clear_left': 'বাঁ দিকে পথ পরিষ্কার।',
381 [Copy candidates] 'clear_right': 'ডান দিকে পথ পরিষ্কার।',
383 [Copy candidates] 'safe_path': 'সামনে হাঁটার পথ একদম পরিষ্কার।',
385 [Copy candidates] 'turn_right': 'ডান দিকে ঘুরুন।',
389 [Locales] 'ta': {
408 [Copy candidates] 'dining table': 'மேஜை',
410 [Copy candidates] 'cell phone': 'போன்',
419 [Copy candidates] 'clear_left': 'இடதுபுறம் பாதை தெளிவாக உள்ளது.',
420 [Copy candidates] 'clear_right': 'வலதுபுறம் பாதை தெளிவாக உள்ளது.',
422 [Copy candidates] 'safe_path': 'முன்னால் பாதை தெளிவாக உள்ளது.',
428 [Locales] 'te': {
444 [Copy candidates] 'crosswalk': 'పాదచారుల క్రాసింగ్',
447 [Copy candidates] 'dining table': 'బల్ల',
449 [Copy candidates] 'cell phone': 'ఫోన్',
455 [Copy candidates] 'on_your_left': 'మీ ఎడమ వైపున',
458 [Copy candidates] 'clear_left': 'ఎడమ వైపు దారి నిష్కారణంగా ఉంది.',
464 [Copy candidates] 'turn_left': 'ఎడమ వైపు తిరగండి.',
467 [Locales] 'kn': {
468 [Copy candidates] 'upstair': 'ಮೇಲೆ ಹೋಗುವ ಮೆಟ್ಟಿಲುಗಳು',
469 [Copy candidates] 'downstair': 'ಕೆಳಗೆ ಹೋಗುವ ಮೆಟ್ಟಿಲುಗಳು',
484 [Copy candidates] 'water_puddle': 'ನೀರಿನ ಗುಂಡಿ',
486 [Copy candidates] 'dining table': 'ಮೇಜು',
488 [Copy candidates] 'cell phone': 'ಫೋನ್',
494 [Copy candidates] 'on_your_left': 'ನಿಮ್ಮ ಎಡಭಾಗದಲ್ಲಿ',
495 [Copy candidates] 'on_your_right': 'ನಿಮ್ಮ ಬಲಭಾಗದಲ್ಲಿ',
506 [Locales] 'ml': {
507 [Copy candidates] 'upstair': 'മുകളിലേക്കുള്ള പടികൾ',
508 [Copy candidates] 'downstair': 'താഴേക്കുള്ള പടികൾ',
512 [Copy candidates] 'motorcycle': 'മോട്ടോർ സൈക്കിൾ',
522 [Copy candidates] 'crosswalk': 'സീബ്ര ക്രോസിംഗ്',
525 [Copy candidates] 'dining table': 'മേശ',
527 [Copy candidates] 'cell phone': 'ഫോൺ',
539 [Copy candidates] 'safe_path': 'മുന്നിൽ വഴി വ്യക്തമാണ്.',
~~~~

### yolo/core/scene_analyzer.py

~~~~text
124 [Tuning] distance = det.get("distance_meters", 10.0)
152 [Copy candidates] guidance_hint = "Low visibility. Camera scene is too dark to verify path."
154 [Copy candidates] guidance_hint = "Low visibility. Camera scene is overexposed."
156 [Copy candidates] guidance_hint = "Low visibility. Camera view is blurred or obscured."
162 [Copy candidates] guidance_hint = "Surface directly ahead. Possible wall or closed door. Please stop."
168 [Copy candidates] guidance_hint = "Obstacle directly ahead in walking path. Please stop."
174 [Copy candidates] guidance_hint = "Obstacle on your left. Walking path ahead is narrow."
176 [Copy candidates] guidance_hint = "Obstacle on your right. Walking path ahead is narrow."
178 [Copy candidates] guidance_hint = "Obstacles detected in peripheral view. Proceed with caution."
186 [Copy candidates] guidance_hint = "No recognized obstacles in view. Path clearance unverified."
~~~~

### yolo/run_yolo_server.py

~~~~text
1 [Copy candidates] """Keep the YOLO HTTP service available if inference exits unexpectedly."""
23 [Tuning] process.wait(timeout=5)
29 [Copy candidates] f"[YOLO SUPERVISOR] Vision server exited with code {exit_code}; restarting in 3 seconds.",
~~~~

### yolo/scripts/train_fog_classifier.py

~~~~text
58 [Copy candidates] f"Could not find hazy/foggy and clear/gt folders inside {data_dir}. "
59 [Fixtures and seeds, Copy candidates] "Create 'hazy/' and 'clear/' subfolders with sample images."
65 [Copy candidates] parser = argparse.ArgumentParser(description="Train MobileNetV3-Small Fog Classifier")
66 [Copy candidates] parser.add_argument("--data-dir", required=True, help="Directory containing hazy/ and clear/ folders")
67 [Copy candidates] parser.add_argument("--max-per-class", type=int, default=400, help="Max images per class (keeps CPU training fast)")
68 [Copy candidates] parser.add_argument("--epochs", type=int, default=6, help="Training epochs")
69 [Tuning, Copy candidates] parser.add_argument("--batch-size", type=int, default=16, help="Batch size")
70 [Tuning, Copy candidates] parser.add_argument("--lr", type=float, default=1e-3, help="Learning rate")
73 [Assets and models] default=str(Path(__file__).resolve().parent.parent / "models" / "mobilenet_v3_small_fog.pth"),
74 [Copy candidates] help="Output .pth weights path",
98 [Fixtures and seeds] all_samples = [(p, 1) for p in hazy_imgs] + [(p, 0) for p in clear_imgs]
106 [Tuning] transforms.Resize((224, 224)),
108 [Tuning] transforms.ColorJitter(brightness=0.1, contrast=0.1),
110 [Tuning] transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
113 [Tuning] transforms.Resize((224, 224)),
115 [Tuning] transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
123 [Tuning] for param in model.features[:-2].parameters():
147 [Tuning] running_loss += loss.item() * imgs.size(0)
156 [Tuning] total += labels.size(0)
159 [Fixtures and seeds] print(f"Epoch {epoch}/{args.epochs} | loss={running_loss/max(1,len(train_samples)):.4f} | val_acc={val_acc:.3f}")
~~~~

### yolo/yolo_server.py

~~~~text
3 [Tuning] Runs on port 5003, accepting camera frames via REST or base64 payloads,
9 [Tuning] import base64
37 [Tuning] PORT = int(os.environ.get("YOLO_PORT", 5003))
40 [Assets and models, Tuning] detector = YOLODetector(model_name="yolo11n.pt", confidence_threshold=0.50)
48 [Tuning, Copy candidates] return jsonify({"success": False, "error": "Image request exceeds the 8 MB limit"}), 413
54 [Copy candidates] "service": "NAVIDOOR YOLO AI Vision Service",
56 [Fixtures and seeds] "engine": "ultralytics" if detector.is_ultralytics_loaded else "fallback-demo",
75 [Copy candidates] "error": "Inference engine busy, frame dropped",
79 [Tuning] "latency_ms": 0
88 [Locales] language = "en"
94 [Copy candidates] return jsonify({"success": False, "error": "Missing 'image' field in JSON"}), 400
96 [Locales] language = data.get("language", "en")
100 [Copy candidates] return jsonify({"success": False, "error": "Invalid image payload"}), 400
103 [Tuning, Copy candidates] return jsonify({"success": False, "error": "Image payload exceeds the 8 MB limit"}), 413
114 [Copy candidates] return jsonify({"success": False, "error": "No image file uploaded"}), 400
117 [Locales] language = request.form.get("language", "en")
121 [Copy candidates] return jsonify({"success": False, "error": "Unsupported request format. Send JSON or multipart."}), 400
124 [Tuning, Copy candidates] return jsonify({"success": False, "error": "Image dimensions exceed the 20 megapixel limit"}), 413
153 [Copy candidates] return jsonify({"success": False, "error": f"Invalid frame dimensions: {width}x{height}"}), 400
172 [Tuning] closest = min(bus_detections, key=lambda x: x.get("distance_meters", 10.0))
173 [Copy candidates] result["voice_guidance"] = f"Bus detected {closest['distance_meters']} meters {closest['zone'].lower()}."
181 [Tuning] closest = min(med_detections, key=lambda x: x.get("distance_meters", 10.0))
182 [Copy candidates] result["voice_guidance"] = f"Medicine bottle detected {closest['distance_meters']}m ahead. Hold steady to read prescription."
226 [Network, Tuning] print(f"  Running on: http://0.0.0.0:{PORT} (LAN accessible)")
227 [Network] print(f"  Health Check: http://localhost:{PORT}/health")
229 [Network, Tuning] app.run(host="0.0.0.0", port=PORT, debug=False)
~~~~

