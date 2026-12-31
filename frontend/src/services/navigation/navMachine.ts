import type { NavIntent } from './navIntent';
import type { LocationCoordinates, PlaceResult } from './placeSearch';
import type { WalkingRoute } from './routeService';

export type NavigationStatus = 'IDLE' | 'SEARCHING' | 'CHOOSING' | 'CONFIRMING' | 'ROUTING' | 'NAVIGATING' | 'ARRIVED';
export type NavSpeechKey =
  | 'noResults' | 'searchError' | 'locationPermissionDenied' | 'locationServicesDisabled'
  | 'locationTimeout' | 'locationUnavailable' | 'outsideServiceArea' | 'confirmDestination' | 'chooseDestination'
  | 'routeReady' | 'routeError' | 'routeNotFound' | 'routeTooLong' | 'unsupportedLanguage'
  | 'gpsWeak' | 'turnPrompt' | 'nearDestination' | 'repeatInstruction'
  | 'remainingRouteDistance' | 'initialDirection' | 'initialDirectionUnreliable'
  | 'cancelled' | 'rejected' | 'selectPrompt' | 'distanceUnavailable' | 'distanceToDestination';

export interface NavSpeechEffect {
  type: 'speak';
  key: NavSpeechKey;
  values?: Record<string, string>;
  places?: PlaceResult[];
}

export type NavigationEffect =
  | NavSpeechEffect
  | { type: 'search'; query: string; searchId: number }
  | { type: 'requestRoute'; routeRequestId: number; place: PlaceResult; origin?: LocationCoordinates; rerouting: boolean };

export interface NavigationState {
  status: NavigationStatus;
  query: string | null;
  places: PlaceResult[];
  selectedPlace: PlaceResult | null;
  itinerary?: { remaining: string[]; via: PlaceResult[] };
  searchId: number;
  routeRequestId: number;
  route: WalkingRoute | null;
  routeLanguage: 'en' | 'hi' | null;
  currentPosition: LocationCoordinates | null;
  navigationProgressMeters: number;
  remainingRouteDistanceMeters: number | null;
  currentInstruction: string | null;
  gpsWeak?: boolean;
  lastSpeech: NavSpeechEffect | null;
}

export type RouteFailureReason =
  | 'permissionDenied' | 'servicesDisabled' | 'timeout' | 'unavailable'
  | 'outsideServiceArea' | 'tooLong' | 'notFound' | 'unsupportedLanguage' | 'failed';

export type NavigationAction = NavIntent
  | { type: 'SEARCH_COMPLETE'; searchId: number; places: PlaceResult[] }
  | { type: 'SEARCH_FAILED'; searchId: number; outsideServiceArea?: boolean }
  | { type: 'LOCATION_FAILED'; searchId: number; reason: 'permissionDenied' | 'servicesDisabled' | 'timeout' | 'unavailable' }
  | {
    type: 'ROUTE_COMPLETE';
    routeRequestId: number;
    route: WalkingRoute;
    language: 'en' | 'hi';
    currentPosition?: LocationCoordinates;
  }
  | { type: 'ROUTE_FAILED'; routeRequestId: number; reason: RouteFailureReason }
  | { type: 'REROUTE'; origin?: LocationCoordinates }
  | {
    type: 'TRACKING_UPDATE';
    progressMeters: number;
    remainingMeters: number;
    currentInstruction: string | null;
    currentPosition?: LocationCoordinates;
    gpsWeak?: boolean;
    turnPrompt?: { stage: 30 | 10; instruction: string };
    nearDestination?: boolean;
  }
  | { type: 'GUIDANCE_PROMPT'; key: 'initialDirection' | 'initialDirectionUnreliable' | 'gpsWeak'; values?: Record<string, string> }
  | { type: 'ARRIVE' };

export const initialNavigationState: NavigationState = {
  status: 'IDLE',
  query: null,
  places: [],
  selectedPlace: null,
  searchId: 0,
  routeRequestId: 0,
  route: null,
  routeLanguage: null,
  currentPosition: null,
  navigationProgressMeters: 0,
  remainingRouteDistanceMeters: null,
  currentInstruction: null,
  lastSpeech: null,
};

export function scheduleConfirmationRepeat(callback: () => void, delayMs: number): () => void {
  const timer = setTimeout(callback, delayMs);
  return () => clearTimeout(timer);
}

const say = (
  state: NavigationState,
  key: NavSpeechKey,
  values?: Record<string, string>,
  places?: PlaceResult[],
) => {
  const effect: NavSpeechEffect = { type: 'speak', key };
  if (values) effect.values = values;
  if (places) effect.places = places;
  return { state: { ...state, lastSpeech: effect }, effects: [effect] };
};

const locationFailureSpeech: Record<
  Extract<NavigationAction, { type: 'LOCATION_FAILED' }>['reason'],
  NavSpeechKey
