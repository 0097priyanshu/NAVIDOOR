import React from 'react';
import { View, StyleSheet, TouchableOpacity, Platform, Text, useColorScheme } from 'react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { AlertCircle, ArrowLeft, Phone, User } from 'lucide-react-native';
import { ACCESSIBILITY, COLORS } from '../../theme/designSystem';
import { triggerSelectionHaptic, triggerWarningHaptic } from '../../utils/hapticUtils';

export const CameraHeader: React.FC = () => {
  const {
    triggerSosAlert,
    triggerEmergencyCallConfirm,
    suppressGlobalSosTaps,
    userName,
    setProfileOpen,
    isFirstTimeUser,
    activeMode,
    goBackMode,
    appearance,
  } = useNavidoorStore();
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');

  if (isFirstTimeUser) return null;

  const inline = activeMode === 'medicine' || activeMode === 'navigate';
  return (
    <View style={[inline ? styles.inlineHeader : styles.headerContainer, activeMode === 'navigate' && styles.mapHeader]} accessibilityRole="header" pointerEvents="box-none">
      {activeMode !== 'home' && (
        <View style={[styles.headerRow, inline && styles.inlineRow]} pointerEvents="box-none">
          {/* Top-Left: Back navigation + Emergency SOS */}
          <View style={[styles.leftActionsGroup, inline && styles.flexible]}>
            <TouchableOpacity
              style={[styles.backPillBtn, inline && styles.inlineBack, dark && styles.backPillBtnDark]}
              onPress={() => {
                triggerSelectionHaptic();
                goBackMode();
              }}
              accessibilityLabel="Go back"
              accessibilityHint="Returns to previous screen or Home"
              accessibilityRole="button"
            >
              <ArrowLeft size={18} color={dark ? '#F1F1ED' : COLORS.forestGreenDark} strokeWidth={2.5} />
              <Text style={[styles.backPillText, inline && styles.flexible, dark && styles.backPillTextDark]}>Back</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.sosCircleFab, inline && styles.inlineTarget]}
              onPress={() => {
                triggerWarningHaptic();
                triggerSosAlert({ source: 'header_button' });
              }}
              accessibilityLabel="Emergency SOS button"
              accessibilityHint="Triggers an emergency SOS alert"
              accessibilityRole="button"
            >
              <AlertCircle size={22} color="#FFFFFF" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.callCircleFab, inline && styles.inlineTarget]}
              onPress={() => {
                suppressGlobalSosTaps(1500);
                triggerEmergencyCallConfirm();
              }}
              accessibilityLabel="Emergency Call button"
              accessibilityHint="Opens emergency call confirmation for your primary contact"
              accessibilityRole="button"
            >
              <Phone size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {/* Top-Right: User Profile & Account FAB */}
          <TouchableOpacity
            style={styles.profileCircleFab}
            onPress={() => {
              triggerSelectionHaptic();
              setProfileOpen(true);
            }}
            accessibilityLabel={userName ? `User profile for ${userName}` : 'Open user profile'}
            accessibilityHint="Tap to view or edit profile, medical ID, language, and role settings"
            accessibilityRole="button"
          >
            <User size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      )}

    </View>
  );
};

const styles = StyleSheet.create({
  mapHeader: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 14, paddingTop: 8 },
  inlineHeader: { paddingVertical: 4 },
  flexible: { flexShrink: 1, minWidth: 0 },
  inlineRow: { gap: 8 },
  inlineTarget: {
    width: ACCESSIBILITY.minTouchTargetSize,
    height: ACCESSIBILITY.minTouchTargetSize,
    borderRadius: ACCESSIBILITY.minTouchTargetSize / 2,
  },
  inlineBack: { height: 'auto', minHeight: ACCESSIBILITY.minTouchTargetSize, paddingHorizontal: 10, flexShrink: 1 },
  headerContainer: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 52 : (Platform.OS === 'android' ? 36 : 16),
    left: 16,
    right: 16,
    zIndex: 45,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  leftActionsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: 'rgba(250, 248, 242, 0.96)',
    borderWidth: 1.5,
    borderColor: COLORS.sageBorder,
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 6,
  },
  backPillBtnDark: {
    backgroundColor: 'rgba(40, 46, 43, 0.96)',
    borderColor: '#36423D',
  },
  backPillText: {
    color: COLORS.forestGreenDark,
    fontSize: 13.5,
    fontWeight: '900',
  },
  backPillTextDark: {
    color: '#F1F1ED',
  },
  sosCircleFab: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.coralSos,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.coralSos,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 8,
  },
  callCircleFab: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.forestGreen,
    borderWidth: 1.5,
    borderColor: COLORS.sageBorder,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.forestGreenDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  profileCircleFab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.forestGreen,
    borderWidth: 1.5,
    borderColor: COLORS.sageBorder,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.forestGreenDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
});
