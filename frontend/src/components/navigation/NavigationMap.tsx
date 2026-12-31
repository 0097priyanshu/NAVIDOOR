import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  useColorScheme,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertTriangle,
  ArrowUp,
  Bike,
  Car,
  CheckCircle2,
  ChevronDown,
  Coffee,
  Cross,
  Hospital,
  Utensils,
  Banknote,
  ParkingCircle,
  Accessibility,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Footprints,
  List,
  LocateFixed,
  MapPin,
  Mic,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native';
import { createInteractiveMapModel } from '../../services/navigation/mapModel';
import { FACILITY_CATEGORIES, type NearbyFacility } from '../../services/navigation/nearbyFacilities';
import { getDevelopmentOrigin, searchPlaces, type PlaceResult } from '../../services/navigation/placeSearch';
import { defaultSearchRadiusMeters, maxLocationAgeMs } from '../../services/navigation/puneServiceArea.json';
import { getTranslation } from '../../utils/translations';
import { ACCESSIBILITY, getThemeColors, getFontSizes } from '../../theme/designSystem';
import type { TravelMode } from '../../services/navigation/routeService';
import {
  estimateRemainingSeconds,
  formatEtaClock,
  formatNavDistance,
  formatNavDuration,
  getNextTurnInfo,
  getRouteSteps,
  type NavigationStep,
} from '../../services/navigation/routeTracker';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { triggerActionHaptic, triggerSelectionHaptic } from '../../utils/hapticUtils';
import { unlockWebSpeech } from '../../utils/speechUtils';
import NavigationMapView from './NavigationMapView';
import { NavigationTalkButton } from './NavigationTalkButton';

interface ErrorBoundaryState {
  hasError: boolean;
}