> = {
  permissionDenied: 'locationPermissionDenied',
  servicesDisabled: 'locationServicesDisabled',
  timeout: 'locationTimeout',
  unavailable: 'locationUnavailable',
};

const routeFailureSpeech: Record<Exclude<RouteFailureReason, 'permissionDenied' | 'servicesDisabled' | 'timeout' | 'unavailable'>, NavSpeechKey> = {
  tooLong: 'routeTooLong',
  notFound: 'routeNotFound',
  unsupportedLanguage: 'unsupportedLanguage',
  outsideServiceArea: 'outsideServiceArea',
  failed: 'routeError',
};

function choosePlace(state: NavigationState, selectedPlace: PlaceResult): ReturnType<typeof reduceNavigation> {
  const plan = state.itinerary;
  if (plan?.remaining.length) {
    const [query, ...remaining] = plan.remaining;
    const searchId = state.searchId + 1;
    return {
      state: { ...state, query, searchId, places: [], status: 'SEARCHING',
        itinerary: { remaining, via: [...plan.via, selectedPlace] } },
      effects: [{ type: 'search', query, searchId }],
    };
  }
  return say({ ...state, status: 'CONFIRMING', selectedPlace }, 'confirmDestination', {
    name: selectedPlace.name, area: selectedPlace.area, distanceMeters: String(selectedPlace.distanceMeters),
  });
}

