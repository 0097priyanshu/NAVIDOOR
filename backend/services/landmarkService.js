const DEFAULT_OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const USER_AGENT = 'NAVIDOOR/1.0 (https://github.com/rahulYUV/NAVIDOOR; landmark guidance)';
const DEFAULT_TIMEOUT_MS = 5000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 120;

function distanceMeters(aLat, aLon, bLat, bLon) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

function classifyOsmLandmark(tags = {}) {
  if (tags.entrance || tags.barrier === 'gate') return 'entrance';
  if (tags.amenity === 'parking') return 'parking';
  if (tags.amenity === 'hospital' || tags.amenity === 'clinic') return 'hospital';
  if (tags.highway === 'bus_stop' || tags.public_transport === 'platform') return 'bus_stop';
  if (tags.railway === 'station') return 'station';
  if (tags.amenity === 'library') return 'library';
  if (tags.amenity === 'school' || tags.amenity === 'college' || tags.amenity === 'university') return 'campus';
  if (tags.amenity === 'bank' || tags.amenity === 'atm') return 'bank';
  if (tags.amenity === 'pharmacy') return 'medical';
  if (tags.amenity === 'toilets') return 'restroom';
  if (tags.highway === 'crossing') return 'crossing';
  if (tags.building) return 'building';
  return 'landmark';
}

function deriveLandmarkName(tags = {}, category = 'landmark') {
  if (typeof tags.name === 'string' && tags.name.trim()) return tags.name.trim();
  if (tags.entrance === 'main') return 'Main Entrance';
  if (tags.barrier === 'gate') return 'Gate';
  if (category === 'parking') return 'Parking Area';
  if (category === 'crossing') return 'Pedestrian Crossing';
  if (category === 'bus_stop') return 'Bus Stop';
  return null;
}

function appendLandmarkToInstruction(instruction, landmarkName, category, language = 'en') {
  if (!landmarkName || !instruction) return instruction;
  const lowerInstr = instruction.toLowerCase();
  if (lowerInstr.includes(landmarkName.toLowerCase())) return instruction;
  if (/\b(?:arrive|destination)\b|पहुंच गए/i.test(instruction)) return instruction;

  const clean = instruction.replace(/[.।]+$/u, '').trim();
  if (language === 'hi') {
    return `${clean} (${landmarkName} के पास)।`;
  }
  // A nearby POI does not establish the order of the crossing and the turn.
  return `${clean} (near ${landmarkName}).`;
}

