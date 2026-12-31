import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import * as Location from 'expo-location';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { emergencyWhatsappUrl, isFreshFix, primaryFirst } from '../../services/profile';
import { readSafetyFix, safetyArea } from '../../hooks/useSafetySharing';
import { ACCESSIBILITY } from '../../theme/designSystem';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  Phone,
  Radio,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react-native';

const EMERGENCY_NUMBER = '112';

export const SOSModal: React.FC = () => {
  const isSosModalOpen = useNavidoorStore((s) => s.isSosModalOpen);
  const emergencyContacts = useNavidoorStore((s) => s.emergencyContacts);
  const activeSosSession = useNavidoorStore((s) => s.activeSosSession);
  const dispatchActiveSos = useNavidoorStore((s) => s.dispatchActiveSos);
  const updateActiveSosLocation = useNavidoorStore((s) => s.updateActiveSosLocation);
  const resolveActiveSos = useNavidoorStore((s) => s.resolveActiveSos);
  const userName = useNavidoorStore((s) => s.userName);
  const userPhone = useNavidoorStore((s) => s.userPhone);
  const medicalProfile = useNavidoorStore((s) => s.medicalProfile);
  const liveUserPosition = useNavidoorStore((s) => s.liveUserPosition);
  const liveUserAddress = useNavidoorStore((s) => s.liveUserAddress);
  const speak = useNavidoorStore((s) => s.speak);
  const appearance = useNavidoorStore((s) => s.appearance);
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');

  const [countdown, setCountdown] = useState(5);
  const [localFix, setLocalFix] = useState<{ lat: number; lon: number; accuracy?: number | null; timestamp: number } | null>(null);
  const [localArea, setLocalArea] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'ready' | 'unavailable'>('idle');
  const [fallbackNotice, setFallbackNotice] = useState('');

  const dispatchedRef = useRef(false);
  const watchSubRef = useRef<Location.LocationSubscription | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const orderedContacts = primaryFirst(emergencyContacts);
  const primaryContact = orderedContacts[0] || null;
  const linkedTelegramContacts = orderedContacts.filter(
    (c) => c.telegramLinked && c.telegramAlertsEnabled !== false
  );

  const stopTracking = useCallback(() => {
    if (watchSubRef.current) {
      try { watchSubRef.current.remove(); } catch {}
      watchSubRef.current = null;
    }
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  // Reset modal state whenever SOS opens/closes
  useEffect(() => {
    if (isSosModalOpen) {
      setCountdown(5);
      setFallbackNotice('');
      dispatchedRef.current = Boolean(useNavidoorStore.getState().activeSosSession?.dispatched);
      const cached = useNavidoorStore.getState().liveUserPosition;
      if (isFreshFix(cached)) {
        setLocalFix({ lat: cached.lat, lon: cached.lon, accuracy: cached.accuracy, timestamp: cached.timestamp });
        setLocalArea(useNavidoorStore.getState().liveUserAddress);
        setGpsStatus('ready');
      } else {
        setLocalFix(null);
        setLocalArea(null);
        setGpsStatus('locating');
      }

      // Immediately acquire a fresh GPS fix during the 5s countdown
      void (async () => {
        try {
          const fix = await readSafetyFix(true);
          if (!useNavidoorStore.getState().isSosModalOpen) return;
          setLocalFix(fix);
          setGpsStatus('ready');
          const area = await safetyArea(fix);
          if (!useNavidoorStore.getState().isSosModalOpen) return;
          setLocalArea(area);
        } catch {
          if (!useNavidoorStore.getState().isSosModalOpen) return;
          setGpsStatus((prev) => (prev === 'ready' ? 'ready' : 'unavailable'));
        }
      })();
    } else {
      stopTracking();
      dispatchedRef.current = false;
      setCountdown(5);
      setGpsStatus('idle');
    }
    return () => {
      if (!useNavidoorStore.getState().isSosModalOpen) stopTracking();
    };
  }, [isSosModalOpen, stopTracking]);

  const sendAlertNow = useCallback(async () => {
    if (dispatchedRef.current) return;
    dispatchedRef.current = true;
    await dispatchActiveSos({ fix: localFix, address: localArea });
    const status = useNavidoorStore.getState().activeSosSession?.delivery?.status;
    if (status === 'sent' || status === 'partial') {
      void speak('Emergency SOS alert sent via Telegram with your location.', true);
    } else {
      void speak('Emergency alert active. Use WhatsApp fallback or call your emergency contact.', true);
    }
  }, [dispatchActiveSos, localFix, localArea, speak]);

  // 5-second countdown before automatic dispatch
  useEffect(() => {
    if (!isSosModalOpen || dispatchedRef.current || activeSosSession?.dispatched) return;
    if (countdown <= 0) {
      void sendAlertNow();
      return;
    }
    const timer = setTimeout(() => setCountdown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [isSosModalOpen, countdown, activeSosSession?.dispatched, sendAlertNow]);

  // Continuous live GPS location tracking while SOS is dispatched & active
  useEffect(() => {
    if (!isSosModalOpen || !activeSosSession?.dispatched) {
      stopTracking();
      return;
    }
    let cancelled = false;

    const pushPosition = async (coords: { latitude: number; longitude: number; accuracy?: number | null; speed?: number | null }, timestamp: number) => {
      if (cancelled || (!coords.latitude && !coords.longitude)) return;
      const fix = {
        lat: coords.latitude,
        lon: coords.longitude,
        accuracy: coords.accuracy ?? null,
        speed: coords.speed ?? null,
        timestamp,
      };
      setLocalFix(fix);
      setGpsStatus('ready');
      const area = await safetyArea(fix);
      if (!cancelled) setLocalArea(area);
      await updateActiveSosLocation(fix, area);
    };

    void (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.granted && typeof Location.watchPositionAsync === 'function') {
          const sub = await Location.watchPositionAsync(
            {
              accuracy: Location.Accuracy.High,
              timeInterval: 8000,
              distanceInterval: 10,
            },
            (pos) => {
              void pushPosition(pos.coords, pos.timestamp || Date.now());
            }
          );
          if (cancelled) {
            sub.remove();
          } else {
            watchSubRef.current = sub;
          }
          return;
        }
      } catch {
        // Fall through to periodic polling fallback
      }

      if (!cancelled) {
        pollTimerRef.current = setInterval(async () => {
          try {
            const fix = await readSafetyFix(false);
            if (!cancelled) {
              setLocalFix(fix);
              setGpsStatus('ready');
              const area = await safetyArea(fix);
              if (!cancelled) setLocalArea(area);
              await updateActiveSosLocation(fix, area);
            }
          } catch {}
        }, 10000);
      }
    })();

    return () => {
      cancelled = true;
      stopTracking();
    };
  }, [isSosModalOpen, activeSosSession?.dispatched, updateActiveSosLocation, stopTracking]);

  const handleCancel = () => {
    stopTracking();
    const wasDispatched = Boolean(activeSosSession?.dispatched);
    void resolveActiveSos(wasDispatched ? 'resolved' : 'false_alarm');
    void speak(wasDispatched ? 'Emergency session ended and contacts notified.' : 'Emergency alert cancelled.', true);
  };

  const handleCallNumber = (label: string, phone: string) => {
    const sanitized = phone.replace(/[^+\d]/g, '');
    if (!sanitized) {
      setFallbackNotice(`No valid phone number saved for ${label}.`);
      return;
    }
    void speak(`Calling ${label}.`, true);
    Linking.openURL(`tel:${sanitized}`).catch(() => {
      setFallbackNotice(`Could not open phone dialer for ${label}.`);
    });
  };

  const handleWhatsAppFallback = (contact = primaryContact) => {
    if (!contact) {
      setFallbackNotice('No emergency contact saved yet. Add one in Settings or call 112.');
      return;
    }
    const effectiveFix = localFix || (isFreshFix(liveUserPosition)
      ? { lat: liveUserPosition.lat, lon: liveUserPosition.lon, timestamp: liveUserPosition.timestamp }
      : null);
    const url = emergencyWhatsappUrl({
      userName,
      userPhone,
      contact,
      fix: effectiveFix,
      address: localArea || liveUserAddress,
      context: activeSosSession?.context,
      triggerSource: activeSosSession?.triggerSource,
      medicalProfile,
      timestamp: activeSosSession?.triggeredAt,
    });
    if (!url) {
      setFallbackNotice(`Invalid phone number for ${contact.name}.`);
      return;
    }
    Linking.openURL(url).catch(() => {
      setFallbackNotice('Could not open WhatsApp on this device.');
    });
  };

  if (!isSosModalOpen) return null;

  const isDispatched = Boolean(activeSosSession?.dispatched);
  const delivery = activeSosSession?.delivery;
  const effectiveFix = localFix || activeSosSession?.lastFix || (isFreshFix(liveUserPosition)
    ? { lat: liveUserPosition.lat, lon: liveUserPosition.lon, timestamp: liveUserPosition.timestamp }
    : null);
  const mapsUrl = effectiveFix && (effectiveFix.lat !== 0 || effectiveFix.lon !== 0)
    ? `https://maps.google.com/?q=${effectiveFix.lat},${effectiveFix.lon}`
    : delivery?.mapsUrl || null;
  const showUrgentFallback = isDispatched && (!delivery || !['sent'].includes(delivery.status));

  return (
    <Modal visible={isSosModalOpen} onRequestClose={handleCancel} transparent statusBarTranslucent animationType="slide">
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalCard, dark && styles.modalCardDark]}>
          <View style={[styles.headerRow, dark && { borderBottomColor: '#36423D' }]}>
            <View style={styles.headerTitleGroup}>
              <AlertCircle size={26} color="#E11D48" />
              <Text style={styles.headerTitle}>EMERGENCY SOS ALERT</Text>
            </View>
            <TouchableOpacity onPress={handleCancel} style={styles.closeBtn} accessibilityLabel="Close SOS">
              <X size={24} color={dark ? '#F1F1ED' : '#0F2E27'} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollBody}>
            {!isDispatched ? (
              <View style={styles.countdownContainer}>
                <Text style={[styles.warningText, dark && styles.textDark]}>
                  {delivery?.status === 'sending'
                    ? 'Sending Emergency SOS alert…'
                    : 'Sending alert automatically in'}
                </Text>

                <View style={[styles.timerCircle, dark && styles.subCardDark]}>
                  {delivery?.status === 'sending' ? (
                    <ActivityIndicator size="large" color="#E11D48" />
                  ) : (
                    <>
                      <Text style={styles.timerNumber}>{countdown}</Text>
                      <Text style={[styles.timerUnit, dark && styles.mutedDark]}>SECONDS</Text>
                    </>
                  )}
                </View>

                <View style={[styles.gpsBox, dark && styles.subCardDark]}>
                  <Radio size={16} color={gpsStatus === 'ready' ? '#15803D' : '#0284C7'} />
                  <Text style={[styles.gpsText, dark && styles.textDark]}>
                    {effectiveFix
                      ? `GPS Ready · ${effectiveFix.lat.toFixed(5)}, ${effectiveFix.lon.toFixed(5)}`
                      : gpsStatus === 'locating'
                        ? 'Acquiring real GPS location…'
                        : 'GPS unavailable · alert will still send'}
                  </Text>
                </View>

                <Text style={styles.contactListHeader}>
                  {orderedContacts.length
                    ? `CONTACTS (${linkedTelegramContacts.length} TELEGRAM LINKED)`
                    : 'No emergency contacts saved'}
                </Text>
                {orderedContacts.slice(0, 4).map((c) => (
                  <View key={c.id} style={[styles.contactChip, dark && styles.subCardDark]}>
                    <Phone size={16} color="#E11D48" />
                    <Text style={[styles.contactText, dark && styles.textDark]}>
                      {c.name} ({c.relation})
                    </Text>
                    <Text style={c.telegramLinked ? styles.tgLinkedTag : styles.tgOffTag}>
                      {c.telegramLinked ? 'Telegram' : 'Call/WA'}
                    </Text>
                  </View>
                ))}

                <TouchableOpacity
                  style={styles.sendNowBtn}
                  onPress={() => void sendAlertNow()}
                  disabled={delivery?.status === 'sending'}
                  accessibilityRole="button"
                  accessibilityLabel="Send Emergency SOS Alert Now"
                >
                  <Send size={18} color="#FFFFFF" />
                  <Text style={styles.btnTextWhite}>SEND ALERT NOW</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.cancelBigBtn}
                  onPress={handleCancel}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel Emergency Alert Now"
                >
                  <Text style={styles.btnTextWhite}>CANCEL SOS (FALSE ALARM)</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.sentContainer}>
                <View style={[styles.successBadge, showUrgentFallback && { backgroundColor: '#D97706' }]}>
                  {delivery?.status === 'sent' ? (
                    <Check size={34} color="#FFFFFF" />
                  ) : (
                    <ShieldAlert size={34} color="#FFFFFF" />
                  )}
                </View>

                <Text style={[styles.sentTitle, dark && styles.textDark]}>
                  {delivery?.status === 'sent'
                    ? 'TELEGRAM SOS ALERT SENT'
                    : delivery?.status === 'partial'
                      ? 'PARTIAL SOS DELIVERY'
                      : delivery?.status === 'no_linked_contacts'
                        ? 'SOS ACTIVE · NO TELEGRAM CONTACTS'
                        : delivery?.status === 'unconfigured'
                          ? 'SOS ACTIVE · TELEGRAM NOT CONFIGURED'
                          : delivery?.status === 'offline'
                            ? 'SOS ACTIVE · OFFLINE MODE'
                            : 'SOS ACTIVE · DELIVERY NOT CONFIRMED'}
                </Text>

                <Text style={[styles.sentSub, dark && styles.mutedDark]}>
                  {delivery?.status === 'sent'
                    ? `Delivered to ${delivery.sentCount || 0} linked contact(s). Live location updates are active.`
                    : delivery?.status === 'partial'
                      ? `Sent to ${delivery.sentCount || 0} contact(s), failed for ${delivery.failedCount || 0}. Use WhatsApp or call below.`
                      : delivery?.status === 'no_linked_contacts'
                        ? 'Link an emergency contact on Telegram in Settings for automatic alerts. Use WhatsApp or call now.'
                        : delivery?.status === 'unconfigured'
                          ? 'Telegram Bot token is not configured on backend. Use WhatsApp fallback or emergency calling below.'
                          : delivery?.error || 'Use WhatsApp fallback or direct calling below to reach help immediately.'}
                </Text>

                {delivery?.recipients && delivery.recipients.length > 0 && (
                  <View style={styles.recipientsBox}>
                    {delivery.recipients.map((r) => (
                      <View key={r.contactId} style={[styles.recipientRow, dark && styles.subCardDark]}>
                        <CheckCircle2 size={15} color={r.sent ? '#16A34A' : '#E11D48'} />
                        <Text style={[styles.recipientText, dark && styles.textDark]}>
                          {r.name}: {r.sent ? (r.liveTracking ? 'Sent · Live GPS' : 'Sent') : 'Failed'}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}

                <View style={[styles.gpsBox, dark && styles.subCardDark]}>
                  <Radio size={17} color={effectiveFix ? '#15803D' : '#D97706'} />
                  <Text style={[styles.gpsText, dark && styles.textDark]}>
                    {effectiveFix
                      ? `Live GPS · ${effectiveFix.lat.toFixed(5)}, ${effectiveFix.lon.toFixed(5)}`
                      : 'Current GPS location unavailable'}
                  </Text>
                </View>

                {localArea ? (
                  <Text style={[styles.areaHint, dark && styles.mutedDark]}>{localArea}</Text>
                ) : null}

                {mapsUrl && (
                  <TouchableOpacity
                    style={[styles.mapsBtn, dark && styles.subCardDark]}
                    onPress={() => void Linking.openURL(mapsUrl)}
                    accessibilityRole="button"
                  >
                    <ExternalLink size={15} color={dark ? '#93C5FD' : '#0284C7'} />
                    <Text style={[styles.mapsBtnText, dark && { color: '#93C5FD' }]}>
                      Open Live Location in Google Maps
                    </Text>
                  </TouchableOpacity>
                )}

                {!!fallbackNotice && (
                  <Text style={styles.noticeText} accessibilityRole="alert">{fallbackNotice}</Text>
                )}

                <TouchableOpacity
                  style={styles.whatsappFallbackBtn}
                  onPress={() => handleWhatsAppFallback(primaryContact)}
                  accessibilityRole="button"
                  accessibilityLabel="Send SOS alert via WhatsApp"
                >
                  <MessageCircle size={18} color="#FFFFFF" />
                  <Text style={styles.btnTextWhite}>
                    {primaryContact ? `SEND SOS ON WHATSAPP (${primaryContact.name})` : 'SEND SOS ON WHATSAPP'}
                  </Text>
                </TouchableOpacity>

                <View style={styles.callRow}>
                  {primaryContact && (
                    <TouchableOpacity
                      style={[styles.callHalfBtn, { backgroundColor: '#153E35' }]}
                      onPress={() => handleCallNumber(primaryContact.name, primaryContact.phone)}
                      accessibilityRole="button"
                    >
                      <Phone size={16} color="#FFFFFF" />
                      <Text style={styles.callHalfText} numberOfLines={1}>
                        Call {primaryContact.name}
                      </Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[styles.callHalfBtn, { backgroundColor: '#B91C1C' }]}
                    onPress={() => handleCallNumber('Emergency Services', EMERGENCY_NUMBER)}
                    accessibilityRole="button"
                  >
                    <Phone size={16} color="#FFFFFF" />
                    <Text style={styles.callHalfText}>Call {EMERGENCY_NUMBER}</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity style={styles.cancelBigBtn} onPress={handleCancel} accessibilityRole="button">
                  <Text style={styles.btnTextWhite}>END EMERGENCY SESSION</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 46, 39, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 430,
    maxHeight: '90%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#E11D48',
    padding: 18,
    shadowColor: '#E11D48',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#C7D6C4',
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitle: {
    color: '#E11D48',
    fontSize: 16.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  closeBtn: {
    padding: 6,
  },
  scrollBody: {
    paddingBottom: 4,
  },
  countdownContainer: {
    alignItems: 'center',
  },
  warningText: {
    color: '#0F2E27',
    fontSize: 15,
    textAlign: 'center',
    fontWeight: '800',
    marginBottom: 14,
  },
  timerCircle: {
    width: 106,
    height: 106,
    borderRadius: 53,
    backgroundColor: '#F7F5EE',
    borderWidth: 4,
    borderColor: '#E11D48',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  timerNumber: {
    color: '#E11D48',
    fontSize: 42,
    fontWeight: '900',
  },
  timerUnit: {
    color: '#0F2E27',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  contactListHeader: {
    color: '#E11D48',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginBottom: 6,
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  contactChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F5EE',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    width: '100%',
    marginBottom: 6,
    gap: 8,
    borderWidth: 1,
    borderColor: '#C7D6C4',
  },
  contactText: {
    color: '#0F2E27',
    fontWeight: '800',
    fontSize: 13.5,
    flex: 1,
  },
  tgLinkedTag: {
    fontSize: 11,
    fontWeight: '800',
    color: '#166534',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tgOffTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  sendNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#153E35',
    paddingVertical: 13,
    borderRadius: ACCESSIBILITY.borderRadiusButton,
    width: '100%',
    marginTop: 10,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
  },
  cancelBigBtn: {
    backgroundColor: '#E11D48',
    paddingVertical: 14,
    borderRadius: ACCESSIBILITY.borderRadiusButton,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
  },
  btnTextWhite: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 14,
    letterSpacing: 0.4,
  },
  sentContainer: {
    alignItems: 'center',
  },
  successBadge: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: '#153E35',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  sentTitle: {
    color: '#0F2E27',
    fontWeight: '900',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 6,
  },
  sentSub: {
    color: '#475D53',
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 12,
    fontWeight: '600',
  },
  recipientsBox: {
    width: '100%',
    gap: 6,
    marginBottom: 10,
  },
  recipientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F7F5EE',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  recipientText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F2E27',
  },
  gpsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E4ECE2',
    padding: 11,
    borderRadius: 12,
    gap: 8,
    width: '100%',
    justifyContent: 'center',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#C7D6C4',
  },
  gpsText: {
    color: '#0F2E27',
    fontWeight: '800',
    fontSize: 12.5,
  },
  areaHint: {
    color: '#475D53',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  mapsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#E0F2FE',
    marginBottom: 10,
    width: '100%',
  },
  mapsBtnText: {
    color: '#0369A1',
    fontSize: 12.5,
    fontWeight: '800',
  },
  noticeText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  whatsappFallbackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#16A34A',
    paddingVertical: 13,
    borderRadius: 14,
    width: '100%',
    marginBottom: 8,
  },
  callRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
    marginBottom: 2,
  },
  callHalfBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  callHalfText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '900',
    flexShrink: 1,
  },
  modalCardDark: {
    backgroundColor: '#282E2B',
  },
  subCardDark: {
    backgroundColor: '#1E2421',
    borderColor: '#36423D',
  },
  textDark: {
    color: '#F1F1ED',
  },
  mutedDark: {
    color: '#A8B8B0',
  },
});
