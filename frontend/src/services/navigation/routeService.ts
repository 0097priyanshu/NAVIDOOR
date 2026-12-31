import type { LocationCoordinates } from './placeSearch';
import { bbox } from './puneServiceArea.json';

export type RouteLanguage = 'en' | 'hi';
export type TravelMode = 'pedestrian' | 'bicycle' | 'auto';
export type RouteTag = 'Fastest' | 'Shortest' | 'Alternative';

export interface RouteLandmark {
  id: string;
  name: string;
  category: string;
  lat: number;
  lon: number;
  maneuverIndex: number;
  distanceMeters: number;
}

export interface RouteSafetyInfo {
  provider: 'valhalla' | 'osrm';
  pedestrianPrioritized: boolean;
  sidewalksVerified: boolean;
  note: string;
}

export interface RouteManeuver {
  instruction: string;
  beginShapeIndex: number;
  endShapeIndex: number;
  bearingAfter: number | null;
  type: number | null;
  checkpoint?: boolean;
  landmarkName?: string;
  landmarkCategory?: string;
}

export interface WalkingRoute {
  distanceMeters: number;
  durationSeconds: number;
  shape: LocationCoordinates[];
  maneuvers: RouteManeuver[];
  checkpoints?: { lat: number; lon: number; name: string; progress: number }[];
  landmarks?: RouteLandmark[];
  safetyInfo?: RouteSafetyInfo;
}

export interface RouteOption extends WalkingRoute {
  id: string;
  summaryLabel: string;
  tags: RouteTag[];
}

export class RouteRequestError extends Error {
  constructor(readonly code: string, message: string, readonly status: number) {
    super(message);
    this.name = 'RouteRequestError';
  }
}

export interface RouteRequestDependencies {
  resolveBackendUrl?: () => Promise<string>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  mode?: TravelMode;
}

function isRouteManeuver(value: unknown, shapeLength: number): value is RouteManeuver {
  if (!value || typeof value !== 'object') return false;
  const maneuver = value as Record<string, unknown>;
  const bearingAfter = maneuver.bearingAfter;
  return typeof maneuver.instruction === 'string' &&
    typeof maneuver.beginShapeIndex === 'number' &&
    Number.isInteger(maneuver.beginShapeIndex) &&
    typeof maneuver.endShapeIndex === 'number' &&
    Number.isInteger(maneuver.endShapeIndex) &&
    maneuver.beginShapeIndex >= 0 &&
    maneuver.endShapeIndex >= maneuver.beginShapeIndex &&
    maneuver.endShapeIndex < shapeLength &&
    (bearingAfter === null ||
      (typeof bearingAfter === 'number' &&
        Number.isFinite(bearingAfter) && bearingAfter >= 0 && bearingAfter <= 360)) &&
    (maneuver.type === null ||
      (typeof maneuver.type === 'number' && Number.isInteger(maneuver.type)));
}

function isRoute(value: unknown): value is WalkingRoute {
  if (!value || typeof value !== 'object') return false;
  const route = value as Record<string, unknown>;
  const shape = route.shape;
  const maneuvers = route.maneuvers;
  if (!Array.isArray(shape) || shape.length < 2 || !Array.isArray(maneuvers) || maneuvers.length === 0) return false;

  return typeof route.distanceMeters === 'number' && Number.isFinite(route.distanceMeters) && route.distanceMeters >= 0 &&
    typeof route.durationSeconds === 'number' && Number.isFinite(route.durationSeconds) && route.durationSeconds >= 0 &&
    shape.every((point) => point && typeof point === 'object' &&
      typeof (point as LocationCoordinates).lat === 'number' &&
      Number.isFinite((point as LocationCoordinates).lat) &&
      (point as LocationCoordinates).lat >= -90 && (point as LocationCoordinates).lat <= 90 &&
      typeof (point as LocationCoordinates).lon === 'number' &&
      Number.isFinite((point as LocationCoordinates).lon) &&
      (point as LocationCoordinates).lon >= -180 && (point as LocationCoordinates).lon <= 180) &&
    maneuvers.every((maneuver) => isRouteManeuver(maneuver, shape.length));
}

async function defaultBackendUrlResolver(): Promise<string> {
  const { discoverBackendUrl } = await import('../voiceAssistantBackend');
  return discoverBackendUrl();
}

function decodePolyline6Client(encoded: string): LocationCoordinates[] {
  const points: LocationCoordinates[] = [];
  let index = 0;
  let lat = 0;
  let lon = 0;
  const readDelta = () => {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    return (result & 1) ? ~(result >> 1) : result >> 1;
  };
  while (index < encoded.length) {
    lat += readDelta();
    lon += readDelta();
    const point = { lat: lat / 1e6, lon: lon / 1e6 };
    validateServiceArea(point);
    points.push(point);
  }
  return points;
}

