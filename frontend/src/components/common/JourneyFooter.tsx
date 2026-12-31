import React, { memo, useState } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { FontScale } from '../../types';
import { getFontSizes } from '../../theme/designSystem';
import { CrossingScene, sceneAspectRatio } from './CrossingScene';

const title = 'Safe crossings, confident journeys.';
const subtitle = 'Guided by Navidoor across every street, one step at a time.';
const description = 'Illustration of two children with walking canes and a guide dog crossing a pedestrian crosswalk ' +
  'while actively navigating with the Navidoor phone app, with the text: ' + title + ' ' + subtitle;

const glass = {
  light: ['rgba(225,244,233,0.84)', 'rgba(244,249,246,0.75)', 'rgba(253,242,244,0.78)'],
  dark: ['rgba(30,61,49,0.96)', 'rgba(32,46,40,0.96)', 'rgba(57,41,46,0.96)'],
  white: ['#FFFFFF', '#FFFFFF'],
  black: ['#000000', '#000000'],
} as const;

interface JourneyFooterProps {
  dark: boolean;
  contrast: boolean;
  fontScale: FontScale;
}

export const JourneyFooter = memo(function JourneyFooter({ dark, contrast, fontScale }: JourneyFooterProps) {
  const { width: screenWidth, fontScale: systemScale } = useWindowDimensions();
  const [width, setWidth] = useState(screenWidth);
  const sizes = getFontSizes(fontScale);
  // Use the width of this card, since the three scroll views have different maximum widths.
  const effectiveWidth = width / (sizes.lg / 20 * Math.max(1, systemScale));
  const stacked = effectiveWidth < 304;
  const compact = !stacked && effectiveWidth < 390;
  const headingSize = compact ? sizes.base + 1 : sizes.lg;
  const bodySize = compact ? sizes.xs : sizes.xs + 1;
  const ink = dark ? '#FFFFFF' : '#000000';
  const colors = contrast ? (dark ? glass.black : glass.white) : (dark ? glass.dark : glass.light);
  const borderColor = contrast ? ink : dark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.8)';

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={description}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={styles.shadow}
    >
      <LinearGradient
        colors={colors}
        start={{ x: 0, y: 0.2 }}
        end={{ x: 1, y: 0.8 }}
        style={[styles.surface, { borderColor }, stacked && styles.stacked]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
      >
        <View style={[styles.art, stacked && styles.stackedArt]}>
          <CrossingScene />
        </View>
        <View style={[styles.copy, compact && styles.compactCopy, stacked && styles.stackedCopy]}>
          <Text textBreakStrategy="balanced" lineBreakStrategyIOS="push-out" style={[styles.title, {
            fontSize: headingSize, lineHeight: Math.round(headingSize * 1.2),
            color: contrast ? ink : dark ? '#D4F9DF' : '#143A24',
          }, stacked && styles.centered]}>
            {title}
          </Text>
          <Text textBreakStrategy="balanced" lineBreakStrategyIOS="push-out" style={[styles.subtitle, {
            fontSize: bodySize, lineHeight: Math.round(bodySize * 1.42),
            color: contrast ? ink : dark ? '#D2E2D8' : '#425C4B',
          }, stacked && styles.centered]}>
            {subtitle}
          </Text>
        </View>
      </LinearGradient>
    </View>
  );
});

const styles = StyleSheet.create({
  shadow: {
    width: '100%',
    borderRadius: 20,
    boxShadow: '0px 5px 16px rgba(24, 68, 47, 0.08)',
  },
  surface: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    ...(Platform.OS === 'web' && {
      backdropFilter: 'blur(20px) saturate(145%)',
      WebkitBackdropFilter: 'blur(20px) saturate(145%)',
    }),
  },
  stacked: { flexDirection: 'column', paddingTop: 10 },
  art: { width: '48%', aspectRatio: sceneAspectRatio },
  stackedArt: { width: '86%', maxWidth: 258, borderRadius: 30, overflow: 'hidden' },
  copy: { flex: 1, paddingLeft: 12, paddingRight: 18, paddingVertical: 18, gap: 7 },
  compactCopy: { paddingLeft: 6, paddingRight: 12, paddingVertical: 15, gap: 6 },
  stackedCopy: { flex: 0, width: '100%', paddingLeft: 18, paddingRight: 18, paddingTop: 10, paddingBottom: 20 },
  centered: { textAlign: 'center' },
  title: {
    ...(Platform.OS === 'web' && { textWrap: 'balance' }),
    fontFamily: Platform.select({
      ios: 'Avenir Next',
      web: 'ui-rounded, "SF Pro Rounded", "Avenir Next", system-ui, sans-serif',
      android: 'sans-serif-rounded',
    }),
    fontWeight: '800',
    letterSpacing: -0.45,
  },
  subtitle: { fontWeight: '500', ...(Platform.OS === 'web' && { textWrap: 'balance' }) },
});
