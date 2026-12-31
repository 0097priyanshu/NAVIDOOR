import React, { useEffect, useState } from 'react';
import {
  Platform,
  useColorScheme,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Image,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  Globe,
  MapPin,
  Mic,
  Navigation,
  Phone,
  Pill,
  Settings,
  Sun,
  User,
  Users,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { discoverBackendUrl } from '../../services/voiceAssistantBackend';
import { COLORS, getFontSizes } from '../../theme/designSystem';
import { announceForScreenReader } from '../../utils/accessibilityUtils';
import { buildPersonalizedGreeting, getTimeGreeting } from '../../utils/greetingUtils';
import { triggerActionHaptic, triggerSelectionHaptic } from '../../utils/hapticUtils';
import { JourneyFooter } from '../common/JourneyFooter';

let hasGreetedOnLaunch = false;

function NavidoorBrandMark() {
  return (
    <Image
      source={require('../../../assets/navidoor-logo.png')}
      style={{ width: 42, height: 42 }}
      resizeMode="contain"
      accessibilityLabel="NAVIDOOR logo"
    />
  );
}

function HeroPathArtwork() {
  return (
    <Svg width={118} height={106} viewBox="0 0 118 106" fill="none">
      {/* Soft radial glow */}
      <Circle cx={78} cy={46} r={44} fill="rgba(255,255,255,0.06)" />
      {/* Winding pathway */}
      <Path
        d="M16 104C26 84 68 82 60 66C52 50 86 48 80 36"
        stroke="rgba(228, 236, 226, 0.25)"
        strokeWidth={18}
        strokeLinecap="round"
      />
      <Path
        d="M16 104C26 84 68 82 60 66C52 50 86 48 80 36"
        stroke="rgba(245, 242, 232, 0.5)"
        strokeWidth={1.5}
        strokeDasharray="4 4"
        strokeLinecap="round"
      />
      {/* Map pin */}
      <Path
        d="M80 8C71.7 8 65 14.7 65 23C65 33.8 80 47 80 47C80 47 95 33.8 95 23C95 14.7 88.3 8 80 8Z"
        fill="#E4ECE2"
        opacity={0.92}
      />
      <Circle cx={80} cy={22.5} r={5.5} fill="#153E35" />
    </Svg>
  );
}

export const HomeDashboard: React.FC = () => {
  const {
    activeMode,
    setActiveMode,
    userName,
    userRole,
    isFirstTimeUser,
    setProfileOpen,
    triggerSosAlert,
    triggerEmergencyCallConfirm,
    suppressGlobalSosTaps,
    emergencyContacts,
    familyConnectedUserData,
    familyConnectedUserPhone,
    isVoiceLoopActive,
    toggleVoiceLoop,
    voiceState,
    fontScale,
    appearance,
    themeMode,
    activeLanguageCode,
    isVoiceMuted,
    speak,
  } = useNavidoorStore();

  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');
  const ink = dark ? { color: '#F1F1ED' } : themeMode !== 'standard' ? { color: '#000000' } : null;
  const surface = dark ? styles.surfaceDark : styles.surface;
  const cardLabel = dark ? { color: '#F1F5F2' } : { color: '#1B4332' };
  const [showAllModules, setShowAllModules] = useState(false);
  const [backendOnline, setBackendOnline] = useState(false);
  const insets = useSafeAreaInsets();
  const primaryContact = emergencyContacts.find((c) => c.isPrimary) || emergencyContacts[0];
  const callTargetName =
    primaryContact?.name ||
    familyConnectedUserData?.userName ||
    familyConnectedUserData?.name ||
    'Family Member';

  useEffect(() => {
    let mounted = true;
    discoverBackendUrl()
      .then((url) => fetch(`${url}/api/ping`))
      .then((res) => {
        if (mounted && res.ok) setBackendOnline(true);
      })
      .catch(() => {
        if (mounted) setBackendOnline(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (
      hasGreetedOnLaunch ||
      activeMode !== 'home' ||
      userRole !== 'navidoor_user' ||
      isFirstTimeUser
    ) {
      return;
    }
    const timer = setTimeout(() => {
      if (hasGreetedOnLaunch) return;
      hasGreetedOnLaunch = true;
      const welcomeText = buildPersonalizedGreeting(userName, activeLanguageCode);
      announceForScreenReader(welcomeText);
      if (!isVoiceMuted) {
        void speak(welcomeText, false);
      }
    }, 650);
    return () => clearTimeout(timer);
  }, [activeMode, userRole, isFirstTimeUser, userName, activeLanguageCode, isVoiceMuted, speak]);

  if (activeMode !== 'home' || userRole !== 'navidoor_user' || isFirstTimeUser) {
    return null;
  }

  const fonts = getFontSizes(fontScale);
  const firstName = (userName || '').trim().split(' ')[0];
  const greeting = firstName ? `${getTimeGreeting()}, ${firstName}` : getTimeGreeting();
  const isVoiceListening = isVoiceLoopActive || voiceState === 'listening';

  const handleModeLaunch = (target: Parameters<typeof setActiveMode>[0]) => {
    triggerSelectionHaptic();
    setActiveMode(target);
  };

  const quickAssistanceItems: Array<{
    id: Parameters<typeof setActiveMode>[0];
    label: string;
    accessibilityHint: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'read',
      label: 'Read text',
      accessibilityHint: 'Opens OCR camera to read signs, labels, and documents aloud',
      icon: <FileText size={26} color={dark ? '#91DFBC' : COLORS.forestGreen} strokeWidth={2.2} />,
    },
    {
      id: 'medical',
      label: 'Medical ID',
      accessibilityHint: 'Opens Emergency Medical ID, blood group, allergies, and medical profile',
      icon: <Activity size={26} color={dark ? '#91DFBC' : COLORS.forestGreen} strokeWidth={2.2} />,
    },
    {
      id: 'medicine',
      label: 'Medicine assistant',
      accessibilityHint: 'Opens Medicine Assistant to manage schedules, voice reminders, and adherence',
      icon: <Pill size={26} color={dark ? '#91DFBC' : COLORS.forestGreen} strokeWidth={2.2} />,
    },
    {
      id: 'assist',
      label: 'Indoor & vision guide',
      accessibilityHint: 'Opens live AI camera vision for obstacle, stairs, and elevator guidance',
      icon: <Eye size={26} color={dark ? '#91DFBC' : COLORS.forestGreen} strokeWidth={2.2} />,
    },
  ];

  const extraModules: Array<{
    id: Parameters<typeof setActiveMode>[0];
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'location', label: 'Nearby & GPS', icon: <MapPin size={16} color={dark ? '#91DFBC' : COLORS.forestGreen} /> },
    { id: 'family', label: 'Family Link', icon: <Users size={16} color={dark ? '#91DFBC' : COLORS.forestGreen} /> },
    { id: 'history', label: 'Scan History', icon: <Clock size={16} color={dark ? '#91DFBC' : COLORS.forestGreen} /> },
    { id: 'emergency', label: 'Emergency Call', icon: <AlertTriangle size={16} color={dark ? '#91DFBC' : COLORS.forestGreen} /> },
    { id: 'settings', label: 'Settings & Language', icon: <Settings size={16} color={dark ? '#91DFBC' : COLORS.forestGreen} /> },
  ];

  return (
    <View style={[styles.root, dark && { backgroundColor: '#161615' },
      { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
      >
        {/* 1. HEADER: BRAND LOGO + PROFILE/ACCESSIBILITY */}
        <View style={styles.headerRow}>
          <View style={styles.brandGroup}>
            <NavidoorBrandMark />
            <View>
              <Text style={[styles.brandName, ink]} accessibilityLabel="Navidoor">NAVIDOOR</Text>
              <Text style={[styles.brandTagline, ink]}>AI Vision Assist</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.profileCircleBtn}
            onPress={() => setProfileOpen(true)}
            accessibilityLabel={userName ? `Open profile for ${userName}` : 'Open profile and accessibility settings'}
            accessibilityRole="button"
          >
            <User size={21} color={COLORS.forestGreen} strokeWidth={2.3} />
          </TouchableOpacity>
        </View>

        {/* 2. PERSONALIZED WELCOME */}
        <View style={styles.welcomeBlock}>
          <View style={styles.greetingRow}>
            <Text style={[styles.greetingTitle, ink, { fontSize: Math.min(30, fonts.xl + 2) }]}>
              {greeting}
            </Text>
            <Sun size={22} color="#EAB308" />
          </View>
          <Text style={[styles.welcomeSub, ink, { fontSize: fonts.sm }]}>
            Your everyday companion
          </Text>
        </View>

        {/* 3. HERO FOREST-GREEN NAVIGATION & VOICE CARD */}
        <View style={styles.heroCard}>
          <View style={styles.heroArtworkWrap} pointerEvents="none">
            <HeroPathArtwork />
          </View>

          <Text style={styles.heroHeadline}>
            Where would{'\n'}you like to go?
          </Text>

          <TouchableOpacity
            style={styles.voicePromptRow}
            onPress={() => {
              triggerActionHaptic();
              toggleVoiceLoop();
            }}
            activeOpacity={0.85}
            accessibilityLabel={isVoiceListening ? 'Stop Navidoor voice assistant' : 'Ask Navidoor by voice'}
            accessibilityHint="Starts or stops hands-free voice assistance for commands, reading, and navigation"
            accessibilityRole="button"
          >
            <View style={[styles.voiceMicCircle, isVoiceListening && styles.voiceMicCircleActive]}>
              <Mic size={18} color={isVoiceListening ? '#FFFFFF' : COLORS.forestGreen} />
            </View>
            <Text style={styles.voicePromptText}>
              {voiceState === 'listening'
                ? 'Listening... tap to stop'
                : isVoiceLoopActive
                  ? 'Voice assistant active (tap to stop)'
                  : 'Ask Navidoor by voice'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.startNavButton}
            onPress={() => handleModeLaunch('navigate')}
            activeOpacity={0.9}
            accessibilityLabel="Start navigation"
            accessibilityHint="Opens full-screen map navigation and route search"
            accessibilityRole="button"
          >
            <Navigation size={18} color={COLORS.forestGreen} fill={COLORS.forestGreen} />
            <Text style={styles.startNavButtonText}>Start navigation</Text>
          </TouchableOpacity>
        </View>

        {/* 4. QUICK ASSISTANCE GRID */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, ink, { fontSize: fonts.lg }]}>Quick assistance</Text>
          <TouchableOpacity
            onPress={() => setShowAllModules((prev) => !prev)}
            style={styles.seeAllBtn}
            accessibilityLabel={showAllModules ? 'Show fewer assistance options' : 'See all assistance features'}
            accessibilityRole="button"
          >
            <Text style={[styles.seeAllText, ink]}>{showAllModules ? 'Show less' : 'See all →'}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.gridContainer}>
          {quickAssistanceItems.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={[styles.quickCard, surface]}
              onPress={() => handleModeLaunch(item.id)}
              activeOpacity={0.85}
              accessibilityLabel={item.label}
              accessibilityHint={item.accessibilityHint}
              accessibilityRole="button"
            >
              {item.icon}
              <Text style={[styles.quickCardLabel, cardLabel]} numberOfLines={2}>
                {item.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {showAllModules && (
          <View style={styles.extraModulesWrap}>
            {extraModules.map((mod, idx) => {
              const isLastOdd = extraModules.length % 2 === 1 && idx === extraModules.length - 1;
              return (
                <TouchableOpacity
                  key={mod.id}
                  style={[
                    styles.extraModuleChip,
                    isLastOdd && styles.extraModuleChipFull,
                    surface,
                    dark && { borderColor: '#36423D' },
                  ]}
                  onPress={() => handleModeLaunch(mod.id)}
                  activeOpacity={0.85}
                  accessibilityLabel={mod.label}
                  accessibilityRole="button"
                >
                  {mod.icon}
                  <Text style={[styles.extraModuleText, ink]} numberOfLines={1}>
                    {mod.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* 5.5 EMERGENCY CALL BAR */}
        <TouchableOpacity
          style={[styles.emergencyBar, styles.callBar, dark && styles.callBarDark]}
          onPress={() => {
            suppressGlobalSosTaps(1500);
            triggerEmergencyCallConfirm();
          }}
          activeOpacity={0.88}
          accessibilityLabel={`Emergency Call ${callTargetName}`}
          accessibilityHint="Opens emergency call confirmation. Double tap to dial."
          accessibilityRole="button"
        >
          <View style={styles.sosLeftGroup}>
            <Phone size={20} color={dark ? "#D9F0E3" : "#1B4332"} />
            <Text style={[styles.sosBarText, styles.callBarText, dark && { color: '#D9F0E3' }]}>Emergency Call</Text>
          </View>
          <ChevronRight size={20} color={dark ? "#D9F0E3" : "#1B4332"} />
        </TouchableOpacity>

        {/* 6. EMERGENCY SOS ACTION BAR */}
        <TouchableOpacity
          style={[styles.emergencyBar, styles.sosBar]}
          onPress={() => triggerSosAlert({ source: 'home_button' })}
          activeOpacity={0.88}
          accessibilityLabel="Emergency SOS"
          accessibilityHint="Triggers an emergency SOS alert"
          accessibilityRole="button"
        >
          <View style={styles.sosLeftGroup}>
            <AlertTriangle size={20} color="#FFFFFF" fill="#FFFFFF" stroke="#D9533F" />
            <Text style={styles.sosBarText}>Emergency SOS</Text>
          </View>
          <ChevronRight size={20} color="#FFFFFF" />
        </TouchableOpacity>
        <JourneyFooter dark={dark} contrast={themeMode !== 'standard'} fontScale={fontScale} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
    backgroundColor: '#F8F7F4',
  },
  scroll: {
    flex: 1,
    minHeight: 0,
    ...(Platform.OS !== 'web' && { overflow: 'hidden' as const }),
  },
  scrollContent: {
    paddingTop: 14,
    // The fixed tab bar occupies its own row including the bottom safe area.
    paddingBottom: 24,
    paddingHorizontal: 18,
    maxWidth: 540,
    width: '100%',
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandName: {
    color: COLORS.forestGreen,
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  brandTagline: {
    color: COLORS.oliveMuted,
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: -1,
  },
  profileCircleBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.sageCard,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeBlock: {
    marginBottom: 14,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  greetingTitle: {
    color: '#112A24',
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  welcomeSub: {
    color: COLORS.oliveMuted,
    fontWeight: '600',
    marginTop: 2,
  },
  heroCard: {
    backgroundColor: COLORS.forestGreen,
    borderRadius: 24,
    padding: 18,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 18,
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 8,
  },
  heroArtworkWrap: {
    position: 'absolute',
    right: -4,
    top: 8,
  },
  heroHeadline: {
    color: '#FAF8F2',
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 28,
    marginBottom: 14,
    maxWidth: '75%',
  },
  voicePromptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingRight: 10,
  },
  voiceMicCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.warmCreamPill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceMicCircleActive: {
    backgroundColor: COLORS.coralSos,
  },
  voicePromptText: {
    color: '#E4ECE2',
    fontSize: 13.5,
    fontWeight: '700',
  },
  startNavButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.warmCreamPill,
    borderRadius: 999,
    paddingVertical: 13,
    paddingHorizontal: 18,
    minHeight: 50,
  },
  startNavButtonText: {
    color: COLORS.forestGreen,
    fontSize: 15.5,
    fontWeight: '900',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    color: '#112A24',
    fontWeight: '800',
  },
  seeAllBtn: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  seeAllText: {
    color: COLORS.forestGreen,
    fontSize: 13.5,
    fontWeight: '800',
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  surface: {
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderColor: 'rgba(27,67,50,0.10)',
  },
  surfaceDark: {
    backgroundColor: 'rgba(36,43,40,0.82)',
    borderColor: 'rgba(255,255,255,0.12)',
  },
  quickCard: {
    flexBasis: '46%',
    flexGrow: 1,
    minWidth: 0,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 19,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 96,
    gap: 9,
    boxShadow: '0px 4px 16px rgba(0,0,0,0.04)',
    ...(Platform.OS === 'web' ? { backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)' } as any : {}),
  },
  quickCardLabel: {
    color: '#1B4332',
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  extraModulesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  extraModuleChip: {
    width: '48.2%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.sageCard,
    borderWidth: 1,
    borderColor: '#D4E0D2',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  extraModuleChipFull: {
    width: '100%',
  },
  extraModuleText: {
    color: '#112A24',
    fontSize: 13,
    fontWeight: '800',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.sageCard,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D4E0D2',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
    marginBottom: 12,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#16A34A',
  },
  statusTextCol: {
    flex: 1,
  },
  statusTitle: {
    color: '#112A24',
    fontSize: 13,
    fontWeight: '800',
  },
  statusSub: {
    color: COLORS.oliveMuted,
    fontSize: 11.5,
    fontWeight: '600',
  },
  statusCheckCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.forestGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emergencyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingVertical: 14,
    paddingHorizontal: 18,
    minHeight: 54,
  },
  sosBar: {
    marginBottom: 16,
    backgroundColor: COLORS.coralSos,
    shadowColor: '#D9533F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  sosLeftGroup: {
    flexDirection: 'row',
    flex: 1,
    alignItems: 'center',
    gap: 10,
  },
  sosBarText: {
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  callBar: {
    backgroundColor: 'rgba(27,67,50,0.14)',
    borderColor: 'rgba(27,67,50,0.18)',
    marginBottom: 10,
    boxShadow: '0px 3px 12px rgba(15,46,39,0.05)',
    ...(Platform.OS === 'web' ? { backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' } as any : {}),
  },
  callBarDark: {
    backgroundColor: 'rgba(28,45,38,0.74)',
    borderColor: 'rgba(255,255,255,0.14)',
  },
  callBarText: { color: '#1B4332', fontWeight: '700' },
});
