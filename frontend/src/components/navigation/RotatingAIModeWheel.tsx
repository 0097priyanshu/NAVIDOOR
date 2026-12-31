import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  useWindowDimensions,
  useColorScheme,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Eye, Compass, Settings } from 'lucide-react-native';
import { triggerSelectionHaptic } from '../../utils/hapticUtils';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { COLORS, ACCESSIBILITY } from '../../theme/designSystem';
import { NavMode } from '../../types';

export const FOOTER_NAV_BASE_HEIGHT = 68;

type PrimaryTabId = 'home' | 'assist' | 'navigate' | 'settings';

interface BottomTabItem {
  id: PrimaryTabId;
  label: string;
  accessibilityHint: string;
  renderIcon: (active: boolean, size: number, dark?: boolean) => React.ReactNode;
}

const BOTTOM_TABS: BottomTabItem[] = [
  {
    id: 'home',
    label: 'Home',
    accessibilityHint: 'Opens the main Navidoor Home screen',
    renderIcon: (active, size, dark) => (
      <Home size={size} color={active ? (dark ? '#F4F4F5' : '#1B4332') : (dark ? '#A1A1AA' : '#73777F')} strokeWidth={active ? 2.3 : 2} />
    ),
  },
  {
    id: 'assist',
    label: 'Vision',
    accessibilityHint: 'Opens Vision assistance including indoor guide, OCR reading, and medicine scanner',
    renderIcon: (_active, size, dark) => (
      <Eye size={size} color={dark ? '#A1A1AA' : '#73777F'} strokeWidth={2} />
    ),
  },
  {
    id: 'navigate',
    label: 'Navigate',
    accessibilityHint: 'Opens outdoor navigation map and transport assistance',
    renderIcon: (active, size, dark) => (
      <Compass size={size} color={active ? (dark ? '#F4F4F5' : '#1B4332') : (dark ? '#A1A1AA' : '#73777F')} fill={active ? (dark ? '#1B4332' : '#DCE9DF') : 'transparent'} strokeWidth={active ? 2.2 : 2} />
    ),
  },
  {
    id: 'settings',
    label: 'Settings',
    accessibilityHint: 'Opens app, voice, accessibility, and language settings',
    renderIcon: (_active, size, dark) => (
      <Settings size={size} color={dark ? '#A1A1AA' : '#73777F'} strokeWidth={2} />
    ),
  },
];

export function getActiveBottomTab(activeMode: NavMode): PrimaryTabId | null {
  if (activeMode === 'home') return 'home';
  if (activeMode === 'assist' || activeMode === 'read' || activeMode === 'medicine') return 'assist';
  if (activeMode === 'navigate' || activeMode === 'transport' || activeMode === 'location') return 'navigate';
  if (activeMode === 'settings' || activeMode === 'languages') return 'settings';
  return null;
}

export const RotatingAIModeWheel: React.FC = () => {
  const { activeMode, setActiveMode, isFirstTimeUser, navigationState, appearance } = useNavidoorStore();
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  if (isFirstTimeUser) return null;

  const isCompactMobile = width < 375;
  const inline = activeMode === 'home' || activeMode === 'medicine' || activeMode === 'navigate';
  const activeTab = getActiveBottomTab(activeMode);
  const bottomPadding = Math.max(insets.bottom, Platform.OS === 'web' ? 6 : 8);
  const iconSize = isCompactMobile ? 19 : 21;

  const handleTabPress = (tabId: PrimaryTabId) => {
    triggerSelectionHaptic();

    if (tabId === 'navigate' && navigationState.status !== 'IDLE') {
      setActiveMode('navigate');
      return;
    }

    setActiveMode(tabId);
  };

  return (
    <View style={[inline ? styles.inlineBar : styles.barRoot,
      activeMode === 'home' && { backgroundColor: dark ? '#161615' : '#F8F7F4' }]} pointerEvents="box-none">
      <View
        style={[
          styles.barSurface,
          dark && styles.barSurfaceDark,
          {
            paddingBottom: bottomPadding,
            paddingHorizontal: isCompactMobile ? 4 : 10,
          },
        ]}
        accessibilityRole="tablist"
      >
        <View style={styles.tabsRow}>
          {BOTTOM_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={styles.tabButton}
                onPress={() => handleTabPress(tab.id)}
                activeOpacity={0.7}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={`${tab.label} tab`}
                accessibilityHint={tab.accessibilityHint}
              >
                <View
                  style={[
                    styles.iconPill,
                    isCompactMobile && styles.iconPillCompact,
                    isActive && styles.iconPillActive,
                  ]}
                >
                  {tab.renderIcon(isActive, iconSize, dark)}
                </View>
                <Text
                  style={[
                    styles.tabLabel,
                    dark && { color: '#A1A1AA' },
                    isCompactMobile && styles.tabLabelCompact,
                    isActive && styles.tabLabelActive,
                    isActive && dark && { color: '#F4F4F5' },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  inlineBar: { alignItems: 'stretch', width: '100%', flexShrink: 0 },
  barRoot: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 110,
    elevation: 110,
    alignItems: 'stretch',
  },
  barSurface: {
    width: '100%',
    alignSelf: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.76)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(0,0,0,0.08)',
    paddingTop: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 12,
    ...(Platform.OS === 'web' ? { backdropFilter: 'blur(20px) saturate(180%)', WebkitBackdropFilter: 'blur(20px) saturate(180%)' } as any : {}),
  },
  barSurfaceWide: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderColor: '#D4E0D2',
  },
  barSurfaceDark: {
    backgroundColor: 'rgba(28,28,30,0.78)',
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  tabsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: ACCESSIBILITY.minTouchTargetSize + 10,
    paddingTop: 1,
    paddingBottom: 3,
  },
  iconPill: {
    width: 60,
    height: 32,
    borderRadius: 999,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillCompact: {
    width: 56,
  },
  iconPillActive: {
    backgroundColor: 'rgba(27,67,50,0.12)',
  },
  tabLabel: {
    color: '#73777F',
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 4,
  },
  tabLabelCompact: {
    fontSize: 10.5,
  },
  tabLabelActive: {
    color: '#1B4332',
    fontWeight: '700',
  },
});
