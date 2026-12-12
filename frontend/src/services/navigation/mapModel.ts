import type { LocationCoordinates } from './placeSearch';
import type { NavigationState, NavigationStatus } from './navMachine';
import type { RouteOption } from './routeService';

export type MapCoordinate = [longitude: number, latitude: number];

export interface NavigationMapModel {
  routeCoordinates: MapCoordinate[];
  currentPosition: MapCoordinate | null;
  destinationCoordinate: MapCoordinate;
  destinationName: string;
}

export function toMapCoordinate({ lat, lon }: LocationCoordinates): MapCoordinate {
  return [lon, lat];
}

export function createNavigationMapModel(
  activeMode: string,
  navigation: NavigationState,
): NavigationMapModel | null {
  if (activeMode !== 'navigate' || navigation.status !== 'NAVIGATING' ||
      !navigation.route || !navigation.selectedPlace) return null;

  return {
    routeCoordinates: navigation.route.shape.map(toMapCoordinate),
    currentPosition: navigation.currentPosition
      ? toMapCoordinate(navigation.currentPosition)
      : null,
    destinationCoordinate: toMapCoordinate(navigation.selectedPlace),
    destinationName: navigation.selectedPlace.name,
  };
}

export interface CandidateMapPin {
  id: string;
  index: number;
  name: string;
  area: string;
  distanceMeters: number;
  coordinate: MapCoordinate;
}

export interface InteractiveRouteLine {
  id: string;
  coordinates: MapCoordinate[];
  selected: boolean;
  durationSeconds?: number;
  distanceMeters?: number;
}

export interface MapLandmarkPin {
  id: string;
  name: string;
  category: string;
  coordinate: MapCoordinate;
}

export interface MapFacilityPin {
  id: string;
  name: string;
  category: string;
  distanceMeters: number;
  coordinate: MapCoordinate;
  selected: boolean;
}

export interface InteractiveMapModel {
  routeCoordinates: MapCoordinate[];
  alternateRoutes: InteractiveRouteLine[];
  currentPosition: MapCoordinate | null;
  customOriginCoordinate?: MapCoordinate | null;
  customOriginName?: string | null;
  userHeading: number | null;
  destinationCoordinate: MapCoordinate | null;
  destinationName: string | null;
  candidatePins: CandidateMapPin[];
  landmarks?: MapLandmarkPin[];
  facilities?: MapFacilityPin[];
  navigationStatus: NavigationStatus;
}

export function createInteractiveMapModel(
  navigation: NavigationState,
  livePosition: (LocationCoordinates & { heading?: number | null }) | null,
  routeOptions: RouteOption[] = [],
  selectedRouteId: string | null = null,
  extras?: {
    customOrigin?: { name: string; lat: number; lon: number } | null;
    facilities?: Array<{ id: string; name: string; category: string; distanceMeters: number; lat: number; lon: number }>;
    selectedFacilityId?: string | null;
  },
): InteractiveMapModel {
  const effectivePosition = navigation.currentPosition || livePosition;
  const currentPosition = effectivePosition ? toMapCoordinate(effectivePosition) : null;
  const customOriginCoordinate = extras?.customOrigin ? toMapCoordinate(extras.customOrigin) : null;
  const customOriginName = extras?.customOrigin?.name || null;
  const userHeading = livePosition?.heading != null && Number.isFinite(livePosition.heading) && livePosition.heading >= 0
    ? livePosition.heading
    : null;
  const facilityPins: MapFacilityPin[] = (extras?.facilities || []).map((f) => ({
    id: f.id,
    name: f.name,
    category: f.category,
    distanceMeters: f.distanceMeters,
    coordinate: [f.lon, f.lat],
    selected: f.id === extras?.selectedFacilityId,
  }));

  if (navigation.status === 'NAVIGATING' && navigation.route && navigation.selectedPlace) {
    const routeCoordinates = navigation.route.shape.map(toMapCoordinate);
    const landmarks: MapLandmarkPin[] = (navigation.route.landmarks || []).map((l) => ({
      id: l.id,
      name: l.name,
      category: l.category,
      coordinate: [l.lon, l.lat],
    }));
    return {
      routeCoordinates,
      alternateRoutes: [{
        id: 'active',
        coordinates: routeCoordinates,
        selected: true,
        durationSeconds: navigation.route.durationSeconds,
        distanceMeters: navigation.route.distanceMeters,
      }],
      currentPosition,
      customOriginCoordinate,
      customOriginName,
      userHeading,
      destinationCoordinate: toMapCoordinate(navigation.selectedPlace),
      destinationName: navigation.selectedPlace.name,
      candidatePins: [],
      landmarks,
      facilities: facilityPins,
      navigationStatus: navigation.status,
    };
  }

  if ((navigation.status === 'CONFIRMING' || navigation.status === 'ROUTING' || navigation.status === 'ARRIVED') &&
      navigation.selectedPlace) {
    const selectedOption = routeOptions.find((r) => r.id === selectedRouteId) || routeOptions[0] || null;
    const activeRoute = navigation.route || selectedOption;
    const activeShape = activeRoute?.shape || [];
    const routeCoordinates = activeShape.map(toMapCoordinate);
    const landmarks: MapLandmarkPin[] = (activeRoute?.landmarks || []).map((l) => ({
      id: l.id,
      name: l.name,
      category: l.category,
      coordinate: [l.lon, l.lat],
    }));
    const alternateRoutes: InteractiveRouteLine[] = routeOptions.length > 0
      ? routeOptions.map((option) => ({
          id: option.id,
          coordinates: option.shape.map(toMapCoordinate),
          selected: option.id === (selectedOption?.id || null),
          durationSeconds: option.durationSeconds,
          distanceMeters: option.distanceMeters,
        }))
      : routeCoordinates.length >= 2
        ? [{
            id: 'active',
            coordinates: routeCoordinates,
            selected: true,
            durationSeconds: activeRoute?.durationSeconds,
            distanceMeters: activeRoute?.distanceMeters,
          }]
        : [];
    return {
      routeCoordinates,
      alternateRoutes,
      currentPosition,
      customOriginCoordinate,
      customOriginName,
      userHeading,
      destinationCoordinate: toMapCoordinate(navigation.selectedPlace),
      destinationName: navigation.selectedPlace.name,
      candidatePins: [],
      landmarks,
      facilities: facilityPins,
      navigationStatus: navigation.status,
    };
  }

  if (navigation.status === 'CHOOSING' && navigation.places.length > 0) {
    return {
      routeCoordinates: [],
      alternateRoutes: [],
      currentPosition,
      customOriginCoordinate,
      customOriginName,
      userHeading,
      destinationCoordinate: null,
      destinationName: null,
      candidatePins: navigation.places.map((place, idx) => ({
        id: place.id,
        index: idx + 1,
        name: place.name,
        area: place.area,
        distanceMeters: place.distanceMeters,
        coordinate: toMapCoordinate(place),
      })),
      landmarks: [],
      facilities: facilityPins,
      navigationStatus: navigation.status,
    };
  }

  return {
    routeCoordinates: [],
    alternateRoutes: [],
    currentPosition,
    customOriginCoordinate,
    customOriginName,
    userHeading,
    destinationCoordinate: null,
    destinationName: null,
    candidatePins: [],
    landmarks: [],
    facilities: facilityPins,
    navigationStatus: navigation.status,
  };
}
