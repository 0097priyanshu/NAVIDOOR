import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Dimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Circle } from 'react-native-svg';
import { User, Users, ChevronRight } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { voiceRecordingService, type VoiceRecordingResult } from '../../services/voiceRecordingService';
import { resolveRecordingTranscript } from '../../services/voiceTranscription';
import { requestWhisperSTT } from '../../services/voiceAssistantBackend';
import {
  addSpeechCompletionListener,
  speakAnnouncement,
  stopSpeech,
} from '../../utils/speechUtils';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const NavidoorEmblem: React.FC = () => (
  <Svg width={54} height={54} viewBox="0 0 64 64" fill="none">
    <Circle cx="32" cy="11" r="6" fill="#113C2B" />
    <Path
      d="M32 18C27 28 21 38 14 48"
      stroke="#113C2B"
      strokeWidth={5.5}
      strokeLinecap="round"
    />
    <Path
      d="M32 22L38 48"
      stroke="#113C2B"
      strokeWidth={5.5}
      strokeLinecap="round"
    />
    <Path
      d="M32 22L24 46"
      stroke="#113C2B"
      strokeWidth={5.5}
      strokeLinecap="round"
    />
    <Path
      d="M34 21C41 28 47 36 52 46"
      stroke="#113C2B"
      strokeWidth={4.5}
      strokeLinecap="round"
    />
  </Svg>
);