function summarizeClientRoute(maneuvers: RouteManeuver[], idx: number): string {
  for (const m of maneuvers) {
    const match = m.instruction.match(/\b(?:onto|on|along|toward|towards)\s+([^.,;]+)/i);
    if (match?.[1] && match[1].trim().length >= 3) return `Via ${match[1].trim()}`;
  }
  return idx === 0 ? 'Recommended Route' : `Route ${idx + 1}`;
}

function tagClientRoutes(routes: WalkingRoute[]): RouteOption[] {
  const options: RouteOption[] = routes.map((r, i) => ({
    id: `route-${i + 1}`,
    ...r,
    summaryLabel: summarizeClientRoute(r.maneuvers, i),
    tags: [],
  }));
  const minDur = Math.min(...options.map((r) => r.durationSeconds));
  const minDist = Math.min(...options.map((r) => r.distanceMeters));
  for (const opt of options) {
    const tags: RouteTag[] = [];
    if (opt.durationSeconds === minDur) tags.push('Fastest');
    if (opt.distanceMeters === minDist) tags.push('Shortest');
    if (tags.length === 0) tags.push('Alternative');
    opt.tags = tags;
  }
  return options;
}

async function fetchDirectOpenSourceRoutes(
  origin: LocationCoordinates,
  destination: LocationCoordinates,
  language: RouteLanguage,
  mode: TravelMode = 'pedestrian',
  wantAlternates = true,
  timeoutMs = 15000,
): Promise<RouteOption[]> {
  const maxMeters = mode === 'pedestrian' ? 10000 : mode === 'bicycle' ? 50000 : 200000;
  // 1. Try Valhalla directly
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch('https://valhalla1.openstreetmap.de/route', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locations: [
            { lat: origin.lat, lon: origin.lon, type: 'break' },
            { lat: destination.lat, lon: destination.lon, type: 'break' },
          ],
          costing: mode,
          ...(mode === 'pedestrian'
            ? {
                costing_options: {
                  pedestrian: {
                    type: 'blind',
                    walkway_factor: 0.7,
                    sidewalk_factor: 0.7,
                    alley_factor: 2.0,
                    driveway_factor: 5.0,
                    use_ferry: 0,
                  },
                },
              }
            : {}),
          ...(wantAlternates ? { alternates: 2 } : {}),
          units: 'kilometers',
          language: language === 'hi' ? 'hi-IN' : 'en-US',
        }),
        signal: controller.signal,
      });
      if (res.ok) {
        const json = await res.json();
        const trips = [json?.trip, ...(Array.isArray(json?.alternates) ? json.alternates.map((a: any) => a?.trip) : [])]
          .filter((t) => t?.status === 0 && Array.isArray(t?.legs) && t.legs.length > 0);
        const parsed: WalkingRoute[] = [];
        for (const trip of trips) {
          const distMeters = Math.round(Number(trip.summary?.length || 0) * 1000);
          if (distMeters > maxMeters) continue;
          const shape: LocationCoordinates[] = [];
          const maneuvers: RouteManeuver[] = [];
          for (const leg of trip.legs) {
            const legShape = decodePolyline6Client(leg.shape);
            const offset = shape.length ? shape.length - 1 : 0;
            shape.push(...(shape.length ? legShape.slice(1) : legShape));
            for (const m of leg.maneuvers || []) {
              const rawBearing = m.bearing_after == null ? null : Number(m.bearing_after);
              maneuvers.push({
                instruction: String(m.instruction || 'Continue'),
                beginShapeIndex: Number(m.begin_shape_index) + offset,
                endShapeIndex: Number(m.end_shape_index) + offset,
                bearingAfter: rawBearing === 360 ? 0 : rawBearing,
                type: Number.isInteger(m.type) ? m.type : null,
              });
            }
          }
          if (shape.length >= 2 && maneuvers.length > 0) {
            parsed.push({
              distanceMeters: Math.max(1, distMeters),
              durationSeconds: Math.max(1, Math.round(Number(trip.summary?.time || 0))),
              shape,
              maneuvers,
              ...(mode === 'pedestrian'
                ? {
                    safetyInfo: {
                      provider: 'valhalla',
                      pedestrianPrioritized: true,
                      sidewalksVerified: false,
                      note: 'Walkways & sidewalks prioritized via OpenStreetMap; verify crossings locally.',
                    },
                  }
                : {}),
            });
          }
        }
        if (parsed.length > 0) return tagClientRoutes(parsed);
      }
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    if (error instanceof RouteRequestError && error.code === 'OUTSIDE_SERVICE_AREA') throw error;
  }

  // 2. Fallback to OSRM directly
  const profile = mode === 'bicycle' ? 'bicycle' : mode === 'auto' ? 'driving' : 'foot';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // OSRM selects its routing graph on the server, not from the profile URL segment.
    const host = mode === 'pedestrian' ? 'https://routing.openstreetmap.de/routed-foot' : 'https://router.project-osrm.org';
    const osrmUrl = `${host}/route/v1/${profile}/${origin.lon},${origin.lat};${destination.lon},${destination.lat}` +
      `?overview=full&geometries=polyline6&steps=true&alternatives=${wantAlternates ? 'true' : 'false'}`;
    const res = await fetch(osrmUrl, { method: 'GET', headers: { 'User-Agent': 'NaviDoor/1.0' }, signal: controller.signal });
    if (!res.ok) throw new RouteRequestError('ROUTE_PROVIDER_ERROR', 'Route provider returned an error.', res.status);
    const json = await res.json();
    if (json?.code !== 'Ok' || !Array.isArray(json.routes) || json.routes.length === 0) {
      throw new RouteRequestError('ROUTE_NOT_FOUND', 'No route was found for this destination.', 404);
    }
    const parsed: WalkingRoute[] = [];
    for (const r of json.routes.slice(0, 3)) {
      const shape = decodePolyline6Client(r.geometry);
      const distanceMeters = Math.max(1, Math.round(Number(r.distance) || 0));
      if (distanceMeters > maxMeters) {
        throw new RouteRequestError('ROUTE_TOO_LONG', 'This route exceeds the distance limit.', 422);
      }
      const durationSeconds = mode === 'pedestrian'
        ? Math.max(1, Math.round(distanceMeters / 1.35))
        : mode === 'bicycle'
          ? Math.max(1, Math.round(distanceMeters / 4.2))
          : Math.max(1, Math.round(Number(r.duration) || distanceMeters / 10));
      const steps = Array.isArray(r.legs) ? r.legs.flatMap((l: any) => l.steps || []) : [];
      const maneuvers: RouteManeuver[] = [];
      let cursor = 0;
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        const stepPts = typeof s.geometry === 'string' && s.geometry ? decodePolyline6Client(s.geometry) : [];
        const beginShapeIndex = Math.min(cursor, shape.length - 1);
        const endShapeIndex = i === steps.length - 1
          ? shape.length - 1
          : Math.min(shape.length - 1, Math.max(beginShapeIndex, beginShapeIndex + Math.max(0, stepPts.length - 1)));
        cursor = endShapeIndex;
        const m = s.maneuver || {};
        const mod = String(m.modifier || '').replace(/_/g, ' ');
        const road = s.name ? ` onto ${s.name}` : '';
        const instruction = m.type === 'arrive'
          ? 'Arrive at your destination.'
          : m.type === 'depart'
            ? `Walk${road}.`
            : mod.includes('left')
              ? `Turn ${mod}${road}.`
              : mod.includes('right')
                ? `Turn ${mod}${road}.`
                : `Continue${road}.`;
        maneuvers.push({
          instruction,
          beginShapeIndex,
          endShapeIndex,
          bearingAfter: m.bearing_after === 360 ? 0 : (typeof m.bearing_after === 'number' ? m.bearing_after : null),
          type: m.type === 'arrive' ? 4 : mod.includes('left') ? 15 : mod.includes('right') ? 10 : 1,
        });
      }
      if (shape.length >= 2) {
        if (maneuvers.length === 0) {
          maneuvers.push({ instruction: 'Walk toward your destination.', beginShapeIndex: 0, endShapeIndex: shape.length - 1, bearingAfter: null, type: 1 });
        }
        parsed.push({
          distanceMeters,
          durationSeconds,
          shape,
          maneuvers,
          ...(mode === 'pedestrian'
            ? {
                safetyInfo: {
                  provider: 'osrm',
                  pedestrianPrioritized: false,
                  sidewalksVerified: false,
                  note: 'Backup foot route (OSRM); sidewalk and crossing safety details are unavailable.',
                },
              }
            : {}),
        });
      }
    }
    if (parsed.length === 0) throw new RouteRequestError('ROUTE_NOT_FOUND', 'No route was found.', 404);
    return tagClientRoutes(parsed);
  } finally {
    clearTimeout(timer);
  }
}

