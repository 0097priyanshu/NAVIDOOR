import { FontScale, ThemeMode } from '../types';

// Consistent Forest Green & White Accessibility Palette
export const COLORS = {
  // Forest Green & White Accessibility Theme
  forestGreen: '#153E35',
  forestGreenDark: '#0F2E27',
  forestGreenMid: '#1F5649',
  sageCard: '#E4ECE2',
  sageBorder: '#C7D6C4',
  warmCreamBg: '#F7F5EE',
  warmCreamPill: '#F5F2E8',
  coralSos: '#D9533F',
  oliveMuted: '#52655D',

  // Primary Green Accent Palette (mapped from legacy cyan tokens)
  cyanPrimary: '#153E35',
  cyanLight: '#2E7D63',
  cyanDark: '#0F2E27',
  cyanGlow: 'rgba(21, 62, 53, 0.22)',

  // Clean White & Soft Sage Surfaces
  lightGrayBg: '#F7F5EE',
  lightGrayCard: '#FFFFFF',
  lightGrayBorder: '#C7D6C4',
  pureWhite: '#FFFFFF',
  
  // High-Contrast Typography
  darkText: '#0F2E27',
  mutedText: '#475D53',
  darkGray: '#153E35',

  // Status & Safety
  uberSafetyRed: '#D9533F',
  uberSafetyGreen: '#153E35',
  uberWarningAmber: '#D97706',

  // Mic Button Accents (Forest Green)
  micIdleBg: '#153E35',
  micActiveBg: '#2E7D63',
  micActiveBorder: '#0F2E27',
  micActiveGlow: 'rgba(46, 125, 99, 0.38)',

  // Legacy Aliases (Unified to Green & White)
  primaryBlue: '#153E35',
  softGreen: '#2E7D63',
  safetyCoral: '#D9533F',
  highContrastYellow: '#FACC15',
  mutedGray: '#52655D',
  uberBlack: '#0F2E27',
  uberWhite: '#FFFFFF',
  uberDarkCard: '#FFFFFF',
  uberDarkHeader: '#153E35',
};

export const getThemeColors = (mode: ThemeMode) => {
  switch (mode) {
    case 'highContrastDark':
      return {
        bgCard: '#0B1A16',
        bgHeader: '#0B1A16',
        textPrimary: '#FFFFFF',
        textSecondary: '#A7F3D0',
        accent: '#34D399',
        border: '#1F5649',
        buttonPrimary: '#153E35',
        buttonText: '#FFFFFF',
        activeTab: '#34D399',
        hazardBg: '#D9533F',
        hazardText: '#FFFFFF',
      };
    case 'highContrastAmber':
      return {
        bgCard: '#181100',
        bgHeader: '#0A0700',
        textPrimary: '#FFD700',
        textSecondary: '#FFA500',
        accent: '#FFD700',
        border: 'transparent',
        buttonPrimary: '#FFD700',
        buttonText: '#000000',
        activeTab: '#FFD700',
        hazardBg: '#FF4500',
        hazardText: '#FFFFFF',
      };
    case 'standard':
    default:
      return {
        bgCard: '#FFFFFF',
        bgHeader: '#FFFFFF',
        textPrimary: '#0F2E27',
        textSecondary: '#475D53',
        accent: '#153E35',
        border: '#C7D6C4',
        buttonPrimary: '#153E35',
        buttonText: '#FFFFFF',
        activeTab: '#153E35',
        hazardBg: '#D9533F',
        hazardText: '#FFFFFF',
      };
  }
};

export const getFontSizes = (scale: FontScale) => {
  const multiplier = scale === 'extraLarge' ? 1.3 : scale === 'large' ? 1.15 : 1.0;
  return {
    xs: Math.round(13 * multiplier),
    sm: Math.round(15 * multiplier),
    base: Math.round(17 * multiplier),
    lg: Math.round(20 * multiplier),
    xl: Math.round(24 * multiplier),
    xxl: Math.round(30 * multiplier),
    hero: Math.round(38 * multiplier),
  };
};

export const ACCESSIBILITY = {
  minTouchTargetSize: 52,
  largeTouchTargetSize: 64,
  fabMicSize: 68,
  borderRadiusCard: 22,
  borderRadiusButton: 16,
  borderRadiusChip: 999,
};
