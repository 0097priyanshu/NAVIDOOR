export interface PlaceResult {
  id: string;
  name: string;
  area: string;
  lat: number;
  lon: number;
  distanceMeters: number;
}

export interface LocationCoordinates {
  lat: number;
  lon: number;
}

export type LocationFailureReason =
  | 'permissionDenied'
  | 'servicesDisabled'
  | 'timeout'
  | 'unavailable';

export class LocationFixError extends Error {
  constructor(readonly reason: LocationFailureReason) {
    super(reason);
    this.name = 'LocationFixError';
  }
}

export interface LocationProvider {
  hasServicesEnabledAsync(): Promise<boolean>;
  requestForegroundPermissionsAsync(): Promise<{ granted: boolean }>;
  getCurrentPositionAsync(options: { accuracy: number }): Promise<{
    coords: { latitude: number; longitude: number };
  }>;
}

export interface PlaceSearchDependencies {
  resolveBackendUrl?: () => Promise<string>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  radiusMeters?: number;
}

export async function getCurrentFix(
  location: LocationProvider,
  accuracy: number,
  timeoutMs = 12000,
): Promise<LocationCoordinates> {
  let servicesEnabled: boolean;
  try {
    servicesEnabled = await location.hasServicesEnabledAsync();
  } catch {
    throw new LocationFixError('unavailable');
  }
  if (!servicesEnabled) throw new LocationFixError('servicesDisabled');

  let permission: { granted: boolean };
  try {
    permission = await location.requestForegroundPermissionsAsync();
  } catch {
    throw new LocationFixError('unavailable');
  }
  if (!permission.granted) throw new LocationFixError('permissionDenied');

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const position = await Promise.race([
      location.getCurrentPositionAsync({ accuracy }),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new LocationFixError('timeout')), timeoutMs);
      }),
    ]);
    const { latitude, longitude } = position.coords;
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw new LocationFixError('unavailable');
    }
    return { lat: latitude, lon: longitude };
  } catch (error) {
    if (error instanceof LocationFixError) throw error;
    throw new LocationFixError('unavailable');
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function defaultBackendUrlResolver(): Promise<string> {
  const { discoverBackendUrl } = await import('../voiceAssistantBackend');
  return discoverBackendUrl();
}

function isPlaceResult(value: unknown): value is PlaceResult {
  if (!value || typeof value !== 'object') return false;
  const place = value as Record<string, unknown>;
  return typeof place.id === 'string' &&
    typeof place.name === 'string' &&
    typeof place.area === 'string' &&
    typeof place.lat === 'number' && Number.isFinite(place.lat) &&
    typeof place.lon === 'number' && Number.isFinite(place.lon) &&
    typeof place.distanceMeters === 'number' && Number.isFinite(place.distanceMeters);
}

function distanceMetersBetween(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const toRad = (deg: number) => deg * Math.PI / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

async function searchPhotonDirect(
  query: string,
  location: LocationCoordinates,
  radiusMeters: number,
  timeoutMs: number,
): Promise<PlaceResult[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://photon.komoot.io/api?q=${encodeURIComponent(query.trim())}` +
      `&lat=${encodeURIComponent(String(location.lat))}&lon=${encodeURIComponent(String(location.lon))}&limit=15`;
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/geo+json, application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error('Place search provider failed.');
    const payload = await response.json();
    const features = Array.isArray(payload?.features) ? payload.features : [];
    const results: PlaceResult[] = [];
    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      const coords = f?.geometry?.coordinates;
      const props = f?.properties;
      if (!props || !Array.isArray(coords) || coords.length < 2) continue;
      const lon = Number(coords[0]);
      const lat = Number(coords[1]);
      const streetLabel = [props.housenumber, props.street].filter((v) => typeof v === 'string' && v.trim()).join(' ').trim();
      const name = (typeof props.name === 'string' && props.name.trim()) ? props.name.trim() : streetLabel;
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const dist = distanceMetersBetween(location.lat, location.lon, lat, lon);
      if (dist > radiusMeters) continue;
      const area = ['suburb', 'locality', 'city', 'district', 'county', 'state', 'country']
        .map((k) => props[k])
        .find((v) => typeof v === 'string' && v.trim())?.trim() || '';
      results.push({
        id: props.osm_id != null ? `${props.osm_type || 'place'}-${props.osm_id}` : `place-${i}-${lat}-${lon}`,
        name,
        area,
        lat,
        lon,
        distanceMeters: dist,
      });
      if (results.length >= 3) break;
    }
    return results;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchPlaces(
  query: string,
  location: LocationCoordinates,
  dependencies: PlaceSearchDependencies = {},
): Promise<PlaceResult[]> {
  const resolveBackendUrl = dependencies.resolveBackendUrl || defaultBackendUrlResolver;
  const fetchImpl = dependencies.fetchImpl || fetch;
  const allowDirectFallback = !dependencies.fetchImpl;
  const timeoutMs = dependencies.timeoutMs ?? 12000;
  const baseUrl = (await resolveBackendUrl()).replace(/\/+$/, '');
  const radiusParam = dependencies.radiusMeters !== undefined
    ? `&radius=${encodeURIComponent(String(dependencies.radiusMeters))}`
    : '';
  const url = `${baseUrl}/api/places/search?q=${encodeURIComponent(query.trim())}` +
    `&lat=${encodeURIComponent(String(location.lat))}&lon=${encodeURIComponent(String(location.lon))}${radiusParam}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new Error('Place search returned invalid JSON.');
    }
    if (!response.ok) {
      const error = payload && typeof payload === 'object'
        ? (payload as { error?: { code?: unknown; message?: unknown } }).error
        : undefined;
      if (response.status === 404 && error?.code === 'NO_NEARBY_PLACE_FOUND') return [];
      throw new Error(typeof error?.message === 'string' ? error.message : 'Place search failed. Please try again.');
    }
    if (!payload || typeof payload !== 'object' ||
        !Array.isArray((payload as { results?: unknown }).results) ||
        !(payload as { results: unknown[] }).results.every(isPlaceResult)) {
      throw new Error('Place search returned invalid place data.');
    }
    return (payload as { results: PlaceResult[] }).results;
  } catch (err) {
    if (allowDirectFallback) {
      return searchPhotonDirect(query, location, dependencies.radiusMeters ?? 10000, timeoutMs);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
