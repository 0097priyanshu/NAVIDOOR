import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, useColorScheme } from 'react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { socketClient } from '../../services/socketClient';
import { familyPairingService } from '../../services/familyPairingService';
import { BACKEND_URL } from '../../services/voiceAssistantBackend';
import { cleanPhone } from '../../services/profile';
import { Users, Check, X, ShieldAlert } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';

export const FamilyRequestReceivedModal: React.FC = () => {
  const { 
    userRole, 
    userPhone, 
    speak, 
    setFamilyConnectionStatus, 
    setFamilyConnectedUserData, 
    setFamilyConnectedUserPhone,
    setActivePairingConnection,
    appearance,
  } = useNavidoorStore();
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');

  const [pendingRequest, setPendingRequest] = useState<{
    connectionId?: string;
    familyPhone: string;
    familyName: string;
    relationship: string;
  } | null>(null);

  useEffect(() => {
    // Only active when in navidoor_user mode
    setPendingRequest(null);
    const phone = cleanPhone(userPhone);
    if (userRole !== 'navidoor_user' || !phone) return;
    let disposed = false;

    // 1. Fetch any pending requests immediately at launch from backend
    const checkPending = async () => {
      try {
        const queryParam = `phone=${encodeURIComponent(phone)}`;
        const res = await fetch(`${BACKEND_URL}/api/user/pending-requests?${queryParam}`);
        if (!res.ok) return;
        const contentType = res.headers.get('content-type');
        if (!contentType || !contentType.includes('application/json')) return;

        const data = await res.json();
        if (!disposed && data.success && data.requests && data.requests.length > 0) {
          const req = data.requests[0];
          setPendingRequest({
            connectionId: req.id,
            familyPhone: req.companionPhone || req.fromFamilyPhone,
            familyName: req.companionName || req.familyName || 'Family Caregiver',
            relationship: req.companionRelationship || req.relationship || 'Family Companion',
          });
          speak(`${req.companionName || req.familyName || 'A family companion'} wants to connect with you. Tap the green button to accept, or the red button to reject.`);
        }
      } catch (err) {
        // Silently handle backend fetch offline/error
      }
    };
    checkPending();

    // 2. Subscribe to familyPairingService for immediate zero-lag local & firestore requests
    const unsubPairingService = familyPairingService.subscribeToIncomingRequests(phone, (req) => {
      if (req && !disposed && cleanPhone(req.navidoorPhone || '') === phone && req.status === 'pending') {
        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        } catch (e) {}

        setPendingRequest({
          connectionId: req.id,
          familyPhone: req.companionPhone,
          familyName: req.companionName || 'Family Companion',
          relationship: req.companionRelationship || 'Family Companion',
        });
        speak(`${req.companionName || 'A family companion'} wants to connect with you. Tap the green button to accept, or the red button to reject.`);
      }
    });

    // 3. Register socket to listen for real-time connection requests
    const socket = socketClient.getSocket();
    const register = () => socketClient.registerPhone(phone, 'navidoor_user');
    if (socket?.connected) register();
    socket?.on('connect', register);

    return () => {
      disposed = true;
      socket?.off('connect', register);
      unsubPairingService();
    };
  }, [userRole, userPhone]);

  if (!pendingRequest) return null;

  const handleResponse = async (approved: boolean) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch (e) {}

    const connId = pendingRequest.connectionId;

    try {
      if (approved) {
        if (connId) {
          await familyPairingService.approveConnection(connId);
        }
        setFamilyConnectionStatus('connected');
        setFamilyConnectedUserPhone(pendingRequest.familyPhone);
        setFamilyConnectedUserData({
          userName: pendingRequest.familyName,
          userPhone: pendingRequest.familyPhone,
          relationship: pendingRequest.relationship,
        });
        setActivePairingConnection({
          id: connId,
          companionName: pendingRequest.familyName,
          companionPhone: pendingRequest.familyPhone,
          companionRelationship: pendingRequest.relationship,
          status: 'connected',
        });
        speak('Connection request accepted. Your family companion is now connected.');
      } else {
        if (connId) {
          await familyPairingService.rejectConnection(connId);
        }
        speak('Connection request declined.');
      }

      // Also notify backend endpoint for fallback
      await fetch(`${BACKEND_URL}/api/user/approve-connection`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          connectionId: connId,
          userPhone,
          familyPhone: pendingRequest.familyPhone,
          approved,
        }),
      });
    } catch (err) {
      console.error('[FamilyRequestReceivedModal] Approval error:', err);
      speak(approved ? 'Connection accepted.' : 'Connection rejected.');
    } finally {
      setPendingRequest(null);
    }
  };

  return (
    <Modal visible={!!pendingRequest} transparent statusBarTranslucent animationType="fade">
      <View style={styles.backdrop}>
        <View style={[styles.card, dark && styles.cardDark]}>
          <View style={[styles.header, dark && { borderBottomColor: '#36423D' }]}>
            <Users size={32} color={dark ? '#34D399' : '#153E35'} />
            <Text style={[styles.title, dark && styles.textDark]}>CONNECTION REQUEST</Text>
          </View>

          <Text style={[styles.message, dark && styles.textDark]}>
            <Text style={[styles.boldText, dark && { color: '#34D399' }]}>{pendingRequest.familyName}</Text> wants to connect with you as a{' '}
            <Text style={[styles.boldText, dark && { color: '#34D399' }]}>{pendingRequest.relationship}</Text>.
          </Text>

          <Text style={[styles.subMessage, dark && styles.textMutedDark]}>
            They will be able to monitor your location and receive emergency SOS alerts.
          </Text>

          <View style={styles.buttonRow}>
            {/* Accept Button (Left) */}
            <TouchableOpacity 
              style={[styles.btn, styles.acceptBtn]} 
              onPress={() => handleResponse(true)}
              accessibilityLabel="Accept Connection Request from Family Companion"
              accessibilityRole="button"
            >
              <Check size={28} color="#FFFFFF" />
              <Text style={styles.btnText}>ACCEPT</Text>
            </TouchableOpacity>

            {/* Reject Button (Right) */}
            <TouchableOpacity 
              style={[styles.btn, styles.rejectBtn]} 
              onPress={() => handleResponse(false)}
              accessibilityLabel="Reject Connection Request"
              accessibilityRole="button"
            >
              <X size={28} color="#FFFFFF" />
              <Text style={styles.btnText}>REJECT</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 46, 39, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 2.5,
    borderColor: '#153E35',
    padding: 24,
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 15,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    borderBottomWidth: 1.5,
    borderBottomColor: '#C7D6C4',
    paddingBottom: 10,
  },
  title: {
    color: '#0F2E27',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  message: {
    color: '#0F2E27',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 24,
    marginBottom: 10,
  },
  boldText: {
    color: '#153E35',
    fontWeight: '900',
  },
  subMessage: {
    color: '#475D53',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    marginBottom: 24,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 16,
  },
  btn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 18,
    borderRadius: 18,
    gap: 8,
    minHeight: 64,
  },
  acceptBtn: {
    backgroundColor: '#153E35',
  },
  rejectBtn: {
    backgroundColor: '#E11D48',
  },
  btnText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 15,
    letterSpacing: 1,
  },
  cardDark: {
    backgroundColor: '#282E2B',
    borderColor: '#36423D',
  },
  textDark: {
    color: '#F1F1ED',
  },
  textMutedDark: {
    color: '#A8B8B0',
  },
});
