const { landmarkService } = require('./landmarkService');
const { bbox } = require('../../frontend/src/services/navigation/puneServiceArea.json');
const DEFAULT_VALHALLA_URL = 'https://valhalla1.openstreetmap.de';
const DEFAULT_OSRM_URL = 'https://router.project-osrm.org';
const USER_AGENT = 'NAVIDOOR/1.0 (https://github.com/rahulYUV/NAVIDOOR; walking navigation)';
const MAX_ROUTE_METERS_BY_MODE = {
  pedestrian: 10000,
  bicycle: 50000,
  auto: 200000,
};
const DEFAULT_TIMEOUT_MS = 12000;
const DEFAULT_MIN_INTERVAL_MS = 1000;

class RouteServiceError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'RouteServiceError';
    this.status = status;
    this.code = code;
  }
}

function parsePoint(value, name) {
  if (!value || typeof value !== 'object' ||
      typeof value.lat !== 'number' || !Number.isFinite(value.lat) || value.lat < -90 || value.lat > 90 ||
      typeof value.lon !== 'number' || !Number.isFinite(value.lon) || value.lon < -180 || value.lon > 180) {
    throw new RouteServiceError(400, 'INVALID_LOCATION', `Provide valid ${name} latitude and longitude coordinates.`);
  }
  if (value.lat < bbox.south || value.lat > bbox.north || value.lon < bbox.west || value.lon > bbox.east) {
    throw new RouteServiceError(422, 'OUTSIDE_SERVICE_AREA', `The ${name} is outside the Pune service area.`);
  }
  return { lat: value.lat, lon: value.lon };
}

function validateInput(input) {
  const origin = parsePoint(input?.origin, 'origin');
  const destination = parsePoint(input?.destination, 'destination');
  if (input?.language !== 'en' && input?.language !== 'hi') {
    throw new RouteServiceError(400, 'UNSUPPORTED_LANGUAGE', 'Walking guidance is available in English or Hindi.');
  }
  const mode = input?.mode == null ? 'pedestrian' : input.mode;
  if (!['pedestrian', 'bicycle', 'auto'].includes(mode)) {
    throw new RouteServiceError(400, 'UNSUPPORTED_TRAVEL_MODE', 'Supported travel modes are pedestrian, bicycle, and auto.');
  }
  return { origin, destination, language: input.language, mode };
}