function createLandmarkService(options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const overpassUrl = (options.overpassUrl || process.env.OVERPASS_URL || DEFAULT_OVERPASS_URL).replace(/\/+$/, '');
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const cache = new Map();

  function pruneCache(now) {
    for (const [key, entry] of cache) {
      if (entry.expiresAt <= now) cache.delete(key);
    }
    while (cache.size >= MAX_CACHE_ENTRIES) {
      cache.delete(cache.keys().next().value);
    }
  }

  // One bounded reverse lookup at a real turn if Overpass is unavailable.
  async function reverseTurn(point) {
    if (!point) return [];
    const base = (options.photonUrl || process.env.PHOTON_URL || 'https://photon.komoot.io').replace(/\/+$/, '');
    try {
      const res = await fetchImpl(`${base}/reverse?lat=${point.lat}&lon=${point.lon}&radius=0.05&limit=12`, {
        headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(Math.min(2500, timeoutMs)),
      });
      if (!res.ok) return [];
      const data = await res.json();
      return (data.features || []).flatMap(feature => {
        const p = feature.properties;
        const [lon, lat] = feature.geometry?.coordinates || [];
        if (!p?.name || !['amenity', 'public_transport', 'railway', 'shop', 'tourism'].includes(p.osm_key)) return [];
        return [{ id: p.osm_id, type: p.osm_type, lat, lon, tags: { name: p.name, [p.osm_key]: p.osm_value } }];
      });
    } catch {
      return [];
    }
  }

  async function enrichRouteWithLandmarks(route, language = 'en') {
    if (!route || !Array.isArray(route.shape) || route.shape.length < 2 || !Array.isArray(route.maneuvers) || route.maneuvers.length === 0) {
      return route;
    }
    if (typeof fetchImpl !== 'function') {
      return { ...route, landmarks: [] };
    }

    // Sample up to 6 key maneuver coordinates (turns + midpoint) for Overpass query
    const samplePoints = [];
    for (let i = 0; i < route.maneuvers.length; i++) {
      const m = route.maneuvers[i];
      const pt = route.shape[m.beginShapeIndex];
      if (!pt) continue;
      if (i === 0 || i === route.maneuvers.length - 1 || (m.type !== null && m.type >= 9 && m.type <= 17)) {
        samplePoints.push({ maneuverIndex: i, lat: pt.lat, lon: pt.lon });
      }
    }
    if (samplePoints.length === 0) {
      samplePoints.push({ maneuverIndex: 0, lat: route.shape[0].lat, lon: route.shape[0].lon });
    }
    const sampled = samplePoints.length <= 6 ? samplePoints :
      Array.from({ length: 6 }, (_, i) => samplePoints[Math.round(i * (samplePoints.length - 1) / 5)]);

    const cacheKey = sampled.map((s) => `${s.lat.toFixed(4)},${s.lon.toFixed(4)}`).join('|');
    const now = Date.now();
    const cached = cache.get(cacheKey);
    let rawElements = cached && cached.expiresAt > now ? cached.elements : null;

    if (!rawElements) {
      const aroundClauses = sampled
        .map(
          (p) =>
            `nwr(around:45,${p.lat.toFixed(6)},${p.lon.toFixed(6)})[~"^(amenity|shop|tourism|railway|public_transport)$"~"."]["name"];` +
            `node(around:35,${p.lat.toFixed(6)},${p.lon.toFixed(6)})["highway"~"^(bus_stop|crossing)$"];` +
            `node(around:35,${p.lat.toFixed(6)},${p.lon.toFixed(6)})["entrance"="main"];` +
            `node(around:35,${p.lat.toFixed(6)},${p.lon.toFixed(6)})["barrier"="gate"];`,
        )
        .join('');
      const ql = `[out:json][timeout:4];(${aroundClauses});out center 25;`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchImpl(overpassUrl, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': USER_AGENT,
          },
          body: `data=${encodeURIComponent(ql)}`,
          signal: controller.signal,
        });
        if (res.ok) {
          const json = await res.json();
          rawElements = Array.isArray(json?.elements) ? json.elements : [];

        }
      } catch {
        rawElements = [];
      } finally {
        clearTimeout(timer);
      }
      if (!rawElements?.length) {
        rawElements = await reverseTurn(samplePoints.find(p => p.maneuverIndex > 0 && p.maneuverIndex < route.maneuvers.length - 1));
      }
      pruneCache(Date.now());
      cache.set(cacheKey, { elements: rawElements, expiresAt: Date.now() + CACHE_TTL_MS });
    }

    if (!Array.isArray(rawElements) || rawElements.length === 0) {
      return { ...route, landmarks: [] };
    }

    const candidates = [];
    const seenNames = new Set();
    for (const el of rawElements) {
      const lat = el.lat ?? el.center?.lat;
      const lon = el.lon ?? el.center?.lon;
      if (typeof lat !== 'number' || typeof lon !== 'number') continue;
      const tags = el.tags || {};
      const category = classifyOsmLandmark(tags);
      const name = deriveLandmarkName(tags, category);
      if (!name) continue;
      const dedupe = `${name.toLowerCase()}|${category}`;
      if (seenNames.has(dedupe)) continue;
      seenNames.add(dedupe);
      candidates.push({
        id: `${el.type || 'osm'}-${el.id}`,
        name,
        category,
        lat,
        lon,
      });
    }

    const landmarks = [];
    const usedIds = new Set();
    const enrichedManeuvers = route.maneuvers.map((maneuver, index) => {
      const pt = route.shape[maneuver.beginShapeIndex];
      if (!pt) return maneuver;

      let best = null;
      let bestDist = Infinity;
      for (const c of candidates) {
        const d = distanceMeters(pt.lat, pt.lon, c.lat, c.lon);
        if (!usedIds.has(c.id) && d <= 45 && d < bestDist) {
          best = c;
          bestDist = d;
        }
      }

      if (!best) return maneuver;
      if (!usedIds.has(best.id)) {
        usedIds.add(best.id);
        landmarks.push({
          ...best,
          maneuverIndex: index,
          distanceMeters: bestDist,
        });
      }

      return {
        ...maneuver,
        landmarkName: best.name,
        landmarkCategory: best.category,
        instruction: appendLandmarkToInstruction(maneuver.instruction, best.name, best.category, language),
      };
    });

    return {
      ...route,
      maneuvers: enrichedManeuvers,
      landmarks: landmarks.slice(0, 12),
    };
  }

  return { enrichRouteWithLandmarks };
}

const landmarkService = createLandmarkService();

module.exports = {
  createLandmarkService,
  landmarkService,
};
