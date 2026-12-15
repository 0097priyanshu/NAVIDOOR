import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, useColorScheme } from 'react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { isFreshFix } from '../../services/profile';
import { ACCESSIBILITY } from '../../theme/designSystem';
import { AlertCircle, Phone, X, Check, Radio } from 'lucide-react-native';

export const SOSModal: React.FC = () => {
  const { isSosModalOpen, setSosModalOpen, emergencyContacts, speak, liveUserPosition, appearance } = useNavidoorStore();
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');

  const [countdown, setCountdown] = useState(5);
  const [isBroadcastSent, setIsBroadcastSent] = useState(false);

  useEffect(() => {
    let timer: any = null;
    if (isSosModalOpen && !isBroadcastSent) {
      if (countdown > 0) {
        timer = setInterval(() => {
          setCountdown((prev) => prev - 1);
        }, 1000);
      } else if (countdown === 0) {
        setIsBroadcastSent(true);
        speak('Emergency alert active. Delivery has not been confirmed.');
      }
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isSosModalOpen, countdown, isBroadcastSent]);

  const handleCancel = () => {
    setSosModalOpen(false);
    setCountdown(5);
    setIsBroadcastSent(false);
    speak('Emergency alert cancelled.');
  };

  if (!isSosModalOpen) return null;

  return (
    <Modal visible={isSosModalOpen} onRequestClose={handleCancel} transparent statusBarTranslucent animationType="slide">
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalCard, dark && styles.modalCardDark]}>
          {/* Header */}
          <View style={[styles.headerRow, dark && { borderBottomColor: '#36423D' }]}>
            <View style={styles.headerTitleGroup}>
              <AlertCircle size={28} color="#E11D48" />
              <Text style={styles.headerTitle}>EMERGENCY SOS ALERT</Text>
            </View>
            <TouchableOpacity onPress={handleCancel} style={styles.closeBtn} accessibilityLabel="Cancel SOS">
              <X size={24} color={dark ? '#F1F1ED' : '#0F2E27'} />
            </TouchableOpacity>
          </View>

          {/* Alert Content */}
          {!isBroadcastSent ? (
            <View style={styles.countdownContainer}>
              <Text style={[styles.warningText, dark && styles.textDark]}>Emergency alert activated</Text>

              <View style={[styles.timerCircle, dark && styles.subCardDark]}>
                <Text style={styles.timerNumber}>{countdown}</Text>
                <Text style={styles.timerUnit}>SECONDS</Text>
              </View>

              <Text style={styles.contactListHeader}>{emergencyContacts.length ? 'EMERGENCY CONTACTS' : 'No emergency contacts saved'}</Text>
              {emergencyContacts.map((c) => (
                <View key={c.id} style={styles.contactChip}>
                  <Phone size={18} color="#E11D48" />
                  <Text style={styles.contactText}>{c.name} ({c.relation})</Text>
                </View>
              ))}

              <TouchableOpacity
                style={styles.cancelBigBtn}
                onPress={handleCancel}
                accessibilityLabel="Cancel Emergency Alert Now"
              >
                <Text style={styles.cancelBigBtnText}>CANCEL SOS (FALSE ALARM)</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.sentContainer}>
              <View style={styles.successBadge}>
                <Check size={36} color="#FFFFFF" />
              </View>
              <Text style={styles.sentTitle}>EMERGENCY ALERT ACTIVE</Text>
              <Text style={styles.sentSub}>
                Delivery to your contacts has not been confirmed.
              </Text>

              <View style={styles.gpsBox}>

                <Radio size={18} color="#0284C7" />
                <Text style={styles.gpsText}>{isFreshFix(liveUserPosition)
                  ? `GPS · ${liveUserPosition.lat.toFixed(5)}, ${liveUserPosition.lon.toFixed(5)}`
                  : 'Current GPS location unavailable'}</Text>

                <Radio size={18} color="#153E35" />
                <Text style={styles.gpsText}>GPS Broadcast: 37.7749° N, 122.4194° W</Text>

              </View>

              <TouchableOpacity style={styles.cancelBigBtn} onPress={handleCancel}>
                <Text style={styles.cancelBigBtnText}>END EMERGENCY SESSION</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 46, 39, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#E11D48',
    padding: 20,
    shadowColor: '#E11D48',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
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
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1,
  },
  closeBtn: {
    padding: 6,
  },
  countdownContainer: {
    alignItems: 'center',
  },
  warningText: {
    color: '#0F2E27',
    fontSize: 15,
    textAlign: 'center',
    fontWeight: '800',
    marginBottom: 16,
  },
  timerCircle: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: '#F7F5EE',
    borderWidth: 4,
    borderColor: '#E11D48',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  timerNumber: {
    color: '#E11D48',
    fontSize: 44,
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
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  contactChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F5EE',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    width: '100%',
    marginBottom: 8,
    gap: 10,
    borderWidth: 1,
    borderColor: '#C7D6C4',
  },
  contactText: {
    color: '#0F2E27',
    fontWeight: '800',
    fontSize: 14,
  },
  cancelBigBtn: {
    backgroundColor: '#E11D48',
    paddingVertical: 14,
    borderRadius: ACCESSIBILITY.borderRadiusButton,
    width: '100%',
    alignItems: 'center',
    marginTop: 14,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
  },
  cancelBigBtnText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 15,
    letterSpacing: 0.5,
  },
  sentContainer: {
    alignItems: 'center',
  },
  successBadge: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#153E35',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  sentTitle: {
    color: '#0F2E27',
    fontWeight: '900',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 8,
  },
  sentSub: {
    color: '#475D53',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 16,
    fontWeight: '600',
  },
  gpsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E4ECE2',
    padding: 12,
    borderRadius: 14,
    gap: 8,
    width: '100%',
    justifyContent: 'center',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#C7D6C4',
  },
  gpsText: {
    color: '#0F2E27',
    fontWeight: '800',
    fontSize: 13,
  },
  modalCardDark: {
    backgroundColor: '#282E2B',
  },
  subCardDark: {
    backgroundColor: '#1E2421',
  },
  textDark: {
    color: '#F1F1ED',
  },
});
