import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Dimensions,
  Modal,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { User, Users, ChevronRight, Fingerprint, Phone, Mic, X } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { voiceRecordingService, type VoiceRecordingResult } from '../../services/voiceRecordingService';
import { resolveRecordingTranscript } from '../../services/voiceTranscription';
import { requestWhisperSTT } from '../../services/voiceAssistantBackend';
import { authenticateWithBiometrics, isBiometricAvailable } from '../../services/biometricAuthService';
import {
  addSpeechCompletionListener,
  speakAnnouncement,
  stopSpeech,
} from '../../utils/speechUtils';

const WORD_TO_DIGIT: Record<string, string> = {
  zero: '0', oh: '0', o: '0',
  one: '1', two: '2', three: '3', four: '4', five: '5',
  six: '6', seven: '7', eight: '8', nine: '9',
};

function extractSpokenPhoneDigits(transcript: string): string {
  const tokens = transcript.toLowerCase().replace(/[^a-z0-9+\s]/g, ' ').split(/\s+/).filter(Boolean);
  const mapped = tokens.map((tok) => WORD_TO_DIGIT[tok] ?? tok).join('');
  return mapped.replace(/[^+\d]/g, '');
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const NavidoorEmblem: React.FC = () => (
  <Image
    source={require('../../../assets/navidoor-logo.png')}
    style={{ width: 82, height: 82 }}
    resizeMode="contain"
    accessibilityLabel="NAVIDOOR logo"
  />
);

export const RoleSelectionScreen: React.FC = () => {
  const {
    setUserRole,
    setIsFirstTimeUser,
    activeLanguageCode,
    speechRate,
    speak,
    returningUser,
    biometricEnabled,
    signInReturningUser,
    signInWithPhoneLookup,
  } = useNavidoorStore();

  const [isSignInModalOpen, setIsSignInModalOpen] = useState(false);
  const [biometricReady, setBiometricReady] = useState(false);
  const [showPhoneFallback, setShowPhoneFallback] = useState(false);
  const [phoneInput, setPhoneInput] = useState(returningUser?.phone || '');
  const [isListeningPhone, setIsListeningPhone] = useState(false);
  const [isSubmittingSignIn, setIsSubmittingSignIn] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  const phoneRecIdRef = useRef(0);
  const isPhoneRecActiveRef = useRef(false);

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
      void voiceRecordingService.stopRecording().catch(() => { });
    }
  };

  const handleSelectRole = (role: 'navidoor_user' | 'family_member') => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) { }

    stopVoiceFlow();
    setUserRole(role);

    if (role === 'navidoor_user') {
      setIsFirstTimeUser(true);
      speak('Selected Navidoor User mode. Loading setup onboarding.');
    } else {
      setIsFirstTimeUser(false);
    }
  };

  const openSignInModal = async () => {
    stopVoiceFlow();
    setSignInError(null);
    if (returningUser?.phone && !phoneInput) {
      setPhoneInput(returningUser.phone);
    }
    const bio = await isBiometricAvailable();
    setBiometricReady(bio);

    // Try biometric unlock immediately when returning user has it enabled/available
    if (bio && (biometricEnabled || returningUser)) {
      speak('Verify with your fingerprint or face ID to log in.');
      const auth = await authenticateWithBiometrics(
        returningUser ? `Log in to NAVIDOOR as ${returningUser.name}` : 'Log in to NAVIDOOR',
      );
      if (auth.success && returningUser) {
        const res = await signInReturningUser();
        if (res.ok) {
          speak(`Welcome back, ${res.name || 'User'}.`);
          return;
        }
      }
      // Biometric failed, cancelled, or no cached profile -> enable phone number fallback
      setShowPhoneFallback(true);
      setIsSignInModalOpen(true);
      const fallbackMsg = auth.success
        ? 'Verified. Please speak or type your phone number to log in.'
        : 'Biometric unlock failed or cancelled. Please speak or type your phone number to log in.';
      setSignInError(auth.success ? null : (auth.error || 'Biometric verification failed.'));
      speak(fallbackMsg);
      return;
    }

    setShowPhoneFallback(true);
    setIsSignInModalOpen(true);
    speak('Speak or type your phone number to log in.');
  };

  const handleUserCardPress = () => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) { }
    if (returningUser) {
      void openSignInModal();
      return;
    }
    handleSelectRole('navidoor_user');
  };

  const handleBiometricUnlock = async () => {
    setSignInError(null);
    setIsSubmittingSignIn(true);
    try {
      const auth = await authenticateWithBiometrics(
        returningUser ? `Unlock NAVIDOOR as ${returningUser.name}` : 'Unlock NAVIDOOR',
      );
      if (!auth.success) {
        const msg = auth.error || 'Biometric unlock failed.';
        setSignInError(msg);
        speak(msg);
        return;
      }

      if (returningUser) {
        const res = await signInReturningUser();
        if (res.ok) {
          setIsSignInModalOpen(false);
          speak(`Welcome back, ${res.name || 'User'}.`);
          return;
        }
      }
      if (phoneInput.trim()) {
        const res = await signInWithPhoneLookup(phoneInput);
        if (res.ok) {
          setIsSignInModalOpen(false);
          speak(res.message);
          return;
        }
      }
      setSignInError('Verified! Please speak or enter your phone number to restore your profile.');
      speak('Verified. Please speak or enter your phone number.');
    } finally {
      setIsSubmittingSignIn(false);
    }
  };

  const handlePhoneSignIn = async (overridePhone?: string) => {
    const target = (overridePhone ?? phoneInput).trim();
    if (!target) {
      setSignInError('Please type or speak your phone number.');
      speak('Please type or speak your phone number.');
      return;
    }
    setSignInError(null);
    setIsSubmittingSignIn(true);
    try {
      const res = await signInWithPhoneLookup(target);
      if (res.ok) {
        setIsSignInModalOpen(false);
        speak(res.message);
      } else {
        setSignInError(res.message);
        speak(res.message);
      }
    } finally {
      setIsSubmittingSignIn(false);
    }
  };

  const handlePhoneVoiceResult = async (result: VoiceRecordingResult, id: number) => {
    if (id !== phoneRecIdRef.current) return;
    isPhoneRecActiveRef.current = false;
    setIsListeningPhone(false);
    try {
      const transcript = await resolveRecordingTranscript(result, langRef.current, requestWhisperSTT);
      if (id !== phoneRecIdRef.current) return;
      const digits = extractSpokenPhoneDigits(transcript);
      if (digits.length >= 7) {
        setPhoneInput(digits);
        await handlePhoneSignIn(digits);
      } else {
        const msg = 'Could not hear a phone number. Please speak your digits clearly or type it.';
        setSignInError(msg);
        speak(msg);
      }
    } catch {
      if (id === phoneRecIdRef.current) {
        setSignInError('Could not process audio. Please try again.');
      }
    }
  };

  const handleTogglePhoneMic = async () => {
    const id = ++phoneRecIdRef.current;
    stopSpeech();
    if (isPhoneRecActiveRef.current) {
      isPhoneRecActiveRef.current = false;
      setIsListeningPhone(false);
      try {
        const res = await voiceRecordingService.stopRecording();
        await handlePhoneVoiceResult(res, id);
      } catch { }
      return;
    }
    setSignInError(null);
    isPhoneRecActiveRef.current = true;
    setIsListeningPhone(true);
    speak('Speak your phone number now.');
    const started = await voiceRecordingService
      .startRecording(langRef.current, (res) => void handlePhoneVoiceResult(res, id))
      .catch(() => false);
    if (!started && id === phoneRecIdRef.current) {
      isPhoneRecActiveRef.current = false;
      setIsListeningPhone(false);
      setSignInError('Microphone unavailable. Please type your phone number.');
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
            {/* Primary Button: Sign in as User */}
            <TouchableOpacity
              style={[styles.roleCard, styles.userCard]}
              onPress={() => handleSelectRole('navidoor_user')}
              activeOpacity={0.88}
              accessibilityRole="button"
              accessibilityLabel="Sign in as User. Access navigation, vision and daily assistance."
            >
              <View style={styles.iconSlot}>
                <User size={34} color="#FFFFFF" fill="#FFFFFF" />
              </View>
              <View style={[styles.divider, styles.dividerLight]} />
              <View style={styles.cardTextGroup}>
                <Text style={styles.userCardTitle}>Sign in as User</Text>
                <Text style={styles.userCardSubtitle}>
                  Access navigation, vision and daily assistance
                </Text>
              </View>
              <ChevronRight size={24} color="#FFFFFF" strokeWidth={2.5} />
            </TouchableOpacity>

            {/* Secondary Button: Sign in as Family Member */}
            <TouchableOpacity
              style={[styles.roleCard, styles.familyCard]}
              onPress={() => handleSelectRole('family_member')}
              activeOpacity={0.88}
              accessibilityRole="button"
              accessibilityLabel="Sign in as Family Member. Check your loved one's location, safety and activity status."
            >
              <View style={styles.iconSlot}>
                <Users size={34} color="#184331" fill="#184331" />
              </View>
              <View style={[styles.divider, styles.dividerDark]} />
              <View style={styles.cardTextGroup}>
                <Text style={styles.familyCardTitle}>Sign in as Family Member</Text>
                <Text style={styles.familyCardSubtitle}>
                  Check your loved one’s location, safety and activity status
                </Text>
              </View>
              <ChevronRight size={24} color="#184331" strokeWidth={2.5} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.returningLinkBtn}
              onPress={() => void openSignInModal()}
              accessibilityRole="button"
              accessibilityLabel="Already have an account? Log in"
            >
              <Text style={styles.returningLinkText}>
                Already have an account? Log in
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>

      {/* RETURNING USER SIGN-IN MODAL (Biometrics + Spoken/Typed Phone Lookup) */}
      <Modal
        visible={isSignInModalOpen}
        transparent
        statusBarTranslucent
        animationType="slide"
        onRequestClose={() => setIsSignInModalOpen(false)}
      >
        <View style={styles.signInBackdrop}>
          <View style={styles.signInCard}>
            <View style={styles.signInHeader}>
              <Text style={styles.signInTitle}>
                {returningUser ? `Welcome back, ${returningUser.name}` : 'Sign In to NAVIDOOR'}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  phoneRecIdRef.current++;
                  isPhoneRecActiveRef.current = false;
                  setIsListeningPhone(false);
                  setIsSignInModalOpen(false);
                }}
                style={styles.signInCloseBtn}
                accessibilityLabel="Close sign in"
              >
                <X size={22} color="#112A24" />
              </TouchableOpacity>
            </View>

            <Text style={styles.signInSub}>
              Unlock with Face ID / Fingerprint, or speak or type your phone number.
            </Text>

            {(biometricReady || returningUser) && (
              <TouchableOpacity
                style={styles.biometricBtn}
                onPress={() => void handleBiometricUnlock()}
                disabled={isSubmittingSignIn}
                accessibilityRole="button"
                accessibilityLabel="Unlock with Face ID or Fingerprint"
              >
                <Fingerprint size={22} color="#FFFFFF" />
                <Text style={styles.biometricBtnText}>Unlock with Face / Fingerprint</Text>
              </TouchableOpacity>
            )}

            {showPhoneFallback && (
              <>
                <View style={styles.phoneInputRow}>
                  <Phone size={18} color="#13412F" />
                  <TextInput
                    style={styles.phoneTextInput}
                    value={phoneInput}
                    onChangeText={setPhoneInput}
                    keyboardType="phone-pad"
                    placeholder="Type or speak phone number..."
                    placeholderTextColor="#52655D"
                    accessibilityLabel="Phone number input"
                  />
                  <TouchableOpacity
                    style={[styles.phoneMicBtn, isListeningPhone && styles.phoneMicBtnActive]}
                    onPress={() => void handleTogglePhoneMic()}
                    accessibilityRole="button"
                    accessibilityLabel={isListeningPhone ? 'Stop listening for phone number' : 'Speak phone number'}
                  >
                    <Mic size={18} color={isListeningPhone ? '#FFFFFF' : '#13412F'} />
                  </TouchableOpacity>
                </View>

                {signInError ? <Text style={styles.signInErrorText}>{signInError}</Text> : null}

                <TouchableOpacity
                  style={styles.phoneSubmitBtn}
                  onPress={() => void handlePhoneSignIn()}
                  disabled={isSubmittingSignIn}
                  accessibilityRole="button"
                  accessibilityLabel="Sign in with phone number"
                >
                  {isSubmittingSignIn ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.phoneSubmitText}>Log In with Phone</Text>
                  )}
                </TouchableOpacity>
              </>
            )}

            <TouchableOpacity
              style={styles.newUserSetupBtn}
              onPress={() => {
                setIsSignInModalOpen(false);
                handleSelectRole('navidoor_user');
              }}
              accessibilityRole="button"
              accessibilityLabel="Start new user setup"
            >
              <Text style={styles.newUserSetupText}>New User? Start 6-Step Setup</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  returningLinkBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  returningLinkText: {
    color: '#13412F',
    fontSize: 13.5,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  signInBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(14, 53, 38, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  signInCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 22,
    borderWidth: 1.5,
    borderColor: '#DCE8DF',
    shadowColor: '#0E3526',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 18,
    elevation: 10,
    gap: 12,
  },
  signInHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  signInTitle: {
    flex: 1,
    color: '#0E3526',
    fontSize: 20,
    fontWeight: '900',
  },
  signInCloseBtn: {
    padding: 6,
  },
  signInSub: {
    color: '#254236',
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
  },
  biometricBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#13412F',
    borderRadius: 24,
    paddingVertical: 15,
    paddingHorizontal: 18,
  },
  biometricBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F2F6F3',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#CFE0D5',
    paddingHorizontal: 14,
    height: 54,
  },
  phoneTextInput: {
    flex: 1,
    color: '#112A24',
    fontSize: 15.5,
    fontWeight: '700',
  },
  phoneMicBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#DCE8DF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneMicBtnActive: {
    backgroundColor: '#13412F',
  },
  signInErrorText: {
    color: '#D9533F',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  phoneSubmitBtn: {
    backgroundColor: '#1F5649',
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
  },
  phoneSubmitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  newUserSetupBtn: {
    backgroundColor: '#DCE8DF',
    borderRadius: 24,
    paddingVertical: 13,
    alignItems: 'center',
  },
  newUserSetupText: {
    color: '#112A24',
    fontSize: 14,
    fontWeight: '800',
  },
});
