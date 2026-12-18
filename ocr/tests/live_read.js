// Drive the existing app scheduler and HTTP client with a synthetic camera.
// The server, recognition engine and backend are real. No manual scan is sent.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { setTimeout: delay } = require('node:timers/promises');
const load = require('../../frontend/scripts/test-ocr-policy');
const url = process.env.OCR_TEST_BACKEND;
assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
const frames = JSON.parse(readFileSync(0, 'utf8'));
const spoken = [];
const state = {
  activeMode: 'read', liveReadEnabled: true, phoneOcr: false,
  userRole: 'navidoor_user', isDetectionActive: false, activeLanguageCode: 'en',
  activeReadText: '', voiceState: 'idle', speak: text => spoken.push(text),
  clearOcrResults() { state.activeReadText = ''; },
};
const client = load('ocrVisionService', {
  './voiceAssistantBackend': { discoverBackendUrl: async () => url },
});
const manager = load('continuousVisionManager', {
  'react-native': { Platform: { OS: 'android' }, AppState: { addEventListener() {} } },
  'expo-haptics': { impactAsync: async () => {}, ImpactFeedbackStyle: { Light: 1 } },
  './ocrVisionService': client,
  './ocrDeduplication': load('ocrDeduplication'),
  './ocrPacing': load('ocrPacing'),
  './ocrReaderHelper': load('ocrReaderHelper'),
  './yoloVisionService': { yoloVisionService: { setContinuousActive() {} } },
  '../utils/speechUtils': { addSpeechCompletionListener() {}, isCriticalSpeechActive: () => false },
  '../store/useNavidoorStore': { useNavidoorStore: {
    getState: () => state, setState: patch => Object.assign(state, patch),
  } },
}).continuousVisionManager;

let current = frames.sign;
manager.setCameraRef({ async takePictureAsync() { return { base64: current }; } });

async function waitForText(expected) {
  const deadline = Date.now() + 15000;
  while (state.activeReadText !== expected || !spoken.includes(expected)) {
    assert.ok(Date.now() < deadline, JSON.stringify({ expected, actual: state.activeReadText, spoken }));
    await delay(50);
  }
}

async function run() {
  manager.start();
  await waitForText('EXIT 204');
  current = frames.changed;
  await waitForText('EXIT 205');
  assert.deepEqual(spoken, ['EXIT 204', 'EXIT 205']);
  console.log('Server Read mode displayed and announced both signs without tapping Glance');
}

run().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => manager.stop());
