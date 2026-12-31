import type { FacilityCategory } from './nearbyFacilities';
import type { LocationCoordinates } from './placeSearch';
import { requestWalkingRoute, RouteRequestError, type WalkingRoute, type RouteLanguage } from './routeService';
import { distanceBetween, routeMetrics, type NavigationStep } from './routeTracker';
import { providerTimeoutMs } from './puneServiceArea.json';

const categories: [RegExp, FacilityCategory][] = [
  [/hospital|clinic|अस्पताल|दवाखान|रुग्णालय/i, 'hospital'],
  [/pharmac|chemist|medical store|दवा|औषध|मेडिकल/i, 'medical'],
  [/\batms?\b|एटीएम/i, 'atm'],
  [/metro|मेट्रो/i, 'metro'],
  [/bus (?:stop|station)|बस (?:स्ट|थां)/i, 'bus_stop'],
  [/restaurant|रेस्टॉरंट|खाना|जेवण/i, 'restaurant'],
  [/toilet|restroom|washroom|शौचालय|स्वच्छतागृह/i, 'restroom'],
];

export function nearbyQuery(text: string): FacilityCategory | undefined {
  const category = categories.find(([pattern]) => pattern.test(text))?.[1];
  if (/near\s?by|near me|nearest|closest|around me|आसपास|पास में|जवळ|azubaju|aas paas/i.test(text)) {
    return category ?? 'all';
  }
  if (/^(?:(?:find|show me|search for) )?(?:a |an )?(?:hospitals?|pharmacies|pharmacy|atms?|metro(?: station)?|bus stops?|restaurants?|restrooms?|toilets?)[?.!]?$/i.test(text)) return category;
}

export function isPlanRequest(text: string) {
  return /\b(?:from .+ to|(?:create|plan|make)(?: a)? route|via|se .+ tak|itinerary|walking (?:plan|route)|directions? to|take me|walk to|route to|navigate to|le chalo|jana hai)\b| से |पासून|तक ले|मार्ग|रास्ता|पर्यंत/i.test(text);
}

export interface VoicePlan { source: string | null; stops: string[]; destination: string | null }

export function localPlan(text: string): VoicePlan | null {
  const raw = text.trim().replace(/[?.!।]+$/, '');
  const sourceOnly = raw.match(/\bfrom\s+(.+?)(?:\s+to)?$/i);
  if (sourceOnly && !/\s+to\s+/i.test(sourceOnly[1])) {
    return { source: sourceOnly[1], stops: [], destination: null };
  }
  const match = raw.match(/^(?:.*?\bfrom\s+)(.+?)\s+to(?:\s+(.+))?$/i)
    || raw.match(/^(.+?)\s*(?:पासून|\sसे\s|\sse\s)\s*(.+?)\s*(?:तक|पर्यंत|\btak\b).*$/i);
  const source = match?.[1] || null;
  const dest = match ? match[2] : raw.match(/(?:\bto|\bwalk me to)\s+(.+)$/i)?.[1];
  if (!dest) return source ? { source, stops: [], destination: null } : null;
  const [start, before] = source?.split(/\s+via\s+/i) || [];
  const [destination, after] = dest.split(/\s+via\s+/i);
  const stops = [before, after].filter(Boolean).flatMap(part => part.split(/\s*(?:,|\band\b|\bthen\b)\s*/i));
  return { source: start || null, stops, destination };
}

