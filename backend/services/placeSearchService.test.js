const assert = require('node:assert/strict');
const test = require('node:test');
const {
  PlaceSearchError,
  createPlaceSearchHandler,
  createPlaceSearchService,
} = require('./placeSearchService');

const request = { q: 'pharmacy', lat: '18.52', lon: '73.85' };

function feature(id, name, coordinates, properties = {}) {
  return {
    type: 'Feature',
    properties: { osm_id: id, osm_type: 'N', name, city: 'Pune', ...properties },
    geometry: { type: 'Point', coordinates },
  };
}

test('maps Photon GeoJSON to at most three local results without lang', async () => {
  let requestUrl;
  let requestOptions;
  const service = createPlaceSearchService({
    photonUrl: 'https://photon.example/',
    minIntervalMs: 0,
    fetchImpl: async (url, options) => {
      requestUrl = new URL(url);
      requestOptions = options;
      return {
        ok: true,
        json: async () => ({
          type: 'FeatureCollection',
          features: [
            feature(1, 'Central Pharmacy', [73.85, 18.52]),
            feature(2, 'West Pharmacy', [73.86, 18.52]),
            feature(3, 'North Pharmacy', [73.85, 18.53]),
            feature(4, 'Ignored Pharmacy', [73.85, 18.54]),
          ],
        }),
      };
    },
  });

  const results = await service.search(request);

  assert.equal(requestUrl.pathname, '/api');
  assert.equal(requestUrl.searchParams.get('q'), 'pharmacy');
  assert.equal(requestUrl.searchParams.get('lat'), '18.52');
  assert.equal(requestUrl.searchParams.get('lon'), '73.85');
  assert.equal(requestUrl.searchParams.get('limit'), '15');
  assert.equal(requestUrl.searchParams.has('lang'), false);
  assert.match(requestOptions.headers['User-Agent'], /^NAVIDOOR\//);
  assert.equal(results.length, 3);
  assert.deepEqual(results[0], {
    id: 'N-1',
    name: 'Central Pharmacy',
    area: 'Pune',
    lat: 18.52,
    lon: 73.85,
    distanceMeters: 0,
  });
  assert.ok(results[1].distanceMeters > 1000 && results[1].distanceMeters < 1200);
});

test('discards a Toronto match for a Pune origin and keeps nearby Photon results', async () => {
  let requestUrl;
  const service = createPlaceSearchService({
    photonUrl: 'https://photon.example',
    minIntervalMs: 0,
    fetchImpl: async (url) => {
      requestUrl = new URL(url);
      return {
        ok: true,
        json: async () => ({
          features: [
            feature(1, 'Pune Pharmacy', [73.857, 18.521]),
            feature(2, 'Toronto Pharmacy', [-79.2966, 43.7258], { city: 'Toronto' }),
            feature(3, 'Nearby Clinic', [73.86, 18.522]),
          ],
        }),
      };
    },
  });

  const results = await service.search({ q: 'pharmacy', lat: '18.5204', lon: '73.8567' });

  assert.equal(requestUrl.searchParams.get('limit'), '15');
  assert.deepEqual(results.map((result) => result.name), ['Pune Pharmacy', 'Nearby Clinic']);
  assert.ok(results.every((result) => result.distanceMeters <= 10000));
});

test('validates query and coordinates before contacting Photon', async () => {
  let calls = 0;
  const service = createPlaceSearchService({
    minIntervalMs: 0,
    fetchImpl: async () => {
      calls += 1;
      throw new Error('must not fetch');
    },
  });

  await assert.rejects(service.search({ ...request, q: ' ' }), { code: 'INVALID_QUERY', status: 400 });
  await assert.rejects(service.search({ ...request, lat: '91' }), { code: 'INVALID_LOCATION', status: 400 });
  await assert.rejects(service.search({ ...request, lon: '181' }), { code: 'INVALID_LOCATION', status: 400 });
  assert.equal(calls, 0);
});

test('caches identical searches briefly and rate-limits distinct upstream requests', async () => {
  const requestTimes = [];
  const service = createPlaceSearchService({
    photonUrl: 'https://photon.example',
    minIntervalMs: 20,
    cacheTtlMs: 1000,
    fetchImpl: async () => {
      requestTimes.push(Date.now());
      return { ok: true, json: async () => ({ features: [] }) };
    },
  });

  await service.search(request);
  await service.search(request);
  await service.search({ ...request, lat: '18.520001' });
  await service.search({ ...request, q: 'clinic' });

  assert.equal(requestTimes.length, 3);
  assert.ok(requestTimes[1] - requestTimes[0] >= 15);
  assert.ok(requestTimes[2] - requestTimes[1] >= 15);
});

test('returns a clear timeout error when Photon exceeds the timeout', async () => {
  const service = createPlaceSearchService({
    photonUrl: 'https://photon.example',
    minIntervalMs: 0,
    timeoutMs: 10,
    fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    }),
  });

  await assert.rejects(service.search(request), { code: 'PLACE_PROVIDER_TIMEOUT', status: 504 });
});

test('returns structured JSON errors from the route handler', async () => {
  const handler = createPlaceSearchHandler({
    search: async () => {
      throw new PlaceSearchError(400, 'INVALID_QUERY', 'Provide a valid place query.');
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

  await handler({ query: {} }, response);

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, {
    success: false,
    error: { code: 'INVALID_QUERY', message: 'Provide a valid place query.' },
  });
});

test('returns 404 when no Photon results are within 10 km', async () => {
  const handler = createPlaceSearchHandler({ search: async () => [] });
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

  await handler({ query: {} }, response);

  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.body, {
    success: false,
    error: { code: 'NO_NEARBY_PLACE_FOUND', message: 'No nearby place found.' },
  });
});

test('supports custom search radius and street address fallback when name is absent', async () => {
  const service = createPlaceSearchService({
    photonUrl: 'https://photon.example',
    minIntervalMs: 0,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        features: [
          {
            type: 'Feature',
            properties: { osm_id: 10, osm_type: 'W', street: 'FC Road', housenumber: '42', city: 'Pune' },
            geometry: { type: 'Point', coordinates: [73.85, 18.65] }, // ~14.4 km north
          },
        ],
      }),
    }),
  });

  const defaultRadiusResults = await service.search(request);
  assert.equal(defaultRadiusResults.length, 0);

  const extendedResults = await service.search({ ...request, radius: '20000' });
  assert.equal(extendedResults.length, 1);
  assert.equal(extendedResults[0].name, '42 FC Road');

  await assert.rejects(service.search({ ...request, radius: '100' }), {
    code: 'INVALID_RADIUS', status: 400,
  });
});
