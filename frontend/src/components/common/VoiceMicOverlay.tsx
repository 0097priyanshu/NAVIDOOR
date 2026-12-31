import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { VoiceConversationPanel } from './VoiceConversationPanel';
import { useContinuousVoiceLoop } from '../../hooks/useContinuousVoiceLoop';
import { useNavigationTracking } from '../../hooks/useNavigationTracking';
import { UnifiedMicButton } from './UnifiedMicButton';
import { FOOTER_NAV_BASE_HEIGHT } from '../navigation/RotatingAIModeWheel';

/** Top-level mic hit target, rendered cleanly above the 4-tab footer navigation bar. */
export const VoiceMicOverlay: React.FC = () => {
  const {
    isFirstTimeUser,
    isProfileOpen,
    voiceError,
    activeMode,
    isVoiceLoopActive,
  } = useNavidoorStore();
  const insets = useSafeAreaInsets();
  useContinuousVoiceLoop();
  useNavigationTracking();

  if ((isVoiceLoopActive || voiceError) && !isProfileOpen && !isFirstTimeUser) {
    return <VoiceConversationPanel />;
  }

  // On Home, the dedicated "Ask NAVIDOOR by voice" button inside the hero card drives the same voice loop,
  // preventing any floating mic overlap over Home cards or the Emergency SOS bar.
  if (isFirstTimeUser || isProfileOpen || activeMode === 'home' || activeMode === 'settings' ||
      activeMode === 'medicine' || activeMode === 'navigate') {
    return null;
  }

  const footerTotalHeight = FOOTER_NAV_BASE_HEIGHT + Math.max(insets.bottom, Platform.OS === 'web' ? 6 : 8);
  const bottomOffset = footerTotalHeight + 12;

  return (
    <View style={[styles.overlay, { bottom: bottomOffset }]} pointerEvents="box-none">
      <VoiceMicButton />
    </View>
  );
};

export function VoiceMicButton({ iconOnly = false }: { iconOnly?: boolean }) {
  const { voiceState, toggleVoiceLoop, isVoiceLoopActive, activeMode } = useNavidoorStore();
  return (
    <View style={iconOnly ? undefined : styles.hitTarget} pointerEvents="auto">
      <UnifiedMicButton
        voiceState={voiceState}
        onPress={toggleVoiceLoop}
        showLabel={!iconOnly}
        compactLabel={activeMode === 'medicine' || activeMode === 'navigate'}
        size={iconOnly ? 52 : 58}
        labelOverride={isVoiceLoopActive ? 'STOP' : undefined}
        accessibilityLabel={isVoiceLoopActive ? 'Stop voice conversation' : 'Start hands-free voice conversation'}
        accessibilityHint="Tap to start or stop the hands-free voice conversation"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    right: 12,
    zIndex: 10000,
    elevation: 10000,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hitTarget: {
    minWidth: 72,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
