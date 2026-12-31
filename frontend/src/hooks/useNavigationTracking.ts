import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { confirmationRepeatMs, maxLocationAgeMs } from '../services/navigation/puneServiceArea.json';
import { scheduleConfirmationRepeat } from '../services/navigation/navMachine';
import { distanceBetween, getInitialRelativeDirection } from '../services/navigation/routeTracker';
import { useNavidoorStore } from '../store/useNavidoorStore';

const KEEP_AWAKE_TAG = 'navidoor-walking-navigation';

export function useNavigationTracking(): void {
  const activeMode = useNavidoorStore((state) => state.activeMode);
  const navigation = useNavidoorStore((state) => state.navigationState);
  const activeLanguageCode = useNavidoorStore((state) => state.activeLanguageCode);
  const updateNavigationFix = useNavidoorStore((state) => state.updateNavigationFix);
  const setLiveUserPosition = useNavidoorStore((state) => state.setLiveUserPosition);
  const setLiveUserAddress = useNavidoorStore((state) => state.setLiveUserAddress);
  const announceInitialDirection = useNavidoorStore((state) => state.announceInitialDirection);
  const announceNavigationGpsWeak = useNavidoorStore((state) => state.announceNavigationGpsWeak);
  const syncNavigationLanguage = useNavidoorStore((state) => state.syncNavigationLanguage);
  const initialDirectionAnnounced = useRef(false);
  const lastGeocodedCoords = useRef<{ lat: number; lon: number } | null>(null);

  // A round trip through Profile remounts the map. Preserve the once-only repeat
  // here and pause the question while the confirmation controls are off screen.
  const profileOpen = useNavidoorStore(state => state.isProfileOpen);
  const repeatedConfirmation = useRef<string | null>(null);
  useEffect(() => {
    if (profileOpen || activeMode !== 'navigate' || navigation.status !== 'CONFIRMING' || !navigation.selectedPlace) return;
    const key = `${navigation.searchId}:${navigation.selectedPlace.id}`;
    if (repeatedConfirmation.current === key) return;
    return scheduleConfirmationRepeat(() => {
      repeatedConfirmation.current = key;
      useNavidoorStore.getState().dispatchNavigation({ type: 'REPEAT' });
    }, confirmationRepeatMs);
  }, [profileOpen, activeMode, navigation.status, navigation.searchId, navigation.selectedPlace?.id, activeLanguageCode]);

  // Passive real-time location tracking whenever the Map Navigation section is open
  useEffect(() => {
    if (activeMode !== 'navigate') return;

    let disposed = false;
    let watchSub: Location.LocationSubscription | null = null;

    const updateAddressIfNeeded = async (lat: number, lon: number) => {
      const prev = lastGeocodedCoords.current;
      if (prev && distanceBetween(prev, { lat, lon }) < 100) return;
      const point = { lat, lon };
      lastGeocodedCoords.current = point;
      setLiveUserAddress(null);
      try {
        if (Platform.OS !== 'web') {
          const geocode = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lon });
          if (!disposed && lastGeocodedCoords.current === point && geocode && geocode.length > 0) {
            const g = geocode[0];
            const primary = g.name || (g.streetNumber ? `${g.streetNumber} ${g.street}` : g.street) || g.district;
            const secondary = g.city || g.subregion || g.region || '';
            const formatted = [primary, secondary].filter(Boolean).join(', ');
            if (formatted) setLiveUserAddress(formatted);
            return;
          }
        }
        const res = await fetch(
          `https://photon.komoot.io/reverse?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`,
          { headers: { Accept: 'application/json' } },
        );
        if (res.ok) {
          const json = await res.json();
          const props = json?.features?.[0]?.properties;
          if (!disposed && lastGeocodedCoords.current === point && props) {
            const primary = props.name || props.street || props.district || props.suburb;
            const secondary = props.city || props.county || props.state || '';
            const formatted = [primary, secondary].filter(Boolean).join(', ');
            if (formatted) setLiveUserAddress(formatted);
          }
        }
      } catch {
        // Reverse geocoding can be unavailable offline; coordinates remain live.
      }
    };

    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      let webWatchId: number | null = null;
      const onWebPos = (position: GeolocationPosition) => {
        if (disposed) return;
        setLiveUserPosition({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          accuracy: position.coords.accuracy ?? null,
          heading: position.coords.heading ?? null,
          speed: position.coords.speed ?? null,
          timestamp: position.timestamp,
        });
        void updateAddressIfNeeded(position.coords.latitude, position.coords.longitude);
      };

      navigator.geolocation.getCurrentPosition(
        onWebPos,
        (err) => {
          if (err?.code === 1 && !disposed) {
            useNavidoorStore.getState().setNavigationError(
              'Location permission denied. Enable location access in your browser or enter a starting point.',
            );
            return;
          }
          // Fallback to lower-accuracy network fix if high-accuracy times out or is temporarily unavailable
          navigator.geolocation.getCurrentPosition(onWebPos, () => {}, {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 30000,
          });
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 },
      );

      webWatchId = navigator.geolocation.watchPosition(
        onWebPos,
        (err) => {
          if (err?.code === 1 && !disposed) {
            useNavidoorStore.getState().setNavigationError(
              'Location permission denied. Enable location access or select a custom starting point.',
            );
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 4000,
        },
      );

      return () => {
        disposed = true;
        if (webWatchId !== null) navigator.geolocation.clearWatch(webWatchId);
      };
    }

    const startPassiveWatch = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (disposed || status !== 'granted') return;

        try {
          const initial = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          if (!disposed) {
            setLiveUserPosition({
              lat: initial.coords.latitude,
              lon: initial.coords.longitude,
              accuracy: initial.coords.accuracy ?? null,
              heading: initial.coords.heading ?? null,
              speed: initial.coords.speed ?? null,
              timestamp: initial.timestamp,
            });
            void updateAddressIfNeeded(initial.coords.latitude, initial.coords.longitude);
          }
        } catch {
          // Wait for watchPositionAsync if single fix fails
        }

        const sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            distanceInterval: 3,
            timeInterval: 2500,
          },
          (position) => {
            if (disposed) return;
            setLiveUserPosition({
              lat: position.coords.latitude,
              lon: position.coords.longitude,
              accuracy: position.coords.accuracy ?? null,
              heading: position.coords.heading ?? null,
              speed: position.coords.speed ?? null,
              timestamp: position.timestamp,
            });
            void updateAddressIfNeeded(position.coords.latitude, position.coords.longitude);
          },
        );
        if (disposed) sub.remove();
        else watchSub = sub;
      } catch {
        // Permission or location services unavailable; handled on search/route actions
      }
    };

    void startPassiveWatch();

    return () => {
      disposed = true;
      watchSub?.remove();
    };
  }, [activeMode, setLiveUserPosition, setLiveUserAddress]);

  useEffect(() => {
    if (navigation.status !== 'NAVIGATING' || !navigation.route) {
      initialDirectionAnnounced.current = false;
      return;
    }

    const route = navigation.route;
    let disposed = false;
    let locationSubscription: Location.LocationSubscription | null = null;
    let headingSubscription: Location.LocationSubscription | null = null;
    let headingTimeout: ReturnType<typeof setTimeout> | null = null;
    let keepAwakeActive = false;
    let initialDirectionResolved = initialDirectionAnnounced.current;

    void activateKeepAwakeAsync(KEEP_AWAKE_TAG).then(() => {
      if (disposed) return deactivateKeepAwake(KEEP_AWAKE_TAG);
      keepAwakeActive = true;
    }).catch((error) => {
      console.warn('[NavigationTracking] Could not keep the screen awake:', error);
    });

    const announceHeading = (heading: Location.LocationHeadingObject | null) => {
      if (disposed || initialDirectionResolved) return;
      if (heading === null) {
        initialDirectionResolved = true;
        initialDirectionAnnounced.current = true;
        if (headingTimeout) clearTimeout(headingTimeout);
        headingSubscription?.remove();
        announceInitialDirection(null);
        return;
      }
      const degrees = heading.trueHeading >= 0 ? heading.trueHeading : heading.magHeading;
      const direction = getInitialRelativeDirection(route, { degrees, accuracy: heading.accuracy });
      if (direction) {
        initialDirectionResolved = true;
        initialDirectionAnnounced.current = true;
        if (headingTimeout) clearTimeout(headingTimeout);
        headingSubscription?.remove();
        announceInitialDirection(direction);
      }
    };

    if (!initialDirectionResolved) {
      if (Platform.OS === 'web') {
        announceHeading(null);
      } else {
        headingTimeout = setTimeout(() => {
          if (initialDirectionResolved || disposed) return;
          initialDirectionResolved = true;
          initialDirectionAnnounced.current = true;
          headingSubscription?.remove();
          announceInitialDirection(null);
        }, 5000);
        void Location.watchHeadingAsync(
          announceHeading,
          () => announceHeading(null),
        ).then((subscription) => {
          if (disposed || initialDirectionResolved) subscription.remove();
          else headingSubscription = subscription;
        }).catch(() => {
          announceHeading(null);
        });
      }
    }

    // A stalled watch can stop delivering both fixes and errors.
    let watchdog: ReturnType<typeof setTimeout>;
    let latestTimestamp = 0;
    const armWatchdog = (timestamp?: number) => {
      if (timestamp !== undefined) {
        if (!Number.isFinite(timestamp) || timestamp <= latestTimestamp || timestamp > Date.now() + 5000) return;
        latestTimestamp = timestamp;
      }
      clearTimeout(watchdog);
      watchdog = setTimeout(() => { if (!disposed) announceNavigationGpsWeak(); }, maxLocationAgeMs);
    };
    armWatchdog();
    let activeWebWatchId: number | null = null;
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        activeWebWatchId = navigator.geolocation.watchPosition(
          (position) => {
            if (disposed) return;
            armWatchdog(position.timestamp);
            updateNavigationFix({
              lat: position.coords.latitude,
              lon: position.coords.longitude,
              accuracy: position.coords.accuracy ?? Number.POSITIVE_INFINITY,
              timestamp: position.timestamp,
            });
          },
          (err) => {
            if (!disposed) {
              console.warn('[NavigationTracking] Web geolocation watch error:', err);
              announceNavigationGpsWeak();
            }
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 },
        );
      } else {
        announceNavigationGpsWeak();
      }
    } else {
      void (async () => {
        try {
          const { status } = await Location.requestForegroundPermissionsAsync();
          if (disposed || status !== 'granted') {
            if (!disposed) announceNavigationGpsWeak();
            return;
          }
          const subscription = await Location.watchPositionAsync(
            {
              accuracy: Location.Accuracy.High,
              distanceInterval: 0,
              timeInterval: 1000,
            },
            (position) => {
              if (disposed) return;
              armWatchdog(position.timestamp);
              updateNavigationFix({
                lat: position.coords.latitude,
                lon: position.coords.longitude,
                accuracy: position.coords.accuracy ?? Number.POSITIVE_INFINITY,
                timestamp: position.timestamp,
              });
            },
          );
          if (disposed) subscription.remove();
          else locationSubscription = subscription;
        } catch (error: unknown) {
          if (!disposed) {
            console.warn('[NavigationTracking] Location watcher failed:', error);
            announceNavigationGpsWeak();
          }
        }
      })();
    }

    return () => {
      disposed = true;
      if (headingTimeout) clearTimeout(headingTimeout);
      if (activeWebWatchId !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(activeWebWatchId);
      }
      locationSubscription?.remove();
      headingSubscription?.remove();
      if (keepAwakeActive) {
        void deactivateKeepAwake(KEEP_AWAKE_TAG).catch((error) => {
          console.warn('[NavigationTracking] Could not release the screen-awake lock:', error);
        });
      }
      clearTimeout(watchdog);
    };
  }, [
    navigation.status,
    navigation.route,
    updateNavigationFix,
    announceInitialDirection,
    announceNavigationGpsWeak,
  ]);

  useEffect(() => {
    if (navigation.status === 'NAVIGATING' && navigation.routeLanguage !== activeLanguageCode) {
      syncNavigationLanguage();
    }
  }, [navigation.status, navigation.routeLanguage, activeLanguageCode, syncNavigationLanguage]);
}
