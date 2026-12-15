import { bbox, defaultSearchRadiusMeters, clientTimeoutMs, maxLocationAgeMs, center } from './puneServiceArea.json';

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
  timestamp?: number;
}

export type PlaceSearchResult =
  | { status: 'ok'; places: PlaceResult[] }
  | { status: 'empty' | 'location_unavailable' | 'outside_service_area' | 'provider_error'; places: [] };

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
    timestamp?: number;
  }>;
}

export interface PlaceSearchDependencies {
  resolveBackendUrl?: () => Promise<string>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  radiusMeters?: number;
  directFetchImpl?: typeof fetch;
}

export function getDevelopmentOrigin(): LocationCoordinates | null {
  return process.env.NODE_ENV !== 'production' && process.env.EXPO_PUBLIC_PUNE_DEV_ORIGIN === 'true'
    ? { ...center }
    : null;
}

export async function getCurrentFix(
  location: LocationProvider,
  accuracy: number,
  timeoutMs = 12000,
): Promise<LocationCoordinates> {
  const developmentOrigin = getDevelopmentOrigin();
  if (developmentOrigin) return developmentOrigin;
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
    if ((latitude === 0 && longitude === 0) || (position.timestamp !== undefined &&
        (!Number.isFinite(position.timestamp) || position.timestamp > Date.now() ||
          Date.now() - position.timestamp > maxLocationAgeMs))) {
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
  fetchImpl: typeof fetch,
): Promise<PlaceResult[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://photon.komoot.io/api?q=${encodeURIComponent(query.trim())}` +
      `&lat=${encodeURIComponent(String(location.lat))}&lon=${encodeURIComponent(String(location.lon))}&limit=15` +
      `&bbox=${bbox.west},${bbox.south},${bbox.east},${bbox.north}`;
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/geo+json, application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error('Place search provider failed.');
    const payload = await response.json();
    if (!Array.isArray(payload?.features)) throw new Error('Place search provider returned invalid data.');
    const features = payload.features.slice(0, 15);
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
    }
    return filterPlaces(results, location, radiusMeters);
  } finally {
    clearTimeout(timer);
  }
}

function filterPlaces(places: PlaceResult[], location: LocationCoordinates, radiusMeters: number): PlaceResult[] {
  return places.map((place) => ({
    ...place,
    distanceMeters: distanceMetersBetween(location.lat, location.lon, place.lat, place.lon),
  })).filter((place) => place.lat >= bbox.south && place.lat <= bbox.north &&
    place.lon >= bbox.west && place.lon <= bbox.east && place.distanceMeters <= radiusMeters)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 3);
}

export async function searchPlaces(
  query: string,
  location: LocationCoordinates | null | undefined,
  dependencies: PlaceSearchDependencies = {},
): Promise<PlaceSearchResult> {
  const origin: LocationCoordinates | null | undefined = getDevelopmentOrigin() || location;
  if (!origin || !Number.isFinite(origin.lat) || !Number.isFinite(origin.lon) ||
      (origin.lat === 0 && origin.lon === 0) ||
      (origin.timestamp !== undefined && (!Number.isFinite(origin.timestamp) ||
        origin.timestamp > Date.now() || Date.now() - origin.timestamp > maxLocationAgeMs))) {
    return { status: 'location_unavailable', places: [] };
  }
  if (origin.lat < bbox.south || origin.lat > bbox.north || origin.lon < bbox.west || origin.lon > bbox.east) {
    return { status: 'outside_service_area', places: [] };
  }
  const resolveBackendUrl = dependencies.resolveBackendUrl || defaultBackendUrlResolver;
  const fetchImpl = dependencies.fetchImpl || fetch;
  const allowDirectFallback = !dependencies.fetchImpl || !!dependencies.directFetchImpl;
  const timeoutMs = dependencies.timeoutMs ?? clientTimeoutMs;
  let baseUrl: string;
  try {
    baseUrl = (await resolveBackendUrl()).replace(/\/+$/, '');
  } catch {
    if (!allowDirectFallback) return { status: 'provider_error', places: [] };
    try {
      const places = await searchPhotonDirect(query, origin, dependencies.radiusMeters ?? defaultSearchRadiusMeters, timeoutMs, dependencies.directFetchImpl || fetch);
      return places.length ? { status: 'ok', places } : { status: 'empty', places: [] };
    } catch {
      return { status: 'provider_error', places: [] };
    }
  }
  const radiusParam = dependencies.radiusMeters !== undefined
    ? `&radius=${encodeURIComponent(String(dependencies.radiusMeters))}`
    : '';
  const url = `${baseUrl}/api/places/search?q=${encodeURIComponent(query.trim())}` +
    `&lat=${encodeURIComponent(String(origin.lat))}&lon=${encodeURIComponent(String(origin.lon))}${radiusParam}`;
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
      if (response.status === 404 && error?.code === 'NO_NEARBY_PLACE_FOUND') return { status: 'empty', places: [] };
      throw new Error(typeof error?.message === 'string' ? error.message : 'Place search failed. Please try again.');
    }
    if (!payload || typeof payload !== 'object' ||
        !Array.isArray((payload as { results?: unknown }).results) ||
        !(payload as { results: unknown[] }).results.every(isPlaceResult)) {
      throw new Error('Place search returned invalid place data.');
    }
    const places = filterPlaces((payload as { results: PlaceResult[] }).results, origin, dependencies.radiusMeters ?? defaultSearchRadiusMeters);
    return places.length ? { status: 'ok', places } : { status: 'empty', places: [] };
  } catch (err) {
    if (allowDirectFallback) {
      try {
        const places = await searchPhotonDirect(query, origin, dependencies.radiusMeters ?? defaultSearchRadiusMeters, timeoutMs, dependencies.directFetchImpl || fetch);
        return places.length ? { status: 'ok', places } : { status: 'empty', places: [] };
      } catch {
        return { status: 'provider_error', places: [] };
      }
    }
    return { status: 'provider_error', places: [] };
  } finally {
    clearTimeout(timer);
  }
}
