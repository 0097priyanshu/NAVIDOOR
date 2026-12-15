import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { socketClient } from '../../services/socketClient';
import { cleanPhone, isFreshFix, type SafetyFix } from '../../services/profile';
import CurrentLocationMap from '../navigation/CurrentLocationMap';

export const FamilyLocationTab = () => {
  const { familyConnectedUserPhone, familyUser, familyConnectionStatus, activePairingConnection } = useNavidoorStore();
  const [fix, setFix] = useState<SafetyFix | null>(null);
  const phone = cleanPhone(familyUser?.phone || '');
  const id = activePairingConnection?.id;
  const locationKey = activePairingConnection?.locationKey;
  const paired = familyConnectionStatus === 'connected' && !!id && !!phone && !!locationKey &&
    !!familyConnectedUserPhone && cleanPhone(activePairingConnection?.navidoorPhone || '') === cleanPhone(familyConnectedUserPhone);

  useEffect(() => {
    setFix(null);
    if (!paired) return;
    const socket = socketClient.getSocket();
    if (!socket) return;
    let expiry: ReturnType<typeof setTimeout>;
    const subscribe = () => {
      socket.emit('register', { phone, role: 'family_member' });
      socket.emit('family:watchLocation', { connectionId: id, locationKey });
    };
    const onPosition = (data: { connectionId: string; latitude: number; longitude: number; timestamp: number }) => {
      const next = { lat: data.latitude, lon: data.longitude, timestamp: data.timestamp };
      if (data.connectionId !== id || !isFreshFix(next)) return;
      setFix(next);
      clearTimeout(expiry);
      expiry = setTimeout(() => setFix(null), next.timestamp + 30000 - Date.now());
    };
    socket.on('connect', subscribe);
    socket.on('family:position', onPosition);
    if (socket.connected) subscribe();
    return () => {
      clearTimeout(expiry);
      socket.off('connect', subscribe);
      socket.off('family:position', onPosition);
      if (socket.connected) socket.emit('family:watchLocation', null);
    };
  }, [paired, id, locationKey, phone]);

  return (
    <View style={styles.page}>
      <Text accessibilityRole="header" style={styles.heading}>Family location</Text>
      {!paired || !isFreshFix(fix) ? (
        <Text accessibilityLiveRegion="polite" style={styles.text}>
          {paired ? 'Waiting for a recent location from your companion.' : 'Pair by QR code with a NAVIDOOR user to see shared locations.'}
        </Text>
      ) : (
        <>
          <Text style={styles.text}>Last update · {new Date(fix.timestamp).toLocaleTimeString()}</Text>
          <View style={styles.map}>
            <CurrentLocationMap coordinate={{ latitude: fix.lat, longitude: fix.lon }} label="Shared location" />
          </View>
          <Text selectable style={styles.text}>{fix.lat.toFixed(5)}, {fix.lon.toFixed(5)}</Text>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, padding: 20, gap: 16, backgroundColor: '#F7F7F5' },
  heading: { fontSize: 23, fontWeight: '700', color: '#144538' },
  text: { fontSize: 17, color: '#363733' },
  map: { flex: 1, minHeight: 200, overflow: 'hidden', borderRadius: 18 },
});
