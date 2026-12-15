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

test('stopping hands-free mode discards pending transcription instead of submitting it', async () => {
  store.getState().setVoiceLoopActive(true);
  await store.getState().startVoiceListening();
  const pending = autoResult(audio);
  store.getState().toggleVoiceLoop();
  transcription.resolve('yes');
  await pending;
  assert.equal(routes, 0);
  assert.equal(store.getState().voiceState, 'idle');
  assert.equal(store.getState().navigationState.status, 'CONFIRMING');
});

test('explicit cancellation during mic startup prevents capture', async () => {
  autoResult = null;
  const pending = store.getState().startNavigationVoiceSearch();
  store.getState().stopVoice();
  await pending;
  assert.equal(autoResult, null);
  assert.equal(store.getState().voiceSearchForNavigationPending, false);
});

test('a second navigation mic tap submits a bare place as a destination', async () => {
  const places = [];
  store.setState({ searchNavigationDestination: name => places.push(name) });
  await store.getState().startNavigationVoiceSearch();
  const pending = store.getState().startNavigationVoiceSearch();
  await tick();
  assert.equal(store.getState().voiceSearchForNavigationPending, true);
  transcription.resolve('Swargate');
  await pending;
  assert.deepEqual(places, ['Swargate']);
  assert.equal(store.getState().voiceSearchForNavigationPending, false);
  assert.equal(routes, 0);
});

test('critical hazards interrupt direct speech and queued warnings, rejecting stale completions', async () => {
  store.setState({ isVoiceMuted: false });
  for (const source of ['assistant', 'warning']) {
    if (source === 'assistant') await store.getState().speak('A long answer');
    else manager.speechQueue.enqueue('Attention', 'WARNING');
    await tick();
    const stale = spoken.at(-1);
    manager.speechQueue.enqueue('Obstacle', 'CRITICAL');
    await tick();
    const alert = spoken.at(-1);
    assert.equal(alert.text, 'Obstacle');
    stale.onStopped();
    await store.getState().speak('Late reply');
    store.getState().stopVoice();
    assert.equal(spoken.at(-1), alert);
    assert.equal(store.getState().voiceState, 'speaking');
    alert.onDone();
    assert.equal(store.getState().voiceState, 'idle');
  }
});

test('offline recognition failure pauses the loop with localized status and cannot route', async () => {
  store.setState({ activeLanguageCode: 'mr', isVoiceLoopActive: true });
  await store.getState().startNavigationVoiceSearch();
  const pending = autoResult(audio);
  transcription.reject(new Error('STT_DISCONNECTED'));
  await pending;
  assert.match(store.getState().lastAnnouncement, /कनेक्शन/);
  assert.equal(store.getState().isVoiceLoopActive, false);
  assert.equal(store.getState().voiceSearchForNavigationPending, false);
  assert.equal(routes, 0);
});

test('Marathi confirmation requires an explicit answer and starts one route', async () => {
  store.setState({ activeLanguageCode: 'mr' });
  store.getState().navigateToFacility(place);
  assert.match(store.getState().lastAnnouncement, /हो किंवा नाही/);
  assert.equal(routes, 0);
  await store.getState().processVoiceInput('नाही');
  assert.equal(routes, 0);
  store.getState().navigateToFacility(place);
  await store.getState().processVoiceInput('होय');
  assert.equal(routes, 1);
});

test('new hazards cannot overwrite an SOS queued during a critical alert', async () => {
  manager.speechQueue.enqueue('First alert', 'CRITICAL');
  manager.enqueueEmergencyPrompt('SOS requested');
  manager.speechQueue.enqueue('Next alert', 'CRITICAL');
  await tick();
  for (const text of ['First alert', 'SOS requested', 'Next alert']) {
    assert.equal(spoken.at(-1).text, text);
    spoken.at(-1).onDone();
    await tick();
  }
  assert.equal(store.getState().voiceState, 'idle');
});

test('repeat reads the last announcement instead of the mic or transcript', async () => {
  store.setState({
    isVoiceMuted: false, lastAnnouncement: 'Saved announcement',
    navigationState: store.getInitialState().navigationState,
  });
  await store.getState().startVoiceListening();
  await autoResult({ ...audio, liveTranscript: 'repeat' });
  await tick();
  assert.equal(spoken.at(-1)?.text, 'Saved announcement');
  spoken.at(-1).onDone();
});

test('cancel while native recorder prepares releases it without recording', async () => {
  const { VoiceRecordingService } = require('../voiceRecordingService.ts');
  const service = new VoiceRecordingService();
  const prepared = Promise.withResolvers();
  const preparing = Promise.withResolvers();
  let recorded = false;
  let released = false;
  const original = mocks['expo-audio'];
  mocks['expo-audio/build/AudioModule'] = {};
  mocks['expo-audio'] = {
    getRecordingPermissionsAsync: async () => ({ granted: true }),
    AudioRecorder: class {
      prepareToRecordAsync() { preparing.resolve(); return prepared.promise; }
      record() { recorded = true; }
      async stop() {}
      release() { released = true; }
    },
  };
  try {
    const starting = service.startRecording();
    await preparing.promise;
    await service.stopRecording();
    prepared.resolve();
    assert.equal(await starting, false);
    assert.equal(recorded, false);
    assert.equal(released, true);
  } finally {
    mocks['expo-audio'] = original;
    delete mocks['expo-audio/build/AudioModule'];
  }
});

test('cancel during browser permission releases the late microphone stream', async () => {
  const { VoiceRecordingService } = require('../voiceRecordingService.ts');
  const service = new VoiceRecordingService();
  const permission = Promise.withResolvers();
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let stopped = false;
  try {
    mocks['react-native'].Platform.OS = 'web';
    Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
      mediaDevices: { getUserMedia: () => permission.promise },
    } });
    const starting = service.startRecording();
    await service.stopRecording();
    permission.resolve({ active: true, getTracks: () => [{ stop: () => { stopped = true; } }] });
    assert.equal(await starting, false);
    assert.equal(stopped, true);
  } finally {
    mocks['react-native'].Platform.OS = 'android';
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete globalThis.window;
    if (previousNavigator) Object.defineProperty(globalThis, 'navigator', previousNavigator);
    else delete globalThis.navigator;
  }
});
