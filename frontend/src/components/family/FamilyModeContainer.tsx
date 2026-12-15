import React, { useState, useRef } from 'react';
import { 
  View, 
  StyleSheet, 
 
  TouchableOpacity, 
  Text, 
  Dimensions, 
  PanResponder, 
  Animated,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { FamilyHomeTab } from './FamilyHomeTab';
import { FamilyLocationTab } from './FamilyLocationTab';
import { FamilyActivityTab } from './FamilyActivityTab';
import { FamilyAlertsTab } from './FamilyAlertsTab';
import { FamilyProfileTab } from './FamilyProfileTab';
import { FamilyQRScannerModal } from './FamilyQRScannerModal';
import { Home, MapPin, Activity, AlertTriangle, User } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
type TabType = 'home' | 'location' | 'activity' | 'alerts' | 'profile';

interface WheelItem {
  id: TabType;
  label: string;
  icon: (color: string) => React.ReactNode;
  isAlert?: boolean;
}

const FAMILY_WHEEL_ITEMS: WheelItem[] = [
  { id: 'home', label: 'HOME', icon: (color) => <Home size={22} color={color} /> },
  { id: 'location', label: 'LOCATION', icon: (color) => <MapPin size={22} color={color} /> },
  { id: 'activity', label: 'ACTIVITY', icon: (color) => <Activity size={22} color={color} /> },
  { id: 'alerts', label: 'ALERTS', icon: (color) => <AlertTriangle size={22} color={color} />, isAlert: true },
  { id: 'profile', label: 'PROFILE', icon: (color) => <User size={22} color={color} /> },
];

export const FamilyModeContainer: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('home');
  const appearance = useNavidoorStore((s) => s.appearance);
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');

  const activeIndex = Math.max(0, FAMILY_WHEEL_ITEMS.findIndex((item) => item.id === activeTab));

  const triggerHaptic = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
  };

  const cycleNextTab = () => {
    triggerHaptic();
    const nextIdx = (activeIndex + 1) % FAMILY_WHEEL_ITEMS.length;
    setActiveTab(FAMILY_WHEEL_ITEMS[nextIdx].id);
  };

  const cyclePrevTab = () => {
    triggerHaptic();
    const prevIdx = (activeIndex - 1 + FAMILY_WHEEL_ITEMS.length) % FAMILY_WHEEL_ITEMS.length;
    setActiveTab(FAMILY_WHEEL_ITEMS[prevIdx].id);
  };

  // Full Screen Horizontal Swipe Handler
  const lastStepDx = useRef(0);
  const screenPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponderCapture: (_, gestureState) => {
        return Math.abs(gestureState.dx) > 15 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dx < -20) {
          cycleNextTab();
        } else if (gestureState.dx > 20) {
          cyclePrevTab();
        }
      },
    })
  ).current;

  // Wheel Navbar Specific Swipe Handler
  const wheelPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dx) > 10,
      onPanResponderMove: (_, gestureState) => {
        const dx = gestureState.dx;
        const diff = dx - lastStepDx.current;
        if (Math.abs(diff) > 28) {
          if (diff < 0) {
            cycleNextTab();
          } else {
            cyclePrevTab();
          }
            lastStepDx.current = gestureState.dx;
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        if (Math.abs(gestureState.dx) <= 35) {
          if (gestureState.dx < -15) {
            cycleNextTab();
          } else if (gestureState.dx > 15) {
            cyclePrevTab();
          }
        }
        lastStepDx.current = 0;
      },
    })
  ).current;

  const renderActiveTab = () => {
    switch (activeTab) {
      case 'home':
        return <FamilyHomeTab />;
      case 'location':
        return <FamilyLocationTab />;
      case 'activity':
        return <FamilyActivityTab />;
      case 'alerts':
        return <FamilyAlertsTab />;
      case 'profile':
        return <FamilyProfileTab />;
      default:
        return <FamilyHomeTab />;
    }
  };

  // Continuous 5-Item Wheel Arc Indices
  const visibleIndices: number[] = [];
  const total = FAMILY_WHEEL_ITEMS.length;
  for (let offset = -2; offset <= 2; offset++) {
    let idx = (activeIndex + offset) % total;
    if (idx < 0) idx += total;
    visibleIndices.push(idx);
  }

  return (
    <SafeAreaView 
      style={[styles.container, dark && { backgroundColor: '#161615' }]}
      {...screenPanResponder.panHandlers}
    >
      {/* Active Tab Content Area */}
      <View style={styles.screenContent}>
        {renderActiveTab()}
      </View>

      {/* QR Code Scanner for Pairing */}
      <FamilyQRScannerModal />

      {/* Continuous Semi-Circle Arc Wheel Navbar */}
      <View style={styles.wheelRootContainer} pointerEvents="box-none">
        <View style={[styles.bottomCurvedDock, dark && { backgroundColor: '#1E2421', borderColor: '#36423D' }]} {...wheelPanResponder.panHandlers}>
          {visibleIndices.map((idx, posIndex) => {
            const item = FAMILY_WHEEL_ITEMS[idx];
            const offset = posIndex - 2;
            const isActive = idx === activeIndex;

            const angle = (offset * Math.PI) / 6.2;
            const posX = Math.sin(angle) * 135;
            const posY = (1 - Math.cos(angle)) * 16;

            const scale = isActive ? 1.25 : offset === -1 || offset === 1 ? 0.95 : 0.78;
            const opacity = isActive ? 1.0 : offset === -1 || offset === 1 ? 0.88 : 0.58;

            const badgeBg = isActive 
              ? (item.isAlert ? '#E11D48' : '#153E35') 
              : (dark ? '#282E2B' : '#E4ECE2');

            const iconColor = isActive ? '#FFFFFF' : (dark ? '#F1F1ED' : '#0F2E27');
            const labelColor = isActive
              ? (item.isAlert ? '#E11D48' : (dark ? '#A7F3D0' : '#153E35'))
              : (dark ? '#A8B8B0' : '#0F2E27');

            return (
              <Animated.View
                key={`${item.id}-${idx}`}
                style={[
                  styles.dockItemWrapper,
                  {
                    transform: [
                      { translateX: posX },
                      { translateY: posY },
                      { scale: scale },
                    ],
                    opacity: opacity,
                    zIndex: isActive ? 15 : 5 - Math.abs(offset),
                  },
                ]}
              >
                <TouchableOpacity
                  style={[styles.dockCircleIcon, { backgroundColor: badgeBg }]}
                  onPress={() => {
                    triggerHaptic();
                    setActiveTab(item.id);
                  }}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.label} tab`}
                >
                  {item.icon(iconColor)}
                </TouchableOpacity>

                <Text style={[styles.dockItemLabel, { color: labelColor, fontWeight: isActive ? '900' : '700' }]}>
                  {item.label}
                </Text>
              </Animated.View>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F5EE',
  },
  screenContent: {
    flex: 1,
    paddingBottom: 95,
  },
  wheelRootContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 100,
    zIndex: 40,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bottomCurvedDock: {
    width: SCREEN_WIDTH - 14,
    height: 92,
    borderTopLeftRadius: 38,
    borderTopRightRadius: 38,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#C7D6C4',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#0F2E27',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 12,
    paddingBottom: 6,
  },
  dockItemWrapper: {
    position: 'absolute',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  dockCircleIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dockItemLabel: {
    fontSize: 11.5,
    marginTop: 3,
    letterSpacing: 0.6,
  },
});
