const test = require('node:test');
const assert = require('node:assert/strict');
const { createPlaceSearchService } = require('./placeSearchService');

test('Pune place search rejects outside candidates and sorts accepted candidates by distance', async () => {
  const feature = (name, lat, lon) => ({
    geometry: { coordinates: [lon, lat] },
    properties: { name, osm_id: name },
  });
  const service = createPlaceSearchService({
    photonUrl: 'https://example.test',
    minIntervalMs: 0,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ features: [
        feature('Toronto', 43.65, -79.38),
        feature('Mumbai', 19.076, 72.8777),
        feature('Farther Pune', 18.55, 73.85),
        feature('Near Pune', 18.521, 73.851),
      ] }),
    }),
  });
  const results = await service.search({ q: 'station', lat: 18.52, lon: 73.85, radius: 50000 });
  assert.deepEqual(results.map((place) => place.name), ['Near Pune', 'Farther Pune']);
});

test('outside Pune origin is rejected before calling provider', async () => {
  let called = false;
  const service = createPlaceSearchService({
    fetchImpl: async () => { called = true; throw new Error('unexpected call'); },
  });
  await assert.rejects(service.search({ q: 'station', lat: 19.076, lon: 72.8777 }), { code: 'OUTSIDE_SERVICE_AREA' });
  assert.equal(called, false);
});
