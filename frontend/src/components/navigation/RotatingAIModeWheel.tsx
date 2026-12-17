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
      <Home size={size} color={active ? '#FFFFFF' : (dark ? '#A8B8B0' : '#495E55')} strokeWidth={active ? 2.4 : 2} />
    ),
  },
  {
    id: 'assist',
    label: 'Vision',
    accessibilityHint: 'Opens Vision assistance including indoor guide, OCR reading, and medicine scanner',
    renderIcon: (active, size, dark) => (
      <Eye size={size} color={active ? '#FFFFFF' : (dark ? '#A8B8B0' : '#495E55')} strokeWidth={active ? 2.4 : 2} />
    ),
  },
  {
    id: 'navigate',
    label: 'Navigate',
    accessibilityHint: 'Opens outdoor navigation map and transport assistance',
    renderIcon: (active, size, dark) => (
      <Compass size={size} color={active ? '#FFFFFF' : (dark ? '#A8B8B0' : '#495E55')} strokeWidth={active ? 2.4 : 2} />
    ),
  },
  {
    id: 'settings',
    label: 'Settings',
    accessibilityHint: 'Opens app, voice, accessibility, and language settings',
    renderIcon: (active, size, dark) => (
      <Settings size={size} color={active ? '#FFFFFF' : (dark ? '#A8B8B0' : '#495E55')} strokeWidth={active ? 2.4 : 2} />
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
  const isWideViewport = width > 540;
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
    <View style={activeMode === 'medicine' || activeMode === 'navigate' ? styles.inlineBar : styles.barRoot} pointerEvents="box-none">
      <View
        style={[
          styles.barSurface,
          dark && styles.barSurfaceDark,
          isWideViewport && styles.barSurfaceWide,
          isWideViewport && dark && { borderColor: '#36423D' },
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
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={`${tab.label} tab`}
                accessibilityHint={tab.accessibilityHint}
              >
                <View
                  style={[
                    styles.topIndicator,
                    isCompactMobile && styles.topIndicatorCompact,
                    isActive && styles.topIndicatorActive,
                    isActive && dark && { backgroundColor: '#34D399' },
                  ]}
                />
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
                    dark && { color: '#A8B8B0' },
                    isCompactMobile && styles.tabLabelCompact,
                    isActive && styles.tabLabelActive,
                    isActive && dark && { color: '#A7F3D0' },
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
  inlineBar: { alignItems: 'center' },
  barRoot: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 110,
    elevation: 110,
    alignItems: 'center',
  },
  barSurface: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    backgroundColor: '#FAF8F2',
    borderTopWidth: 1,
    borderTopColor: '#D4E0D2',
    paddingTop: 2,
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 14,
  },
  barSurfaceWide: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderColor: '#D4E0D2',
  },
  barSurfaceDark: {
    backgroundColor: '#1E2421',
    borderTopColor: '#36423D',
  },
  tabsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: ACCESSIBILITY.minTouchTargetSize,
    paddingTop: 2,
    paddingBottom: 2,
  },
  topIndicator: {
    width: 28,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'transparent',
    marginBottom: 4,
  },
  topIndicatorCompact: {
    width: 22,
    marginBottom: 3,
  },
  topIndicatorActive: {
    backgroundColor: COLORS.forestGreen,
  },
  iconPill: {
    width: 44,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillCompact: {
    width: 38,
    height: 28,
    borderRadius: 14,
  },
  iconPillActive: {
    backgroundColor: COLORS.forestGreen,
  },
  tabLabel: {
    color: '#495E55',
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  tabLabelCompact: {
    fontSize: 10.5,
  },
  tabLabelActive: {
    color: COLORS.forestGreen,
    fontWeight: '800',
  },
});
