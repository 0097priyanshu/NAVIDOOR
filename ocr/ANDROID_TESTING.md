# NAVIDOOR OCR verification for Android Expo Go

## Reading modes

Android Read mode starts with automatic phone OCR enabled. Wait for the selected model to load. **AUTO ON** pauses or resumes automatic reading independently of obstacle detection. Tap the engine selector to use Server OCR if you want to send frames to the backend. Wait for **Offline OCR - Tap for server** before disconnecting. In Expo Go, each language asset must first load from Metro. The OS may evict cached files. Keep the app open during the disconnect test. Expo Go may require Metro again after a cold start.

The phone engine runs Tesseract in an Android WebView. Select English, Hindi or Marathi in the app before loading the respective model. It uses the selected script model only. It does not send camera frames to the server for recognition, request online speech translation or switch to server OCR on failure. Device speech may need a downloaded voice. Other features such as navigation and family sync remain network-dependent.

The local engine uses camera photographs, a 1280-pixel live/Glance limit and a 1600-pixel Deep limit. It does not use a native video frame processor. The shortest target interval is 350 ms on the phone and 850 ms on the server. Camera, inference, speech, idle backoff and thermal conditions affect actual speed. Server OCR retains the sign-cropping and semantic features. Medicine and Transport use server recognition.

## One combined phone test

Use printed public text and synthetic labels. Do not use private records or rely on a scan for medication decisions.

1. Open Read in Expo Go on the same Wi-Fi as Metro. First check that a sign is read without tapping Glance. Then select Server OCR and check Live, Glance and Deep against a two-line sentence, a tilted document and a small distant sign. Try Zoom In and Zoom Out.
2. Select phone OCR, wait for ready and disconnect Wi-Fi and cellular data while the app stays open. Repeat all three scans. Verify displayed text, speech, silence on blank frames apart from guidance, and the absence of server busy messages.
3. Hold a sign still for 20 seconds. It should be announced once. Change GATE 204 to GATE 205 and record the time until the new reading. Open Reader while pointing elsewhere and verify the text stays fixed. Check full playback and sentence controls.
4. Reconnect and repeat the model load and disconnect test for Hindi and Marathi. Check the device voice separately from displayed recognition.
5. Run for ten minutes, background and reopen the app, change modes, then alternate Glance and Deep. Record battery, heat, missed words, repeated announcements, camera stalls and any lost reader state.
6. Confirm History starts with saving off. Enable it, scan manually, check the entry and use Clear. Live scans should never enter history. New saved scans exist only in app memory for this session. Signing out or restarting clears them.

## Local checks

Run from the repository root with frontend dependencies and the existing Python OCR environment installed. The model builder runs when Metro starts. Generated HTML is ignored by Git.

~~~powershell
node frontend/scripts/test-live-reading.js
node frontend/scripts/test-offline-ocr.js --repeat
frontend/node_modules/.bin/tsc.cmd --noEmit -p frontend/tsconfig.json
~~~

The offline test executes the real embedded engine with synthetic JPEGs and a simulated camera canvas. It cannot measure Android camera or WebView latency.

With the Python and Node services running on ports 5004 and 5001, run the following sequentially while live capture is paused.

~~~powershell
python -B ocr/tests/smoke_live.py
python -B ocr/tests/accuracy_ocr.py --strict
python -B ocr/tests/distant_signs.py
python -B ocr/tests/privacy_ocr.py
node backend/test_ocr_isolation.js
~~~

## Release limits

The Python listener defaults to loopback. Use OCR_HOST only for a deliberately configured service network. Server history retrieval is disabled, including bootstrap. Existing records are not deleted. The Node API still needs authenticated access and secure transport before public exposure. Keep development services on trusted Wi-Fi. Verify multi-device latency, accessibility, thermal behavior and model licensing before distributing a signed build.
