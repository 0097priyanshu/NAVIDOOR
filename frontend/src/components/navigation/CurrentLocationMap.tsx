import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CameraRef } from '@maplibre/maplibre-react-native';
import type { FeatureCollection, Point } from 'geojson';
import { getNativeMapLibre } from './mapLibreRuntime';
import { ExpoGoOsmMapFallback } from './ExpoGoOsmMapFallback';

export interface CurrentLocationCoordinate {
  latitude: number;
  longitude: number;
}

interface CurrentLocationMapProps {
  coordinate: CurrentLocationCoordinate | null;
  label: string;
}

interface LocationProperties {
  label: string;
}

const FALLBACK_DEV_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const MAP_STYLE_URL = process.env.EXPO_PUBLIC_MAP_STYLE_URL?.trim() || FALLBACK_DEV_STYLE_URL;

export default function CurrentLocationMap({ coordinate, label }: CurrentLocationMapProps) {
  const cameraRef = useRef<CameraRef>(null);
  const mapReady = useRef(false);
  const [mapFailed, setMapFailed] = useState(false);

  const center: [number, number] | null = coordinate
    ? [coordinate.longitude, coordinate.latitude]
    : null;
  const data = useMemo<FeatureCollection<Point, LocationProperties>>(() => ({
    type: 'FeatureCollection',
    features: center ? [{
      type: 'Feature',
      properties: { label },
      geometry: { type: 'Point', coordinates: center },
    }] : [],
  }), [center?.[0], center?.[1], label]);

  const followPosition = () => {
    if (!center) return;
    mapReady.current = true;
    cameraRef.current?.easeTo({ center, zoom: 16, duration: 250 });
  };

  useEffect(() => {
    if (mapReady.current) followPosition();
  }, [coordinate?.latitude, coordinate?.longitude]);

  if (!center) {
    return (
      <View style={styles.waiting}>
        <Text style={styles.waitingText}>Waiting for your GPS location…</Text>
      </View>
    );
  }

  const nativeMapLibre = getNativeMapLibre();
  if (!nativeMapLibre) {
    return (
      <View style={styles.container} accessibilityLabel="Map showing your current location">
        <ExpoGoOsmMapFallback
          model={{
            navigationStatus: 'IDLE',
            currentPosition: center,
            userHeading: null,
            destinationName: null,
            destinationCoordinate: null,
            routeCoordinates: [],
            alternateRoutes: [],
            candidatePins: [],
          }}
        />
      </View>
    );
  }

  const { Camera, GeoJSONSource, Layer, Map } = nativeMapLibre;

  return (
    <View style={styles.container} accessibilityLabel="Map showing your current location">
      <Map
        style={styles.map}
        mapStyle={MAP_STYLE_URL}
        attribution
        logo
        androidView="texture"
        onDidFinishLoadingMap={() => {
          setMapFailed(false);
          followPosition();
        }}
        onDidFailLoadingMap={() => setMapFailed(true)}
      >
        <Camera ref={cameraRef} initialViewState={{ center, zoom: 16 }} />
        <GeoJSONSource id="current-location-source" data={data}>
          <Layer
            type="circle"
            id="current-location-marker"
            paint={{
              'circle-color': '#16A34A',
              'circle-radius': 9,
              'circle-stroke-color': '#FFFFFF',
              'circle-stroke-width': 3,
            }}
          />
          <Layer
            type="symbol"
            id="current-location-label"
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
              'text-halo-width': 2,
            }}
          />
        </GeoJSONSource>
      </Map>
      {mapFailed && (
        <View style={styles.failure}>
          <Text style={styles.failureText}>Map tiles unavailable. Check your internet connection.</Text>
        </View>
      )}
      <View pointerEvents="none" style={styles.attribution}>
        <Text style={styles.attributionText}>© Esri, OpenStreetMap contributors</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 190,
    marginBottom: 10,
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#CBD5E1',
  },
  map: {
    flex: 1,
  },
  waiting: {
    height: 190,
    marginBottom: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  waitingText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
  },
  attribution: {
    position: 'absolute',
    left: 4,
    bottom: 3,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.9)',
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
