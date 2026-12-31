const { findNearestPuneFacilities, isInPuneRegion } = require('./puneFacilitiesCatalog');

const DEFAULT_OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const DEFAULT_PHOTON_URL = 'https://photon.komoot.io';
const USER_AGENT = 'NAVIDOOR/1.0 (https://github.com/rahulYUV/NAVIDOOR; nearby facilities)';
const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_RADIUS_METERS = 1500;
const MAX_RADIUS_METERS = 10000;
const { nearbyResultCap: MAX_FACILITIES } = require('../../frontend/src/services/navigation/puneServiceArea.json');
const CACHE_TTL_MS = 60000;
const MAX_CACHE_ENTRIES = 150;

const FACILITY_FILTERS = {
  hospital: {
    label: 'Hospital',
    photonQuery: 'hospital',
    ql: (r, lat, lon) => `nwr(around:${r},${lat},${lon})["amenity"~"^(hospital|clinic)$"];`,
  },
  medical: {
    label: 'Medical Facility',
    photonQuery: 'pharmacy clinic',
    ql: (r, lat, lon) => `nwr(around:${r},${lat},${lon})["amenity"~"^(pharmacy|doctors|dentist|clinic|hospital)$"];nwr(around:${r},${lat},${lon})["healthcare"];`,
  },
  restroom: {
    label: 'Restroom',
    photonQuery: 'public toilet',
    ql: (r, lat, lon) => `nwr(around:${r},${lat},${lon})["amenity"="toilets"];`,
  },
  parking: {
    label: 'Parking Area',
    photonQuery: 'parking',
    ql: (r, lat, lon) => `nwr(around:${r},${lat},${lon})["amenity"="parking"];`,
  },
  restaurant: {
    label: 'Restaurant',
    photonQuery: 'restaurant',
    ql: (r, lat, lon) => `nwr(around:${r},${lat},${lon})["amenity"="restaurant"];`,
  },
  cafe: {
    label: 'Cafe',
    photonQuery: 'cafe',
    ql: (r, lat, lon) => `nwr(around:${r},${lat},${lon})["amenity"="cafe"];`,
  },
  atm: {
    label: 'ATM / Bank',
    photonQuery: 'atm bank',
    ql: (r, lat, lon) => `nwr(around:${r},${lat},${lon})["amenity"~"^(atm|bank)$"];`,
  },
  bus_stop: {
    label: 'Bus Stop',
    photonQuery: 'bus stop',
    ql: (r, lat, lon) => `nwr(around:${r},${lat},${lon})["highway"="bus_stop"];nwr(around:${r},${lat},${lon})["amenity"="bus_station"];nwr(around:${r},${lat},${lon})["public_transport"="platform"]["bus"="yes"];`,
  },
  metro: {
    label: 'Metro Station',
    photonQuery: 'metro station',
    ql: (r, lat, lon) => `nwr(around:${r},${lat},${lon})["station"="subway"];nwr(around:${r},${lat},${lon})["railway"="subway_entrance"];`,
  },
  railway_station: {
    label: 'Railway Station',
    photonQuery: 'railway station',
    ql: (r, lat, lon) => `nwr(around:${r},${lat},${lon})["railway"~"^(station|halt|subway_entrance)$"];`,
  },
  public_building: {
    label: 'Public Building',
    photonQuery: 'library post office town hall',
    ql: (r, lat, lon) => `nwr(around:${r},${lat},${lon})["amenity"~"^(townhall|post_office|library|police|courthouse|community_centre|public_building)$"];nwr(around:${r},${lat},${lon})["building"="public"];`,
  },
};

class NearbyFacilitiesError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'NearbyFacilitiesError';
    this.status = status;
    this.code = code;
  }
}

function parseCoordinate(value, name, min, max) {
  if ((typeof value !== 'string' && typeof value !== 'number') || String(value).trim() === '') {
    throw new NearbyFacilitiesError(400, 'INVALID_LOCATION', `A valid ${name} coordinate is required.`);
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new NearbyFacilitiesError(400, 'INVALID_LOCATION', `The ${name} coordinate is out of range.`);
  }
  return num;
}

function validateInput(input) {
  const lat = parseCoordinate(input?.lat, 'latitude', -90, 90);
  const lon = parseCoordinate(input?.lon, 'longitude', -180, 180);
  const categoryRaw = typeof input?.category === 'string' && input.category.trim() ? input.category.trim().toLowerCase() : 'all';
  if (categoryRaw !== 'all' && !FACILITY_FILTERS[categoryRaw]) {
    throw new NearbyFacilitiesError(400, 'INVALID_CATEGORY', 'Unsupported nearby facility category.');
  }
  const radiusRaw = input?.radius == null || String(input.radius).trim() === '' ? DEFAULT_RADIUS_METERS : Number(input.radius);
  if (!Number.isFinite(radiusRaw) || radiusRaw < 200 || radiusRaw > MAX_RADIUS_METERS) {
    throw new NearbyFacilitiesError(400, 'INVALID_RADIUS', 'Radius must be between 200 and 10000 meters.');
  }
  return { lat, lon, category: categoryRaw, radiusMeters: Math.round(radiusRaw) };
}

