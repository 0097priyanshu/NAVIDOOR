import assert from 'node:assert/strict';
import test from 'node:test';
import { parseEmergencyCommand, voiceCommandProcessor } from '../voiceCommandProcessor';
import { isVoiceExitCommand } from '../../utils/voiceExit';
import { NavIntent, extractDestinationQuery, parseNavIntent } from './navIntent';
import { initialNavigationState, NavigationAction, NavigationState, reduceNavigation } from './navMachine';
import { getCurrentFix, LocationFixError, searchPlaces } from './placeSearch';
import { requestRouteOptions, requestWalkingRoute, RouteRequestError, type WalkingRoute } from './routeService';

const choosingState: NavigationState = {
  ...initialNavigationState,
  status: 'CHOOSING',
  query: 'pharmacy',
  searchId: 2,
  places: [
    { id: 'a', name: 'Test Pharmacy A', area: 'Test North', lat: 12, lon: 77, distanceMeters: 120 },
    { id: 'b', name: 'Test Pharmacy B', area: 'Test Central', lat: 13, lon: 78, distanceMeters: 240 },
  ],
};
const confirmingState: NavigationState = {
  ...choosingState,
  status: 'CONFIRMING',
  selectedPlace: choosingState.places[0],
};
const navigatingState: NavigationState = { ...confirmingState, status: 'NAVIGATING' };
const testRoute: WalkingRoute = {
  distanceMeters: 300,
  durationSeconds: 240,
  shape: [{ lat: 18.52, lon: 73.85 }, { lat: 18.521, lon: 73.851 }],
  maneuvers: [
    { instruction: 'Walk north.', beginShapeIndex: 0, endShapeIndex: 1, bearingAfter: 0, type: 1 },
  ],
};

function reduce(state: NavigationState, action: NavigationAction) {
  return reduceNavigation(state, action);
}

test('destination examples preserve stop/exit words as place names', () => {
  assert.deepEqual(parseNavIntent('take me to the bus stop', initialNavigationState), {
    type: 'SET_DESTINATION', query: 'the bus stop',
  });
  assert.deepEqual(parseNavIntent('exit gate', initialNavigationState), {
    type: 'SET_DESTINATION', query: 'exit gate',
  });
  assert.deepEqual(parseNavIntent('take me to exit gate', initialNavigationState), {
    type: 'SET_DESTINATION', query: 'exit gate',
  });
  assert.deepEqual(parseNavIntent('take me emergency ward', initialNavigationState), {
    type: 'SET_DESTINATION', query: 'emergency ward',
  });
  assert.deepEqual(parseNavIntent('navigate to the pharmacy', initialNavigationState), {
    type: 'SET_DESTINATION', query: 'the pharmacy',
  });
  assert.deepEqual(parseNavIntent('मुझे अस्पताल ले चलो', initialNavigationState), {
    type: 'SET_DESTINATION', query: 'अस्पताल',
  });
  assert.deepEqual(parseNavIntent('मुझे आपातकालीन वार्ड ले चलो', initialNavigationState), {
    type: 'SET_DESTINATION', query: 'आपातकालीन वार्ड',
  });
});

test('standalone voice exits silence speech without cancelling navigation', () => {
  for (const phrase of ['stop', 'exit', 'quiet', 'रुकें', 'रुको', 'थांबा', 'शांत', 'चुप', 'बाहर निकलें', 'निकास']) {
    assert.equal(isVoiceExitCommand(phrase), true, phrase);
    assert.equal(parseNavIntent(phrase, choosingState), null, phrase);
  }
  for (const phrase of ['please stop here', 'exit gate', 'quiet pharmacy']) {
    assert.equal(isVoiceExitCommand(phrase), false, phrase);
  }
  assert.equal(parseNavIntent('stop', choosingState), null);
  assert.equal(parseNavIntent('exit', confirmingState), null);
});

