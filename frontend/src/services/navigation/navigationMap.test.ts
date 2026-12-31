import assert from 'node:assert/strict';
import test from 'node:test';
import { clampZoom, MAX_ZOOM, MIN_ZOOM, OSM_RASTER_STYLE, rasterTile, TILE_SIZE, TILE_MAX_ZOOM } from './mapTiles';
import { center } from './puneServiceArea.json';
import { puneMapCenter, createInteractiveMapModel, createNavigationMapModel, toMapCoordinate } from './mapModel';
import { initialNavigationState, reduceNavigation } from './navMachine';
import type { WalkingRoute } from './routeService';

const place = {
  id: 'destination-1',
  name: 'Central Library',
  area: 'Pune',
  lat: 18.52,
  lon: 73.85,
  distanceMeters: 400,
};

const firstRoute: WalkingRoute = {
  distanceMeters: 400,
  durationSeconds: 300,
  shape: [
    { lat: 18.51, lon: 73.84 },
    { lat: 18.52, lon: 73.85 },
  ],
  maneuvers: [{
    instruction: 'Walk north.',
    beginShapeIndex: 0,
    endShapeIndex: 1,
    bearingAfter: 0,
    type: 1,
  }],
};

test('converts route coordinates from latitude-longitude objects to MapLibre longitude-latitude pairs', () => {
  assert.deepEqual(toMapCoordinate({ lat: 18.52, lon: 73.85 }), [73.85, 18.52]);

  const state = {
    ...initialNavigationState,
    status: 'NAVIGATING' as const,
    selectedPlace: place,
    route: firstRoute,
    currentPosition: { lat: 18.515, lon: 73.845 },
  };
  assert.deepEqual(createNavigationMapModel('navigate', state)?.routeCoordinates, [
    [73.84, 18.51],
    [73.85, 18.52],
  ]);
  assert.deepEqual(createNavigationMapModel('navigate', state)?.currentPosition, [73.845, 18.515]);
});

test('map model follows a newly stored reroute and updated current position', () => {
  const activeState = {
    ...initialNavigationState,
    status: 'NAVIGATING' as const,
    routeRequestId: 7,
    selectedPlace: place,
    route: firstRoute,
    routeLanguage: 'en' as const,
    currentPosition: { lat: 18.515, lon: 73.845 },
  };
  const rerouting = reduceNavigation(activeState, {
    type: 'REROUTE',
    origin: { lat: 18.516, lon: 73.846 },
  }).state;
  const reroutedShape: WalkingRoute = {
    ...firstRoute,
    shape: [
      { lat: 18.516, lon: 73.846 },
      { lat: 18.518, lon: 73.848 },
      { lat: 18.52, lon: 73.85 },
    ],
  };
  const updatedState = reduceNavigation(rerouting, {
    type: 'ROUTE_COMPLETE',
    routeRequestId: rerouting.routeRequestId,
    route: reroutedShape,
    language: 'en',
    currentPosition: { lat: 18.516, lon: 73.846 },
  }).state;

  assert.deepEqual(createNavigationMapModel('navigate', updatedState), {
    routeCoordinates: [[73.846, 18.516], [73.848, 18.518], [73.85, 18.52]],
    currentPosition: [73.846, 18.516],
    destinationCoordinate: [73.85, 18.52],
    destinationName: 'Central Library',
  });
});

test('map model clears after cancellation and outside navigate mode', () => {
  const activeState = {
    ...initialNavigationState,
    status: 'NAVIGATING' as const,
    selectedPlace: place,
    route: firstRoute,
    routeLanguage: 'en' as const,
  };

  const cancelled = reduceNavigation(activeState, { type: 'CANCEL' }).state;
  assert.equal(createNavigationMapModel('navigate', cancelled), null);
  assert.equal(createNavigationMapModel('assist', activeState), null);
});

