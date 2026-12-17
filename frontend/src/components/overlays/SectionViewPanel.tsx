import React from 'react';
import { View, Text, StyleSheet, ScrollView, PanResponder, Platform, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { COLORS } from '../../theme/designSystem';
import { FOOTER_NAV_BASE_HEIGHT } from '../navigation/RotatingAIModeWheel';

// Import all modular panels
import { SettingsPanel } from './panels/SettingsPanel';
import { EmergencyPanel } from './panels/EmergencyPanel';
import { LanguagesPanel } from './panels/LanguagesPanel';
import { HistoryPanel } from './panels/HistoryPanel';
import { FamilyPanel } from './panels/FamilyPanel';
import { LocationPanel } from './panels/LocationPanel';
import { MedicalInfoPanel } from './panels/MedicalInfoPanel';
import { MedicineAssistantPanel } from './panels/MedicineAssistantPanel';

const PANEL_TITLES: Record<string, string> = {
  settings: 'SETTINGS & LANGUAGE',
  emergency: 'EMERGENCY CONTACTS',
  medical: 'MEDICAL ID & MEDICINES',
  languages: 'VOICE LANGUAGE',
  history: 'SCAN HISTORY',
  location: 'NEARBY & LIVE GPS',
  family: 'FAMILY COMPANION',
};

export const SectionViewPanel: React.FC = () => {
  const { activeMode, appearance } = useNavidoorStore();
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');
  const insets = useSafeAreaInsets();

  const isPanelMode = ['settings', 'languages', 'history', 'family', 'location', 'emergency', 'medical'].includes(activeMode);

  const panResponder = React.useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dx) > 15 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx < -20) {
          useNavidoorStore.getState().cycleNextMode();
        } else if (gestureState.dx > 20) {
          useNavidoorStore.getState().cyclePrevMode();
        }
      },
    })
  ).current;

  // Medicine owns one scroll view for both the camera and schedule.
  if (activeMode === 'medicine') return <MedicineAssistantPanel />;
  if (!isPanelMode) return null;

  const bottomSpace = FOOTER_NAV_BASE_HEIGHT + Math.max(insets.bottom, Platform.OS === 'web' ? 6 : 8) + 10;

  return (
    <View style={[styles.panelContainer, { bottom: bottomSpace }]} {...panResponder.panHandlers}>
      <View style={styles.panelInner}>
        {/* Centered Top Header Pill */}
        <View style={styles.topHeaderBar}>
          <View style={[styles.topHeaderPill, dark && styles.topHeaderPillDark]}>
            <Text style={[styles.topHeaderTag, dark && styles.topHeaderTagDark]}>
              {PANEL_TITLES[activeMode] || `${activeMode.toUpperCase()} PANEL`}
            </Text>
          </View>
        </View>

        <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false}>
          {activeMode === 'settings' && <SettingsPanel />}
          {activeMode === 'emergency' && <EmergencyPanel />}
          {activeMode === 'medical' && <MedicalInfoPanel />}
          {activeMode === 'languages' && <LanguagesPanel />}
          {activeMode === 'history' && <HistoryPanel />}
          {activeMode === 'location' && <LocationPanel />}
          {activeMode === 'family' && <FamilyPanel />}
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  panelContainer: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 106 : (Platform.OS === 'android' ? 88 : 68),
    left: 16,
    right: 16,
    zIndex: 40,
    alignItems: 'center',
  },
  panelInner: {
    flex: 1,
    width: '100%',
    maxWidth: 540,
  },
  topHeaderBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  topHeaderPill: {
    backgroundColor: '#FAF8F2',
    borderWidth: 1,
    borderColor: '#D4E0D2',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  topHeaderPillDark: {
    backgroundColor: '#282E2B',
    borderColor: '#36423D',
  },
  topHeaderTag: {
    color: COLORS.forestGreen,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.1,
    textAlign: 'center',
  },
  topHeaderTagDark: {
    color: '#A7F3D0',
  },
  scrollArea: {
    flex: 1,
  },
});
