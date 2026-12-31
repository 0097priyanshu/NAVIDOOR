import { localPlan, nearbyQuery, remainingStops, walkVia } from './walkingPlan';
import { nearbyChoice } from './navIntent';
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseEmergencyCommand, voiceCommandProcessor } from '../voiceCommandProcessor';
import { getTranslation } from '../../utils/translations';
import { isVoiceExitCommand } from '../../utils/voiceExit';
import { NavIntent, extractDestinationQuery, parseNavIntent } from './navIntent';
import { initialNavigationState, NavigationAction, NavigationState, reduceNavigation, scheduleConfirmationRepeat } from './navMachine';
import { findNearestPuneFacilities } from './puneFacilitiesCatalog';
import { fetchNearbyFacilities } from './nearbyFacilities';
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

test('confirmation stays pending until yes and voice and button actions match', () => {
  const searching = reduce(initialNavigationState, { type: 'SET_DESTINATION', query: 'facility' }).state;
  const pending = reduce(searching, { type: 'SEARCH_COMPLETE', searchId: searching.searchId, places: [choosingState.places[0]] });
  assert.equal(pending.state.status, 'CONFIRMING');
  assert.equal(pending.effects.some((effect) => effect.type === 'requestRoute'), false);
  assert.deepEqual(reduceNavigation(pending.state, parseNavIntent('yes', pending.state)), reduce(pending.state, { type: 'CONFIRM' }));
  assert.deepEqual(reduceNavigation(pending.state, parseNavIntent('no', pending.state)), reduce(pending.state, { type: 'REJECT' }));
  assert.notEqual(reduce(pending.state, { type: 'REJECT' }).state.status, 'ROUTING');
});

test('unanswered confirmation repeats once and never requests a route', async () => {
  const searching = reduce(initialNavigationState, { type: 'SET_DESTINATION', query: 'facility' }).state;
  const pending = reduce(searching, { type: 'SEARCH_COMPLETE', searchId: searching.searchId, places: [choosingState.places[0]] });
  const repeats: ReturnType<typeof reduce>[] = [];
  scheduleConfirmationRepeat(() => repeats.push(reduce(pending.state, { type: 'REPEAT' })), 5);
  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(repeats.length, 1);
  assert.equal(repeats[0].state.status, 'CONFIRMING');
  assert.equal(repeats[0].effects[0].type, 'speak');
});

test('direct nearby fallback filters and orders Overpass and Photon results', async () => {
  const origin = { lat: 18.819, lon: 73.85 };
  const gateway = async () => { throw new Error('gateway down'); };
  const overpass = await fetchNearbyFacilities(origin, 'hospital', 5000, {
    resolveBackendUrl: async () => 'http://backend.test', fetchImpl: gateway, includeLocal: false,
    directFetchImpl: async () => new Response(JSON.stringify({ elements: [
      { type: 'node', id: 1, lat: 18.821, lon: 73.85, tags: { name: 'Outside', amenity: 'hospital' } },
      { type: 'node', id: 2, lat: 18.818, lon: 73.85, tags: { name: 'Inside', amenity: 'hospital' } },
    ] })),
  });
  assert.equal(overpass.source, 'overpass');
  assert.deepEqual(overpass.places.map((place) => place.name), ['Inside']);
  const photon = await fetchNearbyFacilities(origin, 'hospital', 5000, {
    resolveBackendUrl: async () => 'http://backend.test', fetchImpl: gateway, includeLocal: false,
    directFetchImpl: async (url) => String(url).includes('overpass')
      ? new Response('', { status: 503 })
      : new Response(JSON.stringify({ features: [
        { geometry: { coordinates: [73.85, 18.821] }, properties: { name: 'Outside' } },
        { geometry: { coordinates: [73.85, 18.818] }, properties: { name: 'Inside' } },
      ] })),
  });
  assert.equal(photon.source, 'photon');
  assert.deepEqual(photon.places.map((place) => place.name), ['Inside']);
});

