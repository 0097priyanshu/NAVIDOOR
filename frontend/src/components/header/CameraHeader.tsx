import React from 'react';
import { View, StyleSheet, TouchableOpacity, Platform, Text } from 'react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { AlertCircle, ArrowLeft, User } from 'lucide-react-native';
import { UserProfileModal } from '../profile/UserProfileModal';
import { COLORS } from '../../theme/designSystem';
import { triggerSelectionHaptic, triggerWarningHaptic } from '../../utils/hapticUtils';

export const CameraHeader: React.FC = () => {
  const {
    triggerSosAlert,
    userName,
    isProfileModalOpen,
    setIsProfileModalOpen,
    isFirstTimeUser,
    activeMode,
    goBackMode,
  } = useNavidoorStore();

  if (isFirstTimeUser) return null;

  return (
    <View style={styles.headerContainer} accessibilityRole="header" pointerEvents="box-none">
      {activeMode !== 'home' && (
        <View style={styles.headerRow} pointerEvents="box-none">
          {/* Top-Left: Back navigation + Emergency SOS */}
          <View style={styles.leftActionsGroup}>
            <TouchableOpacity
              style={styles.backPillBtn}
              onPress={() => {
                triggerSelectionHaptic();
                goBackMode();
              }}
              accessibilityLabel="Go back"
              accessibilityHint="Returns to previous screen or Home"
              accessibilityRole="button"
            >
              <ArrowLeft size={18} color={COLORS.forestGreenDark} strokeWidth={2.5} />
              <Text style={styles.backPillText}>Back</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sosCircleFab}
              onPress={() => {
                triggerWarningHaptic();
                triggerSosAlert();
              }}
              accessibilityLabel="Emergency SOS button"
              accessibilityHint="Tap to broadcast emergency location"
              accessibilityRole="button"
            >
              <AlertCircle size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {/* Top-Right: User Profile & Account FAB */}
          <TouchableOpacity
            style={styles.profileCircleFab}
            onPress={() => {
              triggerSelectionHaptic();
              setIsProfileModalOpen(true);
            }}
            accessibilityLabel={`User Profile and Account for ${userName}`}
            accessibilityHint="Tap to view or edit profile, medical ID, language, and role settings"
            accessibilityRole="button"
          >
            <User size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      )}

      {/* User Profile & Preferences Modal */}
      <UserProfileModal
        visible={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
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
  backPillText: {
    color: COLORS.forestGreenDark,
    fontSize: 13.5,
    fontWeight: '900',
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
  profileCircleFab: {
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
});
