import type { LocationCoordinates } from './placeSearch';
import type { RouteManeuver, WalkingRoute } from './routeService';

export interface NavigationFix extends LocationCoordinates {
  accuracy: number;
  timestamp: number;
}

export interface RouteTrackerState {
  progressMeters: number;
  offRouteFixes: number;
  announcedPrompts: Set<string>;
  gpsWeak: boolean;
  arrived: boolean;
  lastRerouteAt: number;
}

export type RouteTrackerEvent =
  | { type: 'gpsWeak' }
  | { type: 'turn'; stage: 30 | 10; instruction: string }
  | { type: 'reroute' }
  | { type: 'nearDestination' };

export interface RouteTrackerResult {
  state: RouteTrackerState;
  events: RouteTrackerEvent[];
  remainingMeters: number;
  currentInstruction: string | null;
  crossTrackMeters: number;
}

const EARTH_RADIUS_METERS = 6371000;
const MAX_ACCURACY_METERS = 20;
const MAX_FIX_AGE_MS = 10000;
const OFF_ROUTE_METERS = 35;
const OFF_ROUTE_FIXES_TO_REROUTE = 3;
const REROUTE_COOLDOWN_MS = 30000;
const TURN_PROMPT_DISTANCES = [10, 30] as const;

interface RouteMetrics {
  cumulativeMeters: number[];
  totalMeters: number;
}

function radians(degrees: number): number {
  return degrees * Math.PI / 180;
}

