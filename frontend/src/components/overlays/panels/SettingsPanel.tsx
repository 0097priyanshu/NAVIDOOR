import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch } from 'react-native';
import { useNavidoorStore } from '../../../store/useNavidoorStore';
import { SUPPORTED_LANGUAGES_META } from '../../../services/voiceAssistantBackend';
import { Sliders, Eye, Globe, Check } from 'lucide-react-native';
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
    speak
  } = useNavidoorStore();

  return (
    <View style={styles.card}>
      {/* 1. SYSTEM & VOICE AUDIO SETTINGS */}
      <View style={styles.subSectionBox}>
        <View style={styles.subSectionHeader}>
          <Sliders size={18} color="#0284C7" />
          <Text style={styles.subSectionTitle}>SYSTEM & VOICE AUDIO</Text>
        </View>

        <View style={styles.settingItemColumn}>
          <Text style={styles.settingLabel}>Voice Speech Speed</Text>
          <View style={styles.rateBtnRow}>
            {[
              { label: '0.85x', val: 0.85 },
              { label: '1.0x', val: 1.0 },
              { label: '1.25x', val: 1.25 },
            ].map((item) => {
              const isActive = Math.abs(speechRate - item.val) < 0.05;
              return (
                <TouchableOpacity
                  key={item.label}
                  style={[styles.rateBtn, isActive && styles.rateBtnActive]}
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
                  <Text style={[styles.rateBtnText, isActive && styles.rateBtnTextActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.settingItem}>
          <Text style={styles.settingLabel}>Spatial Audio Beeps</Text>
          <Switch 
            value={spatialAudioEnabled} 
            onValueChange={() => {
              triggerSelectionHaptic();
              toggleSpatialAudio();
            }} 
            trackColor={{ false: '#94A3B8', true: '#0284C7' }}
            accessibilityRole="switch"
            accessibilityLabel="Spatial Audio Beeps"
            accessibilityHint="Plays audio alert tones for obstacles and hazards"
            accessibilityState={{ checked: spatialAudioEnabled }}
          />
        </View>
      </View>

      {/* 2. ACCESSIBILITY PREFERENCES */}
      <View style={styles.accessibilitySubBox}>
        <View style={styles.subSectionHeader}>
          <Eye size={18} color="#0284C7" />
          <Text style={styles.subSectionTitle} accessibilityRole="header">ACCESSIBILITY PREFERENCES</Text>
        </View>

        <View style={styles.settingItemColumn}>
          <Text style={styles.settingLabel}>Text Font Scaling</Text>
          <View style={styles.rateBtnRow}>
            {(['normal', 'large', 'extraLarge'] as const).map((scale) => {
              const isActive = fontScale === scale;
              return (
                <TouchableOpacity
                  key={scale}
                  style={[styles.rateBtn, isActive && styles.rateBtnActive]}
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
                  <Text style={[styles.rateBtnText, isActive && styles.rateBtnTextActive]}>
                    {scale.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.settingItem}>
          <Text style={styles.settingLabel}>High Contrast Theme</Text>
          <Switch 
            value={themeMode === 'highContrastAmber'} 
            onValueChange={(val) => {
              triggerSelectionHaptic();
              setThemeMode(val ? 'highContrastAmber' : 'standard');
            }} 
            trackColor={{ false: '#94A3B8', true: '#153E35' }}
            accessibilityRole="switch"
            accessibilityLabel="High Contrast Theme"
            accessibilityHint="Switches interface to high-contrast colors for low vision"
            accessibilityState={{ checked: themeMode === 'highContrastAmber' }}
          />
        </View>

        <View style={styles.settingItem}>
          <Text style={styles.settingLabel}>Haptic Turn & Alert Feedback</Text>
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
      <View style={styles.accessibilitySubBox}>
        <View style={styles.subSectionHeader}>
          <Globe size={18} color="#153E35" />
          <Text style={styles.subSectionTitle}>VOICE & APP LANGUAGE</Text>
        </View>

        <View style={styles.langList}>
          {SUPPORTED_LANGUAGES_META.map((lang) => {
            const isActive = activeLanguageCode === lang.code;
            return (
              <TouchableOpacity
                key={lang.code}
                style={[styles.langRow, isActive && styles.langRowActive]}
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
                <Text style={[styles.langLabel, isActive && styles.langLabelActive]}>
                  {lang.name}
                </Text>
                {isActive && <Check size={16} color="#FFFFFF" />}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#CBD5E1',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1.5,
    borderColor: '#475569',
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
    marginBottom: 16,
  },
  subSectionBox: {
    marginBottom: 12,
  },
  accessibilitySubBox: {
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: 1.5,
    borderTopColor: '#94A3B8',
  },
  subSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  subSectionTitle: {
    color: '#0284C7',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  settingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#94A3B8',
  },
  settingItemColumn: {
    paddingVertical: 8,
  },
  settingLabel: {
    color: '#0F172A',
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
    backgroundColor: '#E2E8F0',
    paddingVertical: 10,
    borderRadius: 14,
    alignItems: 'center',
  },
  rateBtnActive: {
    backgroundColor: '#0284C7',
  },
  rateBtnText: {
    color: '#0F172A',
    fontWeight: '800',
    fontSize: 13,
  },
  rateBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  testVibrateBtn: {
    marginTop: 8,
    backgroundColor: '#153E35',
    paddingVertical: 10,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#94A3B8',
  },
  langRowActive: {
    backgroundColor: '#153E35',
    borderColor: '#153E35',
  },
  langLabel: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
  },
  langLabelActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