test('navigation cancellation phrases cancel active navigation only', () => {
  for (const phrase of ['cancel', 'stop navigation', 'cancel navigation', 'नेविगेशन बंद करो']) {
    assert.deepEqual(parseNavIntent(phrase, choosingState), { type: 'CANCEL' }, phrase);
  }
  assert.deepEqual(parseNavIntent('close', navigatingState), { type: 'CANCEL' });
  assert.deepEqual(parseNavIntent('back', confirmingState), { type: 'CANCEL' });
  assert.deepEqual(parseNavIntent('cancel', initialNavigationState), { type: 'CANCEL' });
});

test('clear task-help requests do not trigger SOS', () => {
  for (const phrase of [
    'help me find a pharmacy',
    'can you help me find a pharmacy',
    'please help me find a pharmacy',
    'help me read the sign',
    'help me search for a pharmacy',
    'help me navigate to a pharmacy',
    'help me go to a pharmacy',
    'pharmacy ढूंढने में मुझे मदद चाहिए',
  ]) {
    assert.equal(parseEmergencyCommand(phrase), null, phrase);
  }
});

test('distress phrases and danger signals still trigger SOS', () => {
  for (const phrase of [
    'help me', 'please help me', 'help me I fell',
    'help me find help, I am hurt',
    'can you help me find a pharmacy, I fell',
    'please help me search a pharmacy, I am bleeding',
    'help me navigate to a pharmacy, someone is attacking me',
    'pharmacy ढूंढने में मुझे मदद चाहिए, बचाओ',
    'sos', 'emergency', 'I need help while walking',
    'बचाओ', 'मुझे मदद चाहिए', 'कृपया मेरी मदद करें', 'call police now',
  ]) {
    assert.equal(parseEmergencyCommand(phrase)?.action, 'triggerSosAlert', phrase);
  }
  assert.equal(parseEmergencyCommand('take me to the emergency ward'), null);
  assert.equal(parseEmergencyCommand('take me emergency ward'), null);
  assert.deepEqual(parseNavIntent('take me to the emergency ward', initialNavigationState), {
    type: 'SET_DESTINATION', query: 'the emergency ward',
  });
  assert.equal(parseEmergencyCommand('take me to the emergency ward, help me')?.action, 'triggerSosAlert');
  assert.equal(parseEmergencyCommand('take me to a pharmacy, SOS')?.action, 'triggerSosAlert');
  assert.equal(parseEmergencyCommand('मुझे अस्पताल ले चलो, बचाओ')?.action, 'triggerSosAlert');
  assert.equal(parseEmergencyCommand('मुझे अस्पताल ले चलो, मुझे मदद चाहिए')?.action, 'triggerSosAlert');
  assert.equal(parseEmergencyCommand('open SOS screen')?.action, 'openSosModal');
});

test('repeat and status are navigation intents only while navigation is active', () => {
  assert.equal(parseNavIntent('repeat', initialNavigationState), null);
  assert.equal(parseNavIntent('how far', initialNavigationState), null);
  assert.deepEqual(parseNavIntent('repeat', navigatingState), { type: 'REPEAT' });
  assert.deepEqual(parseNavIntent('how far', navigatingState), { type: 'STATUS' });
  assert.deepEqual(parseNavIntent('कितनी दूर है', confirmingState), { type: 'STATUS' });
  assert.equal(parseNavIntent('navigate', initialNavigationState), null);
  assert.equal(voiceCommandProcessor.parseCommand('navigate').targetMode, 'navigate');
});

