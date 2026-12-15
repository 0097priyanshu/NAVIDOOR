import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Alert, useColorScheme } from 'react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { ACCESSIBILITY } from '../../theme/designSystem';
import { Users, Mic, Volume2, X, ShieldCheck, MessageSquare, QrCode, LogOut } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';

export const FamilyCompanionModal: React.FC = () => {
  const { 
    isFamilyCompanionOpen, 
    setFamilyCompanionOpen, 
    setIsFamilyQrModalOpen,
    familyConnectionStatus,
    familyConnectedUserData,
    disconnectActivePairing,
    appearance,
    speak 
  } = useNavidoorStore();
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');

  const [isAudioConnected, setIsAudioConnected] = useState(true);

  if (!isFamilyCompanionOpen) return null;

  const isConnected = familyConnectionStatus === 'connected';
  const companionName = familyConnectedUserData?.userName || familyConnectedUserData?.name || 'Sunita Sharma';
  const companionRelation = familyConnectedUserData?.relationship || 'Daughter';

  const handleOpenQr = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
    setFamilyCompanionOpen(false);
    setIsFamilyQrModalOpen(true);
  };

  const handleDisconnect = () => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } catch (e) {}

    Alert.alert(
      'Disconnect Companion',
      `Revoke connection with ${companionName}? They will no longer have access to live location or alerts.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Disconnect', 
          style: 'destructive', 
          onPress: async () => {
            await disconnectActivePairing();
            setFamilyCompanionOpen(false);
          } 
        }
      ]
    );
  };

  return (
    <Modal visible={isFamilyCompanionOpen} transparent statusBarTranslucent animationType="slide">
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalCard, dark && styles.modalCardDark]}>
          {/* Header */}
          <View style={[styles.headerRow, dark && { borderBottomColor: '#36423D' }]}>
            <View style={styles.headerTitleGroup}>
              <Users size={24} color={dark ? '#34D399' : '#153E35'} />
              <Text style={[styles.headerTitle, dark && styles.textDark]}>REMOTE FAMILY COMPANION</Text>
            </View>
            <TouchableOpacity 
              onPress={() => setFamilyCompanionOpen(false)} 
              style={styles.closeBtn}
              accessibilityLabel="Close Family Companion Modal"
              accessibilityRole="button"
            >
              <X size={24} color={dark ? '#F1F1ED' : '#0F2E27'} />
            </TouchableOpacity>
          </View>

          {isConnected ? (
            <>
              {/* Connection Status Banner */}
              <View style={styles.statusBanner}>
                <View style={styles.livePulseDot} />
                <Text style={styles.statusText}>{companionName} Connected ({companionRelation})</Text>
              </View>

              {/* Remote Caretaker Voice Note */}
              <View style={styles.voiceNoteCard}>
                <View style={styles.noteTop}>
                  <MessageSquare size={16} color="#153E35" />
                  <Text style={styles.noteSender}>{companionName} ({companionRelation}):</Text>
                </View>
                <Text style={styles.noteText}>
                  "I am watching your stream! The entrance is directly to your right, next to the main gate."
                </Text>
                <TouchableOpacity 
                  style={styles.listenBtn}
                  onPress={() => speak(`${companionName} says: The entrance is directly to your right, next to the main gate.`)}
                  accessibilityLabel="Listen to voice note from caregiver"
                  accessibilityRole="button"
                >
                  <Volume2 size={16} color="#FFFFFF" />
                  <Text style={styles.listenBtnText}>Listen Voice Note</Text>
                </TouchableOpacity>
              </View>

              {/* Direct Controls */}
              <View style={styles.controlsRow}>
                <TouchableOpacity
                  style={[styles.ctrlBtn, { backgroundColor: isAudioConnected ? '#153E35' : '#475D53' }]}
                  onPress={() => setIsAudioConnected(!isAudioConnected)}
                  accessibilityLabel={isAudioConnected ? "Mute companion microphone" : "Unmute companion microphone"}
                  accessibilityRole="button"
                >
                  <Mic size={20} color="#FFFFFF" />
                  <Text style={styles.ctrlBtnText}>{isAudioConnected ? 'Mic Live' : 'Muted'}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.ctrlBtn, styles.disconnectBtn]}
                  onPress={handleDisconnect}
                  accessibilityLabel="Revoke connection with family companion"
                  accessibilityRole="button"
                >
                  <LogOut size={20} color="#FFFFFF" />
                  <Text style={styles.disconnectBtnText}>Disconnect</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <View style={styles.notConnectedBox}>
              <Users size={48} color="#475D53" style={{ marginBottom: 10 }} />
              <Text style={styles.notConnectedTitle}>No Companion Connected</Text>
              <Text style={styles.notConnectedText}>
                Generate a temporary 5-minute QR code so your trusted caregiver can scan and connect with your device.
              </Text>
              <TouchableOpacity 
                style={styles.generateQrBtn}
                onPress={handleOpenQr}
                accessibilityLabel="Generate pairing QR code for companion"
                accessibilityRole="button"
              >
                <QrCode size={20} color="#FFFFFF" />
                <Text style={styles.generateQrBtnText}>GENERATE PAIRING QR CODE</Text>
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
    borderColor: '#153E35',
    padding: 20,
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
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
    color: '#0F2E27',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
  },
  closeBtn: {
    padding: 4,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E4ECE2',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    gap: 8,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#153E35',
  },
  livePulseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#2E7D63',
  },
  statusText: {
    color: '#153E35',
    fontWeight: '800',
    fontSize: 13,
  },
  voiceNoteCard: {
    backgroundColor: '#F7F5EE',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#C7D6C4',
    padding: 14,
    marginBottom: 16,
  },
  noteTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  noteSender: {
    color: '#153E35',
    fontWeight: '900',
    fontSize: 13,
  },
  noteText: {
    color: '#0F2E27',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    marginBottom: 10,
  },
  listenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#153E35',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignSelf: 'flex-start',
    gap: 6,
  },
  listenBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  ctrlBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: ACCESSIBILITY.borderRadiusButton,
    gap: 8,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
  },
  ctrlBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  disconnectBtn: {
    backgroundColor: '#E11D48',
  },
  disconnectBtnText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 14,
    letterSpacing: 0.5,
  },
  notConnectedBox: {
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 8,
  },
  notConnectedTitle: {
    color: '#0F2E27',
    fontSize: 16,
    fontWeight: '900',
    marginBottom: 6,
  },
  notConnectedText: {
    color: '#475D53',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 18,
  },
  generateQrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#153E35',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: ACCESSIBILITY.borderRadiusButton,
    gap: 10,
    width: '100%',
    minHeight: ACCESSIBILITY.minTouchTargetSize,
  },
  generateQrBtnText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 13,
    letterSpacing: 0.5,
  },
  modalCardDark: {
    backgroundColor: '#282E2B',
    borderColor: '#36423D',
  },
  textDark: {
    color: '#F1F1ED',
  },
});