export function reduceNavigation(
  state: NavigationState,
  action: NavigationAction | null,
): { state: NavigationState; effects: NavigationEffect[] } {
  if (!action) return { state, effects: [] };

  switch (action.type) {
    case 'SET_DESTINATION': {
      const searchId = state.searchId + 1;
      const next = {
        ...state,
        status: 'SEARCHING' as const,
        query: action.query,
        itinerary: action.remaining ? { remaining: action.remaining, via: [] } : undefined,
        places: [],
        selectedPlace: null,
        searchId,
        routeRequestId: state.routeRequestId + 1,
        route: null,
        routeLanguage: null,
        currentPosition: null,
        gpsWeak: false,
        navigationProgressMeters: 0,
        remainingRouteDistanceMeters: null,
        currentInstruction: null,
      };
      return { state: next, effects: [{ type: 'search', query: action.query, searchId }] };
    }
    case 'SEARCH_COMPLETE': {
      if (state.status !== 'SEARCHING' || action.searchId !== state.searchId) return { state, effects: [] };
      if (action.places.length === 0) {
        return say({ ...state, status: 'IDLE', query: null, places: [], selectedPlace: null }, 'noResults');
      }
      if (action.places.length === 1) {
        return choosePlace({ ...state, places: action.places }, action.places[0]);
      }
      const next = { ...state, status: 'CHOOSING' as const, places: action.places, selectedPlace: null };
      return say(next, 'chooseDestination', undefined, action.places);
    }
    case 'SEARCH_FAILED':
      if (state.status !== 'SEARCHING' || action.searchId !== state.searchId) return { state, effects: [] };
      return say({ ...state, status: 'IDLE', query: null, places: [], selectedPlace: null }, action.outsideServiceArea ? 'outsideServiceArea' : 'searchError');
    case 'LOCATION_FAILED':
      if (state.status !== 'SEARCHING' || action.searchId !== state.searchId) return { state, effects: [] };
      return say(
        { ...state, status: 'IDLE', query: null, places: [], selectedPlace: null },
        locationFailureSpeech[action.reason],
      );
    case 'CONFIRM': {
      if (state.status !== 'CONFIRMING' || !state.selectedPlace) {
        return state.status === 'CHOOSING' ? say(state, 'selectPrompt') : { state, effects: [] };
      }
      const routeRequestId = state.routeRequestId + 1;
      const next = { ...state, status: 'ROUTING' as const, routeRequestId };
      return {
        state: next,
        effects: [{
          type: 'requestRoute',
          routeRequestId,
          place: state.selectedPlace,
          rerouting: false,
        }],
      };
    }
    case 'ROUTE_COMPLETE': {
      if ((state.status !== 'ROUTING' && state.status !== 'NAVIGATING') ||
          action.routeRequestId !== state.routeRequestId) return { state, effects: [] };
      const next = {
        ...state,
        status: 'NAVIGATING' as const,
        route: action.route,
        routeLanguage: action.language,
        currentPosition: action.currentPosition || state.currentPosition,
        gpsWeak: false,
        navigationProgressMeters: 0,
        remainingRouteDistanceMeters: action.route.distanceMeters,
        currentInstruction: action.route.maneuvers[0]?.instruction || null,
      };
      return say(next, 'routeReady', {
        name: state.selectedPlace?.name || '',
        area: state.selectedPlace?.area || '',
        distanceMeters: String(action.route.distanceMeters),
        durationSeconds: String(action.route.durationSeconds),
      });
    }
    case 'ROUTE_FAILED': {
      if ((state.status !== 'ROUTING' && state.status !== 'NAVIGATING') ||
          action.routeRequestId !== state.routeRequestId) return { state, effects: [] };
      const isRerouteFailure = state.status === 'NAVIGATING';
      const next = isRerouteFailure
        ? {
          ...initialNavigationState,
          searchId: state.searchId,
          routeRequestId: state.routeRequestId,
        }
        : { ...state, status: 'CONFIRMING' as const, route: null, routeLanguage: null };
      const key = action.reason in locationFailureSpeech
        ? locationFailureSpeech[action.reason as keyof typeof locationFailureSpeech]
        : routeFailureSpeech[action.reason as keyof typeof routeFailureSpeech];
      return say(next, key);
    }
    case 'REROUTE': {
      if (state.status !== 'NAVIGATING' || !state.selectedPlace) return { state, effects: [] };
      const routeRequestId = state.routeRequestId + 1;
      return {
        state: { ...state, routeRequestId },
        effects: [{
          type: 'requestRoute',
          routeRequestId,
          place: state.selectedPlace,
          origin: action.origin,
          rerouting: true,
        }],
      };
    }
    case 'TRACKING_UPDATE': {
      if (state.status !== 'NAVIGATING') return { state, effects: [] };
      const next = {
        ...state,
        status: action.nearDestination ? 'ARRIVED' as const : state.status,
        gpsWeak: !!action.gpsWeak,
        navigationProgressMeters: action.progressMeters,
        remainingRouteDistanceMeters: action.remainingMeters,
        currentInstruction: action.nearDestination ? null : action.currentInstruction,
        currentPosition: action.currentPosition || state.currentPosition,
      };
      if (action.nearDestination) return say(next, 'nearDestination');
      if (action.gpsWeak) return say(next, 'gpsWeak');
      if (action.turnPrompt) {
        return say(next, 'turnPrompt', {
          stage: String(action.turnPrompt.stage),
          instruction: action.turnPrompt.instruction,
        });
      }
      return { state: next, effects: [] };
    }
    case 'GUIDANCE_PROMPT':
      if (state.status !== 'NAVIGATING' || state.gpsWeak) return { state, effects: [] };
      return say(action.key === 'gpsWeak' ? { ...state, gpsWeak: true } : state, action.key, action.values);
    case 'SELECT': {
      if (state.status !== 'CHOOSING') return { state, effects: [] };
      const selectedPlace = state.places[action.index - 1];
      if (!selectedPlace) return say(state, 'selectPrompt');
      return choosePlace(state, selectedPlace);
    }
    case 'REJECT':
      if (state.status === 'CONFIRMING' && state.places.length > 1) {
        const next = { ...state, status: 'CHOOSING' as const, selectedPlace: null };
        return say(next, 'chooseDestination', undefined, next.places);
      }
      if (state.status === 'CONFIRMING' || state.status === 'CHOOSING') {
        return say({
          ...initialNavigationState,
          searchId: state.searchId + 1,
          routeRequestId: state.routeRequestId + 1,
        }, 'rejected');
      }
      return { state, effects: [] };
    case 'REPEAT':
      if (state.status === 'NAVIGATING' && state.gpsWeak) return say(state, 'gpsWeak');
      if (state.status === 'NAVIGATING' && state.currentInstruction) {
        return say(state, 'repeatInstruction', { instruction: state.currentInstruction });
      }
      return state.status !== 'IDLE' && state.lastSpeech
        ? { state, effects: [state.lastSpeech] }
        : { state, effects: [] };
    case 'STATUS':
      if (state.status === 'NAVIGATING' && state.remainingRouteDistanceMeters !== null) {
        return say(state, 'remainingRouteDistance', {
          distanceMeters: String(state.remainingRouteDistanceMeters),
        });
      }
      if (state.selectedPlace) {
        return say(state, 'distanceToDestination', {
          name: state.selectedPlace.name,
          distanceMeters: String(state.selectedPlace.distanceMeters),
        });
      }
      if (state.status === 'CHOOSING') return say(state, 'chooseDestination', undefined, state.places);
      return state.status !== 'IDLE' ? say(state, 'distanceUnavailable') : { state, effects: [] };
    case 'CANCEL':
      if (state.status === 'IDLE') return { state, effects: [] };
      return say({
        ...initialNavigationState,
        searchId: state.searchId + 1,
        routeRequestId: state.routeRequestId + 1,
      }, 'cancelled');
    case 'ARRIVE':
      return state.status === 'NAVIGATING'
        ? say({ ...state, status: 'ARRIVED', currentInstruction: null, remainingRouteDistanceMeters: 0 }, 'nearDestination')
        : { state, effects: [] };
  }
}
