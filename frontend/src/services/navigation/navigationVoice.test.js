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

test('Talk answers location, ETA and steps without cancelling the active route', async () => {
  const route = {
    shape: [{ lat: 18.52, lon: 73.85 }, place],
    maneuvers: [{ type: 1, beginShapeIndex: 0, endShapeIndex: 1, instruction: 'Walk past the station.' }],
    durationSeconds: 600, distanceMeters: 500,
  };
  store.setState({ activeMode: 'navigate', liveUserAddress: 'Pune Station',
    navigationState: { ...store.getState().navigationState, status: 'NAVIGATING', route, remainingRouteDistanceMeters: 250 } });
  for (const [question, expected] of [['Where am I?', /Pune Station/], ['How much time is left?', /5 minutes/], ['Read the steps', /Walk past/]]) {
    await store.getState().processVoiceInput(question);
    assert.match(store.getState().lastAnnouncement, expected);
    assert.equal(store.getState().navigationState.route, route);
  }
  assert.equal(routes, 0);
});

test('voice nearby choice selects walking and still waits for explicit yes', async () => {
  store.setState({ activeMode: 'navigate', navigationState: store.getInitialState().navigationState,
    navigationTravelMode: 'auto', nearbyFacilities: [place], showFacilitiesSheet: true });
  await store.getState().processVoiceInput('Walk to the first one');
  assert.equal(store.getState().navigationState.status, 'CONFIRMING');
  assert.equal(store.getState().navigationTravelMode, 'pedestrian');
  assert.equal(routes, 0);
  await store.getState().processVoiceInput('yes');
  assert.equal(routes, 1);
});

test('a cancelled Gemini request cannot replace a newer destination', async t => {
  const { discoverBackendUrl } = mocks.voiceAssistantBackend;
  const received = Promise.withResolvers();
  const response = Promise.withResolvers();
  mocks.voiceAssistantBackend.discoverBackendUrl = async () => 'https://test.invalid';
  t.after(() => { mocks.voiceAssistantBackend.discoverBackendUrl = discoverBackendUrl; });
  t.mock.method(global, 'fetch', async () => {
    received.resolve();
    return response.promise;
  });
  store.setState({ activeMode: 'navigate', navigationState: store.getInitialState().navigationState });
  const pending = store.getState().processVoiceInput('Take me from Pune Station to Swargate');
  await received.promise;
  store.getState().navigateToFacility(place);
  response.resolve({ ok: true, json: async () => ({ source: 'Pune Station', stops: [], destination: 'Swargate' }) });
  await pending;
  assert.equal(store.getState().navigationState.selectedPlace.id, place.id);
  assert.equal(routes, 0);
});

test('silent GPS loss announces only once, ignores weak fixes and resumes on good GPS', () => {
  const start = { lat: 18.52, lon: 73.85 };
  const route = { shape: [start, place], maneuvers: [], distanceMeters: 150, durationSeconds: 120 };
  store.setState({ activeMode: 'navigate',
    navigationState: { ...store.getState().navigationState, status: 'ROUTING' } });
  store.getState().dispatchNavigation({ type: 'ROUTE_COMPLETE', route, language: 'en', routeRequestId: 0, currentPosition: start });
  store.getState().announceNavigationGpsWeak();
  assert.equal(store.getState().navigationState.gpsWeak, true);
  store.setState({ lastAnnouncement: 'No repeat' });
  store.getState().announceNavigationGpsWeak();
  store.getState().updateNavigationFix({ ...place, accuracy: 100, timestamp: Date.now() });
  assert.equal(store.getState().lastAnnouncement, 'No repeat');
  assert.equal(store.getState().navigationState.currentPosition.lat, start.lat);
  store.getState().updateNavigationFix({ ...start, accuracy: 5, timestamp: Date.now() });
  assert.equal(store.getState().navigationState.gpsWeak, false);
});