export const RoleSelectionScreen: React.FC = () => {
  const { setUserRole, setIsFirstTimeUser, activeLanguageCode, speechRate, speak } = useNavidoorStore();
  const recordingIdRef = useRef(0);
  const isRecordingRef = useRef(false);
  const cancelledRef = useRef(false);
  const hasStartedListeningRef = useRef(false);
  const removeSpeechListenerRef = useRef<(() => void) | null>(null);
  const listenDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackListenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const langRef = useRef(activeLanguageCode);
  const rateRef = useRef(speechRate);
  langRef.current = activeLanguageCode;
  rateRef.current = speechRate;

  const clearTimers = () => {
    if (listenDelayTimerRef.current) {
      clearTimeout(listenDelayTimerRef.current);
      listenDelayTimerRef.current = null;
    }
    if (fallbackListenTimerRef.current) {
      clearTimeout(fallbackListenTimerRef.current);
      fallbackListenTimerRef.current = null;
    }
  };

  const stopVoiceFlow = () => {
    cancelledRef.current = true;
    recordingIdRef.current++;
    clearTimers();
    if (removeSpeechListenerRef.current) {
      removeSpeechListenerRef.current();
      removeSpeechListenerRef.current = null;
    }
    stopSpeech();
    if (isRecordingRef.current) {
      isRecordingRef.current = false;
      void voiceRecordingService.stopRecording().catch(() => {});
    }
  };

  const handleSelectRole = (role: 'navidoor_user' | 'family_member') => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {}

    stopVoiceFlow();
    setUserRole(role);

    if (role === 'navidoor_user') {
      setIsFirstTimeUser(true);
      speak('Selected Navidoor User mode. Loading setup onboarding.');
    } else {
      setIsFirstTimeUser(false);
    }
  };

  const handleVoiceTranscript = async (result: VoiceRecordingResult, id: number) => {
    if (cancelledRef.current || id !== recordingIdRef.current) return;
    isRecordingRef.current = false;

    try {
      const transcript = (
        await resolveRecordingTranscript(result, langRef.current, requestWhisperSTT)
      )
        .toLowerCase()
        .trim();
      if (cancelledRef.current || id !== recordingIdRef.current) return;

      if (!transcript) {
        void speakAnnouncement('Please tap Login as User or Login as Family Member.', {
          rate: rateRef.current,
          languageCode: langRef.current,
        });
        return;
      }

      if (
        transcript.includes('family') ||
        transcript.includes('caregiver') ||
        transcript.includes('member') ||
        transcript.includes('parent') ||
        transcript.includes('guardian') ||
        transcript.includes('परिवार') ||
        transcript.includes('कुटुंब')
      ) {
        handleSelectRole('family_member');
        return;
      }

      if (
        transcript.includes('user') ||
        transcript.includes('use her') ||
        transcript.includes('you sir') ||
        transcript.includes('navidoor') ||
        transcript.includes('assist') ||
        transcript.includes('blind') ||
        transcript.includes('login') ||
        transcript.includes('log in') ||
        transcript.includes('उपयोगकर्ता') ||
        transcript.includes('वापरकर्ता') ||
        transcript.includes('युजर') ||
        transcript.includes('यूज़र')
      ) {
        handleSelectRole('navidoor_user');
        return;
      }

      void speakAnnouncement('Did not catch that. Please tap Login as User or Login as Family Member.', {
        rate: rateRef.current,
        languageCode: langRef.current,
      });
    } catch (err) {
      console.warn('[LandingVoice] STT error:', err);
      if (!cancelledRef.current && id === recordingIdRef.current) {
        void speakAnnouncement('Could not process audio. Please tap a button to log in.', {
          rate: rateRef.current,
          languageCode: langRef.current,
        });
      }
    }
  };

  const startAutoListening = async (reason: string) => {
    if (cancelledRef.current || hasStartedListeningRef.current) return;
    hasStartedListeningRef.current = true;
    clearTimers();
    const id = ++recordingIdRef.current;
    isRecordingRef.current = true;

    const started = await voiceRecordingService
      .startRecording(langRef.current, (result) => void handleVoiceTranscript(result, id))
      .catch(() => false);

    if (!started && !cancelledRef.current && id === recordingIdRef.current) {
      isRecordingRef.current = false;
    }
  };

  const scheduleAutoListening = (reason: string, delayMs: number) => {
    if (cancelledRef.current || hasStartedListeningRef.current) return;
    if (listenDelayTimerRef.current) clearTimeout(listenDelayTimerRef.current);
    listenDelayTimerRef.current = setTimeout(() => {
      void startAutoListening(reason);
    }, delayMs);
  };

  useEffect(() => {
    cancelledRef.current = false;
    hasStartedListeningRef.current = false;

    const timer = setTimeout(() => {
      if (cancelledRef.current) return;

      const unsubscribe = addSpeechCompletionListener((event) => {
        unsubscribe();
        if (removeSpeechListenerRef.current === unsubscribe) {
          removeSpeechListenerRef.current = null;
        }
        if ((event === 'done' || event === 'error') && !cancelledRef.current) {
          scheduleAutoListening(`tts-${event}`, 200);
        }
      });
      removeSpeechListenerRef.current = unsubscribe;

      // Safety fallback in case TTS onDone never fires (e.g., web autoplay block)
      fallbackListenTimerRef.current = setTimeout(() => {
        if (!cancelledRef.current && !hasStartedListeningRef.current) {
          void startAutoListening('fallback-timeout');
        }
      }, 3200);

      void speakAnnouncement('How would you like to log in?', {
        rate: rateRef.current,
        interrupt: true,
        languageCode: langRef.current,
      });
    }, 350);

    return () => {
      clearTimeout(timer);
      stopVoiceFlow();
    };
  }, []);

  const illustrationWidth = Math.min(SCREEN_WIDTH - 48, 330);
  const illustrationHeight = Math.round(illustrationWidth * 0.52);

  return (
    <View style={styles.fullScreenWrapper}>
      <StatusBar style="dark" />

      {/* Top-Left Soft Organic Wave */}
      <Svg
        width={190}
        height={170}
        viewBox="0 0 190 170"
        style={styles.topWave}
        pointerEvents="none"
      >
        <Path
          d="M0 0H170C155 45 125 65 92 78C60 90 42 128 0 150V0Z"
          fill="#CFE0D5"
          opacity={0.55}
        />
        <Path
          d="M0 0H125C105 38 78 52 50 68C28 81 18 102 0 112V0Z"
          fill="#B6CEBF"
          opacity={0.45}
        />
      </Svg>

      {/* Bottom-Right Soft Organic Wave */}
      <Svg
        width={210}
        height={160}
        viewBox="0 0 210 160"
        style={styles.bottomWave}
        pointerEvents="none"
      >
        <Path
          d="M210 160H10C38 118 82 104 128 90C165 78 188 44 210 12V160Z"
          fill="#CFE0D5"
          opacity={0.55}
        />
        <Path
          d="M210 160H75C102 128 134 118 168 104C190 95 200 72 210 56V160Z"
          fill="#B6CEBF"
          opacity={0.45}
        />
      </Svg>

      <SafeAreaView style={styles.root}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* Brand Logo & Wordmark */}
          <View style={styles.brandSection}>
            <NavidoorEmblem />
            <Text style={styles.brandTitle}>NAVIDOOR</Text>
            <Text style={styles.brandSubtitle}>AI Vision Assist</Text>
          </View>

          {/* Hero Illustration */}
          <View style={styles.illustrationWrapper}>
            <Image
              source={require('../../../assets/landing-illustration.png')}
              style={{ width: illustrationWidth, height: illustrationHeight }}
              resizeMode="contain"
              accessibilityLabel="Illustration of a visually impaired traveler guided by NAVIDOOR voice navigation"
            />
          </View>

          {/* Role Action Buttons */}
          <View style={styles.buttonsContainer}>
            {/* Primary Button: Login as User */}
            <TouchableOpacity
              style={[styles.roleCard, styles.userCard]}
              onPress={() => handleSelectRole('navidoor_user')}
              activeOpacity={0.88}
              accessibilityRole="button"
              accessibilityLabel="Login as User. Access navigation, vision and daily assistance."
            >
              <View style={styles.iconSlot}>
                <User size={34} color="#FFFFFF" fill="#FFFFFF" />
              </View>
              <View style={[styles.divider, styles.dividerLight]} />
              <View style={styles.cardTextGroup}>
                <Text style={styles.userCardTitle}>Login as User</Text>
                <Text style={styles.userCardSubtitle}>
                  Access navigation, vision and daily assistance
                </Text>
              </View>
              <ChevronRight size={24} color="#FFFFFF" strokeWidth={2.5} />
            </TouchableOpacity>

            {/* Secondary Button: Login as Family Member */}
            <TouchableOpacity
              style={[styles.roleCard, styles.familyCard]}
              onPress={() => handleSelectRole('family_member')}
              activeOpacity={0.88}
              accessibilityRole="button"
              accessibilityLabel="Login as Family Member. Check your loved one's location, safety and activity status."
            >
              <View style={styles.iconSlot}>
                <Users size={34} color="#184331" fill="#184331" />
              </View>
              <View style={[styles.divider, styles.dividerDark]} />
              <View style={styles.cardTextGroup}>
                <Text style={styles.familyCardTitle}>Login as Family Member</Text>
                <Text style={styles.familyCardSubtitle}>
                  Check your loved one’s location, safety and activity status
                </Text>
              </View>
              <ChevronRight size={24} color="#184331" strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  fullScreenWrapper: {
    flex: 1,
    backgroundColor: '#F7F8F4',
    position: 'relative',
  },
  topWave: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 0,
  },
  bottomWave: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    zIndex: 0,
  },
  root: {
    flex: 1,
    zIndex: 1,
  },
  scroll: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  brandSection: {
    alignItems: 'center',
    marginTop: 8,
  },
  brandTitle: {
    color: '#0E3526',
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: 1.4,
    marginTop: 4,
  },
  brandSubtitle: {
    color: '#1E4636',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 2,
    letterSpacing: 0.3,
  },
  illustrationWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14,
  },
  buttonsContainer: {
    width: '100%',
    maxWidth: 420,
    gap: 16,
    marginBottom: 22,
  },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 28,
    paddingVertical: 18,
    paddingHorizontal: 20,
    minHeight: 96,
    shadowColor: '#0E3526',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  userCard: {
    backgroundColor: '#13412F',
  },
  familyCard: {
    backgroundColor: '#DCE8DF',
    shadowOpacity: 0.08,
    elevation: 2,
  },
  iconSlot: {
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    width: 1,
    height: 48,
    marginHorizontal: 14,
  },
  dividerLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  dividerDark: {
    backgroundColor: 'rgba(19, 65, 47, 0.24)',
  },
  cardTextGroup: {
    flex: 1,
    paddingRight: 6,
  },
  userCardTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 4,
  },
  userCardSubtitle: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 13.5,
    fontWeight: '500',
    lineHeight: 19,
  },
  familyCardTitle: {
    color: '#112A24',
    fontSize: 18.5,
    fontWeight: '800',
    marginBottom: 4,
  },
  familyCardSubtitle: {
    color: '#254236',
    fontSize: 13.5,
    fontWeight: '500',
    lineHeight: 19,
  },
});
