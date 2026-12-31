import React, { useRef, useEffect, useState } from 'react';
import { StyleSheet, PanResponder, View, Platform, BackHandler, useColorScheme, Modal, TouchableOpacity, Text } from 'react-native';
import { Phone } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useNavidoorStore } from './src/store/useNavidoorStore';
import { CameraViewCanvas } from './src/components/camera/CameraViewCanvas';
import { ProfileScreen } from './src/components/profile/ProfileScreen';
import { RoleSelectionScreen } from './src/components/onboarding/RoleSelectionScreen';
import { useSafetySharing } from './src/hooks/useSafetySharing';
import { CameraHeader } from './src/components/header/CameraHeader';
import { HomeDashboard } from './src/components/home/HomeDashboard';
import { RotatingAIModeWheel } from './src/components/navigation/RotatingAIModeWheel';
import { SectionViewPanel } from './src/components/overlays/SectionViewPanel';
import { VoiceOnboardingModal } from './src/components/onboarding/VoiceOnboardingModal';
import { SOSModal } from './src/components/sos/SOSModal';
import { FamilyCompanionModal } from './src/components/family/FamilyCompanionModal';
import { FamilyQRCodeModal } from './src/components/family/FamilyQRCodeModal';
import { DesignSystemModal } from './src/components/designSystem/DesignSystemModal';
import { SectionToastNotification } from './src/components/overlays/SectionToastNotification';
import { FamilyAuthScreen } from './src/components/family/FamilyAuthScreen';
import { FamilyModeContainer } from './src/components/family/FamilyModeContainer';
import { FamilyRequestReceivedModal } from './src/components/family/FamilyRequestReceivedModal';
import { VoiceMicOverlay } from './src/components/common/VoiceMicOverlay';
import * as Haptics from 'expo-haptics';
import { subscribeScreenReaderStatus } from './src/utils/accessibilityUtils';
import { useMedicineReminders } from './src/hooks/useMedicineReminders';