test('nearby search exposes empty, unavailable, outside and local fallback results', async () => {
  const origin = { lat: 18.52, lon: 73.85 };
  const empty = await fetchNearbyFacilities(origin, 'all', 1500, {
    resolveBackendUrl: async () => 'http://backend.test',
    fetchImpl: async () => new Response(JSON.stringify({ status: 'empty', places: [], source: 'overpass' })),
  });
  assert.equal(empty.status, 'empty');
  const unavailable = await fetchNearbyFacilities(origin, 'all', 1500, {
    resolveBackendUrl: async () => 'http://backend.test',
    fetchImpl: async () => new Response('{}'),
  });
  assert.equal(unavailable.status, 'unavailable');
  const outside = await fetchNearbyFacilities({ lat: 43.65, lon: -79.38 }, 'all', 1500, {
    resolveBackendUrl: async () => { throw new Error('must not resolve'); },
  });
  assert.equal(outside.status, 'outside_service_area');
  const local = await fetchNearbyFacilities(origin, 'hospital', 1500, {
    resolveBackendUrl: async () => { throw new Error('gateway offline'); },
    directFetchImpl: async () => { throw new Error('must use local'); },
  });
  assert.equal(local.status, 'ok');
  assert.equal(local.source, 'local');
  assert.ok(local.places.length > 0);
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
    id: 'N-123', name: 'Pune Pharmacy', area: 'Pune', lat: 18.52, lon: 73.85, distanceMeters: 0,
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
  assert.deepEqual(results, { status: 'ok', places: [place] });
});

test('no nearby Photon results are treated as an empty result set for spoken feedback', async () => {
  const results = await searchPlaces('pharmacy', { lat: 18.52, lon: 73.85 }, {
    resolveBackendUrl: async () => 'http://backend.test:5001',
    fetchImpl: async () => new Response(JSON.stringify({
      success: false,
      error: { code: 'NO_NEARBY_PLACE_FOUND', message: 'No nearby place found.' },
    }), { status: 404 }),
  });
  assert.deepEqual(results, { status: 'empty', places: [] });
});

test('gateway and direct Photon fallback filter and order the same candidates', async () => {
  const origin = { lat: 18.52, lon: 73.85 };
  const features = [
    { geometry: { coordinates: [-79.38, 43.65] }, properties: { osm_id: 1, name: 'Toronto' } },
    { geometry: { coordinates: [73.86, 18.53] }, properties: { osm_id: 2, name: 'Far' } },
    { geometry: { coordinates: [73.851, 18.521] }, properties: { osm_id: 3, name: 'Near' } },
  ];
  const gatewayPlaces = features.map((feature) => ({
    id: `place-${feature.properties.osm_id}`, name: feature.properties.name, area: '',
    lat: feature.geometry.coordinates[1], lon: feature.geometry.coordinates[0], distanceMeters: 1,
  }));
  const gateway = await searchPlaces('station', origin, {
    resolveBackendUrl: async () => 'http://backend.test',
    fetchImpl: async () => new Response(JSON.stringify({ results: gatewayPlaces })),
  });
  let photonUrl = '';
  const direct = await searchPlaces('station', origin, {
    resolveBackendUrl: async () => 'http://backend.test',
    fetchImpl: async () => { throw new Error('gateway offline'); },
    directFetchImpl: async (url) => { photonUrl = String(url); return new Response(JSON.stringify({ features })); },
  });
  assert.deepEqual(direct, gateway);
  assert.deepEqual(direct.places.map((place) => place.name), ['Near', 'Far']);
  assert.ok(new URL(photonUrl).searchParams.has('bbox'));
});

test('place search returns explicit location and provider statuses', async () => {
  let calls = 0;
  const dependencies = {
    resolveBackendUrl: async () => { calls++; return 'http://backend.test'; },
    fetchImpl: async () => new Response('{}', { status: 503 }),
  };
  assert.equal((await searchPlaces('x', null, dependencies)).status, 'location_unavailable');
  assert.equal((await searchPlaces('x', { lat: 0, lon: 0 }, dependencies)).status, 'location_unavailable');
  assert.equal((await searchPlaces('x', { lat: 18.52, lon: 73.85, timestamp: Date.now() - 60000 }, dependencies)).status, 'location_unavailable');
  assert.equal((await searchPlaces('x', { lat: 19.076, lon: 72.8777 }, dependencies)).status, 'outside_service_area');
  assert.equal(calls, 0);
  assert.equal((await searchPlaces('x', { lat: 18.52, lon: 73.85 }, dependencies)).status, 'provider_error');
});

