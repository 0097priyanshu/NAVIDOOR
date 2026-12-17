import React from 'react';
import { View, StyleSheet, TouchableOpacity, Text, Dimensions, Platform } from 'react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { Zap, ZapOff, RefreshCw, Volume2 } from 'lucide-react-native';
import { ACCESSIBILITY } from '../../theme/designSystem';
import * as Haptics from 'expo-haptics';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const isNarrowScreen = SCREEN_WIDTH < 390;

export const CameraControlsOverlay: React.FC = () => {
  const { 
    cameraFacing, 
    toggleCameraFacing, 
    torchOn, 
    toggleTorch, 
    activeMode, 
    speak,
    lastAnnouncement,
    isFirstTimeUser,
    isProfileOpen,
    isSosModalOpen,
    isFamilyCompanionOpen,
    isDesignSystemOpen,
    userRole,
  } = useNavidoorStore();

  const isVisionMode = ['assist', 'read', 'medicine', 'transport'].includes(activeMode);
  const isProfileOrModalActive = 
    isFirstTimeUser || 
    isProfileOpen ||
    isSosModalOpen || 
    isFamilyCompanionOpen || 
    isDesignSystemOpen || 
    userRole !== 'navidoor_user';

  if (!isVisionMode || isProfileOrModalActive) return null;

  const handleTorchPress = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
    toggleTorch();
  };

  const handleCameraFlipPress = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
    toggleCameraFacing();
  };

  const handleRepeatSpeechPress = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {}
    if (lastAnnouncement) {
      speak(lastAnnouncement, true);
    } else {
      speak('NAVIDOOR AI Vision Assist Ready.', true);
    }
  };

  const inline = activeMode === 'medicine';
  const iconSize = isNarrowScreen ? 16 : 19;

  return (
    <View style={inline ? styles.inlineControls : styles.accessibleOverlayContainer} pointerEvents="box-none">
      {/* UBER CYAN MONOCHROME TOP UTILITY ACTION BAR */}
      <View style={styles.topUtilityBar} pointerEvents="box-none">
        {/* 1. Flashlight Light Mode Toggle */}
        <TouchableOpacity
          style={[styles.utilityPill, inline && styles.inlinePill, torchOn && styles.utilityPillActiveTorch]}
          onPress={handleTorchPress}
          accessibilityLabel={torchOn ? 'Flashlight is ON. Tap to turn off flashlight.' : 'Flashlight is OFF. Tap to illuminate environment.'}
          accessibilityHint="Toggles camera flashlight for scanning in low light"
          accessibilityRole="button"
        >
          {torchOn ? <Zap size={iconSize} color="#F59E0B" /> : <ZapOff size={iconSize} color="#FFFFFF" />}
          <Text style={[styles.utilityPillText, inline && styles.inlineLabel, torchOn && styles.utilityPillTextTorch]}>
            LIGHT
          </Text>
        </TouchableOpacity>

        {/* 2. Rear / Front Camera Facing Toggle */}
        <TouchableOpacity
          style={[styles.utilityPill, inline && styles.inlinePill]}
          onPress={handleCameraFlipPress}
          accessibilityLabel={`Camera pointing ${cameraFacing === 'back' ? 'outward to environment' : 'towards user'}. Tap to switch camera.`}
          accessibilityHint="Switches between rear environment camera and front self camera"
          accessibilityRole="button"
        >
          <RefreshCw size={iconSize} color="#FFFFFF" />
          <Text style={[styles.utilityPillText, inline && styles.inlineLabel]}>FLIP</Text>
        </TouchableOpacity>

        {/* 3. Repeat Speech / Read Out Loud */}
        <TouchableOpacity
          style={[styles.utilityPill, inline && styles.inlinePill]}
          onPress={handleRepeatSpeechPress}
          accessibilityLabel="Repeat audio announcement out loud"
          accessibilityHint="Re-reads the last scene description or obstacle info"
          accessibilityRole="button"
        >
          <Volume2 size={iconSize} color="#FFFFFF" />
          <Text style={[styles.utilityPillText, inline && styles.inlineLabel]}>REPEAT</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  inlineControls: { flex: 1, minWidth: 0 },
  inlinePill: {
    flexDirection: 'column', minWidth: 0, height: 'auto', minHeight: ACCESSIBILITY.minTouchTargetSize,
    paddingHorizontal: 2, paddingVertical: 8, alignSelf: 'stretch',
  },
  inlineLabel: { textAlign: 'center', maxWidth: '100%' },
  accessibleOverlayContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 25,
    paddingHorizontal: isNarrowScreen ? 8 : 14,
    paddingTop: Platform.OS === 'ios' ? 112 : (Platform.OS === 'android' ? 94 : 74),
  },
  topUtilityBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: isNarrowScreen ? 6 : 8,
  },
  utilityPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: isNarrowScreen ? 4 : 6,
    height: isNarrowScreen ? 42 : 46,
    borderRadius: 23,
    backgroundColor: '#153E35',
    paddingHorizontal: isNarrowScreen ? 4 : 6,
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 5,
  },
  utilityPillActiveTorch: {
    backgroundColor: '#F59E0B',
  },
  utilityPillText: {
    color: '#FFFFFF',
    fontSize: isNarrowScreen ? 10.5 : 12,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  utilityPillTextTorch: {
    color: '#FFFFFF',
  },
});