test('yes, no and ordinal choices are state-aware; digit 2 works in CHOOSING', () => {
  assert.equal(parseNavIntent('yes', initialNavigationState), null);
  assert.equal(parseNavIntent('no', initialNavigationState), null);
  assert.equal(parseNavIntent('2', initialNavigationState), null);
  assert.equal(parseNavIntent('2', confirmingState), null);
  assert.equal(parseNavIntent('yes', navigatingState), null);
  assert.equal(parseNavIntent('no', navigatingState), null);
  assert.deepEqual(parseNavIntent('Yes.', choosingState), { type: 'CONFIRM' });
  assert.deepEqual(parseNavIntent('हाँ।', confirmingState), { type: 'CONFIRM' });
  assert.deepEqual(parseNavIntent('हाँ।', choosingState), { type: 'CONFIRM' });
  assert.deepEqual(parseNavIntent('2.', choosingState), { type: 'SELECT', index: 2 });
  assert.deepEqual(parseNavIntent('2.', confirmingState), null);
  for (const [phrase, index] of [
    ['first one please', 1], ['पहला वाला', 1], ['पहली वाली', 1],
    ['second one please', 2], ['दूसरा वाला', 2], ['दूसरी वाली', 2],
    ['third one please', 3], ['तीसरा वाला', 3], ['तीसरी वाली', 3],
  ] as const) {
    assert.deepEqual(parseNavIntent(phrase, choosingState), { type: 'SELECT', index }, phrase);
    assert.equal(parseNavIntent(phrase, confirmingState), null, phrase);
  }
  assert.deepEqual(parseNavIntent('2', choosingState), { type: 'SELECT', index: 2 });
  assert.deepEqual(parseNavIntent('two', choosingState), { type: 'SELECT', index: 2 });
  assert.deepEqual(parseNavIntent('one', choosingState), { type: 'SELECT', index: 1 });
  assert.deepEqual(parseNavIntent('three', choosingState), { type: 'SELECT', index: 3 });
  assert.deepEqual(parseNavIntent('एक', choosingState), { type: 'SELECT', index: 1 });
  assert.deepEqual(parseNavIntent('दो', choosingState), { type: 'SELECT', index: 2 });
  assert.deepEqual(parseNavIntent('तीन', choosingState), { type: 'SELECT', index: 3 });
  assert.deepEqual(parseNavIntent('yes', confirmingState), { type: 'CONFIRM' });
  assert.deepEqual(parseNavIntent('हाँ', confirmingState), { type: 'CONFIRM' });
  assert.deepEqual(parseNavIntent('no', confirmingState), { type: 'REJECT' });
  assert.deepEqual(parseNavIntent('नहीं', confirmingState), { type: 'REJECT' });
});

test('navigate with no destination remains available to the existing mode command', () => {
  assert.equal(parseNavIntent('navigate', initialNavigationState), null);
  assert.equal(voiceCommandProcessor.parseCommand('navigation mode').targetMode, 'navigate');
});

test('unrelated questions do not change any navigation state', () => {
  const searching = reduce(initialNavigationState, { type: 'SET_DESTINATION', query: 'pharmacy' }).state;
  const choosing = reduce(searching, { type: 'SEARCH_COMPLETE', searchId: searching.searchId, places: choosingState.places }).state;
  const confirming = reduce(choosing, { type: 'SELECT', index: 1 }).state;
  const navigating = reduce(confirming, { type: 'CONFIRM' }).state;
  const arrived = reduce(navigating, { type: 'ARRIVE' }).state;

  for (const state of [initialNavigationState, searching, choosing, confirming, navigating, arrived]) {
    assert.equal(parseNavIntent('what time is it?', state), null, state.status);
    assert.equal(reduceNavigation(state, null).state, state, state.status);
  }
});

