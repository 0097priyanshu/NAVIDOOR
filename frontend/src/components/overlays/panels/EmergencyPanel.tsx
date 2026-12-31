import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking, Modal, useColorScheme } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Phone, ShieldAlert, Mic, MessageCircle, Settings } from 'lucide-react-native';
import { useNavidoorStore } from '../../../store/useNavidoorStore';
import { emergencyWhatsappUrl } from '../../../services/profile';
import { voiceRecordingService } from '../../../services/voiceRecordingService';

export const EmergencyPanel = () => {
  const {
    emergencyContacts,
    userName,
    userPhone,
    medicalProfile,
    liveUserPosition,
    liveUserAddress,
    setActiveMode,
    speak,
    setVoiceState,
    activeLanguageCode,
    appearance,
  } = useNavidoorStore();
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');
  const [callingContact, setCallingContact] = React.useState<{ name: string, phone: string } | null>(null);
  const [activeCall, setActiveCall] = React.useState<{ name: string, phone: string } | null>(null);

  const initiateCallConfirm = (name: string, phone: string) => {
    setCallingContact({ name, phone });
    speak(`Do you want to call ${name}? Say yes or no.`);
    
    setTimeout(async () => {
      setVoiceState('listening');
      useNavidoorStore.setState({ lastAnnouncement: `🎤 Listening... Say Yes to call ${name}` });

      await voiceRecordingService.startRecording(activeLanguageCode, async ({ liveTranscript: autoText }) => {
        setVoiceState('thinking');
        const text = (autoText || '').toLowerCase().trim();
        if (text.includes('yes') || text.includes('yup') || text.includes('yeah') || text.includes('हाँ') || text.includes('हो')) {
          setVoiceState('idle');
          executeCall(name, phone);
        } else {
          setVoiceState('idle');
          setCallingContact(null);
          speak('Call cancelled.');
        }
      });
    }, 500);
  };

  const executeCall = (name: string, phone: string) => {
    speak(`Calling ${name} now.`);
    setCallingContact(null);
    setVoiceState('idle');
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); } catch (e) {}
    const sanitizedPhone = phone.replace(/[^+\d]/g, '');
    if (sanitizedPhone) {
      Linking.openURL(`tel:${sanitizedPhone}`).catch(() => {
        speak(`Could not open phone dialer for ${name}.`);
      });
    } else {
      speak(`No valid phone number saved for ${name}.`);
    }
  };

  const cancelCall = () => {
    setCallingContact(null);
    setVoiceState('idle');
    speak('Call cancelled.');
  };

  const startGeneralVoiceCommand = () => {
    speak('Who do you want to call? Please say their name.');
    setVoiceState('listening');
    useNavidoorStore.setState({ lastAnnouncement: '🎤 Listening... Say a contact name' });
    
    voiceRecordingService.startRecording(activeLanguageCode, async ({ liveTranscript: autoText }) => {
      setVoiceState('thinking');
      const name = (autoText || '').trim();
      if (name) {
        setVoiceState('idle');
        const matched =
          emergencyContacts.find((c) => c.name.toLowerCase().includes(name.toLowerCase())) ||
          emergencyContacts[0];
        if (matched) {
          initiateCallConfirm(matched.name, matched.phone);
        } else {
          speak('No emergency contact phone number saved.');
        }
      } else {
        setVoiceState('idle');
        speak('I did not catch a name. Cancelled.');
      }
    });
  };

  return (
    <View style={[styles.card, dark && styles.cardDark]}>
      <View style={styles.header}>
        <ShieldAlert size={18} color="#E11D48" />
        <Text style={[styles.title, dark && styles.textDark]}>EMERGENCY CONTACT CALLING</Text>
      </View>
      <TouchableOpacity 
        style={styles.voiceCommandBtn}
        onPress={startGeneralVoiceCommand}
        accessibilityLabel="Voice call someone"
      >
        <Mic size={20} color="#FFFFFF" />
        <Text style={styles.voiceCommandText}>VOICE CALL SOMEONE</Text>
      </TouchableOpacity>

      {emergencyContacts.map(contact => (
        <View key={contact.id} style={styles.contactRow}>
          <TouchableOpacity 
            style={[styles.contactBtn, { flex: 1, marginBottom: 0 }]}
            onPress={() => initiateCallConfirm(contact.name, contact.phone)}
            accessibilityLabel={`Call ${contact.name}`}
          >
            <View style={styles.contactInfo}>
              <Text style={styles.contactName}>
                {contact.name} ({contact.relation}){contact.telegramLinked ? ' · Telegram ✓' : ''}
              </Text>
              <Text style={styles.contactPhone}>{contact.phone}</Text>
            </View>
            <View style={styles.callIconBox}>
              <Phone size={20} color="#FFFFFF" />
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.waFallbackIconBtn}
            onPress={() => {
              const url = emergencyWhatsappUrl({
                userName,
                userPhone,
                contact,
                fix: liveUserPosition
                  ? { lat: liveUserPosition.lat, lon: liveUserPosition.lon, timestamp: liveUserPosition.timestamp }
                  : null,
                address: liveUserAddress,
                triggerSource: 'emergency_panel',
                medicalProfile,
              });
              if (url) {
                Linking.openURL(url).catch(() => speak(`Could not open WhatsApp for ${contact.name}.`));
              }
            }}
            accessibilityRole="button"
            accessibilityLabel={`Send WhatsApp SOS to ${contact.name}`}
          >
            <MessageCircle size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      ))}

      <TouchableOpacity
        style={styles.manageBtn}
        onPress={() => setActiveMode('settings')}
        accessibilityRole="button"
        accessibilityLabel="Manage emergency contacts and Telegram linking in Settings"
      >
        <Settings size={16} color={dark ? '#A7F3D0' : '#153E35'} />
        <Text style={[styles.manageBtnText, dark && styles.textDark]}>
          Manage Contacts & Telegram in Settings
        </Text>
      </TouchableOpacity>

      {/* CONFIRMATION MODAL */}
      <Modal visible={!!callingContact} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>CALL {callingContact?.name.toUpperCase()}?</Text>
            <Text style={styles.modalText}>
              Do you want to proceed calling this contact?
            </Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity style={styles.modalBtnNo} onPress={cancelCall}>
                <Text style={styles.modalBtnNoText}>NO</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.modalBtnYes} 
                onPress={() => callingContact && executeCall(callingContact.name, callingContact.phone)}
              >
                <Text style={styles.modalBtnYesText}>YES</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ACTIVE CALL MODAL */}
      <Modal visible={!!activeCall} transparent animationType="fade">
        <View style={styles.activeCallBackdrop}>
          <View style={styles.activeCallCard}>
            <View style={styles.activeCallAvatar}>
              <Text style={styles.activeCallInitials}>
                {activeCall?.name.substring(0, 2).toUpperCase()}
              </Text>
            </View>
            <Text style={styles.activeCallName}>{activeCall?.name}</Text>
            <Text style={styles.activeCallStatus}>Calling...</Text>
            
            <TouchableOpacity 
              style={styles.endCallBtn} 
              onPress={() => {
                setActiveCall(null);
                speak('Call ended.');
                try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning); } catch (e) {}
              }}
              accessibilityLabel="End Call"
            >
              <Phone size={28} color="#FFFFFF" style={{ transform: [{ rotate: '135deg' }] }} />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1.5,
    borderColor: '#C7D6C4',
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  title: {
    color: '#E11D48',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  contactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#E11D48',
    padding: 16,
    borderRadius: 16,
    marginBottom: 10,
    shadowColor: '#E11D48',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  contactPhone: {
    color: '#FFE4E6',
    fontSize: 14,
    marginTop: 4,
  },
  callIconBox: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    padding: 10,
    borderRadius: 20,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
    marginBottom: 10,
  },
  waFallbackIconBtn: {
    backgroundColor: '#16A34A',
    borderRadius: 16,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#E4ECE2',
    marginTop: 4,
  },
  manageBtnText: {
    color: '#153E35',
    fontSize: 13,
    fontWeight: '800',
  },
  voiceCommandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#153E35',
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
    gap: 12,
  },
  voiceCommandText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 14,
    letterSpacing: 0.5,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 46, 39, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    width: '100%',
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
  },
  modalTitle: {
    color: '#153E35',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginBottom: 12,
    textAlign: 'center',
  },
  modalText: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 22,
  },
  modalBtnRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    gap: 16,
    marginTop: 24,
  },
  modalBtnNo: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#E4ECE2',
    alignItems: 'center',
  },
  modalBtnNoText: {
    color: '#0F2E27',
    fontWeight: '900',
    fontSize: 14,
  },
  modalBtnYes: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#153E35',
    alignItems: 'center',
  },
  modalBtnYesText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 14,
  },
  activeCallBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  activeCallCard: {
    alignItems: 'center',
    width: '100%',
  },
  activeCallAvatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#334155',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    borderWidth: 4,
    borderColor: '#475569',
  },
  activeCallInitials: {
    color: '#FFFFFF',
    fontSize: 42,
    fontWeight: '900',
  },
  activeCallName: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '900',
    marginBottom: 12,
    textAlign: 'center',
  },
  activeCallStatus: {
    color: '#94A3B8',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 48,
  },
  endCallBtn: {
    backgroundColor: '#E11D48',
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#E11D48',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 12,
  },
  cardDark: {
    backgroundColor: '#282E2B',
    borderColor: '#36423D',
  },
  textDark: {
    color: '#F1F1ED',
  },
});
