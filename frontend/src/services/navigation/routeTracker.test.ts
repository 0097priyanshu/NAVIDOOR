import assert from 'node:assert/strict';
import test from 'node:test';
import type { WalkingRoute } from './routeService';
import {
  createRouteTrackerState,
  estimateRemainingSeconds,
  formatNavDistance,
  formatNavDuration,
  getInitialRelativeDirection,
  getNextTurnInfo,
  getRouteSteps,
  updateRouteTracker,
} from './routeTracker';

const start = { lat: 18.52, lon: 73.85 };
const metersPerLongitudeDegree = 111320 * Math.cos(start.lat * Math.PI / 180);
const atMeters = (east: number, north = 0) => ({
  lat: start.lat + north / 111320,
  lon: start.lon + east / metersPerLongitudeDegree,
});
const route: WalkingRoute = {
  distanceMeters: 300,
  durationSeconds: 240,
  shape: [atMeters(0), atMeters(100), atMeters(200), atMeters(300)],
  maneuvers: [
    { instruction: 'Walk east.', beginShapeIndex: 0, endShapeIndex: 1, bearingAfter: 90, type: 1 },
    { instruction: 'Turn left.', beginShapeIndex: 2, endShapeIndex: 3, bearingAfter: 0, type: 15 },
    { instruction: 'Arrive at your destination.', beginShapeIndex: 3, endShapeIndex: 3, bearingAfter: 0, type: 4 },
  ],
};

function fix(east: number, now: number, north = 0, accuracy = 5) {
  return { ...atMeters(east, north), accuracy, timestamp: now };
}

test('normal GPS walk announces a turn at 30 m and 10 m once each', () => {
  let state = createRouteTrackerState();
  const first = updateRouteTracker(route, state, fix(160, 1000), 1000);
  state = first.state;
  assert.equal(first.events.some((event) => event.type === 'turn'), false);

  const thirty = updateRouteTracker(route, state, fix(170, 2000), 2000);
  state = thirty.state;
  assert.deepEqual(thirty.events, [{ type: 'turn', stage: 30, instruction: 'Turn left.' }]);

  const ten = updateRouteTracker(route, state, fix(190, 3000), 3000);
  state = ten.state;
  assert.deepEqual(ten.events, [{ type: 'turn', stage: 10, instruction: 'Turn left.' }]);
  assert.deepEqual(updateRouteTracker(route, state, fix(190, 4000), 4000).events, []);
});

test('jitter does not move progress backwards or repeat a turn prompt', () => {
  let state = createRouteTrackerState();
  state = updateRouteTracker(route, state, fix(175, 1000), 1000).state;
  const progress = state.progressMeters;
  const jitter = updateRouteTracker(route, state, fix(168, 2000, 2), 2000);
  assert.ok(jitter.state.progressMeters >= progress);
  assert.deepEqual(jitter.events, []);
  const revisit = updateRouteTracker(route, jitter.state, fix(175, 3000), 3000);
  assert.deepEqual(revisit.events, []);
});

test('weak or stale GPS reports a warning and emits no turn prompts', () => {
  const accuracyFailure = updateRouteTracker(route, createRouteTrackerState(), fix(170, 1000, 0, 25), 1000);
  assert.deepEqual(accuracyFailure.events, [{ type: 'gpsWeak' }]);

  const staleFailure = updateRouteTracker(
    route,
    accuracyFailure.state,
    { ...fix(190, 0), timestamp: 0 },
    11000,
  );
  assert.deepEqual(staleFailure.events, []);
});

test('three consecutive off-route fixes trigger one reroute, subject to cooldown', () => {
  let state = createRouteTrackerState();
  for (const now of [1000, 2000]) {
    const result = updateRouteTracker(route, state, fix(100, now, 60), now);
    state = result.state;
    assert.deepEqual(result.events, []);
  }
  const third = updateRouteTracker(route, state, fix(100, 3000, 60), 3000);
  state = third.state;
  assert.deepEqual(third.events, [{ type: 'reroute' }]);

  for (const now of [5000, 6000, 7000, 8000]) {
    const result = updateRouteTracker(route, state, fix(100, now, 60), now);
    state = result.state;
    assert.deepEqual(result.events, []);
  }
  const afterCooldown = updateRouteTracker(route, state, fix(100, 34000, 60), 34000);
  assert.deepEqual(afterCooldown.events, [{ type: 'reroute' }]);
});

test('arrival within 15 m emits a single near-destination event', () => {
  const result = updateRouteTracker(route, createRouteTrackerState(), fix(290, 1000), 1000);
  assert.deepEqual(result.events, [{ type: 'nearDestination' }]);
  const afterArrival = updateRouteTracker(route, result.state, fix(300, 2000), 2000);
  assert.deepEqual(afterArrival.events, []);
});

test('initial direction uses a reliable compass heading and rejects unreliable heading', () => {
  assert.equal(getInitialRelativeDirection(route, { degrees: 90, accuracy: 3 }), 'ahead');
  assert.equal(getInitialRelativeDirection(route, { degrees: 0, accuracy: 3 }), 'right');
  assert.equal(getInitialRelativeDirection(route, { degrees: 0, accuracy: 1 }), null);
});

test('computes turn-by-turn steps, next turn distance, and ETA formatting', () => {
  const steps = getRouteSteps(route, 150);
  assert.equal(steps.length, 3);
  assert.equal(steps[0].status, 'completed');
  assert.equal(steps[1].status, 'active');
  assert.equal(steps[2].status, 'upcoming');

  const nextTurn = getNextTurnInfo(route, 150);
  assert.ok(nextTurn);
  assert.equal(nextTurn.instruction, 'Turn left.');
  assert.ok(nextTurn.distanceToTurnMeters >= 45 && nextTurn.distanceToTurnMeters <= 55);

  assert.equal(estimateRemainingSeconds(route, 150), 120);
  assert.equal(formatNavDistance(420), '420 m');
  assert.equal(formatNavDistance(1460), '1.5 km');
  assert.equal(formatNavDuration(240), '4 min');
  assert.equal(formatNavDuration(3900), '1 hr 5 min');
});

test('do not declare arrival from across the street or early on a loop', () => {
  const across = updateRouteTracker(route, createRouteTrackerState(), fix(300, 1000, 24), 1000);
  assert.equal(across.state.arrived, false);
  const loop = { ...route, shape: [atMeters(0), atMeters(100), atMeters(100, 50), atMeters(0, 8)] };
  assert.equal(updateRouteTracker(loop, createRouteTrackerState(), fix(0, 1000), 1000).state.arrived, false);
});