export default function App() {
  const { cycleNextMode, cyclePrevMode, userRole, familyUser, activeMode, isProfileOpen } = useNavidoorStore();
  const appearance = useNavidoorStore(s => s.appearance);
  const system = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && system === 'dark');
  useMedicineReminders();
  const sharingStatus = useSafetySharing();
  const medicine = activeMode === 'medicine';
  const navigating = activeMode === 'navigate';

  // Hydrate offline cache immediately and sync with Neon Postgres in background
  useEffect(() => {
    useNavidoorStore.getState().hydrateFromStorageAndBackend();
    return subscribeScreenReaderStatus((enabled) => {
      useNavidoorStore.getState().setScreenReaderEnabled(enabled);
    });
  }, []);

  // Android hardware back button: return naturally from feature screens/modals before exiting
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const store = useNavidoorStore.getState();
      if (store.isProfileOpen && !store.isSosModalOpen) {
        store.setProfileOpen(false);
        return true;
      }
      if (store.isSosModalOpen) {
        store.setSosModalOpen(false);
        return true;
      }
      if (store.isFamilyCompanionOpen) {
        store.setFamilyCompanionOpen(false);
        return true;
      }
      if (store.userRole === 'navidoor_user' && store.activeMode !== 'home') {
        store.goBackMode();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  // 1. Triple-Tap Anywhere (SOS) & Double-Tap Anywhere (Emergency Call + Double-Tap Confirm)
  const tapHistoryRef = useRef<number[]>([]);
  const lastTapTimestampRef = useRef<number>(0);
  const doubleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastConfirmTapRef = useRef<number>(0);
  const callConfirmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isCallConfirmOpen = useNavidoorStore((s) => s.isCallConfirmOpen);
  const setCallConfirmOpen = useNavidoorStore((s) => s.setCallConfirmOpen);
  const emergencyContacts = useNavidoorStore((s) => s.emergencyContacts);
  const familyConnectedUserData = useNavidoorStore((s) => s.familyConnectedUserData);
  const familyConnectedUserPhone = useNavidoorStore((s) => s.familyConnectedUserPhone);
  const primaryContact = emergencyContacts.find((c) => c.isPrimary) || emergencyContacts[0];
  const callTargetName =
    primaryContact?.name ||
    familyConnectedUserData?.userName ||
    familyConnectedUserData?.name ||
    'Family Member';
  const callTargetPhone = (primaryContact?.phone || familyConnectedUserPhone || '').trim();

  const closeCallConfirm = () => {
    if (callConfirmTimeoutRef.current) {
      clearTimeout(callConfirmTimeoutRef.current);
      callConfirmTimeoutRef.current = null;
    }
    setCallConfirmOpen(false);
  };

  useEffect(() => {
    if (isCallConfirmOpen) {
      if (callConfirmTimeoutRef.current) clearTimeout(callConfirmTimeoutRef.current);
      callConfirmTimeoutRef.current = setTimeout(() => {
        setCallConfirmOpen(false);
        useNavidoorStore.getState().speak('Emergency call cancelled.', true);
      }, 8000);
    } else if (callConfirmTimeoutRef.current) {
      clearTimeout(callConfirmTimeoutRef.current);
      callConfirmTimeoutRef.current = null;
    }
  }, [isCallConfirmOpen]);

  useEffect(() => {
    return () => {
      if (doubleTapTimerRef.current) clearTimeout(doubleTapTimerRef.current);
      if (callConfirmTimeoutRef.current) clearTimeout(callConfirmTimeoutRef.current);
    };
  }, []);

  const openDoubleTapCallConfirm = () => {
    const store = useNavidoorStore.getState();
    if (store.userRole !== 'navidoor_user' || store.isFirstTimeUser || store.isSosModalOpen) {
      return;
    }
    store.triggerEmergencyCallConfirm();
  };

  const handleGlobalCallConfirmTap = () => {
    const store = useNavidoorStore.getState();
    store.suppressGlobalSosTaps(1500);
    const now = Date.now();
    if (now - lastConfirmTapRef.current <= 380) {
      lastConfirmTapRef.current = 0;
      closeCallConfirm();
      store.callPrimaryEmergencyContact();
    } else {
      lastConfirmTapRef.current = now;
      try {
        Haptics.selectionAsync();
      } catch (e) {}
    }
  };

  const handleGlobalScreenTap = (source: string = 'screen-tap'): boolean => {
    const now = Date.now();
    const store = useNavidoorStore.getState();
    // Skip when user is in landing/onboarding/family portal, SOS is open, or call confirm is open
    if (
      store.userRole !== 'navidoor_user' ||
      store.isFirstTimeUser ||
      store.isSosModalOpen ||
      now < store.suppressSosTapsUntil
    ) {
      tapHistoryRef.current = [];
      return false;
    }
    // Ignore rapid duplicate event emissions for the same physical tap (within 70ms)
    if (now - lastTapTimestampRef.current < 70) {
      return false;
    }
    lastTapTimestampRef.current = now;

    // Filter taps occurring within the 425ms rolling gesture window
    const recentTaps = tapHistoryRef.current.filter((t) => now - t < 425);
    recentTaps.push(now);
    tapHistoryRef.current = recentTaps;

    console.log(`[ScreenTap] Tap registered via ${source} (${recentTaps.length}/3 in 425ms)`);

    if (recentTaps.length >= 3) {
      if (doubleTapTimerRef.current) {
        clearTimeout(doubleTapTimerRef.current);
        doubleTapTimerRef.current = null;
      }
      tapHistoryRef.current = [];
      console.log(`[ScreenTap] 🚨 TRIPLE TAP CONFIRMED! Triggering Emergency SOS alert...`);
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } catch (e) { }

      if (!store.isSosModalOpen) {
        store.triggerSosAlert({ source: 'triple_tap' });
      }
      return true; // Claim the 3rd tap so child controls under finger don't trigger accidental clicks
    }

    if (recentTaps.length === 2) {
      if (doubleTapTimerRef.current) clearTimeout(doubleTapTimerRef.current);
      // Wait briefly to see if a 3rd tap arrives for SOS; if not, treat as Double-Tap Emergency Call
      doubleTapTimerRef.current = setTimeout(() => {
        doubleTapTimerRef.current = null;
        tapHistoryRef.current = [];
        openDoubleTapCallConfirm();
      }, 220);
    }
    return false;
  };

  // 2. Web Pointer Event Listener for Mouse/Touch Clicks Anywhere on Screen
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handlePointerDown = (e: MouseEvent | TouchEvent) => {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
          return;
        }
        handleGlobalScreenTap('web-pointerdown');
      };
      window.addEventListener('pointerdown', handlePointerDown, { capture: true });
      return () => {
        window.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      };
    }
  }, []);

  // 3. Full-Screen Horizontal Swipe Gesture Handler & Triple-Tap Interceptor
  const panResponder = useRef(
    PanResponder.create({
      // Track taps on native without stealing single taps; claim the 3rd tap for SOS.
      onStartShouldSetPanResponderCapture: () => {
        if (Platform.OS !== 'web') {
          return handleGlobalScreenTap('panresponder-capture');
        }
        return false;
      },
      onMoveShouldSetPanResponderCapture: (_, gestureState) => {
        // Keep map pan gestures uninterrupted in Map Navigation mode;
        // mode switching remains available via the bottom wheel dock.
        if (useNavidoorStore.getState().isProfileOpen || useNavidoorStore.getState().activeMode === 'navigate') {
          return false;
        }
        // If user is swiping horizontally, cancel tap sequence so swipe isn't counted as taps
        if (Math.abs(gestureState.dx) > 15) {
          if (doubleTapTimerRef.current) {
            clearTimeout(doubleTapTimerRef.current);
            doubleTapTimerRef.current = null;
          }
          tapHistoryRef.current = [];
          return Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
        }
        return false;
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx < -20) {
          // Swiped LEFT -> Move to NEXT section
          try {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          } catch (e) { }
          cycleNextMode();
        } else if (gestureState.dx > 20) {
          // Swiped RIGHT -> Move to PREVIOUS section
          try {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          } catch (e) { }
          cyclePrevMode();
        }
      },
    })
  ).current;

  const renderContent = () => {
    // 1. Family Caregiver Mode Experience (when explicitly switched to family_member)
    if (userRole === 'family_member') {
      if (!familyUser) {
        return <FamilyAuthScreen />;
      }
      return <FamilyModeContainer />;
    }

    if (userRole === 'undecided') return <RoleSelectionScreen />;

    // Keep the GPS and speech controllers mounted while changing the visible page.
    return (
      <SafeAreaView style={[styles.rootContainer, dark && { backgroundColor: '#161615' }]} edges={isProfileOpen || activeMode === 'home' ? [] : (medicine || navigating) ? ['top', 'left', 'right'] : undefined}>
        {isProfileOpen ? <ProfileScreen sharingStatus={sharingStatus} /> : (
          <>
            <StatusBar style={(activeMode === 'home' || medicine || navigating) && !dark ? 'dark' : 'light'} />

            {/* 1. CONTINUOUS CAMERA CANVAS / SOLID SLATE GRAY UTILITY BACKDROP */}
            {/* Medicine lays the camera preview and header out inside its scroll view. */}
            {navigating && <CameraHeader />}
            {!medicine && <CameraViewCanvas />}

            {/* 1.5. OPENING HOME DASHBOARD (when activeMode === 'home') */}
            <HomeDashboard />

            {/* 2. TOP STATUS HEADER (Uber SOS Emergency & User Profile) */}
            {!medicine && !navigating && <CameraHeader />}

            {/* 3. DEDICATED FULL SECTION PANELS (Settings, History, Languages, Family) */}
            <SectionViewPanel />

            {/* 4. SIGNATURE ROTATING AI MODE WHEEL & FIXED CENTER MIC (Voice-First Audio Guidance) */}
            <RotatingAIModeWheel />

            {/* 5. SLOW FADING SECTION CHANGE TOAST NOTIFICATION POPUP */}
            <SectionToastNotification />

            {/* 6. FIRST-TIME VOICE ONBOARDING SETUP MODAL */}
            <VoiceOnboardingModal />

            {/* 7. EMERGENCY SOS & REMOTE FAMILY COMPANION MODALS */}
            <FamilyCompanionModal />
            <DesignSystemModal />
          </>
        )}
        <FamilyQRCodeModal />
        <SOSModal />

        {/* Real-time family caregiver connection request approval popup */}
        <FamilyRequestReceivedModal />
        {/* Keep the voice button above every non-modal screen layer on mobile. */}
        <VoiceMicOverlay />
      </SafeAreaView>
    );
  };

  return (
    <SafeAreaProvider>
      <View style={[styles.outerContainer, dark && { backgroundColor: '#161615' }]} {...panResponder.panHandlers}>
        {renderContent()}

        {/* GLOBAL DOUBLE-TAP ANYWHERE EMERGENCY CALL CONFIRMATION */}
        <Modal
          visible={isCallConfirmOpen}
          transparent
          statusBarTranslucent
          animationType="fade"
          onRequestClose={() => {
            closeCallConfirm();
            useNavidoorStore.getState().speak('Emergency call cancelled.', true);
          }}
        >
          <TouchableOpacity
            style={styles.callModalBackdrop}
            activeOpacity={1}
            onPress={handleGlobalCallConfirmTap}
            accessibilityRole="button"
            accessibilityLabel={`Call ${callTargetName}? Double tap anywhere to confirm call.`}
          >
            <View style={[styles.callModalCard, dark && styles.callModalCardDark]}>
              <View style={styles.callModalIconCircle}>
                <Phone size={32} color="#FFFFFF" />
              </View>
              <Text style={[styles.callModalTitle, dark && { color: '#F1F1ED' }]}>
                Call {callTargetName}?
              </Text>
              {callTargetPhone ? (
                <Text style={[styles.callModalPhone, dark && { color: '#A7F3D0' }]}>
                  {callTargetPhone}
                </Text>
              ) : null}
              <Text style={[styles.callModalHint, dark && { color: '#A8B8B0' }]}>
                Double-tap anywhere on screen to confirm call
              </Text>

              <TouchableOpacity
                style={[styles.callCancelBtn, dark && { backgroundColor: '#1E2421', borderColor: '#36423D' }]}
                onPress={() => {
                  useNavidoorStore.getState().suppressGlobalSosTaps(1000);
                  closeCallConfirm();
                  useNavidoorStore.getState().speak('Emergency call cancelled.', true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Cancel emergency call"
              >
                <Text style={[styles.callCancelText, dark && { color: '#F1F1ED' }]}>CANCEL</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Modal>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: '#F7F5EE',
  },
  rootContainer: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#F7F5EE',
  },
  callModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 46, 39, 0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  callModalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    padding: 26,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#153E35',
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 14,
  },
  callModalCardDark: {
    backgroundColor: '#282E2B',
    borderColor: '#34D399',
  },
  callModalIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#153E35',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  callModalTitle: {
    color: '#0F2E27',
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 4,
  },
  callModalPhone: {
    color: '#153E35',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 10,
  },
  callModalHint: {
    color: '#475D53',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 20,
  },
  callCancelBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: '#E4ECE2',
    borderWidth: 1,
    borderColor: '#C7D6C4',
    alignItems: 'center',
  },
  callCancelText: {
    color: '#0F2E27',
    fontSize: 14.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
});