test('fixed development origin is ignored in production', async () => {
  let calls = 0;
  const previousNodeEnv = process.env.NODE_ENV;
  const previousFlag = process.env.EXPO_PUBLIC_PUNE_DEV_ORIGIN;
  try {
    process.env.NODE_ENV = 'production';
    process.env.EXPO_PUBLIC_PUNE_DEV_ORIGIN = 'true';
    const result = await searchPlaces('x', { lat: 43.65, lon: -79.38 }, {
      resolveBackendUrl: async () => { calls++; return 'http://backend.test'; },
    });
    assert.equal(result.status, 'outside_service_area');
    assert.equal(calls, 0);
  } finally {
    if (previousNodeEnv === undefined) Reflect.deleteProperty(process.env, 'NODE_ENV');
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousFlag === undefined) delete process.env.EXPO_PUBLIC_PUNE_DEV_ORIGIN;
    else process.env.EXPO_PUBLIC_PUNE_DEV_ORIGIN = previousFlag;
  }
});

test('fixed development origin supplies configured coordinates when enabled', async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousFlag = process.env.EXPO_PUBLIC_PUNE_DEV_ORIGIN;
  try {
    process.env.NODE_ENV = 'development';
    process.env.EXPO_PUBLIC_PUNE_DEV_ORIGIN = 'true';
    let url: URL | undefined;
    const result = await searchPlaces('x', null, {
      resolveBackendUrl: async () => 'http://backend.test',
      fetchImpl: async (input) => { url = new URL(String(input)); return new Response(JSON.stringify({ results: [] })); },
    });
    assert.equal(result.status, 'empty');
    assert.equal(url?.searchParams.get('lat'), '18.5204');
    assert.equal(url?.searchParams.get('lon'), '73.8567');
  } finally {
    if (previousNodeEnv === undefined) Reflect.deleteProperty(process.env, 'NODE_ENV');
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousFlag === undefined) delete process.env.EXPO_PUBLIC_PUNE_DEV_ORIGIN;
    else process.env.EXPO_PUBLIC_PUNE_DEV_ORIGIN = previousFlag;
  }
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
    requestWalkingRoute({ lat: 18.52, lon: 73.85 }, { lat: 18.53, lon: 73.86 }, 'en', {
      resolveBackendUrl: async () => 'http://backend.test:5001',
      fetchImpl: async () => new Response(JSON.stringify({
        success: false,
        error: { code: 'ROUTE_TOO_LONG', message: 'This walking route is longer than 10 kilometers.' },
      }), { status: 422 }),
    }),
    (error: unknown) => error instanceof RouteRequestError && error.code === 'ROUTE_TOO_LONG',
  );
});

