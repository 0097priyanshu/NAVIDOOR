import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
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
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native';
import { createInteractiveMapModel } from '../../services/navigation/mapModel';
import { FACILITY_CATEGORIES, type NearbyFacility } from '../../services/navigation/nearbyFacilities';
import { searchPlaces, type PlaceResult } from '../../services/navigation/placeSearch';
import type { RouteOption, TravelMode } from '../../services/navigation/routeService';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FOOTER_NAV_BASE_HEIGHT } from './RotatingAIModeWheel';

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
  { id: 'pedestrian', label: 'Walk', icon: (active) => <Footprints size={14} color={active ? '#FFFFFF' : '#0F172A'} /> },
  { id: 'bicycle', label: 'Cycle', icon: (active) => <Bike size={14} color={active ? '#FFFFFF' : '#0F172A'} /> },
  { id: 'auto', label: 'Drive', icon: (active) => <Car size={14} color={active ? '#FFFFFF' : '#0F172A'} /> },
];

const TOP_OVERLAY_OFFSET = Platform.OS === 'ios' ? 104 : (Platform.OS === 'android' ? 88 : 68);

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
  const routeOptions = useNavidoorStore((state) => state.routeOptions);
  const selectedRouteOptionId = useNavidoorStore((state) => state.selectedRouteOptionId);
  const isLoadingRouteOptions = useNavidoorStore((state) => state.isLoadingRouteOptions);
  const selectRouteOption = useNavidoorStore((state) => state.selectRouteOption);
  const voiceState = useNavidoorStore((state) => state.voiceState);
  const voiceSearchPending = useNavidoorStore((state) => state.voiceSearchForNavigationPending);
  const startNavigationVoiceSearch = useNavidoorStore((state) => state.startNavigationVoiceSearch);
  const liveUserPosition = useNavidoorStore((state) => state.liveUserPosition);
  const liveUserAddress = useNavidoorStore((state) => state.liveUserAddress);
  const navigationError = useNavidoorStore((state) => state.navigationError);
  const setNavigationError = useNavidoorStore((state) => state.setNavigationError);
  const searchNavigationDestination = useNavidoorStore((state) => state.searchNavigationDestination);
  const selectNavigationPlace = useNavidoorStore((state) => state.selectNavigationPlace);
  const confirmNavigationRoute = useNavidoorStore((state) => state.confirmNavigationRoute);
  const cancelNavigation = useNavidoorStore((state) => state.cancelNavigation);
  const repeatNavigationInstruction = useNavidoorStore((state) => state.repeatNavigationInstruction);

  const [queryText, setQueryText] = useState('');
  const [showOriginPicker, setShowOriginPicker] = useState(false);
  const [originQuery, setOriginQuery] = useState('');
  const [originCandidates, setOriginCandidates] = useState<PlaceResult[]>([]);
  const [isSearchingOrigin, setIsSearchingOrigin] = useState(false);
  const [followUser, setFollowUser] = useState(true);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [fitRouteSignal, setFitRouteSignal] = useState(0);
  const [zoomDeltaSignal, setZoomDeltaSignal] = useState<{ nonce: number; delta: 1 | -1 }>({ nonce: 0, delta: 1 });
  const [showSteps, setShowSteps] = useState(false);

  const insets = useSafeAreaInsets();
  const footerTotalHeight = FOOTER_NAV_BASE_HEIGHT + Math.max(insets.bottom, Platform.OS === 'web' ? 6 : 8);

  const mapModel = useMemo(
    () =>
      createInteractiveMapModel(
        navigation,
        liveUserPosition
          ? { lat: liveUserPosition.lat, lon: liveUserPosition.lon, heading: liveUserPosition.heading }
          : null,
        routeOptions,
        selectedRouteOptionId,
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
      routeOptions,
      selectedRouteOptionId,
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

  if (activeMode !== 'navigate') return null;

  const isArrived = navigation.status === 'ARRIVED';
  const isSearching = navigation.status === 'SEARCHING';
  const isRouting = navigation.status === 'ROUTING';
  const isChoosing = navigation.status === 'CHOOSING';
  const isConfirming = navigation.status === 'CONFIRMING';
  const isVoiceSearchListening = voiceSearchPending && voiceState === 'listening';

  const selectedRoutePreview: RouteOption | null =
    routeOptions.find((r) => r.id === selectedRouteOptionId) || routeOptions[0] || null;
  const activeRoute = navigation.route || selectedRoutePreview;
  const routeLandmarks = activeRoute?.landmarks || [];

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
      const anchor = liveUserPosition
        ? { lat: liveUserPosition.lat, lon: liveUserPosition.lon }
        : { lat: 28.6139, lon: 77.209 };
      const results = await searchPlaces(trimmed, anchor, { radiusMeters: 50000 });
      setOriginCandidates(results);
      if (results.length === 0) {
        setNavigationError(`No starting point found matching "${trimmed}".`);
      }
    } catch (err) {
      setNavigationError(err instanceof Error ? err.message : 'Could not search starting point.');
    } finally {
      setIsSearchingOrigin(false);
    }
  };

  const handleRecenter = () => {
    triggerActionHaptic();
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
  const isWeakGps = accuracyMeters !== null && accuracyMeters > 20;
  const hasRouteSheet = isChoosing || isConfirming || isRouting || isNavigating || isArrived;
  const hasBottomSheet = hasRouteSheet || showFacilitiesSheet;

  return (
    <View style={styles.fullScreenRoot} pointerEvents="box-none" accessibilityLabel="Full screen map navigation">
      {/* FULL-SCREEN INTERACTIVE MAP BACKGROUND */}
      <View style={styles.mapBackdrop} pointerEvents="auto">
        <MapErrorBoundary>
          <NavigationMapView
            model={mapModel}
            followUser={followUser}
            recenterSignal={recenterSignal}
            fitRouteSignal={fitRouteSignal}
            zoomDeltaSignal={zoomDeltaSignal}
            onSelectCandidate={(idx) => selectNavigationPlace(idx, false)}
            onSelectRoute={(routeId) => selectRouteOption(routeId)}
            onSelectFacility={handleSelectFacilityPin}
          />
        </MapErrorBoundary>
      </View>

      {/* TOP FLOATING MOBILE-FIRST NAVIGATION HEADER */}
      <View style={styles.topOverlay} pointerEvents="box-none">
        {isNavigating && nextTurn ? (
          <View style={styles.turnBannerStack}>
            <View
              style={styles.turnBanner}
              accessible
              accessibilityLiveRegion="polite"
              accessibilityLabel={`${nextTurn.distanceToTurnMeters <= 5 ? 'Now' : `In ${formatNavDistance(nextTurn.distanceToTurnMeters)}`}, ${nextTurn.instruction}`}
            >
              <View style={styles.turnIconCircle}>
                <ManeuverIcon type={nextTurn.maneuverType} instruction={nextTurn.instruction} color="#FFFFFF" size={24} />
              </View>
              <View style={styles.turnTextGroup}>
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
              <Search size={18} color="#153E35" />
              <TextInput
                style={styles.searchInput}
                value={queryText}
                onChangeText={setQueryText}
                placeholder="Search destination or place"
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
                <Mic size={17} color={isVoiceSearchListening ? '#FFFFFF' : '#153E35'} />
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.goSearchBtn, !queryText.trim() && styles.goSearchBtnDisabled]}
                onPress={handleSubmitSearch}
                disabled={!queryText.trim() || isSearching}
                accessibilityLabel="Search destination"
                accessibilityRole="button"
              >
                {isSearching ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Navigation size={15} color="#FFFFFF" />
                )}
              </TouchableOpacity>
            </View>

            {/* Starting Point Selector Row */}
            <View style={styles.originRow}>
              <TouchableOpacity
                style={styles.originChip}
                onPress={() => {
                  triggerSelectionHaptic();
                  setShowOriginPicker((prev) => !prev);
                }}
                accessibilityLabel="Choose starting point"
                accessibilityRole="button"
              >
                <View style={[styles.liveBlueDot, navigationOriginMode === 'custom' && styles.customOriginDot]} />
                <Text style={styles.originChipText} numberOfLines={1}>
                  From:{' '}
                  {navigationOriginMode === 'custom' && customOriginPlace
                    ? customOriginPlace.name
                    : liveUserAddress
                      ? `${liveUserAddress} (GPS)`
                      : 'Current GPS Location'}
                </Text>
                <Text style={styles.originActionLabel}>{showOriginPicker ? 'Close' : 'Change'}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.nearbyChip, showFacilitiesSheet && styles.nearbyChipActive]}
                onPress={() => {
                  triggerSelectionHaptic();
                  if (showFacilitiesSheet) {
                    setShowFacilitiesSheet(false);
                  } else {
                    void loadNearbyFacilities(selectedFacilityCategory);
                  }
                }}
                accessibilityLabel="Search nearby facilities"
                accessibilityRole="button"
              >
                <MapPin size={14} color={showFacilitiesSheet ? '#FFFFFF' : '#153E35'} />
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

            {/* Expandable Starting Point Picker */}
            {showOriginPicker && (
              <View style={styles.originPickerCard}>
                <View style={styles.originInputRow}>
                  <TextInput
                    style={styles.originInput}
                    value={originQuery}
                    onChangeText={setOriginQuery}
                    placeholder="Enter starting address or landmark..."
                    placeholderTextColor="#64748B"
                    returnKeyType="search"
                    onSubmitEditing={() => void handleSearchOrigin()}
                  />
                  <TouchableOpacity
                    style={styles.originSearchBtn}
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

            {/* Context Bar: Live Position Pill & Travel Mode Selector */}
            <View style={styles.contextRow} pointerEvents="box-none">
              <View style={styles.locationChip}>
                <View style={[styles.liveBlueDot, !liveUserPosition && styles.liveGrayDot]} />
                <Text style={styles.locationChipText} numberOfLines={1}>
                  {isVoiceSearchListening
                    ? 'Listening for destination...'
                    : liveUserPosition
                      ? `${liveUserPosition.lat.toFixed(4)}, ${liveUserPosition.lon.toFixed(4)}${accuracyMeters !== null ? ` (±${accuracyMeters}m)` : ''}`
                      : 'Locating GPS...'}
                </Text>
              </View>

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
            </View>

            {/* One-Tap Quick Nearby Categories when map is idle */}
            {!hasBottomSheet && !showOriginPicker && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickNearbyRow}
              >
                {FACILITY_CATEGORIES.filter((cat) => cat.id !== 'all').slice(0, 7).map((cat) => (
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
                    <MapPin size={12} color="#153E35" />
                    <Text style={styles.quickNearbyText}>{cat.shortLabel}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        )}

        {navigationError && (
          <View style={styles.errorBanner} accessibilityLiveRegion="assertive" accessible accessibilityRole="alert">
            <AlertTriangle size={15} color="#B91C1C" />
            <Text style={styles.errorText} numberOfLines={2}>{navigationError}</Text>
            <TouchableOpacity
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

        {isNavigating && isWeakGps && (
          <View style={styles.weakGpsPill} pointerEvents="none" accessibilityLiveRegion="assertive" accessible>
            <Text style={styles.weakGpsText}>Weak GPS signal (±{accuracyMeters}m)</Text>
          </View>
        )}
      </View>

      {/* FLOATING MAP ACTION BUTTONS (ZOOM +/-, RECENTER, FIT ROUTE) */}
      <View
        style={[
          styles.mapFloatingControls,
          { bottom: footerTotalHeight + (hasBottomSheet ? (showSteps ? 420 : 255) : 92) },
        ]}
        pointerEvents="box-none"
      >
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
        <TouchableOpacity
          style={[styles.mapFab, followUser && styles.mapFabActive]}
          onPress={handleRecenter}
          accessibilityLabel="Center map on my live location"
          accessibilityRole="button"
        >
          <LocateFixed size={20} color={followUser ? '#FFFFFF' : '#2563EB'} />
        </TouchableOpacity>
        {(isNavigating || routeOptions.length > 0 || nearbyFacilities.length > 0) && (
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

      {/* BOTTOM FLOATING MOBILE-FIRST INTERACTION SHEET */}
      {hasBottomSheet && (
        <View style={[styles.bottomSheetWrapper, { bottom: footerTotalHeight + 10 }]} pointerEvents="box-none">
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

                  <ScrollView style={styles.facilitiesScroll} contentContainerStyle={styles.facilitiesList}>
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
                            accessibilityHint="Starts walking route calculation to this facility"
                            accessibilityRole="button"
                          >
                            <Navigation size={13} color="#FFFFFF" />
                            <Text style={styles.routesBtnText}>Walk</Text>
                          </TouchableOpacity>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </>
              )}
            </View>
          )}

          {/* A. PLACE SELECTION LIST (CHOOSING) */}
          {isChoosing && navigation.places.length > 0 && (
            <View style={styles.sheetCard}>
              <View style={styles.sheetHeaderRow}>
                <Text style={styles.sheetTitle}>CHOOSE DESTINATION ({navigation.places.length})</Text>
                <TouchableOpacity onPress={cancelNavigation} accessibilityLabel="Close destination list">
                  <X size={18} color="#475569" />
                </TouchableOpacity>
              </View>
              {navigation.places.map((place, index) => (
                <TouchableOpacity
                  key={place.id}
                  style={styles.placeRow}
                  onPress={() => {
                    triggerActionHaptic();
                    unlockWebSpeech();
                    selectNavigationPlace(index + 1, false);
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

          {/* B. MULTIPLE ROUTE SUGGESTIONS + SAFETY & LANDMARK PREVIEW */}
          {(isConfirming || isRouting) && navigation.selectedPlace && (
            <View style={styles.sheetCard}>
              <View style={styles.sheetHeaderRow}>
                <View style={styles.destTitleGroup}>
                  <MapPin size={17} color="#DC2626" />
                  <View style={styles.placeTextCol}>
                    <Text style={styles.placeName} numberOfLines={1}>{navigation.selectedPlace.name}</Text>
                    <Text style={styles.placeMeta} numberOfLines={1}>
                      {navigation.selectedPlace.area ? `${navigation.selectedPlace.area} • ` : ''}
                      {formatNavDistance(navigation.selectedPlace.distanceMeters)} straight-line
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={cancelNavigation}
                  style={styles.closeCircleBtn}
                  accessibilityLabel="Cancel route preview"
                >
                  <X size={16} color="#475569" />
                </TouchableOpacity>
              </View>

              {isLoadingRouteOptions ? (
                <View style={styles.loadingRoutesRow}>
                  <ActivityIndicator size="small" color="#153E35" />
                  <Text style={styles.loadingRoutesText}>Finding safe pedestrian routes...</Text>
                </View>
              ) : routeOptions.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.routesScrollContent}
                >
                  {routeOptions.map((option) => {
                    const isSelected = option.id === (selectedRoutePreview?.id || '');
                    const primaryTag = option.tags[0] || 'Route';
                    const isFastest = option.tags.includes('Fastest');
                    const isShortest = option.tags.includes('Shortest');
                    return (
                      <TouchableOpacity
                        key={option.id}
                        style={[styles.routeOptionCard, isSelected && styles.routeOptionCardSelected]}
                        onPress={() => {
                          triggerSelectionHaptic();
                          selectRouteOption(option.id);
                        }}
                        accessibilityLabel={`${primaryTag} route, ${formatNavDuration(option.durationSeconds)}, ${formatNavDistance(option.distanceMeters)}, ${option.summaryLabel}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                      >
                        <View style={styles.routeTagRow}>
                          <View
                            style={[
                              styles.routeTagBadge,
                              isFastest
                                ? styles.tagFastest
                                : isShortest
                                  ? styles.tagShortest
                                  : styles.tagAlt,
                            ]}
                          >
                            <Text style={styles.routeTagText}>
                              {option.tags.join(' • ')}
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.routeTimeText, isSelected && styles.routeTimeTextSelected]}>
                          {formatNavDuration(option.durationSeconds)}
                        </Text>
                        <Text style={styles.routeDistText}>
                          {formatNavDistance(option.distanceMeters)}
                        </Text>
                        <Text style={styles.routeViaText} numberOfLines={1}>
                          {option.summaryLabel}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              ) : null}

              {routeLandmarks.length > 0 && (
                <View style={styles.previewLandmarksWrap}>
                  <Text style={styles.previewLandmarksLabel}>Via landmarks:</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.landmarkChipsRow}>
                    {routeLandmarks.slice(0, 4).map((lm) => (
                      <View key={`prev-lm-${lm.id}`} style={styles.landmarkChip}>
                        <Text style={styles.landmarkChipText}>{lm.name}</Text>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}

              <View style={styles.previewActionRow}>
                <TouchableOpacity
                  style={styles.cancelActionBtn}
                  onPress={cancelNavigation}
                  accessibilityLabel="Cancel destination"
                >
                  <Text style={styles.cancelActionText}>Back</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.startActionBtn}
                  onPress={() => {
                    unlockWebSpeech();
                    confirmNavigationRoute();
                  }}
                  disabled={isRouting || isLoadingRouteOptions}
                  accessibilityLabel="Start navigation on selected route"
                >
                  {isRouting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Navigation size={15} color="#FFFFFF" />
                      <Text style={styles.startActionText}>
                        {travelMode === 'bicycle'
                          ? 'Start Cycling'
                          : travelMode === 'auto'
                            ? 'Start Driving'
                            : 'Start Walking'}
                        {selectedRoutePreview ? ` (${formatNavDuration(selectedRoutePreview.durationSeconds)})` : ''}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* C. ACTIVE NAVIGATION: STEPS + LANDMARKS DRAWER + TRIP FOOTER */}
          {isNavigating && navigation.route && navigation.selectedPlace && (
            <View style={styles.sheetCard}>
              {showSteps && (
                <ScrollView style={styles.stepsScroll} contentContainerStyle={styles.stepsContent}>
                  <View style={styles.sheetHeaderRow}>
                    <Text style={styles.sheetTitle}>TURN-BY-TURN & LANDMARKS</Text>
                    <TouchableOpacity onPress={() => setShowSteps(false)}>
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
                </ScrollView>
              )}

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
            </View>
          )}

          {/* D. ARRIVED BANNER */}
          {isArrived && navigation.selectedPlace && (
            <View style={styles.arrivedCard} accessibilityLiveRegion="assertive" accessible>
              <CheckCircle2 size={24} color="#FFFFFF" />
              <View style={styles.placeTextCol}>
                <Text style={styles.arrivedTitle}>Arrived at {navigation.selectedPlace.name}</Text>
                <Text style={styles.arrivedSub}>You have reached your destination.</Text>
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
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fullScreenRoot: {
    ...StyleSheet.absoluteFill,
    zIndex: 22,
    elevation: 22,
  },
  mapBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  topOverlay: {
    position: 'absolute',
    top: TOP_OVERLAY_OFFSET,
    left: 14,
    right: 14,
    zIndex: 25,
    gap: 8,
  },
  searchStack: {
    gap: 7,
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 28,
    paddingLeft: 14,
    paddingRight: 6,
    height: 48,
    gap: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 8,
  },
  searchInput: {
    flex: 1,
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 6,
  },
  iconBtn: {
    padding: 4,
  },
  micBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#E4ECE2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micBtnActive: {
    backgroundColor: '#E11D48',
  },
  goSearchBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#153E35',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goSearchBtnDisabled: {
    backgroundColor: '#94A3B8',
  },
  originRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  originChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  originChipText: {
    flex: 1,
    color: '#0F172A',
    fontSize: 11.5,
    fontWeight: '700',
  },
  originActionLabel: {
    color: '#153E35',
    fontSize: 11.5,
    fontWeight: '900',
  },
  customOriginDot: {
    backgroundColor: '#16A34A',
  },
  nearbyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E4ECE2',
    borderWidth: 1,
    borderColor: '#C7D6C4',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 18,
  },
  nearbyChipActive: {
    backgroundColor: '#153E35',
    borderColor: '#153E35',
  },
  nearbyChipText: {
    color: '#153E35',
    fontSize: 12,
    fontWeight: '800',
  },
  nearbyChipTextActive: {
    color: '#FFFFFF',
  },
  muteSmallBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  muteSmallBtnActive: {
    backgroundColor: '#D9533F',
    borderColor: '#D9533F',
  },
  originPickerCard: {
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 10,
    gap: 8,
  },
  originInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  originInput: {
    flex: 1,
    height: 38,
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
    height: 38,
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
    height: 38,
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
  contextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  locationChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  liveBlueDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#2563EB',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  liveGrayDot: {
    backgroundColor: '#94A3B8',
  },
  locationChipText: {
    flex: 1,
    color: '#1E293B',
    fontSize: 11,
    fontWeight: '700',
  },
  travelChips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    padding: 3,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  travelChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 14,
  },
  travelChipActive: {
    backgroundColor: '#153E35',
  },
  travelChipText: {
    color: '#0F172A',
    fontSize: 11,
    fontWeight: '800',
  },
  travelChipTextActive: {
    color: '#FFFFFF',
  },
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
    width: 36,
    height: 36,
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
  quickNearbyRow: {
    gap: 6,
    paddingVertical: 1,
  },
  quickNearbyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  quickNearbyText: {
    color: '#0F172A',
    fontSize: 11,
    fontWeight: '800',
  },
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
    position: 'absolute',
    right: 14,
    gap: 8,
    zIndex: 24,
  },
  mapFab: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 6,
  },
  mapFabActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  bottomSheetWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    bottom: 84,
    zIndex: 25,
    alignItems: 'center',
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
  facilitiesScroll: {
    maxHeight: 190,
  },
  closestPicksRow: {
    gap: 6,
    paddingBottom: 4,
  },
  closestPickChip: {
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
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeIndexText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  placeTextCol: {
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
    width: 28,
    height: 28,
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
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
  },
  routesScrollContent: {
    gap: 8,
    paddingVertical: 2,
  },
  routeOptionCard: {
    width: 152,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    padding: 10,
    gap: 3,
  },
  routeOptionCardSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: '#2563EB',
  },
  routeTagRow: {
    flexDirection: 'row',
    marginBottom: 2,
  },
  routeTagBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tagFastest: {
    backgroundColor: '#DCFCE7',
  },
  tagShortest: {
    backgroundColor: '#DBEAFE',
  },
  tagAlt: {
    backgroundColor: '#E2E8F0',
  },
  routeTagText: {
    color: '#0F172A',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  routeTimeText: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '900',
  },
  routeTimeTextSelected: {
    color: '#1D4ED8',
  },
  routeDistText: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '700',
  },
  routeViaText: {
    color: '#64748B',
    fontSize: 10.5,
    fontWeight: '600',
  },
  previewLandmarksWrap: {
    gap: 4,
  },
  previewLandmarksLabel: {
    color: '#5B21B6',
    fontSize: 11,
    fontWeight: '800',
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
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
  },
  stepsScroll: {
    maxHeight: 190,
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tripMetricsCol: {
    flex: 1,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepsToggleBtn: {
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
