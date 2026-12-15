const assert = require('node:assert/strict');
const test = require('node:test');
const Module = require('node:module');
const { setImmediate: tick } = require('node:timers/promises');

// Exercise the actual store, reducer, speech queue and speech IDs without native hardware.
const spoken = [];
let autoResult;
let transcription;
let recording;
let routes = 0;
const noOp = () => {};
const mocks = {
  'react-native': { Platform: { OS: 'android' }, AppState: { addEventListener: noOp } },
  'expo-speech': {
    stop: noOp, getAvailableVoicesAsync: async () => [],
    speak: (text, callbacks) => spoken.push({ text, ...callbacks }),
  },
  'expo-haptics': { impactAsync: noOp, ImpactFeedbackStyle: {} },
  'expo-location': {}, 'expo-file-system/legacy': {}, 'expo-audio': {},
  accessibilityUtils: { announceForScreenReader: noOp },
  hapticUtils: new Proxy({}, { get: () => noOp }),
  voiceRecordingService: { voiceRecordingService: {
    startRecording: async (_, callback) => { autoResult = callback; return true; },
    stopRecording: async () => recording,
  } },
  voiceAssistantBackend: { requestWhisperSTT: () => transcription.promise },
  routeService: { requestWalkingRoute: () => { routes++; return new Promise(noOp); } },
  ocrVisionService: {}, offlineSyncService: {}, voiceSearchService: {}, voiceConversationService: {},
  socketClient: {}, yoloVisionService: {}, familyPairingService: {},
};
const originalLoad = Module._load;
Module._load = function (id, ...args) {
  const key = id.startsWith('.') ? id.split('/').pop() : id;
  return mocks[key] ?? originalLoad.call(this, id, ...args);
};
const { useNavidoorStore: store } = require('../../store/useNavidoorStore');
const { continuousVisionManager: manager } = require('../continuousVisionManager');
test.after(() => { Module._load = originalLoad; });

const place = { id: 'a', name: 'Station', area: 'Pune', lat: 18.521, lon: 73.851, distanceMeters: 150 };
const audio = { liveTranscript: '', uri: 'mic', durationMs: 900, speechDetected: true };
test.beforeEach(() => {
  manager.clearNavigationPrompts();
  spoken.length = 0;
  routes = 0;
  recording = audio;
  transcription = Promise.withResolvers();
  store.setState({
    ...store.getInitialState(), isVoiceMuted: true,
    liveUserPosition: { lat: 18.52, lon: 73.85, timestamp: Date.now() },
    navigationState: {
      ...store.getInitialState().navigationState,
      status: 'CONFIRMING', selectedPlace: place, places: [place],
    },
  });
});

test('No invalidates automatic transcription even if a new card appears before it resolves', async () => {
  await store.getState().startVoiceListening();
  const pending = autoResult(audio);
  assert.equal(store.getState().voiceState, 'thinking');
  store.getState().dispatchNavigation({ type: 'REJECT' });
  store.getState().navigateToFacility(place);
  transcription.resolve('yes');
  await pending;
  assert.equal(store.getState().navigationState.status, 'CONFIRMING');
  assert.equal(routes, 0);
});

test('Yes starts exactly one route and ignores a late manual transcription', async () => {
  await store.getState().startVoiceListening();
  const pending = store.getState().stopVoiceListening();
  await tick();
  assert.equal(routes, 0);
  store.getState().dispatchNavigation({ type: 'CONFIRM' });
  transcription.resolve('cancel');
  await pending;
  assert.equal(store.getState().navigationState.status, 'ROUTING');
  assert.equal(routes, 1);
});

test('cancel drops a manual recording still finalizing and a late automatic callback', async () => {
  await store.getState().startVoiceListening();
  const result = Promise.withResolvers();
  recording = result.promise;
  const pending = store.getState().stopVoiceListening();
  store.getState().cancelNavigation();
  const stale = { ...audio, liveTranscript: 'navigate to the station' };
  result.resolve(stale);
  await pending;
  await autoResult(stale);
  assert.equal(store.getState().navigationState.status, 'IDLE');
  assert.equal(store.getState().voiceState, 'idle');
});

test('critical speech interrupts confirmation, ignores its stale completion and resumes the question', async () => {
  store.setState({ isVoiceMuted: false });
  store.getState().navigateToFacility(place);
  await tick();
  assert.match(spoken[0].text, /Station/);
  assert.equal(store.getState().listenOnceAfterSpeech, true);
  manager.speechQueue.enqueue('Obstacle', 'CRITICAL');
  await tick();
  assert.equal(spoken[1].text, 'Obstacle');
  assert.equal(store.getState().listenOnceAfterSpeech, false);
  spoken[0].onStopped();
  assert.equal(store.getState().voiceState, 'speaking');
  spoken[1].onDone();
  await tick();
  assert.equal(spoken[2].text, spoken[0].text);
  spoken[2].onDone();
  assert.equal(store.getState().consumeListenOnceAfterSpeech(), true);
  assert.equal(store.getState().consumeListenOnceAfterSpeech(), false);
  assert.equal(routes, 0);
});


test('answering during a hazard clears the pending question without silencing the alert', async () => {
  store.setState({ isVoiceMuted: false });
  store.getState().navigateToFacility(place);
  await tick();
  manager.speechQueue.enqueue('Obstacle', 'CRITICAL');
  await tick();
  store.getState().dispatchNavigation({ type: 'CONFIRM' });
  assert.equal(store.getState().voiceState, 'speaking');
  assert.equal(routes, 1);
  spoken[1].onDone();
  await tick();
  assert.equal(spoken.length, 2);
  assert.equal(store.getState().voiceState, 'idle');
  assert.equal(store.getState().consumeListenOnceAfterSpeech(), false);
});
