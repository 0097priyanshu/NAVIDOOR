import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type {
  CameraRef,
  FilterSpecification,
  StyleSpecification,
} from '@maplibre/maplibre-react-native';
import type { Feature, FeatureCollection, GeoJsonProperties, LineString, Point } from 'geojson';
import { puneMapCenter, type InteractiveMapModel, type MapCoordinate } from '../../services/navigation/mapModel';
import { getNativeMapLibre } from './mapLibreRuntime';
import { ExpoGoOsmMapFallback, type ZoomDeltaSignal } from './ExpoGoOsmMapFallback';

interface MapFeatureProperties {
  kind: 'route-alt' | 'route-selected' | 'current' | 'destination' | 'candidate';
  label: string;
  routeId?: string;
  candidateIndex?: number;
}

const OPENFREEMAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const CONFIGURED_STYLE_URL = process.env.EXPO_PUBLIC_MAP_STYLE_URL?.trim() || OPENFREEMAP_STYLE_URL;

const OSM_RASTER_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      attribution: '© Esri, OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster',
      source: 'osm',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

const altRouteFilter: FilterSpecification = ['==', ['get', 'kind'], 'route-alt'];
const selectedRouteFilter: FilterSpecification = ['==', ['get', 'kind'], 'route-selected'];
const currentPositionFilter: FilterSpecification = ['==', ['get', 'kind'], 'current'];
const destinationFilter: FilterSpecification = ['==', ['get', 'kind'], 'destination'];
const candidateFilter: FilterSpecification = ['==', ['get', 'kind'], 'candidate'];

export interface NavigationMapViewProps {
  model: InteractiveMapModel;
  followUser?: boolean;
  recenterSignal?: number;
  fitRouteSignal?: number;
  zoomDeltaSignal?: ZoomDeltaSignal;
  onSelectCandidate?: (index: number) => void;
  onSelectRoute?: (routeId: string) => void;
  onSelectFacility?: (facilityId: string) => void;
}

function computeBounds(coords: MapCoordinate[]): [number, number, number, number] | null {
  if (coords.length === 0) return null;
  let minLon = coords[0][0];
  let maxLon = coords[0][0];
  let minLat = coords[0][1];
  let maxLat = coords[0][1];
  for (const [lon, lat] of coords) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  const lonPad = Math.max(0.0012, (maxLon - minLon) * 0.14);
  const latPad = Math.max(0.0012, (maxLat - minLat) * 0.14);
  return [minLon - lonPad, minLat - latPad, maxLon + lonPad, maxLat + latPad];
}