class MapErrorBoundary extends React.Component<React.PropsWithChildren, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.warn('[NavigationMap] Map rendering failed:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.unavailable}>
          <Text style={styles.unavailableText}>Map unavailable. Voice guidance continues.</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

function ManeuverIcon({
  type,
  instruction,
  color = '#FFFFFF',
  size = 20,
}: {
  type: number | null;
  instruction: string;
  color?: string;
  size?: number;
}) {
  const text = instruction.toLowerCase();
  if (type === 4 || type === 5 || type === 6 || /\barrive|destination\b/i.test(text)) {
    return <Flag size={size} color={color} />;
  }
  if (type === 12 || type === 13 || type === 14 || /\bu-turn\b|उल्टा मुड़/i.test(text)) {
    return <RotateCcw size={size} color={color} />;
  }
  if (type === 15 || type === 16 || type === 17 || /\bleft\b|बाएं|बायें/i.test(text)) {
    return <CornerUpLeft size={size} color={color} />;
  }
  if (type === 9 || type === 10 || type === 11 || /\bright\b|दाएं|दाहिने/i.test(text)) {
    return <CornerUpRight size={size} color={color} />;
  }
  return <ArrowUp size={size} color={color} />;
}

const TRAVEL_MODES: Array<{ id: TravelMode; label: string; icon: (active: boolean) => React.ReactNode }> = [
  { id: 'pedestrian', label: 'Walk', icon: (active) => <Footprints size={18} color={active ? '#FFFFFF' : '#25443B'} /> },
  { id: 'bicycle', label: 'Cycle', icon: (active) => <Bike size={18} color={active ? '#FFFFFF' : '#25443B'} /> },
  { id: 'auto', label: 'Drive', icon: (active) => <Car size={18} color={active ? '#FFFFFF' : '#25443B'} /> },
];

const CATEGORY_ICONS = {
  hospital: Hospital, medical: Cross, restroom: Accessibility, parking: ParkingCircle,
  restaurant: Utensils, cafe: Coffee, atm: Banknote,
};

export function NavigationMap() {
  const activeMode = useNavidoorStore((state) => state.activeMode);
  const navigation = useNavidoorStore((state) => state.navigationState);
  const travelMode = useNavidoorStore((state) => state.navigationTravelMode);
  const setTravelMode = useNavidoorStore((state) => state.setNavigationTravelMode);
  const navigationOriginMode = useNavidoorStore((state) => state.navigationOriginMode);
  const customOriginPlace = useNavidoorStore((state) => state.customOriginPlace);
  const setCustomOriginPlace = useNavidoorStore((state) => state.setCustomOriginPlace);
  const useCurrentLocationAsOrigin = useNavidoorStore((state) => state.useCurrentLocationAsOrigin);
  const nearbyFacilities = useNavidoorStore((state) => state.nearbyFacilities);
  const selectedFacilityCategory = useNavidoorStore((state) => state.selectedFacilityCategory);
  const selectedFacilityId = useNavidoorStore((state) => state.selectedFacilityId);
  const isLoadingFacilities = useNavidoorStore((state) => state.isLoadingFacilities);
  const facilitiesError = useNavidoorStore((state) => state.facilitiesError);
  const showFacilitiesSheet = useNavidoorStore((state) => state.showFacilitiesSheet);
  const setShowFacilitiesSheet = useNavidoorStore((state) => state.setShowFacilitiesSheet);
  const loadNearbyFacilities = useNavidoorStore((state) => state.loadNearbyFacilities);
  const selectFacilityById = useNavidoorStore((state) => state.selectFacilityById);
  const navigateToFacility = useNavidoorStore((state) => state.navigateToFacility);
  const isVoiceMuted = useNavidoorStore((state) => state.isVoiceMuted);
  const toggleVoiceMute = useNavidoorStore((state) => state.toggleVoiceMute);
  const voiceState = useNavidoorStore((state) => state.voiceState);
  const voiceSearchPending = useNavidoorStore((state) => state.voiceSearchForNavigationPending);
  const startNavigationVoiceSearch = useNavidoorStore((state) => state.startNavigationVoiceSearch);
  const liveUserPosition = useNavidoorStore((state) => state.liveUserPosition);
  const liveUserAddress = useNavidoorStore((state) => state.liveUserAddress);
  const navigationError = useNavidoorStore((state) => state.navigationError);
  const setNavigationError = useNavidoorStore((state) => state.setNavigationError);
  const speak = useNavidoorStore((state) => state.speakNavigationMessage);
  const activeLanguageCode = useNavidoorStore((state) => state.activeLanguageCode);
  const themeMode = useNavidoorStore((state) => state.themeMode);
  const fontScale = useNavidoorStore((state) => state.fontScale);
  const dispatchNavigation = useNavidoorStore((state) => state.dispatchNavigation);
  const searchNavigationDestination = useNavidoorStore((state) => state.searchNavigationDestination);
  const selectNavigationPlace = useNavidoorStore((state) => state.selectNavigationPlace);
  const cancelNavigation = useNavidoorStore((state) => state.cancelNavigation);
  const repeatNavigationInstruction = useNavidoorStore((state) => state.repeatNavigationInstruction);

  const [queryText, setQueryText] = useState('');
  const [showOriginPicker, setShowOriginPicker] = useState(false);
  const [originQuery, setOriginQuery] = useState('');
  const [originCandidates, setOriginCandidates] = useState<PlaceResult[]>([]);
  const [isSearchingOrigin, setIsSearchingOrigin] = useState(false);
  const [followUser, setFollowUser] = useState(true);
  const handleMapGesture = React.useCallback(() => setFollowUser(false), []);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [fitRouteSignal, setFitRouteSignal] = useState(0);
  const [zoomDeltaSignal, setZoomDeltaSignal] = useState<{ nonce: number; delta: 1 | -1 }>({ nonce: 0, delta: 1 });
  const [showOptions, setShowOptions] = useState(false);
  const [mapHeight, setMapHeight] = useState(0);
  const [showSteps, setShowSteps] = useState(false);

  const appearance = useNavidoorStore(state => state.appearance);
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');

  const mapModel = useMemo(
    () =>
      createInteractiveMapModel(
        navigation,
        liveUserPosition
          ? { lat: liveUserPosition.lat, lon: liveUserPosition.lon, heading: liveUserPosition.heading }
          : null,
        {
          customOrigin: navigationOriginMode === 'custom' && customOriginPlace
            ? { name: customOriginPlace.name, lat: customOriginPlace.lat, lon: customOriginPlace.lon }
            : null,
          facilities: nearbyFacilities,
          selectedFacilityId,
        },
      ),
    [
      navigation,
      liveUserPosition,
      navigationOriginMode,
      customOriginPlace,
      nearbyFacilities,
      selectedFacilityId,
    ],
  );

  const routeSteps = useMemo<NavigationStep[]>(() => {
    if (!navigation.route) return [];
    return getRouteSteps(navigation.route, navigation.navigationProgressMeters);
  }, [navigation.route, navigation.navigationProgressMeters]);

  const nextTurn = useMemo(() => {
    if (!navigation.route) return null;
    return getNextTurnInfo(navigation.route, navigation.navigationProgressMeters);
  }, [navigation.route, navigation.navigationProgressMeters]);

  const isNavigating = navigation.status === 'NAVIGATING';

  const followingStep = useMemo(() => {
    if (!isNavigating || routeSteps.length < 2) return null;
    const activeIdx = routeSteps.findIndex((s) => s.status === 'active');
    if (activeIdx < 0) return routeSteps[1] || null;
    return routeSteps[activeIdx + 1] || null;
  }, [isNavigating, routeSteps]);

  useEffect(() => {
    if (navigation.status === 'NAVIGATING' || navigation.status === 'CHOOSING' || navigation.status === 'CONFIRMING' || showFacilitiesSheet) {
      setFitRouteSignal(0);
      setFollowUser(true);
    }
    setShowOptions(false);
    setShowOriginPicker(false);
  }, [navigation.status, showFacilitiesSheet]);

  if (activeMode !== 'navigate') return null;

  const isArrived = navigation.status === 'ARRIVED';
  const isSearching = navigation.status === 'SEARCHING';
  const isRouting = navigation.status === 'ROUTING';
  const isChoosing = navigation.status === 'CHOOSING';
  const isConfirming = navigation.status === 'CONFIRMING';
  const confirmPhrases = getTranslation(activeLanguageCode).navigation || getTranslation('en').navigation!;
  const confirmColors = getThemeColors(themeMode);
  const confirmFonts = getFontSizes(fontScale);
  const answerConfirmation = (answer: 'CONFIRM' | 'REJECT') => {
    if (useNavidoorStore.getState().navigationState !== navigation) return;
    triggerActionHaptic();
    // Dispatch invalidates the pending microphone session before applying the answer.
    dispatchNavigation({ type: answer });
  };
  const isVoiceSearchListening = voiceSearchPending && voiceState === 'listening';

  const routeLandmarks = navigation.route?.landmarks || [];

  const remainingMeters = navigation.remainingRouteDistanceMeters ?? navigation.route?.distanceMeters ?? 0;
  const totalRouteMeters = navigation.route?.distanceMeters ?? 0;
  const progressFraction = totalRouteMeters > 0
    ? Math.max(0.03, Math.min(1, 1 - remainingMeters / totalRouteMeters))
    : 0;
  const remainingSeconds = navigation.route
    ? estimateRemainingSeconds(navigation.route, remainingMeters)
    : 0;
  const etaClock = navigation.route ? formatEtaClock(remainingSeconds) : '';

  const handleSubmitSearch = () => {
    triggerActionHaptic();
    unlockWebSpeech();
    const trimmed = queryText.trim();
    if (!trimmed) return;
    Keyboard.dismiss();
    setShowSteps(false);
    setShowFacilitiesSheet(false);
    setShowOriginPicker(false);
    setFollowUser(true);
    searchNavigationDestination(trimmed);
  };

  const handleSearchOrigin = async () => {
    const trimmed = originQuery.trim();
    if (!trimmed) return;
    setIsSearchingOrigin(true);
    try {
      const anchor = liveUserPosition && Date.now() >= liveUserPosition.timestamp &&
        Date.now() - liveUserPosition.timestamp < maxLocationAgeMs
        ? { lat: liveUserPosition.lat, lon: liveUserPosition.lon, timestamp: liveUserPosition.timestamp }
        : customOriginPlace || getDevelopmentOrigin();
      if (!anchor) {
        const message = (getTranslation(activeLanguageCode).navigation || getTranslation('en').navigation!).locationUnavailable;
        setNavigationError(message);
        speak(message);
        return;
      }
      const result = await searchPlaces(trimmed, anchor, { radiusMeters: defaultSearchRadiusMeters });
      setOriginCandidates(result.places);
      if (result.status !== 'ok') {
        const message = result.status === 'outside_service_area' ? confirmPhrases.outsideServiceArea :
          result.status === 'location_unavailable' ? confirmPhrases.locationUnavailable :
          result.status === 'empty' ? confirmPhrases.noResults : confirmPhrases.searchError;
        setNavigationError(message);
        speak(message);
      }
    } catch {
      setNavigationError(confirmPhrases.searchError);
      speak(confirmPhrases.searchError);
    } finally {
      setIsSearchingOrigin(false);
    }
  };

  const handleRecenter = () => {
    triggerActionHaptic();
    setFitRouteSignal(0);
    setFollowUser(true);
    setRecenterSignal((c) => c + 1);
  };

  const handleFitRoute = () => {
    triggerSelectionHaptic();
    setFollowUser(false);
    setFitRouteSignal((c) => c + 1);
  };

  const handleZoom = (delta: 1 | -1) => {
    triggerSelectionHaptic();
    setFollowUser(false);
    setZoomDeltaSignal((prev) => ({ nonce: prev.nonce + 1, delta }));
  };

  const handleSelectFacilityPin = (facilityId: string) => {
    triggerSelectionHaptic();
    selectFacilityById(facilityId);
    setShowFacilitiesSheet(true);
  };

  const accuracyMeters = liveUserPosition?.accuracy != null && Number.isFinite(liveUserPosition.accuracy)
    ? Math.round(liveUserPosition.accuracy)
    : null;
  const isWeakGps = navigation.gpsWeak || (accuracyMeters !== null && accuracyMeters > 20);
  const hasRouteSheet = isChoosing || isConfirming || isRouting || isNavigating || isArrived;
  const hasBottomSheet = hasRouteSheet || showFacilitiesSheet;
  const optionsVisible = !hasBottomSheet || showOptions;
  const compactMap = mapHeight < 230;
  const shortMap = mapHeight < 160;

  return (
    <View style={styles.fullScreenRoot} pointerEvents="box-none" accessibilityLabel="Full screen map navigation">
      <ScrollView
        style={[styles.topScroll, hasBottomSheet && styles.topScrollWithSheet]}
        contentContainerStyle={styles.topOverlay}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator
      >
        {navigationError && (
          <View style={styles.errorBanner} accessibilityLiveRegion="assertive" accessible accessibilityRole="alert">
            <AlertTriangle size={15} color="#B91C1C" />
            <Text style={styles.errorText}>{navigationError}</Text>
            <TouchableOpacity style={styles.iconBtn}
              onPress={() => {
                triggerSelectionHaptic();
                setNavigationError(null);
              }}
              accessibilityLabel="Dismiss error"
              accessibilityRole="button"
            >
              <X size={15} color="#B91C1C" />
            </TouchableOpacity>
          </View>
        )}

        {isNavigating && nextTurn && !navigation.gpsWeak ? (
          <View style={styles.turnBannerStack}>
            <View style={styles.turnBanner}>
              <View style={styles.turnIconCircle}>
                <ManeuverIcon type={nextTurn.maneuverType} instruction={nextTurn.instruction} color="#FFFFFF" size={24} />
              </View>
              <View style={styles.turnTextGroup} accessible
                accessibilityLabel={`${nextTurn.distanceToTurnMeters <= 5 ? 'Now' : `In ${formatNavDistance(nextTurn.distanceToTurnMeters)}`}, ${nextTurn.instruction}`}>
                <Text style={styles.turnDistanceText}>
                  {nextTurn.distanceToTurnMeters <= 5 ? 'Now' : `In ${formatNavDistance(nextTurn.distanceToTurnMeters)}`}
                </Text>
                <Text style={styles.turnInstructionText} numberOfLines={2}>
                  {nextTurn.instruction}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.speakBtn, isVoiceMuted && styles.speakBtnMuted]}
                onPress={() => {
                  triggerSelectionHaptic();
                  unlockWebSpeech();
                  toggleVoiceMute();
                }}
                accessibilityLabel={isVoiceMuted ? 'Unmute voice guidance' : 'Mute voice guidance'}
                accessibilityHint="Toggles spoken turn instructions while keeping haptic vibrations"
                accessibilityRole="button"
                accessibilityState={{ selected: isVoiceMuted }}
              >
                {isVoiceMuted ? <VolumeX size={18} color="#FFFFFF" /> : <Volume2 size={18} color="#FFFFFF" />}
              </TouchableOpacity>
              {!isVoiceMuted && (
                <TouchableOpacity
                  style={styles.speakBtn}
                  onPress={() => {
                    triggerSelectionHaptic();
                    unlockWebSpeech();
                    repeatNavigationInstruction();
                  }}
                  accessibilityLabel="Repeat turn instruction"
                  accessibilityHint="Speaks the current turn-by-turn instruction again"
                  accessibilityRole="button"
                >
                  <RotateCcw size={16} color="#FFFFFF" />
                </TouchableOpacity>
              )}
            </View>
            {followingStep && (
              <View style={styles.thenTurnStrip}>
                <Text style={styles.thenTurnLabel}>THEN</Text>
                <ManeuverIcon type={followingStep.type} instruction={followingStep.instruction} color="#153E35" size={14} />
                <Text style={styles.thenTurnText} numberOfLines={1}>
                  {followingStep.instruction}
                </Text>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.searchStack}>
            <View style={styles.searchPill}>
              {hasBottomSheet ? (
                <TouchableOpacity
                  style={styles.iconBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Starting point and travel options"
                  accessibilityState={{ expanded: showOptions }}
                  onPress={() => setShowOptions(value => !value)}
                >
                  <SlidersHorizontal size={20} color="#153E35" />
                </TouchableOpacity>
              ) : (
                <Search size={21} color="#153E35" />
              )}
              <TextInput
                style={styles.searchInput}
                value={queryText}
                onChangeText={setQueryText}
                placeholder={isVoiceSearchListening ? 'Listening…' : 'Where to in Pune?'}
                placeholderTextColor="#64748B"
                returnKeyType="search"
                onSubmitEditing={handleSubmitSearch}
                accessibilityLabel="Search destination or place"
              />
              {queryText.length > 0 && (
                <TouchableOpacity
                  onPress={() => {
                    triggerSelectionHaptic();
                    setQueryText('');
                  }}
                  style={styles.iconBtn}
                  accessibilityLabel="Clear search input"
                  accessibilityRole="button"
                >
                  <X size={16} color="#475569" />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.micBtn, isVoiceSearchListening && styles.micBtnActive]}
                onPress={() => {
                  triggerActionHaptic();
                  unlockWebSpeech();
                  void startNavigationVoiceSearch();
                }}
                accessibilityLabel={isVoiceSearchListening ? 'Stop voice search' : 'Search destination by voice'}
                accessibilityRole="button"
              >
                <Mic size={21} color={isVoiceSearchListening ? '#FFFFFF' : '#153E35'} />
              </TouchableOpacity>
              {(!!queryText.trim() || isSearching) && (
                <TouchableOpacity
                  style={styles.goSearchBtn}
                  onPress={handleSubmitSearch}
                  disabled={!queryText.trim() || isSearching}
                  accessibilityLabel="Search destination"
                  accessibilityRole="button"
                >
                  {isSearching ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Navigation size={19} color="#FFFFFF" />
                  )}
                </TouchableOpacity>
              )}
            </View>

            {optionsVisible && (
              <View style={styles.originRow}>
                <TouchableOpacity
                  style={styles.originChip}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setShowOriginPicker((prev) => !prev);
                  }}
                  accessibilityLabel="Choose starting point"
                  accessibilityState={{ expanded: showOriginPicker }}
                  accessibilityRole="button"
                >
                  <View style={[styles.liveBlueDot, !liveUserPosition && styles.liveGrayDot, navigationOriginMode === 'custom' && styles.customOriginDot]} />
                  <View style={styles.placeTextCol}>
                    <Text style={[styles.originChipText, dark && styles.darkText]} numberOfLines={1}>
                      {navigationOriginMode === 'custom' && customOriginPlace
                        ? customOriginPlace.name : (liveUserAddress || 'My location')}
                    </Text>
                    <Text style={[styles.originStatus, dark && styles.darkMuted]} numberOfLines={1}>
                      {navigationOriginMode === 'custom' ? 'Custom start' : !liveUserPosition ? 'Finding GPS…'
                        : accuracyMeters === null ? 'GPS' : `${isWeakGps ? 'Weak GPS' : 'GPS'} · ±${accuracyMeters} m`}
                    </Text>
                  </View>
                  <ChevronDown size={17} color={dark ? '#DCECE5' : '#486357'} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.nearbyChip, showFacilitiesSheet && styles.nearbyChipActive]}
                  onPress={() => {
                    triggerSelectionHaptic();
                    if (showFacilitiesSheet) {
                      setShowFacilitiesSheet(false);
                    } else {
                      setShowOriginPicker(false);
                      void loadNearbyFacilities(selectedFacilityCategory);
                    }
                  }}
                  accessibilityLabel="Search nearby facilities"
                  accessibilityRole="button"
                >
                  <MapPin size={17} color={showFacilitiesSheet ? '#FFFFFF' : '#153E35'} />
                  <Text style={[styles.nearbyChipText, showFacilitiesSheet && styles.nearbyChipTextActive]}>
                    Nearby
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.muteSmallBtn, isVoiceMuted && styles.muteSmallBtnActive]}
                  onPress={() => {
                    triggerSelectionHaptic();
                    unlockWebSpeech();
                    toggleVoiceMute();
                  }}
                  accessibilityLabel={isVoiceMuted ? 'Unmute voice' : 'Mute voice'}
                  accessibilityRole="button"
                >
                  {isVoiceMuted ? <VolumeX size={15} color="#FFFFFF" /> : <Volume2 size={15} color="#153E35" />}
                </TouchableOpacity>
              </View>
            )}

            {optionsVisible && showOriginPicker && (
              <View style={styles.originPickerCard}>
                <View style={styles.originInputRow}>
                  <TextInput
                    style={styles.originInput}
                    value={originQuery}
                    onChangeText={setOriginQuery}
                    placeholder="Starting point"
                    accessibilityLabel="Starting address or landmark"
                    placeholderTextColor="#64748B"
                    returnKeyType="search"
                    onSubmitEditing={() => void handleSearchOrigin()}
                  />
                  <TouchableOpacity
                    style={styles.originSearchBtn}
                    accessibilityLabel="Search for starting point"
                    accessibilityRole="button"
                    onPress={() => void handleSearchOrigin()}
                    disabled={isSearchingOrigin}
                  >
                    {isSearchingOrigin ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.originSearchText}>Find</Text>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.useGpsBtn}
                    accessibilityLabel="Use current GPS location as start"
                    accessibilityRole="button"
                    onPress={() => {
                      useCurrentLocationAsOrigin();
                      setOriginCandidates([]);
                      setOriginQuery('');
                      setShowOriginPicker(false);
                    }}
                  >
                    <Text style={styles.useGpsText}>Use GPS</Text>
                  </TouchableOpacity>
                </View>

                {originCandidates.map((cand) => (
                  <TouchableOpacity
                    key={`orig-${cand.id}`}
                    style={styles.originCandidateRow}
                    accessibilityLabel={`Start at ${cand.name}, ${cand.area}`}
                    accessibilityRole="button"
                    onPress={() => {
                      setCustomOriginPlace(cand);
                      setShowOriginPicker(false);
                      setOriginCandidates([]);
                    }}
                  >
                    <MapPin size={14} color="#16A34A" />
                    <Text style={styles.originCandidateText} numberOfLines={1}>
                      {cand.name}{cand.area ? ` • ${cand.area}` : ''}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {optionsVisible && !showOriginPicker && (
              <View style={styles.travelChips}>
                {TRAVEL_MODES.map((m) => {
                  const active = travelMode === m.id;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      style={[styles.travelChip, active && styles.travelChipActive]}
                      onPress={() => {
                        triggerSelectionHaptic();
                        setTravelMode(m.id);
                      }}
                      accessibilityLabel={`${m.label} travel mode`}
                      accessibilityHint={`Switches routing mode to ${m.label}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      {m.icon(active)}
                      <Text style={[styles.travelChipText, active && styles.travelChipTextActive]}>
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* One-Tap Quick Nearby Categories when map is idle */}
            {!hasBottomSheet && !showOriginPicker && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickNearbyRow}
              >
                {FACILITY_CATEGORIES.filter(cat => cat.id !== 'all').map((cat) => {
                  const Icon = CATEGORY_ICONS[cat.id as keyof typeof CATEGORY_ICONS] ?? MapPin;
                  return (
                    <TouchableOpacity
                      key={`quick-${cat.id}`}
                      style={styles.quickNearbyChip}
                      onPress={() => {
                        triggerSelectionHaptic();
                        void loadNearbyFacilities(cat.id);
                      }}
                      accessibilityLabel={`Find nearby ${cat.label}`}
                      accessibilityHint={`Calculates nearest ${cat.label} from your current GPS location`}
                      accessibilityRole="button"
                    >
                      <Icon size={16} color="#276652" />
                      <Text style={styles.quickNearbyText}>{cat.shortLabel}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        )}

        {isNavigating && isWeakGps && (
          <View style={styles.weakGpsPill} pointerEvents="none" accessibilityLiveRegion="assertive" accessible>
            <Text style={styles.weakGpsText}>{navigation.gpsWeak ? 'GPS unreliable. Guidance paused.' : `Weak GPS signal (±${accuracyMeters}m)`}</Text>
          </View>
        )}
      </ScrollView>

      <View
        style={styles.mapBackdrop}
        onLayout={({ nativeEvent }) => setMapHeight(nativeEvent.layout.height)}
      >
        <MapErrorBoundary>
          <NavigationMapView
            model={mapModel}
            followUser={followUser}
            onMapGesture={handleMapGesture}
            recenterSignal={recenterSignal}
            fitRouteSignal={fitRouteSignal}
            zoomDeltaSignal={zoomDeltaSignal}
            onSelectCandidate={(idx) => selectNavigationPlace(idx)}
            onSelectFacility={handleSelectFacilityPin}
          />
        </MapErrorBoundary>
        <View style={[styles.mapFloatingControls, mapHeight < 96 && styles.tightControls]} pointerEvents="box-none">
          <View style={[styles.mapToolbar, !shortMap && styles.verticalToolbar]}>
            <TouchableOpacity
              style={styles.mapFab}
              onPress={() => handleZoom(1)}
              accessibilityLabel="Zoom in map"
              accessibilityRole="button"
            >
              <Plus size={20} color="#0F172A" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.mapFab}
              onPress={() => handleZoom(-1)}
              accessibilityLabel="Zoom out map"
              accessibilityRole="button"
            >
              <Minus size={20} color="#0F172A" />
            </TouchableOpacity>
          </View>
          <View style={[styles.mapActions, !shortMap && styles.verticalToolbar]}>
            <View style={styles.mapToolbar}>
              <TouchableOpacity
                style={[styles.mapFab, followUser && styles.mapFabActive]}
                onPress={handleRecenter}
                accessibilityLabel="Center map on my live location"
                accessibilityRole="button"
              >
                <LocateFixed size={20} color={followUser ? '#FFFFFF' : '#2563EB'} />
              </TouchableOpacity>
              {(isNavigating || nearbyFacilities.length > 0) && (
                <TouchableOpacity
                  style={styles.mapFab}
                  onPress={handleFitRoute}
                  accessibilityLabel="Show full route overview"
                  accessibilityRole="button"
                >
                  <Compass size={20} color="#0F172A" />
                </TouchableOpacity>
              )}
            </View>
            <View style={[styles.talk, compactMap && styles.compactTalk]}>
              <NavigationTalkButton iconOnly={compactMap} />
            </View>
          </View>
        </View>
      </View>

      {hasBottomSheet && (
        <ScrollView
          key={navigation.status}
          style={styles.sheetScroll}
          contentContainerStyle={styles.bottomSheetWrapper}
          keyboardShouldPersistTaps="handled"
        >
          {/* 0. NEARBY FACILITIES DISCOVERY SHEET */}
          {showFacilitiesSheet && !hasRouteSheet && (
            <View style={styles.sheetCard}>
              <View style={styles.sheetHeaderRow}>
                <Text style={styles.sheetTitle}>NEARBY FACILITIES ({nearbyFacilities.length})</Text>
                <TouchableOpacity
                  onPress={() => {
                    triggerSelectionHaptic();
                    setShowFacilitiesSheet(false);
                  }}
                  style={styles.iconBtn}
                  accessibilityLabel="Close nearby facilities"
                  accessibilityRole="button"
                >
                  <X size={18} color="#475569" />
                </TouchableOpacity>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.categoryScroll}
              >
                {FACILITY_CATEGORIES.map((cat) => {
                  const active = selectedFacilityCategory === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[styles.categoryPill, active && styles.categoryPillActive]}
                      onPress={() => {
                        triggerSelectionHaptic();
                        void loadNearbyFacilities(cat.id);
                      }}
                      accessibilityLabel={`Filter nearby ${cat.label}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text style={[styles.categoryPillText, active && styles.categoryPillTextActive]}>
                        {cat.shortLabel}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {isLoadingFacilities ? (
                <View style={styles.loadingRoutesRow}>
                  <ActivityIndicator size="small" color="#153E35" />
                  <Text style={styles.loadingRoutesText}>Calculating nearest facilities...</Text>
                </View>
              ) : facilitiesError && nearbyFacilities.length === 0 ? (
                <Text style={styles.emptyFacilityText}>{facilitiesError}</Text>
              ) : (
                <>
                  {selectedFacilityCategory === 'all' && nearbyFacilities.length > 0 && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.closestPicksRow}
                    >
                      {(['hospital', 'medical', 'parking', 'restroom', 'restaurant', 'cafe', 'atm'] as const).map((catKey) => {
                        const match = nearbyFacilities.find((item) => item.category === catKey);
                        if (!match) return null;
                        const labelMap: Record<string, string> = {
                          hospital: 'Hospital',
                          medical: 'Medical',
                          parking: 'Parking',
                          restroom: 'Restroom',
                          restaurant: 'Food',
                          cafe: 'Cafe',
                          atm: 'ATM',
                        };
                        return (
                          <TouchableOpacity
                            key={`closest-${catKey}`}
                            accessibilityRole="button"
                            style={[styles.closestPickChip, match.id === selectedFacilityId && styles.closestPickChipActive]}
                            onPress={() => selectFacilityById(match.id)}
                            accessibilityLabel={`Nearest ${labelMap[catKey]}: ${match.name}, ${formatNavDistance(match.distanceMeters)}`}
                          >
                            <Text style={[styles.closestPickText, match.id === selectedFacilityId && styles.closestPickTextActive]}>
                              {labelMap[catKey]} • {formatNavDistance(match.distanceMeters)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  )}

                  <View style={styles.facilitiesList}>
                    {nearbyFacilities.map((fac: NearbyFacility, idx: number) => {
                      const isSel = fac.id === selectedFacilityId;
                      return (
                        <TouchableOpacity
                          key={fac.id}
                          style={[styles.facilityRow, isSel && styles.facilityRowSelected]}
                          onPress={() => {
                            triggerSelectionHaptic();
                            selectFacilityById(fac.id);
                          }}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSel }}
                          accessibilityLabel={`${idx === 0 ? 'Nearest match, ' : ''}${fac.name}, ${fac.categoryLabel}, ${formatNavDistance(fac.distanceMeters)}, about ${fac.estimatedWalkMinutes} minutes walk`}
                          accessibilityHint="Highlights this location on the map"
                        >
                          <View style={styles.facilityBadge}>
                            <MapPin size={15} color="#FFFFFF" />
                          </View>
                          <View style={styles.placeTextCol}>
                            <View style={styles.facilityNameRow}>
                              <Text style={styles.placeName} numberOfLines={1}>{fac.name}</Text>
                              {idx === 0 && (
                                <View style={styles.nearestBadge}>
                                  <Text style={styles.nearestBadgeText}>NEAREST</Text>
                                </View>
                              )}
                            </View>
                            <Text style={styles.placeMeta} numberOfLines={1}>
                              {fac.categoryLabel} • {formatNavDistance(fac.distanceMeters)} ({fac.estimatedWalkMinutes} min walk)
                            </Text>
                            {fac.area ? (
                              <Text style={styles.facilityAreaText} numberOfLines={1}>{fac.area}</Text>
                            ) : null}
                          </View>
                          <TouchableOpacity
                            style={styles.walkHereBtn}
                            onPress={() => {
                              triggerActionHaptic();
                              navigateToFacility(fac);
                            }}
                            accessibilityLabel={`Walk to ${fac.name}`}
                            accessibilityHint="Asks you to confirm this destination before routing"
                            accessibilityRole="button"
                          >
                            <Navigation size={13} color="#FFFFFF" />
                            <Text style={styles.routesBtnText}>Walk</Text>
                          </TouchableOpacity>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}
            </View>
          )}

          {/* A. PLACE SELECTION LIST (CHOOSING) */}
          {isChoosing && navigation.places.length > 0 && (
            <View style={styles.sheetCard}>
              <View style={styles.sheetHeaderRow}>
                <Text style={styles.sheetTitle}>CHOOSE DESTINATION ({navigation.places.length})</Text>
                <TouchableOpacity style={styles.iconBtn} onPress={cancelNavigation} accessibilityRole="button" accessibilityLabel="Close destination list">
                  <X size={18} color="#475569" />
                </TouchableOpacity>
              </View>
              {navigation.places.map((place, index) => (
                <TouchableOpacity
                  key={place.id}
                  style={styles.placeRow}
                  accessibilityRole="button"
                  onPress={() => {
                    triggerActionHaptic();
                    unlockWebSpeech();
                    selectNavigationPlace(index + 1);
                  }}
                  accessibilityLabel={`${place.name}, ${place.area}, ${formatNavDistance(place.distanceMeters)} away`}
                >
                  <View style={styles.placeIndexBadge}>
                    <Text style={styles.placeIndexText}>{index + 1}</Text>
                  </View>
                  <View style={styles.placeTextCol}>
                    <Text style={styles.placeName} numberOfLines={1}>{place.name}</Text>
                    <Text style={styles.placeMeta} numberOfLines={1}>
                      {place.area ? `${place.area} • ` : ''}{formatNavDistance(place.distanceMeters)} away
                    </Text>
                  </View>
                  <View style={styles.routesBtnPill}>
                    <Navigation size={13} color="#FFFFFF" />
                    <Text style={styles.routesBtnText}>Routes</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* B. DESTINATION CONFIRMATION */}
          {isConfirming && navigation.selectedPlace && (
            <View style={[styles.sheetCard, { backgroundColor: confirmColors.bgCard }]}>
              <View style={styles.sheetHeaderRow}>
                <View style={styles.destTitleGroup}>
                  <MapPin size={17} color="#DC2626" />
                  <View style={styles.placeTextCol}>
                    <Text style={[styles.placeName, { color: confirmColors.textPrimary, fontSize: confirmFonts.base }]}>{navigation.selectedPlace.name}</Text>
                    <Text style={[styles.placeMeta, { color: confirmColors.textPrimary, fontSize: confirmFonts.sm }]}>
                      {navigation.itinerary?.via.length ? `GPS → ${navigation.itinerary.via.map(p => p.name).join(' → ')} → ${navigation.selectedPlace.name}\n` : ''}
                      {navigation.selectedPlace.area ? `${navigation.selectedPlace.area} • ` : ''}
                      {formatNavDistance(navigation.selectedPlace.distanceMeters)} straight-line
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={cancelNavigation}
                  style={styles.closeCircleBtn}
                  accessibilityLabel={confirmPhrases.confirmNo}
                  accessibilityRole="button"
                >
                  <X size={16} color="#475569" />
                </TouchableOpacity>
              </View>

              <View style={styles.previewActionRow}>
                <TouchableOpacity
                  style={[styles.cancelActionBtn, { minHeight: ACCESSIBILITY.largeTouchTargetSize, backgroundColor: confirmColors.bgCard }]}
                  onPress={() => answerConfirmation('REJECT')}
                  accessibilityRole="button"
                  accessibilityLabel={confirmPhrases.confirmNo}
                  accessibilityHint={confirmPhrases.confirmNoHint}
                >
                  <Text style={[styles.cancelActionText, { color: confirmColors.textPrimary, fontSize: confirmFonts.base }]}>{confirmPhrases.confirmNo}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.startActionBtn, { minHeight: ACCESSIBILITY.largeTouchTargetSize, backgroundColor: confirmColors.buttonPrimary }]}
                  onPress={() => {
                    unlockWebSpeech();
                    answerConfirmation('CONFIRM');
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${confirmPhrases.confirmYes}, ${navigation.selectedPlace.name}`}
                  accessibilityHint={confirmPhrases.confirmYesHint}
                >
                  <Navigation size={15} color={confirmColors.buttonText} />
                  <Text style={[styles.startActionText, { color: confirmColors.buttonText, fontSize: confirmFonts.base }]}>
                    {confirmPhrases.confirmYes}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {isRouting && (
            <View style={styles.sheetCard}>
              <View style={styles.sheetHeaderRow}>
                <ActivityIndicator color={confirmColors.textPrimary} />
                <Text style={styles.sheetTitle}>{navigation.selectedPlace?.name}</Text>
                <TouchableOpacity onPress={cancelNavigation} style={styles.closeCircleBtn}
                  accessibilityRole="button" accessibilityLabel={confirmPhrases.confirmNo}>
                  <X size={16} color={confirmColors.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* C. ACTIVE NAVIGATION: STEPS + LANDMARKS DRAWER + TRIP FOOTER */}
          {isNavigating && navigation.route && navigation.selectedPlace && (
            <View style={styles.sheetCard}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${Math.round(progressFraction * 100)}%` }]} />
              </View>

              <View style={styles.tripFooterRow}>
                <View style={styles.tripMetricsCol}>
                  <View style={styles.tripMetricsTop}>
                    <Text style={styles.tripEtaText}>{formatNavDuration(remainingSeconds)}</Text>
                    <Text style={styles.tripDot}>•</Text>
                    <Text style={styles.tripDistanceText}>{formatNavDistance(remainingMeters)}</Text>
                    {etaClock ? (
                      <>
                        <Text style={styles.tripDot}>•</Text>
                        <Text style={styles.tripClockText}>{etaClock}</Text>
                      </>
                    ) : null}
                  </View>
                  <Text style={styles.tripDestText} numberOfLines={1}>
                    {navigation.selectedPlace.name}
                    {accuracyMeters !== null ? ` • GPS ±${accuracyMeters}m` : ''}
                  </Text>
                </View>

                <View style={styles.tripActionsRow}>
                  <TouchableOpacity
                    style={[styles.stepsToggleBtn, showSteps && styles.stepsToggleBtnActive]}
                    onPress={() => {
                      triggerSelectionHaptic();
                      setShowSteps((prev) => !prev);
                    }}
                    accessibilityLabel="Toggle turn-by-turn directions list"
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showSteps }}
                  >
                    <List size={15} color={showSteps ? '#FFFFFF' : '#2563EB'} />
                    <Text style={[styles.stepsToggleText, showSteps && styles.stepsToggleTextActive]}>
                      Steps ({routeSteps.length})
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.endNavBtn}
                    onPress={() => {
                      triggerActionHaptic();
                      setShowSteps(false);
                      cancelNavigation();
                    }}
                    accessibilityLabel="End navigation"
                    accessibilityRole="button"
                  >
                    <Text style={styles.endNavText}>End</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {showSteps && (
                <View style={styles.stepsContent}>
                  <View style={styles.sheetHeaderRow}>
                    <Text style={styles.sheetTitle}>TURN-BY-TURN & LANDMARKS</Text>
                    <TouchableOpacity style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Close route steps" onPress={() => setShowSteps(false)}>
                      <Text style={styles.hideStepsText}>Hide</Text>
                    </TouchableOpacity>
                  </View>
                  {routeLandmarks.length > 0 && (
                    <View style={styles.landmarkChipsRow}>
                      {routeLandmarks.slice(0, 5).map((lm) => (
                        <View key={`lm-chip-${lm.id}`} style={styles.landmarkChip}>
                          <Text style={styles.landmarkChipText}>{lm.name}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                  {routeSteps.map((step) => {
                    const isActive = step.status === 'active';
                    const isDone = step.status === 'completed';
                    return (
                      <View
                        key={`step-${step.index}`}
                        style={[
                          styles.stepRow,
                          isActive && styles.stepRowActive,
                          isDone && styles.stepRowDone,
                        ]}
                      >
                        <View style={[styles.stepIconWrap, isActive && styles.stepIconWrapActive]}>
                          <ManeuverIcon
                            type={step.type}
                            instruction={step.instruction}
                            color={isActive ? '#FFFFFF' : '#2563EB'}
                            size={15}
                          />
                        </View>
                        <View style={styles.stepBody}>
                          <Text style={[styles.stepInstruction, isDone && styles.stepInstructionDone]}>
                            {step.instruction}
                          </Text>
                          <Text style={styles.stepMeta}>
                            {step.distanceMeters > 0 ? formatNavDistance(step.distanceMeters) : 'Destination'}
                            {step.durationSeconds > 0 ? ` • ${formatNavDuration(step.durationSeconds)}` : ''}
                            {isActive ? ' • CURRENT' : ''}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}

          {/* D. ARRIVED BANNER */}
          {isArrived && navigation.selectedPlace && (
            <View style={styles.arrivedCard}>
              <CheckCircle2 size={24} color="#FFFFFF" />
              <View style={styles.placeTextCol} accessible accessibilityLiveRegion="polite">
                <Text style={styles.arrivedTitle}>{navigation.selectedPlace.name}</Text>
                <Text style={styles.arrivedSub}>End of the mapped route. Please verify the entrance.</Text>
              </View>
              <TouchableOpacity
                style={styles.arrivedDoneBtn}
                onPress={() => {
                  triggerActionHaptic();
                  setQueryText('');
                  cancelNavigation();
                }}
                accessibilityLabel="Finish navigation"
                accessibilityRole="button"
              >
                <Text style={styles.arrivedDoneText}>Done</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fullScreenRoot: { flex: 1, minHeight: 0 },
  mapBackdrop: {
    flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: '#E6EDE5',
  },
  topScroll: { flexGrow: 0, flexShrink: 1, maxHeight: '62%' },
  topScrollWithSheet: { maxHeight: '30%' },
  topOverlay: {
    width: '100%', maxWidth: 600, alignSelf: 'center',
    paddingHorizontal: 12, paddingTop: 4, paddingBottom: 8, gap: 8,
  },
  searchStack: { gap: 6, paddingHorizontal: 2 },
  darkText: { color: '#F5F7F0' },
  darkMuted: { color: '#C3D1C9' },
  searchPill: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF',
    borderRadius: 20, paddingLeft: 14, paddingRight: 5,
    minHeight: 58, gap: 6, borderWidth: 1, borderColor: '#CBDACD',
    shadowColor: '#113B31', shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1, shadowRadius: 7, elevation: 3,
  },
  searchInput: {
    flex: 1, minWidth: 0, color: '#122F29', fontSize: 16, fontWeight: '600', paddingVertical: 10,
  },
  iconBtn: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  micBtn: {
    width: 46, height: 46, borderRadius: 16, backgroundColor: '#E4F0E6',
    alignItems: 'center', justifyContent: 'center',
  },
  micBtnActive: { backgroundColor: '#BE3449' },
  goSearchBtn: {
    width: 46, height: 46, borderRadius: 16, backgroundColor: '#153E35',
    alignItems: 'center', justifyContent: 'center',
  },
  originRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  originChip: {
    flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center',
    gap: 7, paddingHorizontal: 6,
  },
  originChipText: { color: '#143F34', fontSize: 14, fontWeight: '800' },
  originStatus: { color: '#51685F', fontWeight: '600', fontSize: 12, marginTop: 2 },
  customOriginDot: { backgroundColor: '#16A34A' },
  nearbyChip: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    minHeight: 44, maxWidth: '40%', gap: 5, backgroundColor: '#E3EDE2',
    borderRadius: 16, paddingHorizontal: 10,
  },
  nearbyChipActive: { backgroundColor: '#153E35' },
  nearbyChipText: { color: '#153E35', fontSize: 13, fontWeight: '800', flexShrink: 1 },
  nearbyChipTextActive: { color: '#FFFFFF' },
  muteSmallBtn: {
    width: 44, height: 44, borderRadius: 16, backgroundColor: '#FFFFFF',
    borderWidth: 1, borderColor: '#CFDBC9', alignItems: 'center', justifyContent: 'center',
  },
  muteSmallBtnActive: { backgroundColor: '#A53930', borderColor: '#A53930' },
  originPickerCard: {
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 10,
    gap: 8,
  },
  originInputRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  originInput: {
    minWidth: 0, flexBasis: 120, flexGrow: 1, flexShrink: 1,
    minHeight: 46,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '600',
  },
  originSearchBtn: {
    backgroundColor: '#153E35',
    paddingHorizontal: 11,
    minHeight: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  originSearchText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  useGpsBtn: {
    backgroundColor: '#E4ECE2',
    paddingHorizontal: 10,
    minHeight: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  useGpsText: {
    color: '#153E35',
    fontSize: 12,
    fontWeight: '800',
  },
  originCandidateRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  originCandidateText: {
    flex: 1,
    color: '#0F172A',
    fontSize: 12.5,
    fontWeight: '700',
  },
  liveBlueDot: {
    width: 12, height: 12, borderRadius: 6, backgroundColor: '#2563EB',
    borderWidth: 2, borderColor: '#DDEBFF',
  },
  liveGrayDot: { backgroundColor: '#7A887E', borderColor: '#D4DDD4' },
  travelChips: {
    flexDirection: 'row', alignItems: 'stretch', gap: 3, backgroundColor: '#E6ECE3',
    padding: 4, borderRadius: 18,
  },
  travelChip: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 5, paddingHorizontal: 3, minHeight: 44, borderRadius: 15,
  },
  travelChipActive: { backgroundColor: '#153E35' },
  travelChipText: { flexShrink: 1, color: '#25443B', fontSize: 13, fontWeight: '800', textAlign: 'center' },
  travelChipTextActive: { color: '#FFFFFF' },
  turnBannerStack: {
    gap: 6,
  },
  turnBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#153E35',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 10,
  },
  turnIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  turnTextGroup: {
    minWidth: 0,
    flex: 1,
  },
  turnDistanceText: {
    color: '#D1FAE5',
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  turnInstructionText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
    lineHeight: 19,
  },
  speakBtn: {
    width: 44,
    height: 44,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  speakBtnMuted: {
    backgroundColor: '#D9533F',
  },
  thenTurnStrip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
    elevation: 5,
    maxWidth: '92%',
  },
  thenTurnLabel: {
    color: '#FFFFFF',
    backgroundColor: '#153E35',
    fontSize: 9.5,
    fontWeight: '900',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
    overflow: 'hidden',
    letterSpacing: 0.5,
  },
  thenTurnText: {
    flexShrink: 1,
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '700',
  },
  quickNearbyRow: { gap: 8, paddingVertical: 1 },
  quickNearbyChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44,
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D3DFD1',
    borderRadius: 22, paddingHorizontal: 13,
  },
  quickNearbyText: { color: '#244538', fontSize: 13, fontWeight: '700' },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  errorText: {
    flex: 1,
    color: '#991B1B',
    fontSize: 12,
    fontWeight: '700',
  },
  weakGpsPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(245, 158, 11, 0.95)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  weakGpsText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  mapFloatingControls: {
    position: 'absolute', bottom: 32, left: 10, right: 10,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6,
  },
  tightControls: { bottom: 0 },
  verticalToolbar: { flexDirection: 'column' },
  mapActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  mapToolbar: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF',
    padding: 3, borderRadius: 21, shadowColor: '#153E35', shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18, shadowRadius: 7, elevation: 5, flexShrink: 1,
  },
  mapFab: {
    width: ACCESSIBILITY.minTouchTargetSize, height: ACCESSIBILITY.minTouchTargetSize,
    borderRadius: 18, flexShrink: 1, alignItems: 'center', justifyContent: 'center',
  },
  mapFabActive: { backgroundColor: '#2563EB' },
  talk: { backgroundColor: '#153E35', borderRadius: 30, paddingBottom: 5, width: 76 },
  compactTalk: { width: 52, paddingBottom: 0, backgroundColor: 'transparent' },
  sheetScroll: { flexGrow: 0, flexShrink: 1, maxHeight: '43%' },
  bottomSheetWrapper: {
    paddingHorizontal: 10, paddingVertical: 8, alignItems: 'center',
  },
  sheetCard: {
    width: '100%',
    maxWidth: 540,
    backgroundColor: 'rgba(255, 255, 255, 0.97)',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 10,
    gap: 9,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sheetTitle: {
    flexShrink: 1,
    color: '#153E35',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  categoryScroll: {
    gap: 6,
    paddingVertical: 2,
  },
  categoryPill: {
    minHeight: 44, justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  categoryPillActive: {
    backgroundColor: '#153E35',
    borderColor: '#153E35',
  },
  categoryPillText: {
    color: '#0F172A',
    fontSize: 11.5,
    fontWeight: '800',
  },
  categoryPillTextActive: {
    color: '#FFFFFF',
  },
  closestPicksRow: {
    gap: 6,
    paddingBottom: 4,
  },
  closestPickChip: {
    minHeight: 44, justifyContent: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  closestPickChipActive: {
    backgroundColor: '#153E35',
    borderColor: '#153E35',
  },
  closestPickText: {
    color: '#065F46',
    fontSize: 10.5,
    fontWeight: '800',
  },
  closestPickTextActive: {
    color: '#FFFFFF',
  },
  facilityNameRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nearestBadge: {
    backgroundColor: '#DCFCE7',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  nearestBadgeText: {
    color: '#15803D',
    fontSize: 9,
    fontWeight: '900',
  },
  facilityAreaText: {
    color: '#64748B',
    fontSize: 10.5,
    fontWeight: '600',
  },
  facilitiesList: {
    gap: 7,
  },
  facilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 9,
    gap: 9,
  },
  facilityRowSelected: {
    borderColor: '#153E35',
    backgroundColor: '#F0FDF4',
  },
  facilityBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#0F766E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walkHereBtn: {
    minHeight: 44, justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#153E35',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  emptyFacilityText: {
    color: '#475569',
    fontSize: 12.5,
    fontWeight: '600',
    paddingVertical: 8,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 9,
    gap: 10,
  },
  placeIndexBadge: {
    minWidth: 30,
    minHeight: 30,
    borderRadius: 16,
    backgroundColor: '#93540D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeIndexText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  placeTextCol: {
    minWidth: 0,
    flex: 1,
  },
  placeName: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '800',
  },
  placeMeta: {
    color: '#475569',
    fontSize: 11.5,
    fontWeight: '600',
  },
  routesBtnPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#153E35',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  routesBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  destTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  closeCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingRoutesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  loadingRoutesText: {
    flexShrink: 1,
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
  },
  progressTrack: {
    height: 4,
    backgroundColor: '#E2E8F0',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#16A34A',
    borderRadius: 2,
  },
  previewActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  cancelActionBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
  },
  cancelActionText: {
    textAlign: 'center',
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '800',
  },
  startActionBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#153E35',
  },
  startActionText: {
    textAlign: 'center', flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
  },
  stepsContent: {
    gap: 7,
    paddingBottom: 6,
  },
  hideStepsText: {
    color: '#153E35',
    fontSize: 12,
    fontWeight: '800',
  },
  landmarkChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  landmarkChip: {
    maxWidth: '100%',
    backgroundColor: '#F3E8FF',
    borderWidth: 1,
    borderColor: '#D8B4FE',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  landmarkChipText: {
    color: '#6B21A8',
    fontSize: 11,
    fontWeight: '800',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 9,
  },
  stepRowActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  stepRowDone: {
    opacity: 0.55,
  },
  stepIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepIconWrapActive: {
    backgroundColor: '#2563EB',
  },
  stepBody: {
    flex: 1,
  },
  stepInstruction: {
    color: '#0F172A',
    fontSize: 12.5,
    fontWeight: '700',
  },
  stepInstructionDone: {
    color: '#64748B',
  },
  stepMeta: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  tripFooterRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tripMetricsCol: {
    flexGrow: 1, flexShrink: 1, flexBasis: 154,
  },
  tripMetricsTop: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  tripEtaText: {
    color: '#15803D',
    fontSize: 16,
    fontWeight: '900',
  },
  tripDot: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '900',
  },
  tripDistanceText: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '800',
  },
  tripClockText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  tripDestText: {
    color: '#475569',
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  tripActionsRow: {
    marginLeft: 'auto', flexWrap: 'wrap', maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepsToggleBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  stepsToggleBtnActive: {
    backgroundColor: '#2563EB',
  },
  stepsToggleText: {
    color: '#2563EB',
    fontSize: 11.5,
    fontWeight: '900',
  },
  stepsToggleTextActive: {
    color: '#FFFFFF',
  },
  endNavBtn: {
    minHeight: 44, justifyContent: 'center',
    backgroundColor: '#E11D48',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
  },
  endNavText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  arrivedCard: {
    width: '100%',
    maxWidth: 540,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#16A34A',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 10,
  },
  arrivedTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  arrivedSub: {
    color: '#DCFCE7',
    fontSize: 11.5,
    fontWeight: '600',
  },
  arrivedDoneBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
  },
  arrivedDoneText: {
    color: '#166534',
    fontSize: 12.5,
    fontWeight: '900',
  },
  unavailable: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    backgroundColor: '#E2E8F0',
  },
  unavailableText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
});