function validateServiceArea(...points: LocationCoordinates[]): void {
  for (const point of points) {
    if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lon) ||
        point.lat < bbox.south || point.lat > bbox.north ||
        point.lon < bbox.west || point.lon > bbox.east) {
      throw new RouteRequestError('OUTSIDE_SERVICE_AREA', 'Routing is available within Pune only.', 422);
    }
  }
}

export async function requestWalkingRoute(
  origin: LocationCoordinates,
  destination: LocationCoordinates,
  language: RouteLanguage,
  dependencies: RouteRequestDependencies = {},
): Promise<WalkingRoute> {
  validateServiceArea(origin, destination);
  const resolveBackendUrl = dependencies.resolveBackendUrl || defaultBackendUrlResolver;
  const fetchImpl = dependencies.fetchImpl || fetch;
  const allowDirectFallback = !dependencies.fetchImpl;
  const timeoutMs = dependencies.timeoutMs ?? 15000;
  const baseUrl = (await resolveBackendUrl()).replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const payloadBody = dependencies.mode
      ? { origin, destination, language, mode: dependencies.mode }
      : { origin, destination, language };
    const response = await fetchImpl(`${baseUrl}/api/navigation/route`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(payloadBody),
      signal: controller.signal,
    });
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error('Walking route request returned invalid JSON.');
    }
    if (!response.ok) {
      const error = payload && typeof payload === 'object'
        ? (payload as { error?: { code?: unknown; message?: unknown } }).error
        : undefined;
      throw new RouteRequestError(
        typeof error?.code === 'string' ? error.code : 'ROUTE_REQUEST_FAILED',
        typeof error?.message === 'string' ? error.message : 'Walking route request failed. Please try again.',
        response.status,
      );
    }
    if (!isRoute(payload)) throw new Error('Walking route request returned invalid route data.');
    for (const point of payload.shape) validateServiceArea(point);
    return payload;
  } catch (err) {
    const isClientValidationOrLimit = err instanceof RouteRequestError && (err.status === 400 || err.status === 422);
    if (allowDirectFallback && !isClientValidationOrLimit) {
      const directRoutes = await fetchDirectOpenSourceRoutes(origin, destination, language, dependencies.mode || 'pedestrian', false, timeoutMs);
      const best = directRoutes[0];
      return {
        distanceMeters: best.distanceMeters,
        durationSeconds: best.durationSeconds,
        shape: best.shape,
        maneuvers: best.maneuvers,
        ...(best.safetyInfo ? { safetyInfo: best.safetyInfo } : {}),
      };
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function isRouteOption(value: unknown): value is RouteOption {
  if (!isRoute(value)) return false;
  const option = value as unknown as Record<string, unknown>;
  return typeof option.id === 'string' &&
    typeof option.summaryLabel === 'string' &&
    Array.isArray(option.tags);
}

export async function requestRouteOptions(
  origin: LocationCoordinates,
  destination: LocationCoordinates,
  language: RouteLanguage,
  dependencies: RouteRequestDependencies = {},
): Promise<RouteOption[]> {
  validateServiceArea(origin, destination);
  const resolveBackendUrl = dependencies.resolveBackendUrl || defaultBackendUrlResolver;
  const fetchImpl = dependencies.fetchImpl || fetch;
  const allowDirectFallback = !dependencies.fetchImpl;
  const timeoutMs = dependencies.timeoutMs ?? 15000;
  const baseUrl = (await resolveBackendUrl()).replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const payloadBody = dependencies.mode
      ? { origin, destination, language, mode: dependencies.mode }
      : { origin, destination, language };
    const response = await fetchImpl(`${baseUrl}/api/navigation/routes`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(payloadBody),
      signal: controller.signal,
    });
    if (response.status === 404) {
      const single = await requestWalkingRoute(origin, destination, language, dependencies);
      return [{
        id: 'route-1',
        ...single,
        summaryLabel: 'Recommended Route',
        tags: ['Fastest', 'Shortest'],
      }];
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error('Route suggestions request returned invalid JSON.');
    }
    if (!response.ok) {
      const error = payload && typeof payload === 'object'
        ? (payload as { error?: { code?: unknown; message?: unknown } }).error
        : undefined;
      throw new RouteRequestError(
        typeof error?.code === 'string' ? error.code : 'ROUTE_REQUEST_FAILED',
        typeof error?.message === 'string' ? error.message : 'Route suggestions request failed. Please try again.',
        response.status,
      );
    }
    const routes = payload && typeof payload === 'object' ? (payload as { routes?: unknown }).routes : undefined;
    if (!Array.isArray(routes) || routes.length === 0 || !routes.every(isRouteOption)) {
      throw new Error('Route suggestions request returned invalid route data.');
    }
    for (const route of routes) {
      for (const point of route.shape) validateServiceArea(point);
    }
    return routes;
  } catch (err) {
    const isClientValidationOrLimit = err instanceof RouteRequestError && (err.status === 400 || err.status === 422);
    if (allowDirectFallback && !isClientValidationOrLimit) {
      return fetchDirectOpenSourceRoutes(origin, destination, language, dependencies.mode || 'pedestrian', true, timeoutMs);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
