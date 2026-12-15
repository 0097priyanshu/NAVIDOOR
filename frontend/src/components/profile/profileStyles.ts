import { Platform, StyleSheet } from 'react-native';
import { ACCESSIBILITY, getFontSizes } from '../../theme/designSystem';
import type { FontScale } from '../../types';

const light = {
  bg: '#F7F7F5', card: '#FFFFFF', ink: '#1D1D1B', muted: '#605F59', line: '#E1E1DC',
  tile: '#EFEFEB', green: '#144538', mint: '#E6EFE9', red: '#942C20', rose: '#FDF2F0', blush: '#EDBBB3',
};
const night = {
  bg: '#161615', card: '#21211F', ink: '#F1F1ED', muted: '#BEBDB5', line: '#41413C',
  tile: '#32322E', green: '#91DFBC', mint: '#1E392D', red: '#FFB3A7', rose: '#381F1D', blush: '#874C43',
};

export function profileTheme(dark: boolean, contrast: boolean, scale: FontScale) {
  const palette = dark ? night : light;
  const c = contrast ? {
    ...palette, line: dark ? '#FFFFFF' : '#111111', blush: dark ? '#FFFFFF' : '#111111',
    ink: dark ? '#FFFFFF' : '#000000', muted: dark ? '#FFFFFF' : '#171715',
    green: dark ? '#C5FFE0' : '#002D1E', red: dark ? '#FFD4CD' : '#740C00',
  } : palette;
  const border = contrast ? 2 : 1;
  const f = getFontSizes(scale);
  const fontFamily = Platform.OS === 'web' ? 'Inter, system-ui, sans-serif' : undefined;
  const target = ACCESSIBILITY.minTouchTargetSize;
  const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg },
    top: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 64, paddingHorizontal: 12,
      width: '100%', maxWidth: 736, alignSelf: 'center' },
    content: { width: '100%', maxWidth: 736, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 44, gap: 22 },
    cover: { minHeight: 122, borderRadius: 22, overflow: 'hidden', padding: 14, paddingBottom: 64, marginHorizontal: -4 },
    tag: { alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 18, backgroundColor: '#FFFFFF20' },
    identity: { paddingHorizontal: 4, gap: 7, marginTop: -58 },
    avatar: { minWidth: 80, minHeight: 80, padding: 8, alignItems: 'center', justifyContent: 'center',
      borderRadius: 26, borderColor: c.bg, borderWidth: 4, backgroundColor: '#144538', elevation: 4,
      shadowColor: '#103E31', shadowOpacity: 0.16, shadowRadius: 10, shadowOffset: { width: 0, height: 6 } },
    name: { fontFamily, fontSize: f.xxl, fontWeight: '800', color: c.ink, letterSpacing: -0.7 },
    title: { fontFamily, color: c.ink, fontSize: f.lg, fontWeight: '700', letterSpacing: -0.35 },
    section: { gap: 8 },
    heading: { fontFamily, color: c.muted, fontSize: f.xs, textTransform: 'uppercase', letterSpacing: 0.9,
      fontWeight: '700', marginHorizontal: 4 },
    label: { fontFamily, color: c.muted, fontSize: f.sm, lineHeight: f.sm + 7 },
    small: { fontFamily, color: c.muted, fontSize: f.xs, fontWeight: '600' },
    value: { fontFamily, color: c.ink, fontSize: f.base, fontWeight: '600' },
    actionText: { fontFamily, color: c.green, fontSize: f.sm, fontWeight: '700', flexShrink: 1 },
    card: { backgroundColor: c.card, borderWidth: border, borderColor: c.line, borderRadius: 18, elevation: 2,
      shadowColor: '#131910', shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, shadowOpacity: dark ? 0.18 : 0.05 },
    medical: { backgroundColor: c.rose, borderColor: c.blush, paddingVertical: 16 },
    blood: { paddingHorizontal: 10, paddingVertical: 12, minWidth: 62, maxWidth: '36%', alignItems: 'center',
      borderRadius: 16, backgroundColor: c.card, gap: 3, borderColor: c.blush, borderWidth: border },
    body: { padding: 16, gap: 14 },
    stack: { gap: 5, flex: 1, minWidth: 0 },
    inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    wrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
    row: { minHeight: ACCESSIBILITY.largeTouchTargetSize, flexDirection: 'row', alignItems: 'center',
      gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16 },
    divider: { borderTopWidth: border, borderColor: c.line },
    tile: { width: 38, minHeight: 38, borderRadius: 12, backgroundColor: c.tile, alignItems: 'center', justifyContent: 'center' },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6,
      backgroundColor: c.tile, borderRadius: 24, maxWidth: '100%' },
    progress: { height: 9, borderRadius: 9, backgroundColor: c.tile, overflow: 'hidden', marginTop: 14 },
    fill: { height: '100%', backgroundColor: c.green, borderRadius: 9 },
    icon: { minHeight: target, minWidth: target, justifyContent: 'center', alignItems: 'center', borderRadius: 26 },
    button: { minHeight: target, justifyContent: 'center', alignItems: 'center', paddingVertical: 10,
      paddingHorizontal: 14, borderRadius: 15, flexDirection: 'row', gap: 8, backgroundColor: c.mint },
    danger: { backgroundColor: c.rose, borderColor: c.blush, borderWidth: border },
    primary: { backgroundColor: '#144538', borderWidth: border, borderColor: contrast ? c.line : '#144538' },
    field: { color: c.ink, fontSize: f.base, fontFamily, paddingHorizontal: 12, paddingVertical: 12,
      minHeight: target, borderRadius: 12, borderWidth: border, borderColor: contrast ? c.line : c.muted, backgroundColor: c.bg },
    segments: { flexDirection: 'row', padding: 4, gap: 3, flexWrap: 'wrap', backgroundColor: c.tile, borderRadius: 15 },
    choice: { flexGrow: 1, minHeight: target, minWidth: 72, paddingHorizontal: 10, paddingVertical: 9,
      alignItems: 'center', justifyContent: 'center', borderRadius: 12, flexDirection: 'row', gap: 4 },
    selected: { backgroundColor: c.card, borderColor: c.green, borderWidth: border },
    feedback: { backgroundColor: c.mint, borderRadius: 12, padding: 12, color: c.green, fontFamily, fontSize: f.sm, fontWeight: '600' },
  });
  return { c, styles, dark };
}
export type ProfileTheme = ReturnType<typeof profileTheme>;
