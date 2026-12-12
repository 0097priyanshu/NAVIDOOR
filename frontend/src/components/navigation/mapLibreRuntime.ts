import Constants from 'expo-constants';
import { Platform, UIManager } from 'react-native';

export interface NativeMapLibreModule {
  Camera: any;
  GeoJSONSource: any;
  Layer: any;
  Map: any;
}

let cachedModule: NativeMapLibreModule | null | undefined;

/**
 * Loads @maplibre/maplibre-react-native only when running in a native build
 * where MLRNMapView is registered. Returns null in Expo Go or Web so the app
 * cleanly renders its fallback map instead of crashing on a missing native view.
 */
export function getNativeMapLibre(): NativeMapLibreModule | null {
  if (cachedModule !== undefined) {
    return cachedModule;
  }

  if (Platform.OS === 'web') {
    cachedModule = null;
    return cachedModule;
  }

  const isExpoGo = Constants.executionEnvironment === 'storeClient';
  const hasNativeView = Boolean(UIManager.getViewManagerConfig?.('MLRNMapView'));

  if (isExpoGo || !hasNativeView) {
    cachedModule = null;
    return cachedModule;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@maplibre/maplibre-react-native');
    if (mod?.Map && mod?.Camera && mod?.GeoJSONSource && mod?.Layer) {
      cachedModule = mod as NativeMapLibreModule;
      return cachedModule;
    }
  } catch (err) {
    console.warn('[MapLibreRuntime] Native MapLibre unavailable, using OSM fallback:', err);
  }

  cachedModule = null;
  return cachedModule;
}