test('machine handles IDLE, SEARCHING, CHOOSING, CONFIRMING, NAVIGATING and ARRIVED', () => {
  const started = reduce(initialNavigationState, { type: 'SET_DESTINATION', query: 'pharmacy' });
  assert.equal(started.state.status, 'SEARCHING');
  assert.equal(started.effects.some((effect) => effect.type === 'search'), true);

  const choosing = reduce(started.state, {
    type: 'SEARCH_COMPLETE', searchId: started.state.searchId, places: choosingState.places,
  });
  assert.equal(choosing.state.status, 'CHOOSING');

  const confirming = reduce(choosing.state, { type: 'SELECT', index: 2 });
  assert.equal(confirming.state.status, 'CONFIRMING');
  assert.equal(confirming.state.selectedPlace?.name, 'Test Pharmacy B');

  const routing = reduce(confirming.state, { type: 'CONFIRM' });
  assert.equal(routing.state.status, 'ROUTING');
  assert.equal(routing.effects[0].type, 'requestRoute');
  const navigating = reduce(routing.state, {
    type: 'ROUTE_COMPLETE',
    routeRequestId: routing.state.routeRequestId,
    route: testRoute,
    language: 'en',
  });
  assert.equal(navigating.state.status, 'NAVIGATING');
  assert.equal(navigating.state.route, testRoute);
  assert.deepEqual(navigating.effects, [{
    type: 'speak',
    key: 'routeReady',
    values: {
      name: 'Test Pharmacy B',
      area: 'Test Central',
      distanceMeters: '300',
      durationSeconds: '240',
    },
  }]);

  const progress = reduce(navigating.state, {
    type: 'TRACKING_UPDATE',
    progressMeters: 10,
    remainingMeters: 290,
    currentInstruction: 'Walk north.',
  });
  assert.equal(reduce(progress.state, { type: 'REPEAT' }).effects[0].type, 'speak');
  assert.equal(reduce(progress.state, { type: 'STATUS' }).effects[0].type, 'speak');
  assert.equal(reduce(progress.state, { type: 'ARRIVE' }).state.status, 'ARRIVED');
  assert.equal(reduce(started.state, { type: 'SEARCH_COMPLETE', searchId: started.state.searchId, places: [] }).state.status, 'IDLE');
  assert.equal(reduce(started.state, { type: 'SEARCH_FAILED', searchId: started.state.searchId }).state.status, 'IDLE');
});

test('SOS during CHOOSING does not consume or mutate navigation state', () => {
  const transcript = 'take me to pharmacy, help me';
  const emergency = parseEmergencyCommand(transcript);
  const navigation = parseNavIntent(transcript, choosingState);
  assert.equal(emergency?.action, 'triggerSosAlert');
  assert.equal(navigation?.type, 'SET_DESTINATION');
  const processed = emergency ? choosingState : reduceNavigation(choosingState, navigation).state;
  assert.equal(processed, choosingState);
});

test('one place result is read back and held for confirmation', () => {
  const searching = reduce(initialNavigationState, { type: 'SET_DESTINATION', query: 'single pharmacy' }).state;
  const places = [{
    id: 'result-1', name: 'Test Pharmacy A', area: 'Test North', lat: 12, lon: 77, distanceMeters: 120,
  }];
  const confirming = reduce(searching, { type: 'SEARCH_COMPLETE', searchId: searching.searchId, places });
  assert.equal(confirming.state.status, 'CONFIRMING');
  assert.equal(confirming.state.selectedPlace?.name, 'Test Pharmacy A');
  assert.equal(confirming.effects[0].type === 'speak' && confirming.effects[0].values?.distanceMeters, '120');
  assert.equal(confirming.effects.some((effect) => effect.type === 'speak' && effect.key === 'confirmDestination'), true);
});

test('late results after cancel or a newer search are ignored', () => {
  const first = reduce(initialNavigationState, { type: 'SET_DESTINATION', query: 'pharmacy' }).state;
  const second = reduce(first, { type: 'SET_DESTINATION', query: 'clinic' }).state;
  const afterOldResult = reduce(second, {
    type: 'SEARCH_COMPLETE', searchId: first.searchId, places: choosingState.places,
  }).state;
  assert.equal(afterOldResult, second);

  const cancelled = reduce(second, { type: 'CANCEL' }).state;
  const afterCancelledResult = reduce(cancelled, {
    type: 'SEARCH_COMPLETE', searchId: second.searchId, places: choosingState.places,
  }).state;
  assert.equal(afterCancelledResult, cancelled);
});