export default function NavigationMapView({
  model,
  followUser = true,
  recenterSignal = 0,
  fitRouteSignal = 0,
  zoomDeltaSignal,
  onSelectCandidate,
  onSelectRoute,
  onSelectFacility,
}: NavigationMapViewProps) {
  const cameraRef = useRef<CameraRef>(null);
  const mapReady = useRef(false);
  const [useFallbackRaster, setUseFallbackRaster] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [mapReadyTick, setMapReadyTick] = useState(0);

  const fallbackCenter: MapCoordinate = puneMapCenter;
  const center =
    model.currentPosition ||
    model.routeCoordinates[0] ||
    model.destinationCoordinate ||
    model.candidatePins[0]?.coordinate ||
    fallbackCenter;
  const hasRealCenter = Boolean(
    model.currentPosition ||
    model.routeCoordinates.length > 0 ||
    model.destinationCoordinate ||
    model.candidatePins.length > 0,
  );

  const latestCenter = useRef(center);
  latestCenter.current = center;
  const latestModel = useRef(model);
  latestModel.current = model;

  const [nativeZoom, setNativeZoom] = useState(16);

  const data = useMemo<FeatureCollection<LineString | Point, MapFeatureProperties | GeoJsonProperties>>(() => {
    const features: Feature<LineString | Point, MapFeatureProperties>[] = [];

    for (const alt of model.alternateRoutes) {
      if (alt.coordinates.length < 2) continue;
      features.push({
        type: 'Feature',
        id: `route-${alt.id}`,
        properties: {
          kind: alt.selected ? 'route-selected' : 'route-alt',
          label: alt.selected ? 'SELECTED ROUTE' : 'ALT ROUTE',
          routeId: alt.id,
        },
        geometry: { type: 'LineString', coordinates: alt.coordinates },
      });
    }

    for (const pin of model.candidatePins) {
      features.push({
        type: 'Feature',
        id: `candidate-${pin.id}`,
        properties: {
          kind: 'candidate',
          label: `${pin.index}. ${pin.name}`,
          candidateIndex: pin.index,
        },
        geometry: { type: 'Point', coordinates: pin.coordinate },
      });
    }

    for (const fac of model.facilities || []) {
      features.push({
        type: 'Feature',
        id: `facility-${fac.id}`,
        properties: {
          kind: 'candidate',
          label: fac.name,
        },
        geometry: { type: 'Point', coordinates: fac.coordinate },
      });
    }

    if (model.currentPosition) {
      features.push({
        type: 'Feature',
        id: 'current-position',
        properties: { kind: 'current', label: 'You' },
        geometry: { type: 'Point', coordinates: model.currentPosition },
      });
    }

    if (model.destinationCoordinate && model.destinationName) {
      features.push({
        type: 'Feature',
        id: 'destination',
        properties: { kind: 'destination', label: model.destinationName },
        geometry: { type: 'Point', coordinates: model.destinationCoordinate },
      });
    }

    return { type: 'FeatureCollection', features };
  }, [model]);

  const fitAllPoints = () => {
    if (!mapReady.current) return;
    const m = latestModel.current;
    const pts: MapCoordinate[] = [];
    for (const r of m.alternateRoutes) pts.push(...r.coordinates);
    if (pts.length === 0) pts.push(...m.routeCoordinates);
    if (m.currentPosition) pts.push(m.currentPosition);
    if (m.destinationCoordinate) pts.push(m.destinationCoordinate);
    for (const pin of m.candidatePins) pts.push(pin.coordinate);
    const bounds = computeBounds(pts);
    if (bounds && pts.length >= 2) {
      try {
        cameraRef.current?.fitBounds(bounds, {
          padding: { top: 145, right: 44, bottom: 270, left: 44 },
          pitch: 0,
          bearing: 0,
          duration: 380,
        });
      } catch (error) {
        console.warn('[NavigationMap] Could not fit route bounds:', error);
      }
    }
  };

  const followCurrentPosition = () => {
    if (!mapReady.current || !hasRealCenter) return;
    const m = latestModel.current;
    const isNavigating = m.navigationStatus === 'NAVIGATING';
    try {
      cameraRef.current?.easeTo({
        center: latestCenter.current,
        zoom: isNavigating ? 17 : 16,
        pitch: isNavigating ? 35 : 0,
        bearing: isNavigating && m.userHeading !== null ? m.userHeading : 0,
        duration: 320,
      });
    } catch (error) {
      console.warn('[NavigationMap] Could not follow latest position:', error);
    }
  };

  useEffect(() => {
    if (!mapReady.current) return;
    if ((model.candidatePins.length > 0 && model.routeCoordinates.length === 0) ||
        (model.navigationStatus === 'CONFIRMING' && model.alternateRoutes.length > 0)) {
      fitAllPoints();
    } else if (followUser && model.currentPosition) {
      followCurrentPosition();
    }
  }, [
    followUser,
    mapReadyTick,
    model.navigationStatus,
    model.currentPosition?.[0],
    model.currentPosition?.[1],
    model.candidatePins.length,
    model.alternateRoutes.length,
    model.routeCoordinates.length,
  ]);

  useEffect(() => {
    if (recenterSignal > 0 && mapReady.current) {
      followCurrentPosition();
    }
  }, [recenterSignal]);

  useEffect(() => {
    if (fitRouteSignal > 0 && mapReady.current) {
      fitAllPoints();
    }
  }, [fitRouteSignal]);

  useEffect(() => {
    if (!zoomDeltaSignal || zoomDeltaSignal.nonce <= 0 || !mapReady.current) return;
    setNativeZoom((prev) => {
      const next = Math.max(4, Math.min(19, prev + zoomDeltaSignal.delta));
      try {
        cameraRef.current?.easeTo({ center: latestCenter.current, zoom: next, duration: 220 });
      } catch {}
      return next;
    });
  }, [zoomDeltaSignal?.nonce]);

  const nativeMapLibre = getNativeMapLibre();
  if (!nativeMapLibre) {
    return (
      <ExpoGoOsmMapFallback
        model={model}
        followUser={followUser}
        recenterSignal={recenterSignal}
        fitRouteSignal={fitRouteSignal}
        zoomDeltaSignal={zoomDeltaSignal}
        onSelectCandidate={onSelectCandidate}
        onSelectRoute={onSelectRoute}
        onSelectFacility={onSelectFacility}
      />
    );
  }

  const { Camera, GeoJSONSource, Layer, Map } = nativeMapLibre;

  return (
    <View style={styles.container}>
      <Map
        style={styles.map}
        mapStyle={useFallbackRaster ? OSM_RASTER_STYLE : CONFIGURED_STYLE_URL}
        attribution
        logo
        androidView="texture"
        onDidFinishLoadingMap={() => {
          mapReady.current = true;
          setMapFailed(false);
          setMapReadyTick((t) => t + 1);
          const m = latestModel.current;
          if (m.alternateRoutes.length > 0 && m.navigationStatus !== 'NAVIGATING') {
            fitAllPoints();
          } else if (m.candidatePins.length > 0) {
            fitAllPoints();
          } else if (hasRealCenter) {
            followCurrentPosition();
          }
        }}
        onDidFailLoadingMap={() => {
          if (!useFallbackRaster) {
            setUseFallbackRaster(true);
          } else {
            setMapFailed(true);
          }
        }}
      >
        <Camera
          ref={cameraRef}
          initialViewState={{ center, zoom: hasRealCenter ? 16 : 12 }}
        />
        <GeoJSONSource id="navigation-map-data" data={data}>
          <Layer
            type="line"
            id="navigation-alt-route-casing"
            filter={altRouteFilter}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{
              'line-color': '#FFFFFF',
              'line-width': 7,
              'line-opacity': 0.8,
            }}
          />
          <Layer
            type="line"
            id="navigation-alt-route-line"
            filter={altRouteFilter}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{
              'line-color': '#64748B',
              'line-width': 4.5,
              'line-opacity': 0.85,
            }}
          />
          <Layer
            type="line"
            id="navigation-route-casing"
            filter={selectedRouteFilter}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{
              'line-color': '#FFFFFF',
              'line-width': 10,
              'line-opacity': 0.98,
            }}
          />
          <Layer
            type="line"
            id="navigation-route-line"
            filter={selectedRouteFilter}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{
              'line-color': '#2563EB',
              'line-width': 6.5,
              'line-opacity': 0.98,
            }}
          />
          <Layer
            type="circle"
            id="candidate-markers"
            filter={candidateFilter}
            paint={{
              'circle-color': '#F59E0B',
              'circle-radius': 9,
              'circle-stroke-color': '#FFFFFF',
              'circle-stroke-width': 3,
            }}
          />
          <Layer
            type="circle"
            id="current-position-accuracy"
            filter={currentPositionFilter}
            paint={{
              'circle-color': 'rgba(37, 99, 235, 0.22)',
              'circle-radius': 24,
              'circle-stroke-color': 'rgba(37, 99, 235, 0.4)',
              'circle-stroke-width': 1.5,
            }}
          />
          <Layer
            type="circle"
            id="current-position-marker"
            filter={currentPositionFilter}
            paint={{
              'circle-color': '#2563EB',
              'circle-radius': 10,
              'circle-stroke-color': '#FFFFFF',
              'circle-stroke-width': 3.5,
            }}
          />
          <Layer
            type="circle"
            id="destination-marker"
            filter={destinationFilter}
            paint={{
              'circle-color': '#DC2626',
              'circle-radius': 10,
              'circle-stroke-color': '#FFFFFF',
              'circle-stroke-width': 3.5,
            }}
          />
          {!useFallbackRaster && (
            <Layer
              type="symbol"
              id="navigation-marker-labels"
              filter={['in', ['get', 'kind'], ['literal', ['destination', 'candidate']]]}
              layout={{
                'text-field': ['get', 'label'],
                'text-size': 11,
                'text-offset': [0, 1.5],
                'text-anchor': 'top',
                'text-allow-overlap': true,
              }}
              paint={{
                'text-color': '#0F172A',
                'text-halo-color': '#FFFFFF',
                'text-halo-width': 2.5,
              }}
            />
          )}
        </GeoJSONSource>
      </Map>
      <View pointerEvents="none" style={styles.attribution}>
        <Text style={styles.attributionText}>© Esri, OpenStreetMap contributors</Text>
      </View>
      {mapFailed && (
        <View style={styles.failure}>
          <Text style={styles.failureText}>Map tiles unavailable. Voice guidance continues.</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
  },
  map: {
    flex: 1,
  },
  attribution: {
    position: 'absolute',
    left: 6,
    bottom: 204,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.88)',
  },
  attributionText: {
    color: '#334155',
    fontSize: 8,
  },
  failure: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    backgroundColor: 'rgba(248,250,252,0.94)',
  },
  failureText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
});
