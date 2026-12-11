const assert = require('node:assert/strict');
const test = require('node:test');
const { createNearbyFacilitiesService, createNearbyFacilitiesHandler } = require('./nearbyFacilitiesService');

test('discovers nearby facilities sorted by distance with walking minutes', async () => {
  const service = createNearbyFacilitiesService({
    overpassUrl: 'https://overpass.example/api/interpreter',
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        elements: [
          {
            type: 'node',
            id: 201,
            lat: 18.523,
            lon: 73.853,
            tags: { name: 'City Care Hospital', amenity: 'hospital', 'addr:street': 'MG Road' },
          },
          {
            type: 'node',
            id: 202,
            lat: 18.5205,
            lon: 73.8505,
            tags: { name: 'Metro Clinic', amenity: 'clinic' },
          },
        ],
      }),
    }),
  });

  const results = await service.findNearby({ lat: '18.52', lon: '73.85', category: 'hospital', radius: '2000' });
  assert.equal(results.length, 2);
  assert.equal(results[0].name, 'Metro Clinic');
  assert.equal(results[0].category, 'hospital');
  assert.ok(results[0].distanceMeters < results[1].distanceMeters);
  assert.ok(results[0].estimatedWalkMinutes >= 1);
  assert.equal(results[1].area, 'MG Road');
});

test('validates coordinates and categories before querying Overpass', async () => {
  let calls = 0;
  const service = createNearbyFacilitiesService({
    fetchImpl: async () => {
      calls += 1;
      return { ok: true, json: async () => ({ elements: [] }) };
    },
  });

  await assert.rejects(service.findNearby({ lat: '999', lon: '73.85', category: 'hospital' }), {
    code: 'INVALID_LOCATION',
    status: 400,
  });
  await assert.rejects(service.findNearby({ lat: '18.52', lon: '73.85', category: 'unknown_cat' }), {
    code: 'INVALID_CATEGORY',
    status: 400,
  });
  assert.equal(calls, 0);
});

test('falls back to Photon when Overpass returns HTTP error', async () => {
  const service = createNearbyFacilitiesService({
    overpassUrl: 'https://overpass.example/api/interpreter',
    photonUrl: 'https://photon.example',
    fetchImpl: async (url) => {
      if (String(url).includes('overpass.example')) {
        return { ok: false, status: 503 };
      }
      return {
        ok: true,
        json: async () => ({
          features: [{
            geometry: { coordinates: [73.851, 18.521] },
            properties: { osm_id: 555, osm_type: 'N', name: 'Station ATM', street: 'Station Road' },
          }],
        }),
      };
    },
  });

  const results = await service.findNearby({ lat: 18.52, lon: 73.85, category: 'atm', radius: 1500 });
  assert.equal(results.length, 1);
  assert.equal(results[0].name, 'Station ATM');
  assert.equal(results[0].category, 'atm');

  const handler = createNearbyFacilitiesHandler(service);
  let statusCode = 200;
  let body;
  await handler(
    { query: { lat: 'invalid', lon: '73.85' } },
    { status: (s) => ({ json: (b) => { statusCode = s; body = b; } }), json: (b) => { body = b; } },
  );
  assert.equal(statusCode, 400);
  assert.equal(body.error.code, 'INVALID_LOCATION');
});

test('calculates nearest verified Pune hospital, medical, parking, restroom, food, cafe, and ATM from user location', async () => {
  const { findNearestPuneFacilities } = require('./puneFacilitiesCatalog');
  const userLoc = { lat: 18.5204, lon: 73.8567 };

  for (const cat of ['hospital', 'medical', 'restroom', 'parking', 'restaurant', 'cafe', 'atm']) {
    const matches = findNearestPuneFacilities(userLoc, cat, 5000);
    assert.ok(matches.length >= 1, `expected verified Pune results for ${cat}`);
    for (let i = 1; i < matches.length; i++) {
      assert.ok(matches[i - 1].distanceMeters <= matches[i].distanceMeters);
    }
  }

  const allMatches = findNearestPuneFacilities(userLoc, 'all', 5000);
  const categoriesReturned = new Set(allMatches.map((m) => m.category));
  for (const requiredCat of ['hospital', 'medical', 'restroom', 'parking', 'restaurant', 'cafe', 'atm']) {
    assert.ok(categoriesReturned.has(requiredCat), `expected 'all' near Central Pune to suggest ${requiredCat}`);
  }

  const serviceWithPuneFallback = createNearbyFacilitiesService({
    includePuneCatalog: true,
    overpassUrl: 'https://overpass.example/api/interpreter',
    photonUrl: 'https://photon.example',
    fetchImpl: async () => ({ ok: false, status: 503 }),
  });
  const nearbyHospitals = await serviceWithPuneFallback.findNearby({
    lat: 18.531,
    lon: 73.876,
    category: 'hospital',
    radius: 3000,
  });
  assert.ok(nearbyHospitals.length >= 3);
  assert.equal(nearbyHospitals[0].category, 'hospital');
  assert.ok(nearbyHospitals[0].distanceMeters < 1500);
});
