import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Location from 'expo-location';
import { useNavidoorStore } from '../store/useNavidoorStore';
import { socketClient } from '../services/socketClient';
import { cleanPhone, isFreshFix, type SafetyFix, type SharingStatus } from '../services/profile';

// Use a real foreground fix, never the map center, custom route origin or emulator override.
export async function readSafetyFix(requestPermission: boolean): Promise<SafetyFix> {
  const permission = requestPermission
    ? await Location.requestForegroundPermissionsAsync()
    : await Location.getForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('permission');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('unavailable')), 12000);
      }),
    ]);
    const fix = { lat: position.coords.latitude, lon: position.coords.longitude, timestamp: position.timestamp };
    if (!isFreshFix(fix)) throw new Error('unavailable');
    return fix;
  } finally {
    clearTimeout(timer);
  }
}

export async function safetyArea(fix: SafetyFix) {
  const fallback = `${fix.lat.toFixed(4)}, ${fix.lon.toFixed(4)}`;
  if (Platform.OS === 'web') return fallback;
  try {
    const [area] = await Location.reverseGeocodeAsync({ latitude: fix.lat, longitude: fix.lon });
    return [...new Set([area?.district, area?.city || area?.subregion, area?.region].filter(Boolean))]
      .join(', ') || fallback;
  } catch {
    return fallback;
  }
}

export function useSafetySharing(): SharingStatus {
  const enabled = useNavidoorStore(s => s.liveLocationSharing && s.userRole === 'navidoor_user');
  const phone = useNavidoorStore(s => cleanPhone(s.userPhone));
  const pairing = useNavidoorStore(s => s.activePairingConnection);
  const connected = useNavidoorStore(s => s.familyConnectionStatus === 'connected');
  const [status, setStatus] = useState<SharingStatus>('off');
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!enabled || !foreground) { setStatus('off'); return; }
    if (!connected || !phone || !pairing?.id || !pairing.companionPhone) {
      setStatus('unpaired');
      return;
    }
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const socket = socketClient.getSocket();
    const register = () => socket?.emit('register', { phone, role: 'navidoor_user' });
    socket?.on('connect', register);
    if (socket?.connected) register();

    const update = async () => {
      try {
        const fix = await readSafetyFix(false);
        const current = useNavidoorStore.getState();
        if (disposed || !current.liveLocationSharing || current.activePairingConnection !== pairing) return;
        if (!socket?.connected) setStatus('offline');
        else {
          const result = await socket.timeout(5000).emitWithAck('family:locationUpdate', {
            connectionId: pairing.id, latitude: fix.lat, longitude: fix.lon, timestamp: fix.timestamp,
          });
          if (!disposed) setStatus(['sent', 'waiting', 'unpaired', 'offline'].includes(result) ? result : 'unavailable');
        }
      } catch (error) {
        if (!disposed) setStatus(error instanceof Error && error.message === 'permission' ? 'permission' : 'unavailable');
      } finally {
        if (!disposed) timer = setTimeout(update, 10000);
      }
    };
    setStatus('waiting');
    void update();
    return () => {
      disposed = true;
      clearTimeout(timer);
      socket?.off('connect', register);
    };
  }, [connected, enabled, foreground, pairing, phone]);

  return enabled ? status : 'off';
}
