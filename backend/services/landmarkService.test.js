const assert = require('node:assert/strict');
const test = require('node:test');
const { createLandmarkService } = require('./landmarkService');

test('enriches route maneuvers with nearby OpenStreetMap landmarks', async () => {
  const service = createLandmarkService({
    overpassUrl: 'https://overpass.example/api/interpreter',
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        elements: [
          {
            type: 'node',
            id: 101,
            lat: 18.52105,
            lon: 73.85105,
            tags: { name: 'Central Library', amenity: 'library' },
          },
          {
            type: 'node',
            id: 102,
            lat: 18.52,
            lon: 73.85,
            tags: { entrance: 'main' },
          },
        ],
      }),
    }),
  });

  const route = {
    distanceMeters: 300,
    durationSeconds: 240,
    shape: [
      { lat: 18.52, lon: 73.85 },
      { lat: 18.521, lon: 73.851 },
      { lat: 18.522, lon: 73.852 },
    ],
    maneuvers: [
      { instruction: 'Walk north.', beginShapeIndex: 0, endShapeIndex: 1, bearingAfter: 0, type: 1 },
      { instruction: 'Turn right onto Main Street.', beginShapeIndex: 1, endShapeIndex: 2, bearingAfter: 90, type: 10 },
      { instruction: 'Arrive at your destination.', beginShapeIndex: 2, endShapeIndex: 2, bearingAfter: null, type: 4 },
    ],
  };

  const enriched = await service.enrichRouteWithLandmarks(route, 'en');
  assert.equal(enriched.landmarks.length, 2);
  assert.match(enriched.maneuvers[0].instruction, /Main Entrance/i);
  assert.match(enriched.maneuvers[1].instruction, /Central Library/i);
  assert.equal(enriched.maneuvers[2].instruction, 'Arrive at your destination.');
});

test('falls back gracefully without failing the route when Overpass is unreachable', async () => {
  const service = createLandmarkService({
    fetchImpl: async () => {
      throw new Error('network error');
    },
  });

  const route = {
    distanceMeters: 200,
    durationSeconds: 160,
    shape: [{ lat: 18.52, lon: 73.85 }, { lat: 18.521, lon: 73.851 }],
    maneuvers: [{ instruction: 'Walk north.', beginShapeIndex: 0, endShapeIndex: 1, bearingAfter: 0, type: 1 }],
  };

  const enriched = await service.enrichRouteWithLandmarks(route, 'en');
  assert.deepEqual(enriched.landmarks, []);
  assert.equal(enriched.maneuvers[0].instruction, 'Walk north.');
});

test('a failed Overpass lookup uses only nearby named Photon landmarks at a real turn', async () => {
  const service = createLandmarkService({
    fetchImpl: async url => {
      if (!url.includes('/reverse?')) throw Error('unreachable');
      return { ok: true, json: async () => ({ features: [{
        geometry: { coordinates: [73.851, 18.52] },
        properties: { name: 'Local pharmacy', osm_id: 123, osm_key: 'amenity', osm_value: 'pharmacy' },
      }] }) };
    },
  });
  const route = await service.enrichRouteWithLandmarks({
    shape: [73.85, 73.851, 73.852].map(lon => ({ lat: 18.52, lon })),
    maneuvers: [1, 10, 4].map((type, beginShapeIndex) => ({ type, beginShapeIndex, instruction: 'Turn right.' })),
  });
  assert.equal(route.maneuvers[1].instruction, 'Turn right (near Local pharmacy).');
  assert.equal(route.landmarks.length, 1);
});
