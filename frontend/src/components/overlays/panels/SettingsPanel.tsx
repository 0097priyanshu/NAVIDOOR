import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch, useColorScheme } from 'react-native';
import { JourneyFooter } from '../../common/JourneyFooter';
import { EmergencyContactsSection } from '../../settings/EmergencyContactsSection';
import { useNavidoorStore } from '../../../store/useNavidoorStore';
import { SUPPORTED_LANGUAGES_META } from '../../../services/voiceAssistantBackend';
import { Sliders, Eye, Globe, Check, AudioLines, Vibrate } from 'lucide-react-native';
import { triggerSelectionHaptic, triggerTestVibrationPulse } from '../../../utils/hapticUtils';

export const SettingsPanel = () => {
  const { 
    speechRate, 
    setSpeechRate, 
    spatialAudioEnabled, 
    toggleSpatialAudio,
    hapticFeedbackEnabled,
    toggleHapticFeedback,
    themeMode,
    setThemeMode,
    fontScale,
    setFontScale,
    activeLanguageCode,
    setActiveLanguageCode,
    appearance,
    speak
  } = useNavidoorStore();
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');

  return (
    <View style={[styles.settingsGroups, dark && styles.settingsGroupsDark]}>
      <View style={[styles.card, dark && styles.cardDark]}>
      {/* 1. SYSTEM & VOICE AUDIO SETTINGS */}
      <View style={styles.subSectionBox}>
        <View style={styles.subSectionHeader}>
          <AudioLines size={18} color={dark ? '#34D399' : '#153E35'} />
          <Text style={[styles.subSectionTitle, dark && styles.subSectionTitleDark]}>SYSTEM & VOICE AUDIO</Text>
        </View>

        <View style={styles.settingItemColumn}>
          <Text style={[styles.settingLabel, dark && styles.textDark]}>Voice Speech Speed</Text>
          <View style={styles.rateBtnRow}>
            {[
              { label: '0.85x', val: 0.85 },
              { label: '1.0x', val: 1.0 },
              { label: '1.25x', val: 1.25 },
              { label: '1.5x', val: 1.5 },
            ].map((item) => {
              const isActive = Math.abs(speechRate - item.val) < 0.05;
              return (
                <TouchableOpacity
                  key={item.label}
                  style={[styles.rateBtn, dark && styles.rateBtnDark, isActive && styles.rateBtnActive]}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setSpeechRate(item.val);
                    speak(`Speech rate ${item.label}`);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  accessibilityLabel={`Voice speed ${item.label}`}
                  accessibilityHint="Changes how fast spoken navigation and assistant voices speak"
                >
                  <Text style={[styles.rateBtnText, dark && styles.textDark, isActive && styles.rateBtnTextActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={[styles.settingItem, dark && styles.settingItemDark]}>
          <Text style={[styles.settingLabel, dark && styles.textDark]}>Spatial Audio Beeps</Text>
          <Switch 
            value={spatialAudioEnabled} 
            onValueChange={() => {
              triggerSelectionHaptic();
              toggleSpatialAudio();
            }} 
            trackColor={{ false: '#C7D6C4', true: '#153E35' }}
            accessibilityRole="switch"
            accessibilityLabel="Spatial Audio Beeps"
            accessibilityHint="Plays audio alert tones for obstacles and hazards"
            accessibilityState={{ checked: spatialAudioEnabled }}
          />
        </View>
      </View>

      {/* 2. ACCESSIBILITY PREFERENCES */}
      </View>
      <View style={[styles.card, dark && styles.cardDark]}>
      <View style={styles.accessibilitySubBox}>
        <View style={styles.subSectionHeader}>
          <Eye size={18} color={dark ? '#34D399' : '#153E35'} />
          <Text style={[styles.subSectionTitle, dark && styles.subSectionTitleDark]} accessibilityRole="header">ACCESSIBILITY PREFERENCES</Text>
        </View>

        <View style={styles.settingItemColumn}>
          <Text style={[styles.settingLabel, dark && styles.textDark]}>Text Font Scaling</Text>
          <View style={styles.rateBtnRow}>
            {(['normal', 'large', 'extraLarge'] as const).map((scale) => {
              const isActive = fontScale === scale;
              return (
                <TouchableOpacity
                  key={scale}
                  style={[styles.rateBtn, dark && styles.rateBtnDark, isActive && styles.rateBtnActive]}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setFontScale(scale);
                    speak(`Font size ${scale}`);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  accessibilityLabel={`Text font size ${scale}`}
                  accessibilityHint="Adjusts text readability size across screens"
                >
                  <Text style={[styles.rateBtnText, dark && styles.textDark, isActive && styles.rateBtnTextActive]}>
                    {scale.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={[styles.settingItem, dark && styles.settingItemDark]}>
          <Text style={[styles.settingLabel, dark && styles.textDark]}>High Contrast Theme</Text>
          <Switch 
            value={themeMode !== 'standard'}
            onValueChange={(val) => {
              triggerSelectionHaptic();
              setThemeMode(val ? 'highContrastAmber' : 'standard');
            }} 
            trackColor={{ false: '#94A3B8', true: '#153E35' }}
            accessibilityRole="switch"
            accessibilityLabel="High Contrast Theme"
            accessibilityHint="Switches interface to high-contrast colors for low vision"
            accessibilityState={{ checked: themeMode !== 'standard' }}
          />
        </View>

        <View style={[styles.settingItem, dark && styles.settingItemDark]}>
          <Text style={[styles.settingLabel, dark && styles.textDark]}>Haptic Turn & Alert Feedback</Text>
          <Switch
            value={hapticFeedbackEnabled}
            onValueChange={toggleHapticFeedback}
            trackColor={{ false: '#94A3B8', true: '#153E35' }}
            accessibilityRole="switch"
            accessibilityLabel="Haptic Turn and Alert Feedback"
            accessibilityHint="Vibrates distinct left, right, arrival, and warning patterns during walking navigation"
            accessibilityState={{ checked: hapticFeedbackEnabled }}
          />
        </View>

        <TouchableOpacity
          style={styles.testVibrateBtn}
          onPress={() => {
            triggerTestVibrationPulse();
            speak('Testing physical vibration feedback.');
          }}
          accessibilityRole="button"
          accessibilityLabel="Test physical vibration"
          accessibilityHint="Triggers a strong vibration pulse right now to check device support"
        >
          <Text style={styles.testVibrateText}>Test Vibration Pulse</Text>
        </TouchableOpacity>
      </View>

      {/* 3. VOICE & APP LANGUAGE (moved from primary nav into Settings) */}
      </View>
      <View style={[styles.card, dark && styles.cardDark]}>
      <View style={styles.accessibilitySubBox}>
        <View style={styles.subSectionHeader}>
          <Globe size={18} color={dark ? '#34D399' : '#153E35'} />
          <Text style={[styles.subSectionTitle, dark && styles.subSectionTitleDark]}>VOICE & APP LANGUAGE</Text>
        </View>

        <View style={styles.langList}>
          {SUPPORTED_LANGUAGES_META.map((lang) => {
            const isActive = activeLanguageCode === lang.code;
            return (
              <TouchableOpacity
                key={lang.code}
                style={[styles.langRow, dark && styles.langRowDark, isActive && styles.langRowActive]}
                onPress={() => {
                  triggerSelectionHaptic();
                  setActiveLanguageCode(lang.code);
                }}
                accessibilityLabel={`Select language ${lang.name}`}
                accessibilityHint="Sets voice guidance and app language"
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
              >
                <Text style={{ fontSize: 18 }}>{lang.flag}</Text>
                <Text style={[styles.langLabel, dark && styles.textDark, isActive && styles.langLabelActive]}>
                  {lang.name}
                </Text>
                {isActive && <Check size={16} color="#FFFFFF" />}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
      </View>
      <EmergencyContactsSection dark={dark} />
      <JourneyFooter dark={dark} contrast={themeMode !== 'standard'} fontScale={fontScale} />
    </View>
  );
};

const styles = StyleSheet.create({
  settingsGroups: { gap: 12, paddingBottom: 18 },
  settingsGroupsDark: { backgroundColor: '#161615' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(20,58,39,0.06)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.035,
    shadowRadius: 12,
    elevation: 2,
    marginBottom: 0,
  },
  subSectionBox: { marginBottom: 0 },
  accessibilitySubBox: { marginTop: 0, paddingTop: 0, borderTopWidth: 0 },
  subSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  subSectionTitle: {
    color: '#153E35',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  settingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E4ECE2',
  },
  settingItemColumn: {
    paddingVertical: 8,
  },
  settingLabel: {
    color: '#0F2E27',
    fontSize: 14,
    fontWeight: '800',
  },
  rateBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  rateBtn: {
    flex: 1,
    backgroundColor: '#E4ECE2',
    paddingVertical: 10,
    borderRadius: 14,
    alignItems: 'center',
  },
  rateBtnActive: {
    backgroundColor: '#153E35',
  },
  rateBtnText: {
    color: '#0F2E27',
    fontWeight: '800',
    fontSize: 13,
  },
  rateBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  testVibrateBtn: {
    marginTop: 8,
    backgroundColor: '#143A27',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  testVibrateText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  langList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  langRow: {
    minWidth: '30%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E4ECE2',
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C7D6C4',
  },
  langRowActive: {
    backgroundColor: '#153E35',
    borderColor: '#153E35',
  },
  langLabel: {
    color: '#0F2E27',
    fontSize: 13,
    fontWeight: '700',
  },
  langLabelActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  cardDark: { backgroundColor: '#242925', borderColor: 'rgba(255,255,255,0.09)' },

  dividerDark: {
    borderTopColor: '#36423D',
  },
  settingItemDark: {
    borderBottomColor: '#36423D',
  },
  subSectionTitleDark: {
    color: '#A7F3D0',
  },
  textDark: {
    color: '#F1F1ED',
  },
  rateBtnDark: {
    backgroundColor: '#1E2421',
  },
  langRowDark: {
    backgroundColor: '#1E2421',
    borderColor: '#36423D',
  },
});