export function distanceBetween(a: LocationCoordinates, b: LocationCoordinates): number {
  const latDelta = radians(b.lat - a.lat);
  const lonDelta = radians(b.lon - a.lon);
  const h = Math.sin(latDelta / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(lonDelta / 2) ** 2;
  return EARTH_RADIUS_METERS * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function routeMetrics(route: WalkingRoute): RouteMetrics {
  const cumulativeMeters = [0];
  for (let index = 1; index < route.shape.length; index += 1) {
    cumulativeMeters.push(
      cumulativeMeters[index - 1] + distanceBetween(route.shape[index - 1], route.shape[index]),
    );
  }
  return { cumulativeMeters, totalMeters: cumulativeMeters[cumulativeMeters.length - 1] };
}

function nearestRouteProgress(
  route: WalkingRoute,
  metrics: RouteMetrics,
  fix: LocationCoordinates,
  previousProgress: number,
): { progressMeters: number; crossTrackMeters: number } {
  const latitudeScale = 111320;
  let bestProgress = 0;
  let bestCrossTrack = Number.POSITIVE_INFINITY;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let index = 0; index < route.shape.length - 1; index += 1) {
    const start = route.shape[index];
    const end = route.shape[index + 1];
    const meanLatitude = radians((start.lat + end.lat + fix.lat) / 3);
    const xScale = latitudeScale * Math.cos(meanLatitude);
    const startX = start.lon * xScale;
    const startY = start.lat * latitudeScale;
    const dx = (end.lon - start.lon) * xScale;
    const dy = (end.lat - start.lat) * latitudeScale;
    const denominator = dx * dx + dy * dy;
    const projection = denominator === 0
      ? 0
      : Math.max(0, Math.min(1, (((fix.lon * xScale - startX) * dx) +
        ((fix.lat * latitudeScale - startY) * dy)) / denominator));
    const projected = {
      lat: start.lat + (end.lat - start.lat) * projection,
      lon: start.lon + (end.lon - start.lon) * projection,
    };
    const crossTrackMeters = distanceBetween(fix, projected);
    const progressMeters = metrics.cumulativeMeters[index] +
      (metrics.cumulativeMeters[index + 1] - metrics.cumulativeMeters[index]) * projection;
    const backwardsPenalty = Math.max(0, previousProgress - progressMeters - 3) * 2;
    const score = crossTrackMeters + backwardsPenalty;
    if (score < bestScore) {
      bestScore = score;
      bestProgress = progressMeters;
      bestCrossTrack = crossTrackMeters;
    }
  }

  return {
    progressMeters: Math.max(previousProgress, bestProgress),
    crossTrackMeters: bestCrossTrack,
  };
}

function isTurn(maneuver: RouteManeuver): boolean {
  if (maneuver.type !== null && maneuver.type >= 9 && maneuver.type <= 16) return true;
  if (maneuver.checkpoint) return true;
  return /\b(?:turn|u-turn|bear|keep left|keep right)\b|(?:मुड़|बाएं|बायें|दाएं|दाहिने)/iu.test(maneuver.instruction);
}

function nextTurnManeuver(
  route: WalkingRoute,
  cumulativeMeters: number[],
  progressMeters: number,
): RouteManeuver | undefined {
  return route.maneuvers.find((maneuver, index) =>
    index > 0 && isTurn(maneuver) &&
    cumulativeMeters[maneuver.beginShapeIndex] - progressMeters >= -1,
  );
}

function currentInstruction(
  route: WalkingRoute,
  cumulativeMeters: number[],
  progressMeters: number,
): string | null {
  return nextTurnManeuver(route, cumulativeMeters, progressMeters)?.instruction ||
    route.maneuvers.find(m => cumulativeMeters[m.endShapeIndex] > progressMeters && m.type !== 4)?.instruction || null;
}

export function createRouteTrackerState(lastRerouteAt = Number.NEGATIVE_INFINITY): RouteTrackerState {
  return {
    progressMeters: 0,
    offRouteFixes: 0,
    announcedPrompts: new Set<string>(),
    gpsWeak: false,
    arrived: false,
    lastRerouteAt,
  };
}

export function updateRouteTracker(
  route: WalkingRoute,
  state: RouteTrackerState,
  fix: NavigationFix,
  now: number,
): RouteTrackerResult {
  const metrics = routeMetrics(route);
  const remainingMeters = Math.max(0, metrics.totalMeters - state.progressMeters);
  const instruction = currentInstruction(route, metrics.cumulativeMeters, state.progressMeters);
  const events: RouteTrackerEvent[] = [];

  if (state.arrived) {
    return { state, events, remainingMeters, currentInstruction: instruction, crossTrackMeters: 0 };
  }

  const fixAge = now - fix.timestamp;
  const fixIsWeak = !Number.isFinite(fix.accuracy) || fix.accuracy < 0 ||
    fix.accuracy > MAX_ACCURACY_METERS ||
    !Number.isFinite(fixAge) || fixAge > MAX_FIX_AGE_MS || fixAge < -5000;
  if (fixIsWeak) {
    if (!state.gpsWeak) events.push({ type: 'gpsWeak' });
    return {
      state: { ...state, gpsWeak: true, offRouteFixes: 0 },
      events,
      remainingMeters,
      currentInstruction: instruction,
      crossTrackMeters: Number.POSITIVE_INFINITY,
    };
  }

  const nearest = nearestRouteProgress(route, metrics, fix, state.progressMeters);
  let nextState: RouteTrackerState = { ...state, gpsWeak: false };
  if (nearest.crossTrackMeters > OFF_ROUTE_METERS) {
    nextState = { ...nextState, offRouteFixes: state.offRouteFixes + 1 };
    if (nextState.offRouteFixes >= OFF_ROUTE_FIXES_TO_REROUTE &&
        now - nextState.lastRerouteAt >= REROUTE_COOLDOWN_MS) {
      events.push({ type: 'reroute' });
      nextState = { ...nextState, offRouteFixes: 0, lastRerouteAt: now };
    }
    return {
      state: nextState,
      events,
      remainingMeters,
      currentInstruction: instruction,
      crossTrackMeters: nearest.crossTrackMeters,
    };
  }

  nextState = { ...nextState, offRouteFixes: 0, progressMeters: nearest.progressMeters };
  const updatedRemaining = Math.max(0, metrics.totalMeters - nextState.progressMeters);
  const distanceToEnd = distanceBetween(fix, route.shape[route.shape.length - 1]);
  if (updatedRemaining <= 15 && distanceToEnd <= 15) {
    events.push({ type: 'nearDestination' });
    return {
      state: { ...nextState, arrived: true },
      events,
      remainingMeters: updatedRemaining,
      currentInstruction: null,
      crossTrackMeters: nearest.crossTrackMeters,
    };
  }

  const maneuver = nextTurnManeuver(route, metrics.cumulativeMeters, nextState.progressMeters);
  if (maneuver) {
    const distanceToTurn = metrics.cumulativeMeters[maneuver.beginShapeIndex] - nextState.progressMeters;
    for (const stage of TURN_PROMPT_DISTANCES) {
      const promptKey = `${maneuver.beginShapeIndex}:${stage}`;
      if (nextState.announcedPrompts.has(promptKey)) continue;
      if (distanceToTurn <= stage && distanceToTurn >= 0) {
        events.push({ type: 'turn', stage, instruction: maneuver.instruction });
        nextState = { ...nextState, announcedPrompts: new Set(nextState.announcedPrompts) };
        nextState.announcedPrompts.add(promptKey);
        if (stage === 10) {
          nextState.announcedPrompts.add(`${maneuver.beginShapeIndex}:30`);
        }
        break;
      }
    }
  }

  return {
    state: nextState,
    events,
    remainingMeters: updatedRemaining,
    currentInstruction: maneuver?.instruction || currentInstruction(route, metrics.cumulativeMeters, nextState.progressMeters),
    crossTrackMeters: nearest.crossTrackMeters,
  };
}

export interface NavigationStep {
  index: number;
  instruction: string;
  type: number | null;
  bearingAfter: number | null;
  startMeters: number;
  endMeters: number;
  distanceMeters: number;
  durationSeconds: number;
  status: 'completed' | 'active' | 'upcoming';
}

export interface NextTurnInfo {
  instruction: string;
  distanceToTurnMeters: number;
  maneuverType: number | null;
  stepIndex: number;
}

export function getRouteSteps(route: WalkingRoute, progressMeters: number): NavigationStep[] {
  const { cumulativeMeters, totalMeters } = routeMetrics(route);
  const safeProgress = Math.max(0, progressMeters);
  let activeAssigned = false;

  return route.maneuvers.map((maneuver, index) => {
    const startMeters = cumulativeMeters[maneuver.beginShapeIndex] ?? 0;
    const endMeters = cumulativeMeters[maneuver.endShapeIndex] ?? startMeters;
    const distanceMeters = Math.max(0, Math.round(endMeters - startMeters));
    const durationSeconds = totalMeters > 0
      ? Math.max(0, Math.round(route.durationSeconds * ((endMeters - startMeters) / totalMeters)))
      : 0;
    const isLast = index === route.maneuvers.length - 1;
    let status: NavigationStep['status'];
    if (!isLast && safeProgress >= endMeters - 1 && endMeters > 0) {
      status = 'completed';
    } else if (!activeAssigned) {
      status = 'active';
      activeAssigned = true;
    } else {
      status = 'upcoming';
    }

    return {
      index,
      instruction: maneuver.instruction,
      type: maneuver.type,
      bearingAfter: maneuver.bearingAfter,
      startMeters,
      endMeters,
      distanceMeters,
      durationSeconds,
      status,
    };
  });
}

export function getNextTurnInfo(route: WalkingRoute, progressMeters: number): NextTurnInfo | null {
  const steps = getRouteSteps(route, progressMeters);
  if (steps.length === 0) return null;
  const activeIndex = steps.findIndex((step) => step.status === 'active');
  const currentStep = activeIndex >= 0 ? steps[activeIndex] : steps[steps.length - 1];
  const nextTurnStep = steps.find((step, idx) =>
    idx > 0 &&
    idx >= currentStep.index &&
    isTurn(route.maneuvers[idx]) &&
    step.startMeters - progressMeters >= -1,
  );
  const targetStep = nextTurnStep || currentStep;
  const distanceToTurnMeters = nextTurnStep
    ? Math.max(0, Math.round(nextTurnStep.startMeters - progressMeters))
    : Math.max(0, Math.round(currentStep.endMeters - progressMeters));

  return {
    instruction: targetStep.instruction,
    distanceToTurnMeters,
    maneuverType: targetStep.type,
    stepIndex: targetStep.index,
  };
}

export function estimateRemainingSeconds(route: WalkingRoute, remainingMeters: number): number {
  const safeRemaining = Math.max(0, remainingMeters);
  if (route.distanceMeters <= 0) return 0;
  const ratio = Math.min(1, safeRemaining / route.distanceMeters);
  return Math.max(0, Math.round(route.durationSeconds * ratio));
}

export function formatNavDistance(meters: number): string {
  const safeMeters = Math.max(0, meters);
  if (safeMeters < 1000) {
    return `${Math.round(safeMeters)} m`;
  }
  return `${(safeMeters / 1000).toFixed(1)} km`;
}

export function formatNavDuration(seconds: number): string {
  const safeSeconds = Math.max(0, seconds);
  if (safeSeconds <= 0) return '0 min';
  if (safeSeconds < 60) return '< 1 min';
  const totalMinutes = Math.round(safeSeconds / 60);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
}

export function formatEtaClock(remainingSeconds: number, nowMs = Date.now()): string {
  const etaDate = new Date(nowMs + Math.max(0, remainingSeconds) * 1000);
  return etaDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export type RelativeDirection = 'ahead' | 'slightRight' | 'right' | 'behind' | 'left' | 'slightLeft';

export function getInitialRelativeDirection(
  route: WalkingRoute,
  heading: { degrees: number; accuracy: number } | null,
): RelativeDirection | null {
  if (!heading || !Number.isFinite(heading.degrees) || heading.degrees < 0 || heading.degrees >= 360 ||
      !Number.isFinite(heading.accuracy) || heading.accuracy < 2) return null;

  const first = route.shape[0];
  const next = route.shape.find((point, index) => index > 0 && distanceBetween(first, point) > 1);
  if (!next) return null;
  const lat1 = radians(first.lat);
  const lat2 = radians(next.lat);
  const lonDelta = radians(next.lon - first.lon);
  const bearing = (Math.atan2(
    Math.sin(lonDelta) * Math.cos(lat2),
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(lonDelta),
  ) * 180 / Math.PI + 360) % 360;
  const relative = ((bearing - heading.degrees + 540) % 360) - 180;
  const absolute = Math.abs(relative);
  if (absolute <= 22.5) return 'ahead';
  if (absolute < 67.5) return relative > 0 ? 'slightRight' : 'slightLeft';
  if (absolute < 157.5) return relative > 0 ? 'right' : 'left';
  return 'behind';
}
