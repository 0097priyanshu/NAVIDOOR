const DEFAULT_PHOTON_URL = 'https://photon.komoot.io';
const { bbox, defaultSearchRadiusMeters, providerTimeoutMs } = require('../../frontend/src/services/navigation/puneServiceArea.json');
const USER_AGENT = 'NAVIDOOR/1.0 (https://github.com/rahulYUV/NAVIDOOR; place search)';
const MAX_PROVIDER_RESULTS = 15;
const MAX_RESULTS = 3;
const MAX_DISTANCE_METERS = defaultSearchRadiusMeters;
const MAX_RADIUS_METERS = 50000;
const DEFAULT_TIMEOUT_MS = providerTimeoutMs;
const DEFAULT_CACHE_TTL_MS = 30000;
const DEFAULT_MIN_INTERVAL_MS = 1000;
const MAX_CACHE_ENTRIES = 200;

class PlaceSearchError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'PlaceSearchError';
    this.status = status;
    this.code = code;
  }
}

function parseCoordinates(value, name, min, max) {
  if ((typeof value !== 'string' && typeof value !== 'number') || String(value).trim() === '') {
    throw new PlaceSearchError(400, 'INVALID_LOCATION', `A valid ${name} coordinate is required.`);
  }
  const coordinate = Number(value);
  if (!Number.isFinite(coordinate) || coordinate < min || coordinate > max) {
    throw new PlaceSearchError(400, 'INVALID_LOCATION', `The ${name} coordinate is out of range.`);
  }
  return coordinate;
}

function parseRadius(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return MAX_DISTANCE_METERS;
  }
  const radius = Number(value);
  if (!Number.isFinite(radius) || radius < 500 || radius > MAX_RADIUS_METERS) {
    throw new PlaceSearchError(400, 'INVALID_RADIUS', 'The search radius must be between 500 and 50000 meters.');
  }
  return Math.round(radius);
}

function validateInput(input) {
  const q = input?.q;
  if (typeof q !== 'string' || !q.trim() || q.trim().length > 160 || /[\u0000-\u001f\u007f]/.test(q)) {
    throw new PlaceSearchError(400, 'INVALID_QUERY', 'Provide a place query between 1 and 160 characters.');
  }

  return {
    q: q.trim(),
    lat: parseCoordinates(input.lat, 'latitude', -90, 90),
    lon: parseCoordinates(input.lon, 'longitude', -180, 180),
    radiusMeters: parseRadius(input.radius),
  };
}

function getPhotonBaseUrl(configuredUrl) {
  const value = configuredUrl || process.env.PHOTON_URL;
  if (!value && process.env.NODE_ENV === 'production') {
    throw new PlaceSearchError(503, 'PLACE_SEARCH_NOT_CONFIGURED', 'Place search is not configured on this server.');
  }

  const candidate = value || DEFAULT_PHOTON_URL;
  let url;
  try {
    url = new URL(candidate);
  } catch {
    throw new PlaceSearchError(500, 'INVALID_PLACE_SEARCH_CONFIG', 'The place search provider URL is invalid.');
  }

  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new PlaceSearchError(500, 'INVALID_PLACE_SEARCH_CONFIG', 'The place search provider URL is invalid.');
  }
  return url.toString().replace(/\/+$/, '');
}

