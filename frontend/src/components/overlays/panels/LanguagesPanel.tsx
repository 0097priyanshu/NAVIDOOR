import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useColorScheme } from 'react-native';
import { Check } from 'lucide-react-native';
import { useNavidoorStore } from '../../../store/useNavidoorStore';
import { SUPPORTED_LANGUAGES_META } from '../../../services/voiceAssistantBackend';

export const LanguagesPanel = () => {
  const { 
    activeLanguageCode, 
    setActiveLanguageCode, 
    setUserLanguage, 
    appearance,
    speak 
  } = useNavidoorStore();
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');

  return (
    <View style={[styles.card, dark && styles.cardDark]}>
      <View style={styles.langGrid}>
        {SUPPORTED_LANGUAGES_META.map((lang) => {
          const isActive = activeLanguageCode === lang.code;
          return (
            <TouchableOpacity
              key={lang.code}
              style={[
                styles.langChip,
                dark && styles.langChipDark,
                isActive && styles.langChipActive,
              ]}
              onPress={() => {
                setActiveLanguageCode(lang.code);
                setUserLanguage(lang.name);
                speak(`Language ${lang.name}`);
              }}
              accessibilityLabel={`Set language to ${lang.name}`}
            >
              <Text style={{ fontSize: 20 }}>{lang.flag}</Text>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.langName,
                    dark && styles.langNameDark,
                    isActive && styles.langNameActive,
                  ]}
                >
                  {lang.name}
                </Text>
              </View>
              {isActive && <Check size={18} color="#FFFFFF" />}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1.5,
    borderColor: '#C7D6C4',
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 6,
    marginBottom: 16,
  },
  cardDark: {
    backgroundColor: '#282E2B',
    borderColor: '#36423D',
  },
  langGrid: {
    gap: 10,
  },
  langChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E4ECE2',
    padding: 14,
    borderRadius: 16,
    gap: 12,
    borderWidth: 1.5,
    borderColor: '#C7D6C4',
  },
  langChipDark: {
    backgroundColor: '#1E2421',
    borderColor: '#36423D',
  },
  langChipActive: {
    backgroundColor: '#153E35',
    borderColor: '#153E35',
  },
  langName: {
    color: '#0F2E27',
    fontWeight: '800',
    fontSize: 15,
  },
  langNameDark: {
    color: '#F1F1ED',
  },
  langNameActive: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
});