function getValhallaBaseUrl(configuredUrl) {
  const value = configuredUrl || process.env.VALHALLA_URL;
  if (!value && process.env.NODE_ENV === 'production') {
    throw new RouteServiceError(503, 'ROUTE_NOT_CONFIGURED', 'Walking routes are not configured on this server.');
  }

  const candidate = value || DEFAULT_VALHALLA_URL;
  let url;
  try {
    url = new URL(candidate);
  } catch {
    throw new RouteServiceError(500, 'INVALID_ROUTE_CONFIG', 'The walking route provider URL is invalid.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new RouteServiceError(500, 'INVALID_ROUTE_CONFIG', 'The walking route provider URL is invalid.');
  }
  return url.toString().replace(/\/+$/, '');
}

function decodePolyline6(encoded) {
  if (typeof encoded !== 'string' || encoded.length === 0 || encoded.length > 200000) {
    throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned an invalid route shape.');
  }

  const points = [];
  let index = 0;
  let latitude = 0;
  let longitude = 0;

  const readDelta = () => {
    let result = 0;
    let shift = 0;
    let byte;
    do {
      if (index >= encoded.length || shift > 30) {
        throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned an invalid route shape.');
      }
      byte = encoded.charCodeAt(index++) - 63;
      if (byte < 0 || byte > 63) {
        throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned an invalid route shape.');
      }
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return (result & 1) ? ~(result >> 1) : result >> 1;
  };

  while (index < encoded.length) {
    latitude += readDelta();
    longitude += readDelta();
    const lat = latitude / 1e6;
    const lon = longitude / 1e6;
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned invalid coordinates.');
    }
    points.push(parsePoint({ lat, lon }, 'route point'));
  }
  if (points.length < 2) {
    throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned an incomplete route shape.');
  }
  return points;
}

function buildRoute(trip, mode = 'pedestrian', provider = 'valhalla') {
  if (!trip || !Array.isArray(trip.legs) || trip.legs.length === 0) {
    throw new RouteServiceError(404, 'ROUTE_NOT_FOUND', 'No route was found for this destination.');
  }

  const lengthKm = Number(trip.summary?.length ??
    trip.legs.reduce((total, leg) => total + Number(leg.summary?.length || 0), 0));
  const durationSeconds = Number(trip.summary?.time ??
    trip.legs.reduce((total, leg) => total + Number(leg.summary?.time || 0), 0));
  if (!Number.isFinite(lengthKm) || lengthKm <= 0 ||
      !Number.isFinite(durationSeconds) || durationSeconds < 0) {
    throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned invalid route metrics.');
  }
  const maxRouteMeters = MAX_ROUTE_METERS_BY_MODE[mode] || MAX_ROUTE_METERS_BY_MODE.pedestrian;
  const unroundedDistanceMeters = lengthKm * 1000;
  if (unroundedDistanceMeters > maxRouteMeters) {
    const modeLabel = mode === 'pedestrian' ? 'walking' : mode === 'bicycle' ? 'cycling' : 'driving';
    throw new RouteServiceError(
      422,
      'ROUTE_TOO_LONG',
      `This ${modeLabel} route is longer than ${Math.round(maxRouteMeters / 1000)} kilometers.`,
    );
  }
  const distanceMeters = Math.round(unroundedDistanceMeters);

  const shape = [];
  const maneuvers = [];
  for (const leg of trip.legs) {
    const legShape = decodePolyline6(leg.shape);
    const shapeOffset = shape.length ? shape.length - 1 : 0;
    shape.push(...(shape.length ? legShape.slice(1) : legShape));
    if (!Array.isArray(leg.maneuvers)) {
      throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned invalid maneuvers.');
    }
    for (const maneuver of leg.maneuvers) {
      const instruction = maneuver.instruction;
      const beginShapeIndex = Number(maneuver.begin_shape_index);
      const endShapeIndex = Number(maneuver.end_shape_index);
      let bearingAfter = maneuver.bearing_after == null
        ? null
        : Number(maneuver.bearing_after);
      if (bearingAfter === 360) bearingAfter = 0;
      if (typeof instruction !== 'string' || !instruction.trim() ||
          !Number.isInteger(beginShapeIndex) || beginShapeIndex < 0 ||
          !Number.isInteger(endShapeIndex) || endShapeIndex < beginShapeIndex ||
          endShapeIndex >= legShape.length ||
          (bearingAfter !== null &&
            (!Number.isFinite(bearingAfter) || bearingAfter < 0 || bearingAfter >= 360))) {
        throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned invalid maneuver details.');
      }
      maneuvers.push({
        instruction: instruction.trim(),
        beginShapeIndex: beginShapeIndex + shapeOffset,
        endShapeIndex: endShapeIndex + shapeOffset,
        bearingAfter,
        type: Number.isInteger(maneuver.type) ? maneuver.type : null,
      });
    }
  }
  if (shape.length < 2 || maneuvers.length === 0 ||
      maneuvers.some((maneuver) => maneuver.endShapeIndex >= shape.length)) {
    throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned incomplete walking guidance.');
  }

  const safetyInfo = mode === 'pedestrian'
    ? {
        provider,
        pedestrianPrioritized: provider === 'valhalla',
        sidewalksVerified: false,
        note: provider === 'valhalla'
          ? 'Walkways & sidewalks prioritized via OpenStreetMap; verify crossings and sidewalk continuity locally.'
          : 'Backup route (OSRM); sidewalk and crossing safety information unavailable.',
      }
    : undefined;

  return {
    distanceMeters,
    durationSeconds: Math.round(durationSeconds),
    shape,
    maneuvers,
    ...(safetyInfo ? { safetyInfo } : {}),
  };
}

function summarizeRouteLabel(maneuvers, fallbackIndex) {
  for (const m of maneuvers) {
    const match = m.instruction.match(/\b(?:onto|on|along|toward|towards)\s+([^.,;]+)/i);
    if (match?.[1] && match[1].trim().length >= 3) {
      return `Via ${match[1].trim()}`;
    }
  }
  return fallbackIndex === 0 ? 'Recommended Route' : `Route ${fallbackIndex + 1}`;
}

function formatOsrmInstruction(step, mode, language) {
  const m = step?.maneuver || {};
  const type = String(m.type || '').toLowerCase();
  const modifier = String(m.modifier || '').toLowerCase().replace(/_/g, ' ');
  const road = typeof step?.name === 'string' && step.name.trim() ? step.name.trim() : '';

  if (language === 'hi') {
    const roadHi = road ? ` ${road} पर` : '';
    if (type === 'arrive') return 'आप अपने गंतव्य पर पहुंच गए हैं।';
    if (type === 'depart') return mode === 'pedestrian' ? `आगे चलना शुरू करें${roadHi}।` : `आगे बढ़ें${roadHi}।`;
    if (modifier.includes('uturn')) return `यू-टर्न लें${roadHi}।`;
    if (modifier.includes('slight left')) return `हल्का बाएं मुड़ें${roadHi}।`;
    if (modifier.includes('slight right')) return `हल्का दाएं मुड़ें${roadHi}।`;
    if (modifier.includes('left')) return `बाएं मुड़ें${roadHi}।`;
    if (modifier.includes('right')) return `दाएं मुड़ें${roadHi}।`;
    return `सीधे आगे बढ़ें${roadHi}।`;
  }

  const onto = road ? ` onto ${road}` : '';
  if (type === 'arrive') return 'Arrive at your destination.';
  if (type === 'depart') return mode === 'pedestrian' ? `Walk${onto}.` : `Head${onto}.`;
  if (type === 'roundabout' || type === 'rotary') return `Enter the roundabout${onto}.`;
  if (modifier.includes('uturn')) return `Make a U-turn${onto}.`;
  if (modifier.includes('slight left')) return `Keep left${onto}.`;
  if (modifier.includes('slight right')) return `Keep right${onto}.`;
  if (modifier.includes('sharp left')) return `Turn sharp left${onto}.`;
  if (modifier.includes('sharp right')) return `Turn sharp right${onto}.`;
  if (modifier.includes('left')) return `Turn left${onto}.`;
  if (modifier.includes('right')) return `Turn right${onto}.`;
  return `Continue straight${onto}.`;
}

function osrmManeuverType(step) {
  const m = step?.maneuver || {};
  const type = String(m.type || '').toLowerCase();
  const modifier = String(m.modifier || '').toLowerCase();
  if (type === 'arrive') return 4;
  if (modifier.includes('uturn')) return 12;
  if (modifier.includes('left')) return 15;
  if (modifier.includes('right')) return 10;
  return 1;
}

function osrmRouteToStandard(osrmRoute, mode, language) {
  const shape = decodePolyline6(osrmRoute.geometry);
  const distanceMeters = Math.max(1, Math.round(Number(osrmRoute.distance) || 0));
  const maxRouteMeters = MAX_ROUTE_METERS_BY_MODE[mode] || MAX_ROUTE_METERS_BY_MODE.pedestrian;
  if (distanceMeters > maxRouteMeters) {
    const modeLabel = mode === 'pedestrian' ? 'walking' : mode === 'bicycle' ? 'cycling' : 'driving';
    throw new RouteServiceError(
      422,
      'ROUTE_TOO_LONG',
      `This ${modeLabel} route is longer than ${Math.round(maxRouteMeters / 1000)} kilometers.`,
    );
  }
  const durationSeconds = mode === 'pedestrian'
    ? Math.max(1, Math.round(distanceMeters / 1.35))
    : mode === 'bicycle'
      ? Math.max(1, Math.round(distanceMeters / 4.2))
      : Math.max(1, Math.round(Number(osrmRoute.duration) || distanceMeters / 10));

  const steps = Array.isArray(osrmRoute.legs)
    ? osrmRoute.legs.flatMap((leg) => (Array.isArray(leg.steps) ? leg.steps : []))
    : [];
  const maneuvers = [];
  let cursor = 0;

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const stepPts = typeof step.geometry === 'string' && step.geometry.length > 0
      ? decodePolyline6(step.geometry)
      : [];
    const span = Math.max(0, stepPts.length - 1);
    const beginShapeIndex = Math.min(cursor, shape.length - 1);
    const endShapeIndex = i === steps.length - 1
      ? shape.length - 1
      : Math.min(shape.length - 1, Math.max(beginShapeIndex, beginShapeIndex + span));
    cursor = endShapeIndex;
    const rawBearing = step.maneuver?.bearing_after;
    let bearingAfter = rawBearing == null ? null : Number(rawBearing);
    if (bearingAfter === 360) bearingAfter = 0;
    if (bearingAfter !== null && (!Number.isFinite(bearingAfter) || bearingAfter < 0 || bearingAfter >= 360)) {
      bearingAfter = null;
    }
    maneuvers.push({
      instruction: formatOsrmInstruction(step, mode, language),
      beginShapeIndex,
      endShapeIndex,
      bearingAfter,
      type: osrmManeuverType(step),
    });
  }

  if (maneuvers.length === 0) {
    maneuvers.push({
      instruction: language === 'hi' ? 'गंतव्य की ओर चलें।' : 'Walk toward your destination.',
      beginShapeIndex: 0,
      endShapeIndex: shape.length - 1,
      bearingAfter: null,
      type: 1,
    });
  }

  const safetyInfo = mode === 'pedestrian'
    ? {
        provider: 'osrm',
        pedestrianPrioritized: false,
        sidewalksVerified: false,
        note: 'Backup foot route (OSRM); sidewalk and crossing safety information unavailable.',
      }
    : undefined;

  return {
    distanceMeters,
    durationSeconds,
    shape,
    maneuvers,
    ...(safetyInfo ? { safetyInfo } : {}),
  };
}

