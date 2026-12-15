import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, useColorScheme } from 'react-native';
import { useNavidoorStore } from '../../../store/useNavidoorStore';
import { QrCode, Users, ShieldAlert, Heart, Link, Check, LogOut } from 'lucide-react-native';
import { ACCESSIBILITY } from '../../../theme/designSystem';
import * as Haptics from 'expo-haptics';

export const FamilyPanel: React.FC = () => {
  const { 
    setFamilyCompanionOpen, 
    setIsFamilyQrModalOpen,
    familyConnectionStatus,
    familyConnectedUserData,
    familyConnectedUserPhone,
    disconnectActivePairing,
    setUserRole,
    appearance,
    speak
  } = useNavidoorStore();
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');

  const isConnected = familyConnectionStatus === 'connected';

  const handleOpenQr = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
    setIsFamilyQrModalOpen(true);
    speak('Opening pairing QR code. It will be valid for 5 minutes.');
  };

  const handleOpenCompanion = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
    setFamilyCompanionOpen(true);
    speak('Opening Family Companion controls.');
  };

  const handleDisconnect = () => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } catch (e) {}

    Alert.alert(
      'Disconnect Companion',
      'Are you sure you want to disconnect your family companion?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Disconnect', 
          style: 'destructive', 
          onPress: () => {
            disconnectActivePairing();
          } 
        }
      ]
    );
  };

  return (
    <View style={[styles.card, dark && styles.cardDark]}>
      <View style={styles.headerRow}>
        <Users size={22} color={dark ? '#34D399' : '#153E35'} />
        <Text style={[styles.title, dark && styles.textDark]}>FAMILY COMPANION PORTAL</Text>
      </View>

      <Text style={[styles.subtitle, dark && styles.textMutedDark]}>
        Connect your trusted family member or caregiver to monitor location, view safety status, and send remote voice notes.
      </Text>

      {/* Connection Status Badge */}
      <View style={[
        styles.statusBadge,
        isConnected
          ? (dark ? styles.statusBadgeConnectedDark : styles.statusBadgeConnected)
          : (dark ? styles.statusBadgeIdleDark : styles.statusBadgeIdle),
      ]}>
        <View style={[styles.dot, { backgroundColor: isConnected ? '#10B981' : '#F59E0B' }]} />
        <Text style={[
          styles.statusText,
          { color: isConnected ? (dark ? '#A7F3D0' : '#065F46') : (dark ? '#FDE68A' : '#92400E') },
        ]}>
          {isConnected 
            ? `Connected: ${familyConnectedUserData?.userName || 'Sunita Sharma'} (${familyConnectedUserData?.relationship || 'Daughter'})` 
            : 'No Active Family Companion Paired'}
        </Text>
      </View>

      {/* Action Buttons */}
      <View style={styles.actionsCol}>
        {/* 1. Generate QR Code Button */}
        <TouchableOpacity 
          style={styles.qrBtn}
          onPress={handleOpenQr}
          accessibilityLabel="Show Pairing QR Code for family companion to scan"
          accessibilityRole="button"
        >
          <QrCode size={22} color="#FFFFFF" />
          <Text style={styles.qrBtnText}>SHOW PAIRING QR CODE</Text>
        </TouchableOpacity>

        {/* 2. Companion Stream / Controls Modal */}
        <TouchableOpacity 
          style={styles.familyBtn}
          onPress={handleOpenCompanion}
          accessibilityLabel="Open Family Companion controls and remote voice notes"
          accessibilityRole="button"
        >
          <Heart size={20} color="#FFFFFF" />
          <Text style={styles.familyBtnText}>OPEN COMPANION CONTROLS</Text>
        </TouchableOpacity>

        {/* 3. Open Family Caregiver Portal / Switch Role */}
        <TouchableOpacity
          style={[styles.caregiverPortalBtn, dark && styles.caregiverPortalBtnDark]}
          onPress={() => {
            try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); } catch (e) {}
            setUserRole('family_member');
          }}
          accessibilityLabel="Open Family Member Caregiver Portal"
          accessibilityRole="button"
        >
          <Users size={20} color={dark ? '#A7F3D0' : '#153E35'} />
          <Text style={[styles.caregiverPortalBtnText, dark && { color: '#A7F3D0' }]}>SWITCH TO FAMILY CAREGIVER PORTAL</Text>
        </TouchableOpacity>

        {/* 4. Disconnect Button if active */}
        {isConnected && (
          <TouchableOpacity 
            style={styles.disconnectBtn}
            onPress={handleDisconnect}
            accessibilityLabel="Disconnect active family companion"
            accessibilityRole="button"
          >
            <LogOut size={18} color="#FFFFFF" />
            <Text style={styles.disconnectBtnText}>DISCONNECT COMPANION</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    borderWidth: 2,
    borderColor: '#C7D6C4',
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 6,
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  title: {
    color: '#0F2E27',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
  },
  subtitle: {
    color: '#475D53',
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    marginBottom: 14,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    gap: 8,
    marginBottom: 16,
  },
  statusBadgeConnected: {
    backgroundColor: '#D1FAE5',
    borderWidth: 1.5,
    borderColor: '#10B981',
  },
  statusBadgeIdle: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusText: {
    fontWeight: '800',
    fontSize: 12,
  },
  actionsCol: {
    gap: 10,
  },
  qrBtn: {
    backgroundColor: '#153E35',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    borderRadius: ACCESSIBILITY.borderRadiusButton,
    gap: 10,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
  },
  qrBtnText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 14,
    letterSpacing: 0.5,
  },
  familyBtn: {
    backgroundColor: '#1F5649',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    borderRadius: ACCESSIBILITY.borderRadiusButton,
    gap: 10,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
  },
  familyBtnText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 13,
    letterSpacing: 0.5,
  },
  caregiverPortalBtn: {
    backgroundColor: '#E4ECE2',
    borderWidth: 1.5,
    borderColor: '#153E35',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 15,
    borderRadius: ACCESSIBILITY.borderRadiusButton,
    gap: 10,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
  },
  caregiverPortalBtnText: {
    color: '#153E35',
    fontWeight: '900',
    fontSize: 13,
    letterSpacing: 0.5,
  },
  disconnectBtn: {
    backgroundColor: '#E11D48',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: ACCESSIBILITY.borderRadiusButton,
    gap: 8,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
  },
  disconnectBtnText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 13,
    letterSpacing: 0.5,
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
  statusBadgeConnectedDark: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1.5,
    borderColor: '#34D399',
  },
  statusBadgeIdleDark: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderWidth: 1.5,
    borderColor: '#D97706',
  },
  caregiverPortalBtnDark: {
    backgroundColor: '#1E2421',
    borderColor: '#34D399',
  },
});