function distanceMeters(aLat, aLon, bLat, bLon) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

function inferCategoryFromTags(tags = {}, requestedCategory = 'all') {
  if (requestedCategory !== 'all') return requestedCategory;
  const amenity = String(tags.amenity || '').toLowerCase();
  if (amenity === 'hospital' || amenity === 'clinic') return 'hospital';
  if (amenity === 'pharmacy' || amenity === 'doctors' || amenity === 'dentist' || tags.healthcare) return 'medical';
  if (amenity === 'toilets') return 'restroom';
  if (amenity === 'parking') return 'parking';
  if (amenity === 'restaurant') return 'restaurant';
  if (amenity === 'cafe') return 'cafe';
  if (amenity === 'atm' || amenity === 'bank') return 'atm';
  if (tags.highway === 'bus_stop' || amenity === 'bus_station' || tags.public_transport === 'platform') return 'bus_stop';
  if (tags.station === 'subway' || tags.railway === 'subway_entrance') return 'metro';
  if (tags.railway === 'station' || tags.railway === 'halt' || tags.railway === 'subway_entrance') return 'railway_station';
  return 'public_building';
}

function formatOsmAddress(tags = {}) {
  const parts = [
    [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ').trim(),
    tags['addr:suburb'] || tags['addr:neighbourhood'] || tags['addr:city'] || '',
  ].filter(Boolean);
  return parts.join(', ');
}

function createNearbyFacilitiesService(options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const overpassUrl = (options.overpassUrl || process.env.OVERPASS_URL || DEFAULT_OVERPASS_URL).replace(/\/+$/, '');
  const photonUrl = (options.photonUrl || process.env.PHOTON_URL || DEFAULT_PHOTON_URL).replace(/\/+$/, '');
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const includePuneCatalog = options.includePuneCatalog ?? (!options.fetchImpl && !options.overpassUrl && !options.photonUrl);
  const cache = new Map();

  function pruneCache(now) {
    for (const [key, entry] of cache) {
      if (entry.expiresAt <= now) cache.delete(key);
    }
    while (cache.size >= MAX_CACHE_ENTRIES) {
      cache.delete(cache.keys().next().value);
    }
  }

  async function queryOverpass({ lat, lon, category, radiusMeters }) {
    const categoriesToQuery = category === 'all' ? Object.keys(FACILITY_FILTERS) : [category];
    const bodyClauses = categoriesToQuery
      .map((cat) => FACILITY_FILTERS[cat].ql(radiusMeters, lat.toFixed(6), lon.toFixed(6)))
      .join('');
    const ql = `[out:json][timeout:7];(${bodyClauses});out center 60;`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(overpassUrl, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': USER_AGENT,
        },
        body: `data=${encodeURIComponent(ql)}`,
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new NearbyFacilitiesError(502, 'FACILITIES_PROVIDER_ERROR', 'Nearby facilities service returned an error.');
      }
      const json = await response.json();
      if (!Array.isArray(json?.elements)) throw new Error('Invalid Overpass response');
      const elements = json.elements;
      const seen = new Set();
      const list = [];

      for (const el of elements) {
        const elLat = el.lat ?? el.center?.lat;
        const elLon = el.lon ?? el.center?.lon;
        if (typeof elLat !== 'number' || typeof elLon !== 'number') continue;
        const tags = el.tags || {};
        const cat = inferCategoryFromTags(tags, category);
        const catMeta = FACILITY_FILTERS[cat] || { label: 'Facility' };
        const name = (typeof tags.name === 'string' && tags.name.trim())
          ? tags.name.trim()
          : (typeof tags.operator === 'string' && tags.operator.trim())
            ? `${tags.operator.trim()} ${catMeta.label}`
            : catMeta.label;
        const dist = distanceMeters(lat, lon, elLat, elLon);
        if (!isInPuneRegion(elLat, elLon) || dist > radiusMeters) continue;

        const dedupeKey = `${cat}|${name.toLowerCase()}|${elLat.toFixed(4)},${elLon.toFixed(4)}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        list.push({
          id: `${el.type || 'osm'}-${el.id}`,
          name,
          category: cat,
          categoryLabel: catMeta.label,
          area: formatOsmAddress(tags) || catMeta.label,
          lat: elLat,
          lon: elLon,
          distanceMeters: dist,
          estimatedWalkMinutes: Math.max(1, Math.round(dist / 78)),
          wheelchair: tags.wheelchair || null,
        });
      }

      list.sort((a, b) => a.distanceMeters - b.distanceMeters);
      return list.slice(0, MAX_FACILITIES);
    } finally {
      clearTimeout(timer);
    }
  }

  async function queryPhotonFallback({ lat, lon, category, radiusMeters }) {
    const filter = FACILITY_FILTERS[category === 'all' ? 'hospital' : category];
    if (!filter) return [];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const url = `${photonUrl}/api?q=${encodeURIComponent(filter.photonQuery)}&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}&limit=15`;
      const response = await fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'application/geo+json, application/json', 'User-Agent': USER_AGENT },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Photon unavailable');
      const payload = await response.json();
      if (!Array.isArray(payload?.features)) throw new Error('Invalid Photon response');
      const features = payload.features;
      const items = [];
      for (let i = 0; i < features.length; i++) {
        const f = features[i];
        const coords = f?.geometry?.coordinates;
        const props = f?.properties || {};
        if (category === 'metro' && !(
          (props.osm_key === 'railway' && ['station', 'subway_entrance'].includes(props.osm_value)) ||
          (props.osm_key === 'building' && ['transportation', 'train_station'].includes(props.osm_value))
        )) continue;
        if (!Array.isArray(coords) || coords.length < 2) continue;
        const fLon = Number(coords[0]);
        const fLat = Number(coords[1]);
        const name = (typeof props.name === 'string' && props.name.trim()) ? props.name.trim() : null;
        if (!name || !Number.isFinite(fLat) || !Number.isFinite(fLon)) continue;
        const dist = distanceMeters(lat, lon, fLat, fLon);
        if (!isInPuneRegion(fLat, fLon) || dist > radiusMeters) continue;
        const cat = category === 'all' ? 'hospital' : category;
        const area = [props.street, props.suburb, props.city].filter(Boolean).join(', ') || filter.label;
        items.push({
          id: props.osm_id != null ? `${props.osm_type || 'osm'}-${props.osm_id}` : `photon-${i}-${fLat}-${fLon}`,
          name,
          category: cat,
          categoryLabel: filter.label,
          area,
          lat: fLat,
          lon: fLon,
          distanceMeters: dist,
          estimatedWalkMinutes: Math.max(1, Math.round(dist / 78)),
          wheelchair: null,
        });
      }
      items.sort((a, b) => a.distanceMeters - b.distanceMeters);
      return items.slice(0, MAX_FACILITIES);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async findNearby(input) {
      const req = validateInput(input);
      if (!isInPuneRegion(req.lat, req.lon)) {
        return { status: 'outside_service_area', places: [], source: null };
      }
      if (typeof fetchImpl !== 'function') {
        return { status: 'unavailable', places: [], source: null };
      }
      const cacheKey = `${req.category}|${req.lat}|${req.lon}|${req.radiusMeters}`;
      const now = Date.now();
      const cached = cache.get(cacheKey);
      if (cached && cached.expiresAt > now) {
        return { ...cached.result, places: cached.result.places.map((r) => ({ ...r })) };
      }

      let results = [];
      let source = 'overpass';
      let overpassSucceeded = false;
      const puneFallback = (includePuneCatalog && isInPuneRegion(req.lat, req.lon))
        ? findNearestPuneFacilities({ lat: req.lat, lon: req.lon }, req.category, req.radiusMeters, MAX_FACILITIES)
          .filter((place) => isInPuneRegion(place.lat, place.lon))
        : [];

      try {
        results = await queryOverpass(req);
        overpassSucceeded = true;
      } catch {
        try {
          results = await queryPhotonFallback(req);
          source = 'photon';
        } catch {
          if (puneFallback.length) {
            return { status: 'ok', places: puneFallback, source: 'local' };
          }
          return { status: 'unavailable', places: [], source: null };
        }
      }

      if (overpassSucceeded && results.length === 0) {
        try {
          results = await queryPhotonFallback(req);
          source = 'photon';
        } catch {
          source = 'overpass';
        }
      }

      if (!overpassSucceeded && results.length === 0 && puneFallback.length) {
        return { status: 'ok', places: puneFallback, source: 'local' };
      }
      const result = { status: results.length ? 'ok' : 'empty', places: results, source };
      pruneCache(Date.now());
      cache.set(cacheKey, { result, expiresAt: Date.now() + CACHE_TTL_MS });
      return { ...result, places: results.map((r) => ({ ...r })) };
    },
  };
}

const nearbyFacilitiesService = createNearbyFacilitiesService();

function createNearbyFacilitiesHandler(service = nearbyFacilitiesService) {
  return async (req, res) => {
    try {
      const result = await service.findNearby(req.query || {});
      return res.json(result);
    } catch (error) {
      const known = error instanceof NearbyFacilitiesError;
      const status = known ? error.status : 502;
      const code = known ? error.code : 'NEARBY_SEARCH_FAILED';
      const message = known ? error.message : 'Nearby facilities search failed. Please try again.';
      return res.status(status).json({ success: false, error: { code, message } });
    }
  };
}

module.exports = {
  FACILITY_FILTERS,
  NearbyFacilitiesError,
  createNearbyFacilitiesHandler,
  createNearbyFacilitiesService,
  nearbyFacilitiesService,
};
