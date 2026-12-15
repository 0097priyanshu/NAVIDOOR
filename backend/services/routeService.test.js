const assert = require('node:assert/strict');
const test = require('node:test');
const {
  RouteServiceError,
  createRouteHandler,
  createRouteService,
  decodePolyline6,
} = require('./routeService');

const request = {
  origin: { lat: 18.52, lon: 73.85 },
  destination: { lat: 18.522, lon: 73.852 },
  language: 'en',
};
const points = [
  { lat: 18.52, lon: 73.85 },
  { lat: 18.521, lon: 73.851 },
  { lat: 18.522, lon: 73.852 },
];

test('rejects routes outside Pune before contacting providers', async () => {
  let calls = 0;
  const service = createRouteService({
    minIntervalMs: 0,
    fetchImpl: async () => { calls++; return { ok: true, json: async () => valhallaPayload() }; },
  });
  for (const changes of [
    { destination: { lat: 43.65, lon: -79.38 } },
    { destination: { lat: 19.076, lon: 72.8777 } },
    { origin: { lat: 19.076, lon: 72.8777 } },
  ]) {
    await assert.rejects(service.getRoute({ ...request, ...changes }), { code: 'OUTSIDE_SERVICE_AREA', status: 422 });
  }
  assert.equal(calls, 0);
  await service.getRoute(request);
  assert.equal(calls, 1);
});

function encodeSigned(value) {
  let encoded = value < 0 ? ~(value << 1) : value << 1;
  let output = '';
  while (encoded >= 0x20) {
    output += String.fromCharCode((0x20 | (encoded & 0x1f)) + 63);
    encoded >>= 5;
  }
  return output + String.fromCharCode(encoded + 63);
}

function encodePolyline6(shape) {
  let previousLat = 0;
  let previousLon = 0;
  let encoded = '';
  for (const point of shape) {
    const lat = Math.round(point.lat * 1e6);
    const lon = Math.round(point.lon * 1e6);
    encoded += encodeSigned(lat - previousLat);
    encoded += encodeSigned(lon - previousLon);
    previousLat = lat;
    previousLon = lon;
  }
  return encoded;
}

function valhallaPayload(lengthKm = 0.3) {
  return {
    trip: {
      status: 0,
      summary: { length: lengthKm, time: 240 },
      legs: [{
        shape: encodePolyline6(points),
        summary: { length: lengthKm, time: 240 },
        maneuvers: [
          { instruction: 'Walk north.', begin_shape_index: 0, end_shape_index: 1, bearing_after: 0 },
          { instruction: 'Turn right.', begin_shape_index: 1, end_shape_index: 2 },
        ],
      }],
    },
  };
}

test('requests blind pedestrian route and returns decoded polyline6 guidance', async () => {
  let requestUrl;
  let requestOptions;
  const service = createRouteService({
    valhallaUrl: 'https://valhalla.example/',
    minIntervalMs: 0,
    fetchImpl: async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return { ok: true, json: async () => valhallaPayload() };
    },
  });

  const result = await service.getRoute({ ...request, language: 'hi' });

  assert.equal(requestUrl, 'https://valhalla.example/route');
  assert.equal(requestOptions.method, 'POST');
  assert.match(requestOptions.headers['User-Agent'], /^NAVIDOOR\//);
  assert.deepEqual(JSON.parse(requestOptions.body), {
    locations: [
      { lat: 18.52, lon: 73.85, type: 'break' },
      { lat: 18.522, lon: 73.852, type: 'break' },
    ],
    costing: 'pedestrian',
    costing_options: { pedestrian: { type: 'blind' } },
    units: 'kilometers',
    language: 'hi-IN',
  });
  assert.equal(result.distanceMeters, 300);
  assert.equal(result.durationSeconds, 240);
  assert.deepEqual(result.shape, points);
  assert.deepEqual(result.maneuvers, [
    { instruction: 'Walk north.', beginShapeIndex: 0, endShapeIndex: 1, bearingAfter: 0, type: null },
    { instruction: 'Turn right.', beginShapeIndex: 1, endShapeIndex: 2, bearingAfter: null, type: null },
  ]);
  assert.deepEqual(decodePolyline6(encodePolyline6(points)), points);
});

test('validates route coordinates and supported languages before contacting Valhalla', async () => {
  let calls = 0;
  const service = createRouteService({
    minIntervalMs: 0,
    fetchImpl: async () => {
      calls += 1;
      throw new Error('must not fetch');
    },
  });

  await assert.rejects(service.getRoute({ ...request, origin: { lat: 91, lon: 73 } }), {
    code: 'INVALID_LOCATION', status: 400,
  });
  await assert.rejects(service.getRoute({ ...request, language: 'mr' }), {
    code: 'UNSUPPORTED_LANGUAGE', status: 400,
  });
  assert.equal(calls, 0);
});