test('route entry points reject locations outside Pune before network access', async () => {
  let calls = 0;
  const dependencies = {
    resolveBackendUrl: async () => { calls++; return 'http://backend.test'; },
    fetchImpl: async () => { calls++; return new Response('{}'); },
  };
  const pune = { lat: 18.52, lon: 73.85 };
  for (const outside of [{ lat: 43.65, lon: -79.38 }, { lat: 19.076, lon: 72.8777 }]) {
    for (const route of [requestWalkingRoute, requestRouteOptions]) {
      await assert.rejects(route(pune, outside, 'en', dependencies), { code: 'OUTSIDE_SERVICE_AREA', status: 422 });
      await assert.rejects(route(outside, pune, 'en', dependencies), { code: 'OUTSIDE_SERVICE_AREA', status: 422 });
    }
  }
  assert.equal(calls, 0);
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

test('English and Hindi navigation modes are local commands, unrelated substrings are not', () => {
  for (const command of ['navigate mode', 'open navigation mode', 'दिशा मोड', 'नेविगेशन मोड']) {
    assert.equal(voiceCommandProcessor.parseCommand(command).targetMode, 'navigate', command);
  }
  for (const command of ['sidewalk', 'is the path clear?', 'क्या रास्ता साफ है?', 'रस्ता मोकळा आहे का?']) {
    assert.notEqual(voiceCommandProcessor.parseCommand(command).targetMode, 'navigate', command);
  }
  assert.equal(parseEmergencyCommand('directions to emergency ward'), null);
});

test('outside Pune search speaks the specific error once', () => {
  const searching = reduce(initialNavigationState, { type: 'SET_DESTINATION', query: 'station' }).state;
  const result = reduce(searching, { type: 'SEARCH_FAILED', searchId: searching.searchId, outsideServiceArea: true });
  assert.equal(result.state.lastSpeech?.key, 'outsideServiceArea');
  assert.equal(result.effects.length, 1);
});

test('direct nearby retries Photon when Overpass is empty or all results are filtered', async () => {
  for (const category of ['hospital', 'all'] as const) {
    const calls: string[] = [];
    const result = await fetchNearbyFacilities(testRoute.shape[0], category, 500, {
      resolveBackendUrl: async () => { throw new Error('offline'); },
      includeLocal: false,
      directFetchImpl: async (url) => {
        calls.push(new URL(String(url)).hostname);
        if (String(url).includes('overpass')) {
          return Response.json({ elements: category === 'all' ? [] : [{ lat: 18.53, lon: 73.85 }] });
        }
        return Response.json({ features: [
          { geometry: { coordinates: [73.85, 18.521] }, properties: { name: 'Near' } },
          { geometry: { coordinates: [73.85, 18.53] }, properties: { name: 'Far' } },
        ] });
      },
    });
    assert.deepEqual(calls, ['overpass-api.de', 'photon.komoot.io']);
    assert.equal(result.source, 'photon');
    assert.deepEqual(result.places.map((place) => place.name), ['Near']);
  }
});

test('local and gateway facilities respect the actual requested radius', async () => {
  const origin = testRoute.shape[0];
  for (const category of ['all', 'hospital'] as const) {
    const local = findNearestPuneFacilities(origin, category, 200);
    assert.ok(local.every((p) => p.distanceMeters <= 200));
    const result = await fetchNearbyFacilities(origin, category, 200, {
      resolveBackendUrl: async () => { throw new Error('offline'); },
      directFetchImpl: async () => Response.json({ elements: [], features: [] }),
    });
    assert.deepEqual(result.places, local);
  }
  const result = await fetchNearbyFacilities(origin, 'hospital', 200, {
    resolveBackendUrl: async () => 'https://gateway.test',
    fetchImpl: async () => Response.json({ status: 'ok', source: 'local', places: [
      { name: 'Far', lat: 18.54, lon: 73.85, distanceMeters: 2 },
    ] }),
  });
  assert.equal(result.status, 'empty');
  assert.deepEqual(result.places, []);
});

test('gateway route and alternate options reject out-of-area intermediate points', async () => {
  const [start, end] = testRoute.shape;
  const detour = { ...testRoute, shape: [start, { lat: 19.076, lon: 72.8777 }, end] };
  const dependencies = (data: unknown) => ({
    resolveBackendUrl: async () => 'https://gateway.test', fetchImpl: async () => Response.json(data),
  });
  const error = { status: 422, code: 'OUTSIDE_SERVICE_AREA' };
  await assert.rejects(requestWalkingRoute(start, end, 'en', dependencies(detour)), error);
  const routes = [testRoute, detour].map((r, i) => ({ ...r, id: String(i), summaryLabel: 'Route', tags: [] }));
  await assert.rejects(requestRouteOptions(start, end, 'hi', dependencies({ routes })), error);
});

test('direct Valhalla and OSRM reject encoded geometry leaving Pune', async () => {
  // Polyline6 from testRoute via Mumbai, with both endpoints in Pune.
  const geometry = '_{jib@_hmzkC_}|`@v_jz@n~z`@g~kz@';
  const originalFetch = globalThis.fetch;
  try {
    for (const provider of ['valhalla', 'osrm']) {
      let calls = 0;
      globalThis.fetch = async (url) => {
        calls++;
        if (String(url).includes('gateway')) throw new Error('offline');
        if (String(url).includes('valhalla')) {
          if (provider === 'osrm') return new Response('', { status: 503 });
          return Response.json({ trip: { status: 0, legs: [{ shape: geometry, maneuvers: [] }] } });
        }
        return Response.json({ code: 'Ok', routes: [{ geometry, distance: 250 }] });
      };
      await assert.rejects(requestWalkingRoute(testRoute.shape[0], testRoute.shape[1], 'en', {
        resolveBackendUrl: async () => 'https://gateway.test',
      }), { status: 422, code: 'OUTSIDE_SERVICE_AREA' });
      assert.equal(calls, provider === 'osrm' ? 3 : 2);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Marathi navigation shares the destination, choice and state-specific confirmation rules', () => {
  for (const input of ['मला स्वारगेटला घेऊन जा', 'मला स्वारगेट पर्यंत घेऊन जा', 'स्वारगेट पर्यंतचा मार्ग दाखवा', 'नेव्हिगेट करा स्वारगेट']) {
    assert.deepEqual(parseNavIntent(input, initialNavigationState), { type: 'SET_DESTINATION', query: 'स्वारगेट' });
  }
  assert.deepEqual(parseNavIntent('दुसरा', choosingState), { type: 'SELECT', index: 2 });
  assert.deepEqual(parseNavIntent('हो', confirmingState), { type: 'CONFIRM' });
  assert.equal(parseNavIntent('हो', initialNavigationState), null);
  assert.deepEqual(parseNavIntent('नको', confirmingState), { type: 'REJECT' });
  assert.deepEqual(parseNavIntent('किती अंतर बाकी आहे', navigatingState), { type: 'STATUS' });
  assert.deepEqual(parseNavIntent('मार्गदर्शन थांबवा', navigatingState), { type: 'CANCEL' });
  assert.equal(parseEmergencyCommand('मला स्वारगेटला घेऊन जा, वाचवा')?.action, 'triggerSosAlert');
  const spoken = getTranslation('mr').navigation!;
  assert.match(spoken.turnPrompt(30, 'Turn left onto MG Road.'), /MG Road वर डावीकडे वळा/);
  assert.match(spoken.repeatInstruction('Turn right.'), /उजवीकडे वळा/);
  assert.match(spoken.outsideServiceArea, /पुणे/);
});

test('spoken routes retain the source and ordered stops offline across scripts', () => {
  assert.deepEqual(localPlan('Take me from Pune Station via Mandai to Swargate'),
    { source: 'Pune Station', stops: ['Mandai'], destination: 'Swargate' });
  assert.equal(localPlan('Pune Station se Swargate tak le chalo')?.destination, 'Swargate');
  assert.equal(localPlan('पुणे स्टेशन से स्वारगेट तक ले चलो')?.source, 'पुणे स्टेशन');
  assert.equal(localPlan('पुणे स्टेशनपासून स्वारगेटपर्यंत')?.destination, 'स्वारगेट');
  assert.equal(nearbyQuery('closest metro station'), 'metro');
  assert.equal(nearbyQuery('nearest pharmacy'), 'medical');
  assert.equal(nearbyQuery('What’s nearby?'), 'all');
  assert.equal(nearbyChoice('walk to the second one'), 2);
});

test('itinerary choices are resolved in sequence before one explicit confirmation', () => {
  let state = reduceNavigation(initialNavigationState, { type: 'SET_DESTINATION', query: 'Station', remaining: ['Swargate'] }).state;
  state = reduceNavigation(state, { type: 'SEARCH_COMPLETE', searchId: state.searchId, places: choosingState.places }).state;
  assert.equal(state.status, 'CHOOSING');
  const choice = reduceNavigation(state, { type: 'SELECT', index: 2 });
  assert.deepEqual(choice.effects.map(e => e.type), ['search']);
  assert.equal(choice.state.query, 'Swargate');
  const final = reduceNavigation(choice.state, { type: 'SEARCH_COMPLETE', searchId: choice.state.searchId, places: [choosingState.places[0]] });
  assert.equal(final.state.status, 'CONFIRMING');
  assert.deepEqual(final.state.itinerary?.via, [choosingState.places[1]]);
  assert.deepEqual(final.effects.map(e => e.type), ['speak']);
  assert.equal(reduceNavigation(final.state, { type: 'CONFIRM' }).effects[0].type, 'requestRoute');
  assert.equal(reduceNavigation(final.state, { type: 'CANCEL' }).state.itinerary, undefined);
});

test('walking legs keep shape offsets, ETA and checkpoints, and stop fetching on cancellation', async () => {
  const origin = { lat: 18.51, lon: 73.86 };
  const via = [{ ...origin, lat: 18.511, name: 'Mandai' }];
  const end = { ...origin, lat: 18.512 };
  let calls = 0;
  const request: typeof requestWalkingRoute = async (start, finish) => {
    calls++;
    return { shape: [start, finish], distanceMeters: 111, durationSeconds: 90, maneuvers: [
      { instruction: 'Go north', type: 1, bearingAfter: 0, beginShapeIndex: 0, endShapeIndex: 1 },
      { instruction: 'Arrive', type: 4, bearingAfter: null, beginShapeIndex: 1, endShapeIndex: 1 },
    ] };
  };
  const route = await walkVia(origin, via, end, 'en', () => true, request);
  assert.equal(route.durationSeconds, 180);
  assert.equal(route.distanceMeters, 222);
  assert.equal(route.maneuvers.at(-1)?.endShapeIndex, 3);
  assert.equal(route.maneuvers.filter(m => m.instruction === 'Arrive').length, 1);
  assert.equal(remainingStops(route, 0).length, 1);
  assert.equal(remainingStops(route, 120).length, 0);
  calls = 0;
  await assert.rejects(walkVia(origin, via, end, 'en', () => calls < 1, request), /Cancelled/);
  assert.equal(calls, 1);
});