function distanceMeters(fromLat, fromLon, toLat, toLon) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const latitudeDelta = radians(toLat - fromLat);
  const longitudeDelta = radians(toLon - fromLon);
  const a = Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(fromLat)) * Math.cos(radians(toLat)) * Math.sin(longitudeDelta / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function featureToPlace(feature, index, origin) {
  const properties = feature?.properties;
  const coordinates = feature?.geometry?.coordinates;
  if (!properties || !Array.isArray(coordinates) || coordinates.length < 2) return null;

  const lon = Number(coordinates[0]);
  const lat = Number(coordinates[1]);
  const streetLabel = [properties.housenumber, properties.street]
    .filter((value) => typeof value === 'string' && value.trim())
    .join(' ')
    .trim();
  const name = (typeof properties.name === 'string' && properties.name.trim()) ? properties.name.trim() : streetLabel;
  if (!name || !Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    return null;
  }

  const area = ['suburb', 'locality', 'city', 'district', 'county', 'state', 'country']
    .map((key) => properties[key])
    .find((value) => typeof value === 'string' && value.trim())?.trim() || '';
  const id = properties.osm_id != null
    ? `${properties.osm_type || 'place'}-${properties.osm_id}`
    : `place-${index}-${lat}-${lon}`;

  return {
    id,
    name,
    area,
    lat,
    lon,
    distanceMeters: distanceMeters(origin.lat, origin.lon, lat, lon),
  };
}

function cloneResults(results) {
  return results.map((result) => ({ ...result }));
}

function createPlaceSearchService(options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const minIntervalMs = options.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS;
  const cache = new Map();
  let nextRequestAt = 0;

  async function waitForRateLimit() {
    // Recheck after a timer wakes. A late callback must not shorten the next interval.
    while (Date.now() < nextRequestAt) {
      await new Promise(resolve => setTimeout(resolve, nextRequestAt - Date.now()));
    }
    nextRequestAt = Date.now() + minIntervalMs;
  }

  function pruneCache(now) {
    for (const [key, entry] of cache) {
      if (entry.expiresAt <= now) cache.delete(key);
    }
    while (cache.size >= MAX_CACHE_ENTRIES) {
      cache.delete(cache.keys().next().value);
    }
  }

  return {
    async search(input) {
      const request = validateInput(input);
      if (request.lat < bbox.south || request.lat > bbox.north || request.lon < bbox.west || request.lon > bbox.east) {
        throw new PlaceSearchError(400, 'OUTSIDE_SERVICE_AREA', 'Place search is available in Pune only.');
      }
      const cacheKey = `${request.q.toLocaleLowerCase()}|${request.lat}|${request.lon}|${request.radiusMeters}`;
      const now = Date.now();
      const cached = cache.get(cacheKey);
      if (cached && cached.expiresAt > now) return cloneResults(cached.results);
      if (typeof fetchImpl !== 'function') {
        throw new PlaceSearchError(503, 'PLACE_SEARCH_UNAVAILABLE', 'Place search is unavailable on this server.');
      }

      const baseUrl = getPhotonBaseUrl(options.photonUrl);
      pruneCache(now);
      const url = new URL(`${baseUrl}/api`);
      url.searchParams.set('q', request.q);
      url.searchParams.set('lat', String(request.lat));
      url.searchParams.set('lon', String(request.lon));
      url.searchParams.set('limit', String(MAX_PROVIDER_RESULTS));
      url.searchParams.set('bbox', [bbox.west, bbox.south, bbox.east, bbox.north].join(','));

      await waitForRateLimit();
      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);

      try {
        const response = await fetchImpl(url, {
          method: 'GET',
          headers: {
            Accept: 'application/geo+json, application/json',
            'User-Agent': USER_AGENT,
          },
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new PlaceSearchError(502, 'PLACE_PROVIDER_ERROR', 'The place search provider returned an error.');
        }

        let payload;
        try {
          payload = await response.json();
        } catch (error) {
          if (timedOut || error?.name === 'AbortError') throw error;
          throw new PlaceSearchError(502, 'INVALID_PLACE_PROVIDER_RESPONSE', 'The place search provider returned invalid JSON.');
        }
        if (!payload || !Array.isArray(payload.features)) {
          throw new PlaceSearchError(502, 'INVALID_PLACE_PROVIDER_RESPONSE', 'The place search provider returned invalid place data.');
        }

        const results = payload.features
          .slice(0, MAX_PROVIDER_RESULTS)
          .map((feature, index) => ({
            place: featureToPlace(feature, index, request),
            relevance: index,
          }))
          .filter(({ place }) => place && place.lat >= bbox.south && place.lat <= bbox.north &&
            place.lon >= bbox.west && place.lon <= bbox.east && place.distanceMeters <= request.radiusMeters)
          .sort((a, b) => a.place.distanceMeters - b.place.distanceMeters)
          .slice(0, MAX_RESULTS)
          .map(({ place }) => place);
        pruneCache(Date.now());
        cache.set(cacheKey, { results, expiresAt: Date.now() + cacheTtlMs });
        return cloneResults(results);
      } catch (error) {
        if (error instanceof PlaceSearchError) throw error;
        if (timedOut || error?.name === 'AbortError') {
          throw new PlaceSearchError(504, 'PLACE_PROVIDER_TIMEOUT', 'The place search provider timed out.');
        }
        throw new PlaceSearchError(502, 'PLACE_PROVIDER_UNAVAILABLE', 'The place search provider could not be reached.');
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

const placeSearchService = createPlaceSearchService();

function createPlaceSearchHandler(service = placeSearchService) {
  return async (req, res) => {
    try {
      const results = await service.search(req.query || {});
      if (results.length === 0) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'NO_NEARBY_PLACE_FOUND',
            message: 'No nearby place found.',
          },
        });
      }
      return res.json({ results });
    } catch (error) {
      const knownError = error instanceof PlaceSearchError;
      const status = knownError ? error.status : 502;
      const code = knownError ? error.code : 'PLACE_SEARCH_FAILED';
      const message = knownError ? error.message : 'Place search failed. Please try again.';
      return res.status(status).json({ success: false, error: { code, message } });
    }
  };
}

module.exports = {
  PlaceSearchError,
  createPlaceSearchHandler,
  createPlaceSearchService,
  placeSearchService,
};