function attachConversation(t) {
  const native = mocks['react-native'];
  let press, change;
  native.DeviceEventEmitter = { addListener(name, listener) {
    assert.equal(name, 'NavidoorVolumePress');
    press = listener;
    return { remove: () => { press = null; } };
  } };
  t.mock.method(native.AppState, 'addEventListener', (_, listener) => {
    change = listener;
    return { remove: noOp };
  });
  store.setState({ userRole: 'navidoor_user', activeMode: 'home', isVoiceMuted: false,
    activeLanguageCode: 'en', navigationState: store.getInitialState().navigationState });
  const disconnect = require('../../hooks/useContinuousVoiceLoop').connectVoiceLoop();
  t.after(disconnect);
  return { press: () => press(), background: () => change('background') };
}

async function until(predicate) {
  for (let i = 0; i < 150 && !predicate(); i++) await new Promise(resolve => setTimeout(resolve, 20));
  assert.ok(predicate());
}

test('foreground volume shortcut starts one loop, waits for speech, resumes and exits by voice', async t => {
  const { press } = attachConversation(t);
  const requests = [];
  mocks.voiceConversationService.voiceConversationService = {
    processUserSpeech: async (text, language, context) => {
      requests.push({ text, language, context });
      return { answer: 'Paris is the capital.' };
    },
  };
  const ready = () => store.getState().voiceState === 'listening' && store.getState().microphoneReady;
  press();
  press();
  await until(ready);
  const pending = autoResult(audio);
  assert.equal(store.getState().voiceState, 'thinking');
  transcription.resolve('What is the capital of France?');
  await pending;
  assert.equal(requests.length, 1);
  assert.equal(requests[0].context.voiceConversation, true);
  assert.equal(store.getState().voiceTranscript, requests[0].text);
  assert.equal(store.getState().voiceReply, 'Paris is the capital.');
  press();
  assert.equal(store.getState().voiceState, 'speaking');
  spoken.at(-1).onDone();
  await until(ready);
  await autoResult({ ...audio, liveTranscript: 'stop listening.' });
  assert.equal(store.getState().isVoiceLoopActive, false);
  assert.equal(store.getState().voiceState, 'idle');
  assert.equal(requests.length, 1);
});

test('permission failure pauses hands-free capture and background cancels a late result', async t => {
  const { press, background } = attachConversation(t);
  const recorder = mocks.voiceRecordingService.voiceRecordingService;
  const denied = t.mock.method(recorder, 'startRecording', async () => false);
  press();
  await until(() => !!store.getState().voiceError);
  assert.match(store.getState().voiceError, /microphone/i);
  assert.equal(store.getState().isVoiceLoopActive, false);
  denied.mock.restore();
  store.getState().setVoiceLoopActive(true);
  if (spoken.length) spoken.at(-1).onDone();
  await until(() => store.getState().microphoneReady);
  const pending = autoResult(audio);
  background();
  transcription.resolve('Turn on torch');
  await pending;
  assert.equal(store.getState().voiceTranscript, '');
  assert.equal(store.getState().isVoiceLoopActive, false);
  assert.equal(store.getState().voiceState, 'idle');
  store.setState({ isSosModalOpen: true });
  press();
  assert.equal(store.getState().isVoiceLoopActive, false);
});

test('a native audio interruption releases the recorder and discards partial commands', async t => {
  const { VoiceRecordingService } = require('../voiceRecordingService.ts');
  const service = new VoiceRecordingService();
  const prior = mocks['expo-audio'];
  const done = Promise.withResolvers();
  let released = false;
  mocks['expo-audio/build/AudioModule'] = {};
  mocks['expo-audio'] = {
    getRecordingPermissionsAsync: async () => ({ granted: true }),
    AudioRecorder: class {
      uri = 'partial-command.m4a';
      async prepareToRecordAsync() {}
      record() {}
      getStatus() { return { mediaServicesDidReset: true }; }
      async stop() {}
      release() { released = true; }
    },
  };
  t.after(() => {
    mocks['expo-audio'] = prior;
    delete mocks['expo-audio/build/AudioModule'];
  });
  assert.equal(await service.startRecording('en', done.resolve, true), true);
  const result = await done.promise;
  assert.equal(result.uri, null);
  assert.equal(result.speechDetected, false);
  assert.equal(released, true);
  assert.equal(service.getRecordingStatus(), false);
});