test('rate-limits separate Valhalla requests and maps English to en-US', async () => {
  const starts = [];
  const service = createRouteService({
    valhallaUrl: 'https://valhalla.example',
    minIntervalMs: 20,
    fetchImpl: async (_url, options) => {
      starts.push(Date.now());
      assert.equal(JSON.parse(options.body).language, 'en-US');
      return { ok: true, json: async () => valhallaPayload() };
    },
  });

  await Promise.all([
    service.getRoute(request),
    service.getRoute({ ...request, destination: { lat: 18.523, lon: 73.853 } }),
  ]);
  assert.equal(starts.length, 2);
  assert.ok(starts[1] - starts[0] >= 15);
});

test('rejects routes longer than 10 km and reports missing routes clearly', async () => {
  const tooLong = createRouteService({
    valhallaUrl: 'https://valhalla.example',
    minIntervalMs: 0,
    fetchImpl: async () => ({ ok: true, json: async () => valhallaPayload(10.01) }),
  });
  await assert.rejects(tooLong.getRoute(request), { code: 'ROUTE_TOO_LONG', status: 422 });

  const missing = createRouteService({
    valhallaUrl: 'https://valhalla.example',
    minIntervalMs: 0,
    fetchImpl: async () => ({ ok: true, json: async () => ({ trip: { status: 442 } }) }),
  });
  await assert.rejects(missing.getRoute(request), { code: 'ROUTE_NOT_FOUND', status: 404 });
});

test('applies the upstream timeout and returns structured route errors', async () => {
  const slow = createRouteService({
    valhallaUrl: 'https://valhalla.example',
    minIntervalMs: 0,
    timeoutMs: 10,
    fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    }),
  });
  await assert.rejects(slow.getRoute(request), { code: 'ROUTE_PROVIDER_TIMEOUT', status: 504 });

  const handler = createRouteHandler({
    getRoute: async () => {
      throw new RouteServiceError(400, 'INVALID_LOCATION', 'Provide valid coordinates.');
    },
  });
  const response = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  await handler({ body: {} }, response);
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, {
    success: false,
    error: { code: 'INVALID_LOCATION', message: 'Provide valid coordinates.' },
  });
});

test('supports bicycle and auto travel modes and validates mode parameter', async () => {
  const sentBodies = [];
  const service = createRouteService({
    valhallaUrl: 'https://valhalla.example',
    minIntervalMs: 0,
    fetchImpl: async (_url, options) => {
      sentBodies.push(JSON.parse(options.body));
      return { ok: true, json: async () => valhallaPayload(25) };
    },
  });

  const driveRoute = await service.getRoute({ ...request, mode: 'auto' });
  assert.equal(driveRoute.distanceMeters, 25000);
  assert.equal(sentBodies[0].costing, 'auto');
  assert.equal(sentBodies[0].costing_options, undefined);

  await service.getRoute({ ...request, mode: 'bicycle' });
  assert.equal(sentBodies[1].costing, 'bicycle');

  await assert.rejects(service.getRoute({ ...request, mode: 'teleport' }), {
    code: 'UNSUPPORTED_TRAVEL_MODE', status: 400,
  });
});

test('getRoutes requests alternates from Valhalla and tags Fastest and Shortest routes', async () => {
  let requestedAlternates;
  const service = createRouteService({
    valhallaUrl: 'https://valhalla.example',
    minIntervalMs: 0,
    fetchImpl: async (_url, options) => {
      requestedAlternates = JSON.parse(options.body).alternates;
      return {
        ok: true,
        json: async () => ({
          trip: {
            status: 0,
            summary: { length: 1.2, time: 600 },
            legs: [{
              shape: encodePolyline6(points),
              summary: { length: 1.2, time: 600 },
              maneuvers: [
                { instruction: 'Walk north onto MG Road.', begin_shape_index: 0, end_shape_index: 2 },
              ],
            }],
          },
          alternates: [
            {
              trip: {
                status: 0,
                summary: { length: 1.0, time: 720 },
                legs: [{
                  shape: encodePolyline6(points),
                  summary: { length: 1.0, time: 720 },
                  maneuvers: [
                    { instruction: 'Turn left onto FC Road.', begin_shape_index: 0, end_shape_index: 2 },
                  ],
                }],
              },
            },
          ],
        }),
      };
    },
  });

  const result = await service.getRoutes(request);
  assert.equal(requestedAlternates, 2);
  assert.equal(result.routes.length, 2);
  assert.deepEqual(result.routes[0].tags, ['Fastest']);
  assert.equal(result.routes[0].summaryLabel, 'Via MG Road');
  assert.deepEqual(result.routes[1].tags, ['Shortest']);
  assert.equal(result.routes[1].summaryLabel, 'Via FC Road');
});