test('interactive map model provides live position in IDLE and candidate pins in CHOOSING', () => {
  const idleModel = createInteractiveMapModel(initialNavigationState, { lat: 18.51, lon: 73.84 });
  assert.deepEqual(idleModel.currentPosition, [73.84, 18.51]);
  assert.deepEqual(idleModel.candidatePins, []);
  assert.deepEqual(idleModel.routeCoordinates, []);

  const choosing = {
    ...initialNavigationState,
    status: 'CHOOSING' as const,
    places: [place],
  };
  const choosingModel = createInteractiveMapModel(choosing, { lat: 18.51, lon: 73.84 });
  assert.equal(choosingModel.candidatePins.length, 1);
  assert.deepEqual(choosingModel.candidatePins[0].coordinate, [73.85, 18.52]);
  assert.equal(choosingModel.candidatePins[0].index, 1);
});

test('confirmation and loading show only a destination pin until the route is ready', () => {
  for (const status of ['CONFIRMING', 'ROUTING'] as const) {
    const state = { ...initialNavigationState, status, selectedPlace: place };
    const model = createInteractiveMapModel(state, { lat: 18.51, lon: 73.84, heading: 90 });
    assert.deepEqual(model.destinationCoordinate, [place.lon, place.lat]);
    assert.deepEqual(model.routeCoordinates, []);
    assert.deepEqual(model.alternateRoutes, []);
    assert.equal(model.userHeading, 90);
  }
});

test('map fallback uses the Pune center in longitude, latitude order', () => {
  assert.deepEqual(puneMapCenter, [center.lon, center.lat]);
});

test('Expo and MapLibre use the same street tiles and keep the last detail level visible', () => {
  const source = OSM_RASTER_STYLE.sources.osm;
  assert.equal(source.maxzoom, TILE_MAX_ZOOM);
  assert.equal('maxzoom' in OSM_RASTER_STYLE.layers[0], false);
  assert.equal(clampZoom(100), MAX_ZOOM);
  assert.equal(clampZoom(-1), MIN_ZOOM);
  const pune = rasterTile(184852, 117344, 18);
  assert.equal(pune.uri, 'https://tile.openstreetmap.org/18/184852/117344.png');
  assert.equal(pune.uri, source.tiles[0].replace('{z}', '18').replace('{x}', '184852').replace('{y}', '117344'));
  assert.equal(pune.size, TILE_SIZE);
});

test('overzoom and failed street tiles crop the correct quadrant without moving the map', () => {
  for (const dx of [0, 1]) for (const dy of [0, 1]) {
    const child = rasterTile(184852 * 2 + dx, 117344 * 2 + dy, 19);
    assert.equal(child.uri, rasterTile(184852, 117344, 18).uri);
    assert.equal(child.size, 2 * TILE_SIZE);
    assert.equal(Math.abs(child.left), dx * TILE_SIZE);
    assert.equal(Math.abs(child.top), dy * TILE_SIZE);
  }
  const retry = rasterTile(184853, 117345, 18, 1);
  assert.equal(retry.uri, rasterTile(92426, 58672, 17).uri);
  assert.equal(retry.left, -TILE_SIZE);
  assert.equal(retry.top, -TILE_SIZE);
  assert.equal(rasterTile(184853, 117345, 18, 2).size, 4 * TILE_SIZE);
});

test('Expo Android shortcut installs once and forwards volume key events', () => {
  const { addShortcut } = require('../../../plugins/withNavigationVolume');
  const source = addShortcut('class MainActivity : ReactActivity() {}');
  assert.equal(addShortcut(source), source);
  assert.match(source, /KEYCODE_VOLUME_DOWN/);
  assert.match(source, /KEYCODE_VOLUME_UP/);
  assert.doesNotMatch(source, /lastVolumeDownAt/);
  assert.match(source, /event.repeatCount == 0/);
  assert.match(source, /emitDeviceEvent\("NavidoorVolumePress"/);
  assert.match(source, /return super.dispatchKeyEvent\(event\)/);
});
