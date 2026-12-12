import type { LocationCoordinates } from './placeSearch';
import { findNearestPuneFacilities, isInPuneRegion } from './puneFacilitiesCatalog';

export type FacilityCategory =
  | 'all'
  | 'hospital'
  | 'medical'
  | 'restroom'
  | 'parking'
  | 'restaurant'
  | 'cafe'
  | 'atm'
  | 'bus_stop'
  | 'railway_station'
  | 'public_building';

export interface NearbyFacility {
  id: string;
  name: string;
  category: Exclude<FacilityCategory, 'all'>;
  categoryLabel: string;
  area: string;
  lat: number;
  lon: number;
  distanceMeters: number;
  estimatedWalkMinutes: number;
  wheelchair?: string | null;
}

export const FACILITY_CATEGORIES: Array<{
  id: FacilityCategory;
  label: string;
  shortLabel: string;
}> = [
  { id: 'all', label: 'All Nearby', shortLabel: 'All' },
  { id: 'hospital', label: 'Hospitals', shortLabel: 'Hospital' },
  { id: 'medical', label: 'Medical & Pharmacy', shortLabel: 'Medical' },
  { id: 'restroom', label: 'Restrooms', shortLabel: 'Restroom' },
  { id: 'parking', label: 'Parking Areas', shortLabel: 'Parking' },
  { id: 'restaurant', label: 'Restaurants', shortLabel: 'Food' },
  { id: 'cafe', label: 'Cafes', shortLabel: 'Cafe' },
  { id: 'atm', label: 'ATMs & Banks', shortLabel: 'ATM' },
  { id: 'bus_stop', label: 'Bus Stops', shortLabel: 'Bus' },
  { id: 'railway_station', label: 'Railway Stations', shortLabel: 'Train' },
  { id: 'public_building', label: 'Public Buildings', shortLabel: 'Public' },
];

async function defaultBackendUrlResolver(): Promise<string> {
  const { discoverBackendUrl } = await import('../voiceAssistantBackend');
  return discoverBackendUrl();
}

function distanceMeters(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

const PHOTON_QUERIES: Record<Exclude<FacilityCategory, 'all'>, { query: string; label: string }> = {
  hospital: { query: 'hospital', label: 'Hospital' },
  medical: { query: 'pharmacy clinic', label: 'Medical Facility' },
  restroom: { query: 'toilet restroom', label: 'Restroom' },
  parking: { query: 'parking', label: 'Parking Area' },
  restaurant: { query: 'restaurant', label: 'Restaurant' },
  cafe: { query: 'cafe', label: 'Cafe' },
  atm: { query: 'atm bank', label: 'ATM / Bank' },
  bus_stop: { query: 'bus stop', label: 'Bus Stop' },
  railway_station: { query: 'railway station', label: 'Railway Station' },
  public_building: { query: 'library post office town hall', label: 'Public Building' },
};

async function fetchNearbyViaDirectOverpassOrPhoton(
  origin: LocationCoordinates,
  category: FacilityCategory,
  radiusMeters: number,
  timeoutMs: number,
): Promise<NearbyFacility[]> {
  const queries: Array<Exclude<FacilityCategory, 'all'>> =
    category === 'all' ? ['hospital', 'medical', 'bus_stop', 'atm', 'restaurant'] : [category];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const clauses: Record<Exclude<FacilityCategory, 'all'>, string> = {
      hospital: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"~"^(hospital|clinic)$"];`,
      medical: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"~"^(pharmacy|doctors|clinic|hospital)$"];`,
      restroom: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"="toilets"];`,
      parking: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"="parking"];`,
      restaurant: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"="restaurant"];`,
      cafe: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"="cafe"];`,
      atm: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"~"^(atm|bank)$"];`,
      bus_stop: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["highway"="bus_stop"];`,
      railway_station: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["railway"~"^(station|halt)$"];`,
      public_building: `nwr(around:${radiusMeters},${origin.lat.toFixed(6)},${origin.lon.toFixed(6)})["amenity"~"^(townhall|post_office|library|police|courthouse)$"];`,
    };
    const ql = `[out:json][timeout:6];(${queries.map((q) => clauses[q]).join('')});out center 40;`;
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(ql)}`,
      signal: controller.signal,
    });
    if (res.ok) {
      const json = await res.json();
      const elements = Array.isArray(json?.elements) ? json.elements : [];
      const list: NearbyFacility[] = [];
      const seen = new Set<string>();
      for (const el of elements) {
        const lat = el.lat ?? el.center?.lat;
        const lon = el.lon ?? el.center?.lon;
        if (typeof lat !== 'number' || typeof lon !== 'number') continue;
        const tags = el.tags || {};
        let cat: Exclude<FacilityCategory, 'all'> = category === 'all' ? 'public_building' : category;
        if (category === 'all') {
          if (tags.amenity === 'hospital' || tags.amenity === 'clinic') cat = 'hospital';
          else if (tags.amenity === 'pharmacy' || tags.amenity === 'doctors') cat = 'medical';
          else if (tags.highway === 'bus_stop') cat = 'bus_stop';
          else if (tags.amenity === 'atm' || tags.amenity === 'bank') cat = 'atm';
          else if (tags.amenity === 'restaurant') cat = 'restaurant';
        }
        const label = PHOTON_QUERIES[cat].label;
        const name = (typeof tags.name === 'string' && tags.name.trim()) ? tags.name.trim() : label;
        const dist = distanceMeters(origin.lat, origin.lon, lat, lon);
        if (dist > radiusMeters) continue;
        const key = `${cat}|${name.toLowerCase()}|${lat.toFixed(4)},${lon.toFixed(4)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          id: `${el.type || 'osm'}-${el.id}`,
          name,
          category: cat,
          categoryLabel: label,
          area: [tags['addr:street'], tags['addr:suburb'], tags['addr:city']].filter(Boolean).join(', ') || label,
          lat,
          lon,
          distanceMeters: dist,
          estimatedWalkMinutes: Math.max(1, Math.round(dist / 78)),
          wheelchair: tags.wheelchair || null,
        });
      }
      list.sort((a, b) => a.distanceMeters - b.distanceMeters);
      if (list.length > 0) return list.slice(0, 20);
    }
  } catch {
    // Fallback to Photon
  } finally {
    clearTimeout(timer);
  }

  const targetCat: Exclude<FacilityCategory, 'all'> = category === 'all' ? 'hospital' : category;
  const meta = PHOTON_QUERIES[targetCat];
  const photonController = new AbortController();
  const photonTimer = setTimeout(() => photonController.abort(), timeoutMs);
  try {
    const url = `https://photon.komoot.io/api?q=${encodeURIComponent(meta.query)}&lat=${encodeURIComponent(String(origin.lat))}&lon=${encodeURIComponent(String(origin.lon))}&limit=15`;
    const r = await fetch(url, { signal: photonController.signal });
    if (!r.ok) return [];
    const payload = await r.json();
    const features = Array.isArray(payload?.features) ? payload.features : [];
    const out: NearbyFacility[] = [];
    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      const coords = f?.geometry?.coordinates;
      const props = f?.properties || {};
      if (!Array.isArray(coords) || coords.length < 2) continue;
      const lon = Number(coords[0]);
      const lat = Number(coords[1]);
      const name = typeof props.name === 'string' && props.name.trim() ? props.name.trim() : null;
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const dist = distanceMeters(origin.lat, origin.lon, lat, lon);
      if (dist > radiusMeters) continue;
      out.push({
        id: props.osm_id != null ? `${props.osm_type || 'osm'}-${props.osm_id}` : `photon-${i}`,
        name,
        category: targetCat,
        categoryLabel: meta.label,
        area: [props.street, props.suburb, props.city].filter(Boolean).join(', ') || meta.label,
        lat,
        lon,
        distanceMeters: dist,
        estimatedWalkMinutes: Math.max(1, Math.round(dist / 78)),
        wheelchair: null,
      });
    }
    out.sort((a, b) => a.distanceMeters - b.distanceMeters);
    return out.slice(0, 20);
  } catch {
    return [];
  } finally {
    clearTimeout(photonTimer);
  }
}