test('normalizes bearing_after=360 and falls back to OSRM when Valhalla fails', async () => {
  const service360 = createRouteService({
    valhallaUrl: 'https://valhalla.example',
    minIntervalMs: 0,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        trip: {
          status: 0,
          summary: { length: 0.3, time: 240 },
          legs: [{
            shape: encodePolyline6(points),
            summary: { length: 0.3, time: 240 },
            maneuvers: [
              { instruction: 'Walk north.', begin_shape_index: 0, end_shape_index: 2, bearing_after: 360 },
            ],
          }],
        },
      }),
    }),
  });
  const res360 = await service360.getRoute(request);
  assert.equal(res360.maneuvers[0].bearingAfter, 0);

  const osrmService = createRouteService({
    valhallaUrl: 'https://valhalla.example',
    osrmUrl: 'https://osrm.example',
    enableOsrmFallback: true,
    minIntervalMs: 0,
    fetchImpl: async (url) => {
      if (String(url).startsWith('https://valhalla.example')) {
        return { ok: false, status: 503 };
      }
      return {
        ok: true,
        json: async () => ({
          code: 'Ok',
          routes: [
            {
              distance: 600,
              duration: 60,
              geometry: encodePolyline6(points),
              legs: [{
                steps: [
                  { name: 'MG Road', geometry: encodePolyline6(points.slice(0, 2)), maneuver: { type: 'depart', modifier: 'straight', bearing_after: 45 } },
                  { name: '', geometry: encodePolyline6(points.slice(1)), maneuver: { type: 'arrive', bearing_after: 0 } },
                ],
              }],
            },
          ],
        }),
      };
    },
  });
  const fallbackResult = await osrmService.getRoutes(request);
  assert.equal(fallbackResult.routes.length, 1);
  assert.equal(fallbackResult.routes[0].distanceMeters, 600);
  assert.ok(fallbackResult.routes[0].durationSeconds >= 400);
  assert.equal(fallbackResult.routes[0].shape.length, 3);
  assert.equal(fallbackResult.routes[0].maneuvers[0].instruction, 'Walk onto MG Road.');
  assert.equal(fallbackResult.routes[0].safetyInfo?.provider, 'osrm');
  assert.equal(fallbackResult.routes[0].safetyInfo?.pedestrianPrioritized, false);
});

test('sends safe pedestrian walkway/sidewalk costing options and exposes transparent safetyInfo', async () => {
  let capturedBody;
  const service = createRouteService({
    valhallaUrl: 'https://valhalla.example',
    enableSafePedestrianCosting: true,
    enableLandmarks: false,
    minIntervalMs: 0,
    fetchImpl: async (_url, options) => {
      capturedBody = JSON.parse(options.body);
      return { ok: true, json: async () => valhallaPayload() };
    },
  });

  const route = await service.getRoute(request);
  assert.equal(capturedBody.costing, 'pedestrian');
  assert.equal(capturedBody.costing_options.pedestrian.walkway_factor, 0.7);
  assert.equal(capturedBody.costing_options.pedestrian.sidewalk_factor, 0.7);
  assert.equal(capturedBody.costing_options.pedestrian.use_ferry, 0);
  assert.equal(route.safetyInfo?.provider, 'valhalla');
  assert.equal(route.safetyInfo?.pedestrianPrioritized, true);
  assert.equal(route.safetyInfo?.sidewalksVerified, false);
});

test('Valhalla and OSRM reject a detour outside Pune with both endpoints inside', async () => {
  const geometry = encodePolyline6([request.origin, { lat: 19.076, lon: 72.8777 }, request.destination]);
  for (const osrm of [false, true]) {
    let calls = 0;
    const service = createRouteService({
      minIntervalMs: 0, enableOsrmFallback: true,
      fetchImpl: async (url) => {
        calls++;
        if (String(url).includes('project-osrm')) {
          return Response.json({ code: 'Ok', routes: [{ geometry, distance: 300, duration: 220 }] });
        }
        if (osrm) return new Response('', { status: 503 });
        const payload = valhallaPayload();
        payload.trip.legs[0].shape = geometry;
        return Response.json(payload);
      },
    });
    await assert.rejects(service.getRoute(request), { status: 422, code: 'OUTSIDE_SERVICE_AREA' });
    assert.equal(calls, osrm ? 2 : 1);
  }
});