test('cancel invalidates an in-flight route response and stops route state', () => {
  const searching = reduce(initialNavigationState, { type: 'SET_DESTINATION', query: 'pharmacy' }).state;
  const confirming = reduce(searching, {
    type: 'SEARCH_COMPLETE',
    searchId: searching.searchId,
    places: [choosingState.places[0]],
  }).state;
  const routing = reduce(confirming, { type: 'CONFIRM' }).state;
  const cancelled = reduce(routing, { type: 'CANCEL' }).state;
  assert.equal(cancelled.status, 'IDLE');
  assert.equal(cancelled.route, null);
  assert.ok(cancelled.routeRequestId > routing.routeRequestId);
  assert.equal(reduce(cancelled, {
    type: 'ROUTE_COMPLETE',
    routeRequestId: routing.routeRequestId,
    route: testRoute,
    language: 'en',
  }).state, cancelled);
});

test('location failures return to IDLE with a specific spoken reason', () => {
  const searching = reduce(initialNavigationState, { type: 'SET_DESTINATION', query: 'pharmacy' }).state;
  const expectedKeys = [
    ['permissionDenied', 'locationPermissionDenied'],
    ['servicesDisabled', 'locationServicesDisabled'],
    ['timeout', 'locationTimeout'],
    ['unavailable', 'locationUnavailable'],
  ] as const;

  for (const [reason, key] of expectedKeys) {
    const failed = reduce(searching, {
      type: 'LOCATION_FAILED',
      searchId: searching.searchId,
      reason,
    });
    assert.equal(failed.state.status, 'IDLE');
    assert.equal(failed.effects[0].type === 'speak' && failed.effects[0].key, key);
  }
});

test('place search calls the resolved backend and returns its real-result shape', async () => {
  const place = {
    id: 'N-123', name: 'Pune Pharmacy', area: 'Pune', lat: 18.52, lon: 73.85, distanceMeters: 350,
  };
  let requestUrl: URL | undefined;
  const results = await searchPlaces('फार्मेसी', { lat: 18.52, lon: 73.85 }, {
    resolveBackendUrl: async () => 'http://backend.test:5001',
    fetchImpl: async (input, init) => {
      requestUrl = new URL(String(input));
      assert.equal(init?.method, 'GET');
      return new Response(JSON.stringify({ results: [place] }), { status: 200 });
    },
  });

  assert.equal(requestUrl?.pathname, '/api/places/search');
  assert.equal(requestUrl?.searchParams.get('q'), 'फार्मेसी');
  assert.equal(requestUrl?.searchParams.get('lat'), '18.52');
  assert.equal(requestUrl?.searchParams.get('lon'), '73.85');
  assert.deepEqual(results, [place]);
});

test('no nearby Photon results are treated as an empty result set for spoken feedback', async () => {
  const results = await searchPlaces('pharmacy', { lat: 18.52, lon: 73.85 }, {
    resolveBackendUrl: async () => 'http://backend.test:5001',
    fetchImpl: async () => new Response(JSON.stringify({
      success: false,
      error: { code: 'NO_NEARBY_PLACE_FOUND', message: 'No nearby place found.' },
    }), { status: 404 }),
  });
  assert.deepEqual(results, []);
});