async function navigationRequest(endpoint: 'plan' | 'itinerary', body: object) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), providerTimeoutMs);
  try {
    const { discoverBackendUrl } = await import('../voiceAssistantBackend');
    const base = (await discoverBackendUrl()).replace(/\/+$/, '');
    const res = await fetch(`${base}/api/navigation/${endpoint}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: controller.signal,
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function itineraryOverview(route: WalkingRoute, steps: NavigationStep[]) {
  const summaries = steps.map(step => {
    const m = route.maneuvers[step.index];
    return { meters: step.distanceMeters, stop: !!m.checkpoint, landmark: !!m.landmarkName,
      turn: m.type !== null && m.type >= 9 && m.type <= 16 };
  });
  // A model can select checkpoints but cannot supply a single word of walking guidance.
  const data = await navigationRequest('itinerary', { steps: summaries });
  const ids: number[] = Array.isArray(data?.indices) ? data.indices : [];
  if (ids.length && ids.length <= 4 && ids.every((i, k) => Number.isInteger(i) && steps[i] && (!k || i > ids[k - 1])) &&
      summaries.every((item, i) => !item.stop || ids.includes(i))) {
    return ids.map(i => steps[i].instruction);
  }
  const highlights = steps.filter((_, i) => summaries[i].stop || summaries[i].landmark);
  return (highlights.length ? highlights : steps).slice(0, 4).map(step => step.instruction);
}

export async function extractPlan(query: string, language: string): Promise<VoicePlan | null> {
  const fallback = localPlan(query);
  const plan: VoicePlan | null = await navigationRequest('plan', { query, language });
  if (plan && Array.isArray(plan.stops) && plan.stops.length <= 3 &&
      [plan.source, plan.destination, ...plan.stops].every(p => p === null ||
        (typeof p === 'string' && p.trim() && query.toLowerCase().includes(p.toLowerCase()))) &&
      plan.stops.every(Boolean) && (!fallback?.stops.length || plan.stops.length >= fallback.stops.length) &&
      (!fallback?.source || plan.source) && (!fallback?.destination || plan.destination)) return plan;
  return fallback;
}

type Checkpoint = LocationCoordinates & { name: string };

export function remainingStops(route: WalkingRoute, progress: number) {
  return route.checkpoints?.filter(point => progress < point.progress) ?? [];
}

// Named starts are reached from the live fix, never substituted for the user's GPS.
export async function walkVia(origin: LocationCoordinates, via: Checkpoint[], destination: LocationCoordinates,
  language: RouteLanguage, current: () => boolean, request = requestWalkingRoute): Promise<WalkingRoute> {
  const route: WalkingRoute = { shape: [], maneuvers: [], distanceMeters: 0, durationSeconds: 0, landmarks: [], checkpoints: [] };
  let start = origin;
  for (let index = 0; index <= via.length; index++) {
    const stop = via[index];
    if (stop && distanceBetween(start, stop) <= 15) continue;
    if (!current()) throw new Error('Cancelled');
    const end = stop || destination;
    const leg = await request({ lat: start.lat, lon: start.lon }, { lat: end.lat, lon: end.lon }, language);
    if (!current()) throw new Error('Cancelled');
    const offset = route.shape.length;
    if ((offset && distanceBetween(route.shape[offset - 1], leg.shape[0]) > 15) ||
        (stop && distanceBetween(stop, leg.shape[leg.shape.length - 1]) > 35)) {
      throw new RouteRequestError('ROUTE_NOT_FOUND', 'Disconnected walking paths', 422);
    }
    route.distanceMeters += leg.distanceMeters;
    if (route.distanceMeters > 10000) throw new RouteRequestError('ROUTE_TOO_LONG', 'Walking limit exceeded', 422);
    route.durationSeconds += leg.durationSeconds;
    if (!route.safetyInfo || leg.safetyInfo?.provider === 'osrm') route.safetyInfo = leg.safetyInfo;
    const previous = route.maneuvers[route.maneuvers.length - 1];
    if (previous?.checkpoint && leg.maneuvers[0]?.instruction) {
      previous.instruction += '. ' + leg.maneuvers[0].instruction;
    }
    const base = route.maneuvers.length;
    route.shape.push(...leg.shape);
    for (const maneuver of leg.maneuvers) {
      if (stop && (maneuver.type === 4 || maneuver.beginShapeIndex === leg.shape.length - 1)) continue;
      route.maneuvers.push({ ...maneuver, beginShapeIndex: offset + maneuver.beginShapeIndex,
        endShapeIndex: offset + maneuver.endShapeIndex });
    }
    for (const mark of leg.landmarks ?? []) {
      if (base + mark.maneuverIndex < route.maneuvers.length) {
        route.landmarks!.push({ ...mark, maneuverIndex: base + mark.maneuverIndex });
      }
    }
    if (stop) {
      const last = route.shape.length - 1;
      route.checkpoints!.push({ ...stop, progress: routeMetrics(route).totalMeters });
      route.maneuvers.push({ instruction: language === 'hi' ? `${stop.name} तक जाएँ` : `Reach ${stop.name}`,
        checkpoint: true, type: null, bearingAfter: null, beginShapeIndex: last, endShapeIndex: last });
    }
    start = end;
  }
  return route;
}