function formatRouteList(builtRoutes) {
  const routes = [];
  const seenKeys = new Set();
  for (const built of builtRoutes) {
    const dedupeKey = `${built.distanceMeters}:${built.durationSeconds}:${built.shape.length}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    routes.push({
      id: `route-${routes.length + 1}`,
      ...built,
      summaryLabel: summarizeRouteLabel(built.maneuvers, routes.length),
      tags: [],
    });
  }
  if (routes.length === 0) {
    throw new RouteServiceError(404, 'ROUTE_NOT_FOUND', 'No route was found for this destination.');
  }
  const minDuration = Math.min(...routes.map((r) => r.durationSeconds));
  const minDistance = Math.min(...routes.map((r) => r.distanceMeters));
  for (const r of routes) {
    const tags = [];
    if (r.durationSeconds === minDuration) tags.push('Fastest');
    if (r.distanceMeters === minDistance) tags.push('Shortest');
    if (tags.length === 0) tags.push('Alternative');
    r.tags = tags;
  }
  return { routes };
}

function buildRouteOptions(payload, mode) {
  const candidateTrips = [payload.trip];
  if (Array.isArray(payload.alternates)) {
    for (const alt of payload.alternates) {
      if (alt?.trip?.status === 0) {
        candidateTrips.push(alt.trip);
      }
    }
  }

  const builtRoutes = [];
  for (let i = 0; i < candidateTrips.length; i++) {
    try {
      builtRoutes.push(buildRoute(candidateTrips[i], mode));
    } catch (err) {
      if (i === 0) throw err;
    }
  }
  return formatRouteList(builtRoutes);
}

function createRouteService(options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const minIntervalMs = options.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS;
  const enableOsrmFallback = options.enableOsrmFallback ?? !options.fetchImpl;
  const enableSafePedestrianCosting = options.enableSafePedestrianCosting ?? !options.fetchImpl;
  const enableLandmarks = options.enableLandmarks ?? !options.fetchImpl;
  const landmarkEnricher = options.landmarkService || landmarkService;
  const osrmBaseUrl = (options.osrmUrl || DEFAULT_OSRM_URL).replace(/\/+$/, '');
  let nextRequestAt = 0;

  async function waitForRateLimit() {
    // Recheck after a timer wakes. A late callback must not shorten the next interval.
    while (Date.now() < nextRequestAt) {
      await new Promise(resolve => setTimeout(resolve, nextRequestAt - Date.now()));
    }
    nextRequestAt = Date.now() + minIntervalMs;
  }

  async function fetchOsrmRoutes(request, wantAlternates) {
    const profile = request.mode === 'bicycle' ? 'bicycle' : request.mode === 'auto' ? 'driving' : 'foot';
    const base = profile === 'foot' && !options.osrmUrl
      ? 'https://routing.openstreetmap.de/routed-foot' : osrmBaseUrl;
    await waitForRateLimit();
    const url = `${base}/route/v1/${profile}/${request.origin.lon},${request.origin.lat};${request.destination.lon},${request.destination.lat}` +
      `?overview=full&geometries=polyline6&steps=true&alternatives=${wantAlternates ? 'true' : 'false'}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new RouteServiceError(502, 'ROUTE_PROVIDER_ERROR', 'The backup route provider returned an error.');
      }
      const payload = await response.json();
      if (payload?.code !== 'Ok' || !Array.isArray(payload.routes) || payload.routes.length === 0) {
        throw new RouteServiceError(404, 'ROUTE_NOT_FOUND', 'No route was found for this destination.');
      }
      return payload.routes.slice(0, 3).map((r) => osrmRouteToStandard(r, request.mode, request.language));
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchValhallaTrip(input, alternates = 0, useBlindCosting = true) {
    const request = validateInput(input);
    if (typeof fetchImpl !== 'function') {
      throw new RouteServiceError(503, 'ROUTE_UNAVAILABLE', 'Walking routes are unavailable on this server.');
    }

    const baseUrl = getValhallaBaseUrl(options.valhallaUrl);
    await waitForRateLimit();
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const pedestrianOptions = useBlindCosting
        ? (enableSafePedestrianCosting
            ? {
                type: 'blind',
                walkway_factor: 0.7,
                sidewalk_factor: 0.7,
                alley_factor: 2.0,
                driveway_factor: 5.0,
                use_ferry: 0,
                max_hiking_difficulty: 1,
              }
            : { type: 'blind' })
        : (enableSafePedestrianCosting
            ? {
                walkway_factor: 0.7,
                sidewalk_factor: 0.7,
                alley_factor: 2.0,
                driveway_factor: 5.0,
                use_ferry: 0,
              }
            : null);
      const body = {
        locations: [
          { lat: request.origin.lat, lon: request.origin.lon, type: 'break' },
          { lat: request.destination.lat, lon: request.destination.lon, type: 'break' },
        ],
        costing: request.mode,
        ...(request.mode === 'pedestrian' && pedestrianOptions ? { costing_options: { pedestrian: pedestrianOptions } } : {}),
        ...(alternates > 0 ? { alternates } : {}),
        units: 'kilometers',
        language: request.language === 'en' ? 'en-US' : 'hi-IN',
      };
      const response = await fetchImpl(`${baseUrl}/route`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': USER_AGENT,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!response.ok) {
        if (response.status === 400 && (alternates > 0 || (request.mode === 'pedestrian' && useBlindCosting))) {
          return fetchValhallaTrip(input, 0, false);
        }
        throw new RouteServiceError(502, 'ROUTE_PROVIDER_ERROR', 'The walking route provider returned an error.');
      }
      let payload;
      try {
        payload = await response.json();
      } catch (error) {
        if (timedOut || error?.name === 'AbortError') throw error;
        throw new RouteServiceError(502, 'INVALID_ROUTE_RESPONSE', 'The route provider returned invalid JSON.');
      }
      if (payload?.trip?.status !== 0) {
        throw new RouteServiceError(404, 'ROUTE_NOT_FOUND', 'No walking route was found for this destination.');
      }
      return { payload, mode: request.mode };
    } catch (error) {
      if (error instanceof RouteServiceError) throw error;
      if (timedOut || error?.name === 'AbortError') {
        throw new RouteServiceError(504, 'ROUTE_PROVIDER_TIMEOUT', 'The walking route provider timed out.');
      }
      throw new RouteServiceError(502, 'ROUTE_PROVIDER_UNAVAILABLE', 'The walking route provider could not be reached.');
    } finally {
      clearTimeout(timer);
    }
  }

  async function maybeEnrichLandmarks(route, mode, language) {
    if (!enableLandmarks || mode !== 'pedestrian' || !landmarkEnricher?.enrichRouteWithLandmarks) {
      return route;
    }
    return landmarkEnricher.enrichRouteWithLandmarks(route, language);
  }

  return {
    async getRoute(input) {
      const request = validateInput(input);
      try {
        const { payload, mode } = await fetchValhallaTrip(input, 0, true);
        const built = buildRoute(payload.trip, mode, 'valhalla');
        return maybeEnrichLandmarks(built, mode, request.language);
      } catch (error) {
        if (enableOsrmFallback && error?.code !== 'OUTSIDE_SERVICE_AREA' && error?.code !== 'ROUTE_TOO_LONG' && error?.code !== 'INVALID_LOCATION' && error?.code !== 'UNSUPPORTED_LANGUAGE') {
          const osrmRoutes = await fetchOsrmRoutes(request, false);
          return maybeEnrichLandmarks(osrmRoutes[0], request.mode, request.language);
        }
        throw error;
      }
    },
    async getRoutes(input) {
      const request = validateInput(input);
      try {
        const { payload, mode } = await fetchValhallaTrip(input, 2, true);
        const list = buildRouteOptions(payload, mode);
        if (enableLandmarks && mode === 'pedestrian' && list.routes.length > 0) {
          list.routes[0] = await maybeEnrichLandmarks(list.routes[0], mode, request.language);
        }
        return list;
      } catch (error) {
        if (enableOsrmFallback && error?.code !== 'OUTSIDE_SERVICE_AREA' && error?.code !== 'ROUTE_TOO_LONG' && error?.code !== 'INVALID_LOCATION' && error?.code !== 'UNSUPPORTED_LANGUAGE') {
          const osrmRoutes = await fetchOsrmRoutes(request, true);
          const list = formatRouteList(osrmRoutes);
          if (enableLandmarks && request.mode === 'pedestrian' && list.routes.length > 0) {
            list.routes[0] = await maybeEnrichLandmarks(list.routes[0], request.mode, request.language);
          }
          return list;
        }
        throw error;
      }
    },
  };
}

const routeService = createRouteService();

function createRouteHandler(service = routeService) {
  return async (req, res) => {
    try {
      return res.json(await service.getRoute(req.body || {}));
    } catch (error) {
      const knownError = error instanceof RouteServiceError;
      const status = knownError ? error.status : 502;
      const code = knownError ? error.code : 'ROUTE_REQUEST_FAILED';
      const message = knownError ? error.message : 'Walking route request failed. Please try again.';
      return res.status(status).json({ success: false, error: { code, message } });
    }
  };
}

function createRoutesHandler(service = routeService) {
  return async (req, res) => {
    try {
      return res.json(await service.getRoutes(req.body || {}));
    } catch (error) {
      const knownError = error instanceof RouteServiceError;
      const status = knownError ? error.status : 502;
      const code = knownError ? error.code : 'ROUTE_REQUEST_FAILED';
      const message = knownError ? error.message : 'Route suggestions request failed. Please try again.';
      return res.status(status).json({ success: false, error: { code, message } });
    }
  };
}

module.exports = {
  RouteServiceError,
  createRouteHandler,
  createRoutesHandler,
  createRouteService,
  decodePolyline6,
  routeService,
};