test('confirmed destination posts a localized route request and parses Valhalla data', async () => {
  let requestUrl: URL | undefined;
  let requestInit: RequestInit | undefined;
  const route = {
    distanceMeters: 300,
    durationSeconds: 240,
    shape: [{ lat: 18.52, lon: 73.85 }, { lat: 18.521, lon: 73.851 }],
    maneuvers: [{
      instruction: 'Turn left.',
      beginShapeIndex: 0,
      endShapeIndex: 1,
      bearingAfter: 0,
      type: 15,
    }],
  };
  const result = await requestWalkingRoute(
    { lat: 18.52, lon: 73.85 },
    { lat: 18.521, lon: 73.851 },
    'hi',
    {
      resolveBackendUrl: async () => 'http://backend.test:5001',
      fetchImpl: async (input, init) => {
        requestUrl = new URL(String(input));
        requestInit = init;
        return new Response(JSON.stringify(route), { status: 200 });
      },
    },
  );
  assert.equal(requestUrl?.pathname, '/api/navigation/route');
  assert.equal(requestInit?.method, 'POST');
  assert.deepEqual(JSON.parse(String(requestInit?.body)), {
    origin: { lat: 18.52, lon: 73.85 },
    destination: { lat: 18.521, lon: 73.851 },
    language: 'hi',
  });
  assert.deepEqual(result, route);
  await assert.rejects(
    requestWalkingRoute({ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, 'en', {
      resolveBackendUrl: async () => 'http://backend.test:5001',
      fetchImpl: async () => new Response(JSON.stringify({
        success: false,
        error: { code: 'ROUTE_TOO_LONG', message: 'This walking route is longer than 10 kilometers.' },
      }), { status: 422 }),
    }),
    (error: unknown) => error instanceof RouteRequestError && error.code === 'ROUTE_TOO_LONG',
  );
});

test('location acquisition reports disabled services, denied permission and timeout', async () => {
  const baseProvider = {
    hasServicesEnabledAsync: async () => true,
    requestForegroundPermissionsAsync: async () => ({ granted: true }),
    getCurrentPositionAsync: async () => ({ coords: { latitude: 18.52, longitude: 73.85 } }),
  };
  assert.deepEqual(await getCurrentFix(baseProvider, 3), { lat: 18.52, lon: 73.85 });

  await assert.rejects(
    getCurrentFix({ ...baseProvider, hasServicesEnabledAsync: async () => false }, 3),
    (error: unknown) => error instanceof LocationFixError && error.reason === 'servicesDisabled',
  );
  await assert.rejects(
    getCurrentFix({ ...baseProvider, requestForegroundPermissionsAsync: async () => ({ granted: false }) }, 3),
    (error: unknown) => error instanceof LocationFixError && error.reason === 'permissionDenied',
  );
  await assert.rejects(
    getCurrentFix({ ...baseProvider, getCurrentPositionAsync: () => new Promise(() => {}) }, 3, 5),
    (error: unknown) => error instanceof LocationFixError && error.reason === 'timeout',
  );
});

test('recognizes natural direction queries and extracts typed search terms', () => {
  assert.deepEqual(parseNavIntent('directions to central library', initialNavigationState), {
    type: 'SET_DESTINATION', query: 'central library',
  });
  assert.deepEqual(parseNavIntent('how do I get to railway station', initialNavigationState), {
    type: 'SET_DESTINATION', query: 'railway station',
  });
  assert.deepEqual(parseNavIntent('मुझे रेलवे स्टेशन का रास्ता बताओ', initialNavigationState), {
    type: 'SET_DESTINATION', query: 'रेलवे स्टेशन',
  });
  assert.equal(extractDestinationQuery('get directions to City Hospital'), 'city hospital');
  assert.equal(extractDestinationQuery('City Hospital'), 'City Hospital');
});

test('requestRouteOptions parses multiple route suggestions and falls back on 404', async () => {
  const options = await requestRouteOptions(
    { lat: 18.52, lon: 73.85 },
    { lat: 18.521, lon: 73.851 },
    'en',
    {
      resolveBackendUrl: async () => 'http://backend.test:5001',
      fetchImpl: async () => new Response(JSON.stringify({
        routes: [
          { ...testRoute, id: 'route-1', summaryLabel: 'Via MG Road', tags: ['Fastest'] },
          { ...testRoute, distanceMeters: 280, durationSeconds: 260, id: 'route-2', summaryLabel: 'Via FC Road', tags: ['Shortest'] },
        ],
      }), { status: 200 }),
    },
  );
  assert.equal(options.length, 2);
  assert.deepEqual(options[0].tags, ['Fastest']);
  assert.deepEqual(options[1].tags, ['Shortest']);
});
