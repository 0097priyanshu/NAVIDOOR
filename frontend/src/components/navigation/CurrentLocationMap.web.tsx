import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CurrentLocationCoordinate } from './CurrentLocationMap';

interface CurrentLocationMapProps {
  coordinate: CurrentLocationCoordinate | null;
  label: string;
}

export default function CurrentLocationMap({ coordinate, label }: CurrentLocationMapProps) {
  return (
    <View style={styles.container} accessibilityLabel="Native location map is unavailable on web">
      <Text style={styles.title}>
        {coordinate ? `Current location: ${label}` : 'Waiting for your GPS location…'}
      </Text>
      <Text style={styles.detail}>
        {coordinate
          ? `${coordinate.latitude.toFixed(5)}, ${coordinate.longitude.toFixed(5)}`
          : 'Allow location access to see your location.'}
      </Text>
      <Text style={styles.attribution}>Map preview is available in the Android/iOS development build.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 190,
    marginBottom: 10,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  title: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  detail: {
    marginTop: 6,
    color: '#334155',
    fontSize: 11,
  },
  attribution: {
    position: 'absolute',
    left: 6,
    bottom: 4,
    color: '#334155',
    fontSize: 8,
    textAlign: 'center',
  },
});