function mergeFacilityResults(primary: NearbyFacility[], secondary: NearbyFacility[], limit = 25): NearbyFacility[] {
  const seen = new Set<string>();
  const out: NearbyFacility[] = [];
  for (const item of [...primary, ...secondary]) {
    const key = `${item.category}|${item.name.toLowerCase()}|${item.lat.toFixed(3)},${item.lon.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  out.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return out.slice(0, limit);
}

export async function fetchNearbyFacilities(
  origin: LocationCoordinates,
  category: FacilityCategory = 'all',
  radiusMeters = 1500,
  dependencies: { resolveBackendUrl?: () => Promise<string>; fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<NearbyFacility[]> {
  const resolveBackendUrl = dependencies.resolveBackendUrl || defaultBackendUrlResolver;
  const fetchImpl = dependencies.fetchImpl || fetch;
  const allowDirectFallback = !dependencies.fetchImpl;
  const puneMatches = allowDirectFallback && isInPuneRegion(origin.lat, origin.lon)
    ? findNearestPuneFacilities(origin, category, Math.max(radiusMeters, 5000), 25)
    : [];
  const timeoutMs = dependencies.timeoutMs ?? (puneMatches.length > 0 ? 2000 : 10000);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const baseUrl = (await resolveBackendUrl()).replace(/\/+$/, '');
    const url = `${baseUrl}/api/places/nearby?lat=${encodeURIComponent(String(origin.lat))}` +
      `&lon=${encodeURIComponent(String(origin.lon))}` +
      `&category=${encodeURIComponent(category)}` +
      `&radius=${encodeURIComponent(String(radiusMeters))}`;
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const payload = await response.json();
    if (!Array.isArray(payload?.results)) {
      throw new Error('Invalid nearby facilities payload');
    }
    return puneMatches.length > 0
      ? mergeFacilityResults(payload.results, puneMatches, 25)
      : payload.results;
  } catch (err) {
    if (allowDirectFallback) {
      if (puneMatches.length > 0) {
        return puneMatches;
      }
      return fetchNearbyViaDirectOverpassOrPhoton(origin, category, radiusMeters, timeoutMs);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
