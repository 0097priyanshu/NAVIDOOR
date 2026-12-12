import { create } from 'zustand';
import { 
  NavMode, 
  VoiceState, 
  ThemeMode, 
  FontScale, 
  DetectedObject, 
  MedicationLogEntry,
  MedicationLogStatus,
  MedicineDoseSlot,
  MedicineInfo, 
  EmergencyContact,
  ContextInsight,
  SupportedLanguageCode,
  OCRCategory,
  OCRLine,
  OCRResult,
  MedicalProfileInfo,
  OcrHistoryEntry
} from '../types';
import { ocrVisionService } from '../services/ocrVisionService';
import { splitIntoReadableChunks } from '../services/ocrReaderHelper';
import { offlineSyncService } from '../services/offlineSyncService';
import { speakAnnouncement, stopSpeech, playObstacleBeep, unlockWebSpeech, playBase64Audio } from '../utils/speechUtils';
import { getTranslation } from '../utils/translations';
import { parseEmergencyCommand, voiceCommandProcessor } from '../services/voiceCommandProcessor';
import { voiceSearchService } from '../services/voiceSearchService';
import { voiceConversationService } from '../services/voiceConversationService';
import * as Haptics from 'expo-haptics';
import { requestTranslation, requestWhisperSTT } from '../services/voiceAssistantBackend';
import { voiceRecordingService } from '../services/voiceRecordingService';
import { socketClient } from '../services/socketClient';
import { yoloVisionService } from '../services/yoloVisionService';
import { familyPairingService } from '../services/familyPairingService';
import { isVoiceExitCommand } from '../utils/voiceExit';
import { parseNavIntent, extractDestinationQuery, NavIntent } from '../services/navigation/navIntent';
import { initialNavigationState, NavigationAction, NavigationState, NavSpeechEffect, reduceNavigation } from '../services/navigation/navMachine';
import { getCurrentFix, LocationCoordinates, LocationFixError, PlaceResult, searchPlaces } from '../services/navigation/placeSearch';
import { NavigationFix, RelativeDirection, createRouteTrackerState, updateRouteTracker } from '../services/navigation/routeTracker';
import { RouteRequestError, RouteOption, TravelMode, requestRouteOptions, requestWalkingRoute } from '../services/navigation/routeService';
import { FacilityCategory, NearbyFacility, fetchNearbyFacilities } from '../services/navigation/nearbyFacilities';
import { announceForScreenReader } from '../utils/accessibilityUtils';
import { buildPersonalizedGreeting } from '../utils/greetingUtils';
import {
  computeEndDateFromDuration,
  getLocalDateKey,
  getLocalTimeKey,
  normalizeTimeString,
} from '../services/medicine/medicineSchedule';
import { discoverBackendUrl } from '../services/voiceAssistantBackend';
import {
  setHapticsEnabled,
  triggerActionHaptic,
  triggerArrivalHaptic,
  triggerRerouteHaptic,
  triggerSuccessHaptic,
  triggerTurnHaptic,
  triggerWarningHaptic,
} from '../utils/hapticUtils';
import * as Location from 'expo-location';

interface NavidoorState {
  // Voice System First
  voiceState: VoiceState;
  setVoiceState: (state: VoiceState) => void;
  continuousVoiceEnabled: boolean;
  setContinuousVoiceEnabled: (enabled: boolean) => void;
  lastAnnouncement: string;
  speak: (text: string, interrupt?: boolean) => Promise<void> | void;
  stopVoice: () => void;
  startVoiceListening: () => Promise<void>;
  stopVoiceListening: () => Promise<void>;
  speechRate: number;
  setSpeechRate: (rate: number) => void;
  isVoiceMuted: boolean;
  setVoiceMuted: (muted: boolean) => void;
  toggleVoiceMute: () => void;
  processVoiceInput: (input: string) => Promise<void>;
  navigationState: NavigationState;
  navigationTravelMode: TravelMode;
  setNavigationTravelMode: (mode: TravelMode) => void;
  navigationOriginMode: 'gps' | 'custom';
  customOriginPlace: PlaceResult | null;
  setCustomOriginPlace: (place: PlaceResult | null) => void;
  useCurrentLocationAsOrigin: () => void;
  nearbyFacilities: NearbyFacility[];
  selectedFacilityCategory: FacilityCategory;
  selectedFacilityId: string | null;
  isLoadingFacilities: boolean;
  facilitiesError: string | null;
  showFacilitiesSheet: boolean;
  setShowFacilitiesSheet: (open: boolean) => void;
  loadNearbyFacilities: (category?: FacilityCategory) => Promise<void>;
  selectFacilityById: (facilityId: string | null) => void;
  navigateToFacility: (facility: NearbyFacility) => void;
  clearNearbyFacilities: () => void;
  routeOptions: RouteOption[];
  selectedRouteOptionId: string | null;
  isLoadingRouteOptions: boolean;
  selectRouteOption: (routeId: string) => void;
  loadRouteOptionsForSelectedPlace: () => Promise<void>;
  voiceSearchForNavigationPending: boolean;
  startNavigationVoiceSearch: () => Promise<void>;
  liveUserPosition: {
    lat: number;
    lon: number;
    accuracy: number | null;
    heading: number | null;
    speed: number | null;
    timestamp: number;
  } | null;
  setLiveUserPosition: (pos: {
    lat: number;
    lon: number;
    accuracy: number | null;
    heading: number | null;
    speed: number | null;
    timestamp: number;
  } | null) => void;
  liveUserAddress: string | null;
  setLiveUserAddress: (address: string | null) => void;
  navigationError: string | null;
  setNavigationError: (error: string | null) => void;
  searchNavigationDestination: (query: string) => void;
  selectNavigationPlace: (index: number, startImmediately?: boolean) => void;
  confirmNavigationRoute: () => void;
  cancelNavigation: () => void;
  repeatNavigationInstruction: () => void;
  dispatchNavigation: (intent: NavIntent) => void;
  updateNavigationFix: (fix: NavigationFix) => void;
  announceInitialDirection: (direction: RelativeDirection | null) => void;
  announceNavigationGpsWeak: () => void;
  syncNavigationLanguage: () => void;
  listenOnceAfterSpeech: boolean;
  consumeListenOnceAfterSpeech: () => boolean;

  // User Profile & Voice Onboarding
  userName: string;
  setUserName: (name: string) => void;
  userPhone: string;
  setUserPhone: (phone: string) => void;
  userLanguage: string;
  setUserLanguage: (lang: string) => void;
  activeLanguageCode: SupportedLanguageCode;
  setActiveLanguageCode: (code: SupportedLanguageCode) => void;
  isFirstTimeUser: boolean;
  setIsFirstTimeUser: (firstTime: boolean) => void;

  // Active Mode & Navigation History
  activeMode: NavMode;
  modeHistory: NavMode[];
  lastVisionMode: 'assist' | 'read' | 'medicine';
  lastNavigateMode: 'navigate' | 'transport' | 'location';
  setActiveMode: (mode: NavMode) => void;
  goBackMode: () => void;
  rotateWheelToMode: (mode: NavMode) => void;
  cycleNextMode: () => void;
  cyclePrevMode: () => void;
  isVoiceLoopActive: boolean;
  setVoiceLoopActive: (active: boolean) => void;
  toggleVoiceLoop: () => void;

  cameraRef: any;
  setCameraRef: (ref: any) => void;
  singleScanHandler: (() => void) | null;
  setSingleScanHandler: (fn: (() => void) | null) => void;
  frameCaptureHandler: ((opts?: { quality?: number; maxWidth?: number }) => Promise<{ base64: string | null; uri: string | null; cleanup?: () => Promise<void> }>) | null;
  setFrameCaptureHandler: (fn: ((opts?: { quality?: number; maxWidth?: number }) => Promise<{ base64: string | null; uri: string | null; cleanup?: () => Promise<void> }>) | null) => void;
  triggerYoloScan: () => void;
  capturedPhotoUri: string | null;
  isCapturedPhotoModalOpen: boolean;
  setIsCapturedPhotoModalOpen: (open: boolean) => void;
  capturePhotoAndAnalyze: () => Promise<void>;
  runLiveYoloScan: () => Promise<void>;

  spatialAudioEnabled: boolean;
  toggleSpatialAudio: () => void;
  hapticFeedbackEnabled: boolean;
  toggleHapticFeedback: () => void;
  screenReaderEnabled: boolean;
  setScreenReaderEnabled: (enabled: boolean) => void;

  currentInsight: ContextInsight;
  setCurrentInsight: (insight: ContextInsight) => void;

  isSimulatedCamera: boolean;
  setSimulatedCamera: (simulated: boolean) => void;
  cameraFacing: 'back' | 'front';
  setCameraFacing: (facing: 'back' | 'front') => void;
  toggleCameraFacing: () => void;
  torchOn: boolean;
  setTorchOn: (on: boolean) => void;
  toggleTorch: () => void;
  isDetectionActive: boolean;
  toggleDetection: () => void;
  detectedObjects: DetectedObject[];
  visionSnapshot: any | null;
  generateSceneDescription: () => void;

  themeMode: ThemeMode;
  setThemeMode: (theme: ThemeMode) => void;
  fontScale: FontScale;
  setFontScale: (scale: FontScale) => void;

  activeReadText: string;
  isReadingAloud: boolean;
  toggleReadAloud: () => void;

  // Module 5 — OCR Reading Assistant State
  ocrLines: OCRLine[];
  ocrSentences: string[];
  ocrSentenceIndex: number;
  isDocumentReaderOpen: boolean;
  setDocumentReaderOpen: (open: boolean) => void;
  detectedOcrCategory: OCRCategory | null;
  ocrStructuredData: any;
  ocrLanguageInfo: OCRResult['languageInfo'];
  isOcrScanning: boolean;
  runOcrScan: (mode?: 'glance' | 'deep', categoryHint?: string, preCapturedBase64?: string) => Promise<void>;
  nextOcrSentence: () => void;
  prevOcrSentence: () => void;
  replayOcrSentence: () => void;
  selectOcrSentence: (index: number) => void;
  clearOcrResults: () => void;

  medicines: MedicineInfo[];
  detectedMedicine: MedicineInfo | null;
  medicineVoiceRemindersEnabled: boolean;
  toggleMedicineVoiceReminders: () => void;
  activeMedicineReminder: MedicineDoseSlot | null;
  setActiveMedicineReminder: (slot: MedicineDoseSlot | null) => void;
  isLoadingMedicines: boolean;
  medicinesError: string | null;
  refreshMedicinesFromBackend: () => Promise<void>;
  addMedicine: (name: string, details?: Partial<MedicineInfo>) => void;
  updateMedicine: (medicineId: string, updates: Partial<MedicineInfo>) => void;
  recordMedicineDose: (
    medicineId: string,
    status: MedicationLogStatus,
    options?: { scheduledDate?: string; scheduledTime?: string; snoozeMinutes?: number; note?: string },
  ) => void;
  confirmMedicineTaken: (medicineId: string) => void;
  deleteMedicine: (medicineId: string) => void;

  // Hybrid Offline Cache & Neon Sync State (Phase 4)
  medicalProfile: MedicalProfileInfo;
  updateMedicalProfile: (profile: Partial<MedicalProfileInfo>) => void;
  ocrHistory: OcrHistoryEntry[];
  isSyncingData: boolean;
  lastSyncedAt: number | null;
  hydrateFromStorageAndBackend: () => Promise<void>;
  refreshOcrHistory: () => Promise<void>;

  isProfileModalOpen: boolean;
  setIsProfileModalOpen: (open: boolean) => void;

  isSosModalOpen: boolean;
  setSosModalOpen: (open: boolean) => void;
  emergencyContacts: EmergencyContact[];
  addEmergencyContact: (contact: Omit<EmergencyContact, 'id'>) => void;
  deleteEmergencyContact: (id: string) => void;
  triggerSosAlert: () => void;

  isFamilyCompanionOpen: boolean;
  setFamilyCompanionOpen: (open: boolean) => void;
  isFamilyQrModalOpen: boolean;
  setIsFamilyQrModalOpen: (open: boolean) => void;
  isFamilyScannerModalOpen: boolean;
  setIsFamilyScannerModalOpen: (open: boolean) => void;
  activePairingConnection: any | null;
  setActivePairingConnection: (conn: any | null) => void;
  disconnectActivePairing: () => Promise<void>;

  isDesignSystemOpen: boolean;
  setDesignSystemOpen: (open: boolean) => void;

  // Family Mode additions
  userRole: 'undecided' | 'navidoor_user' | 'family_member';
  setUserRole: (role: 'undecided' | 'navidoor_user' | 'family_member') => void;
  familyUser: { name: string; phone: string; email?: string; relationship?: string } | null;
  setFamilyUser: (user: any) => void;
  familyConnectedUserPhone: string | null;
  setFamilyConnectedUserPhone: (phone: string | null) => void;
  familyConnectionStatus: 'idle' | 'pending' | 'connected' | 'rejected';
  setFamilyConnectionStatus: (status: 'idle' | 'pending' | 'connected' | 'rejected') => void;
  familyConnectedUserData: any | null;
  setFamilyConnectedUserData: (data: any) => void;
  familyRequests: any[];
  setFamilyRequests: (requests: any[]) => void;
  activeSosAlert: any | null;
  setActiveSosAlert: (alert: any | null) => void;
}

const INITIAL_OBJECTS: DetectedObject[] = [];

const INITIAL_MEDICINES: MedicineInfo[] = [];

const INITIAL_EMERGENCY_CONTACTS: EmergencyContact[] = [
  { id: 'ec-1', name: 'Sunita Sharma', relation: 'Daughter', phone: '+91 98765 43210', isPrimary: true },
];

const INITIAL_MEDICAL_PROFILE: MedicalProfileInfo = {
  bloodGroup: 'O Positive (O+)',
  allergies: ['Penicillin', 'Peanuts'],
  chronicConditions: [],
  primaryPhysician: 'Dr. Smith',
};

const LANGUAGE_DISPLAY_NAMES: Record<string, string> = {
  en: 'English (US)',
  hi: 'Hindi (हिंदी)',
  mr: 'Marathi (मराठी)',
  gu: 'Gujarati (ગુજરાતી)',
  pa: 'Punjabi (ਪੰਜਾਬੀ)',
  bn: 'Bengali (বাংলা)',
  ta: 'Tamil (தமிழ்)',
  te: 'Telugu (తెలుగు)',
  kn: 'Kannada (ಕನ್ನಡ)',
  ml: 'Malayalam (മലയാളം)'
};

const snapshotFromState = (s: any) => ({
  userName: s.userName,
  userPhone: s.userPhone,
  userLanguage: s.userLanguage,
  userRole: s.userRole === 'family_member' ? 'family_member' as const : 'navidoor_user' as const,
  familyUser: s.familyUser || null,
  familyConnectedUserPhone: s.familyConnectedUserPhone || null,
  familyConnectionStatus: s.familyConnectionStatus || 'idle',
  activeLanguageCode: s.activeLanguageCode,
  themeMode: s.themeMode,
  fontScale: s.fontScale,
  speechRate: s.speechRate,
  medicalProfile: s.medicalProfile,
  emergencyContacts: s.emergencyContacts,
  medicines: s.medicines,
  ocrHistory: s.ocrHistory,
});

export const useNavidoorStore = create<NavidoorState>((set, get) => {
  let dispatchNavigationAction: (action: NavigationAction) => void;
  let routeTrackerState = createRouteTrackerState();
  let lastNavigationFix: NavigationFix | null = null;
  const speakNavigation = (effect: NavSpeechEffect) => {
    const store = get();
    let language = store.activeLanguageCode;
    if (effect.key === 'unsupportedLanguage') language = 'en';
    const phrases = getTranslation(language).navigation || getTranslation('en').navigation!;
    const values = effect.values || {};
    let text: string;
    switch (effect.key) {
      case 'noResults': text = phrases.noResults; break;
      case 'searchError': text = phrases.searchError; break;
      case 'locationPermissionDenied': text = phrases.locationPermissionDenied; break;
      case 'locationServicesDisabled': text = phrases.locationServicesDisabled; break;
      case 'locationTimeout': text = phrases.locationTimeout; break;
      case 'locationUnavailable': text = phrases.locationUnavailable; break;
      case 'confirmDestination': text = phrases.confirmDestination(
        values.name || '', values.area || '', Number(values.distanceMeters),
      ); break;
      case 'chooseDestination': {
        const choices = effect.places
          ?.map((place, index) => phrases.placeChoice(index + 1, place.name, place.area, place.distanceMeters))
          .join('; ') || '';
        text = phrases.chooseDestination(choices);
        break;
      }
      case 'routeReady': text = phrases.routeReady(
        values.name || '',
        values.area || '',
        Number(values.distanceMeters),
        Number(values.durationSeconds),
      ); break;
      case 'routeError': text = phrases.routeError; break;
      case 'routeNotFound': text = phrases.routeNotFound; break;
      case 'routeTooLong': text = phrases.routeTooLong; break;
      case 'unsupportedLanguage': text = phrases.unsupportedLanguage; break;
      case 'gpsWeak': text = phrases.gpsWeak; break;
      case 'turnPrompt': text = phrases.turnPrompt(Number(values.stage), values.instruction || ''); break;
      case 'nearDestination': text = phrases.nearDestination; break;
      case 'repeatInstruction': text = phrases.repeatInstruction(values.instruction || ''); break;
      case 'remainingRouteDistance': text = phrases.remainingRouteDistance(Number(values.distanceMeters)); break;
      case 'initialDirection': text = phrases.initialDirection(values.direction || ''); break;
      case 'initialDirectionUnreliable': text = phrases.initialDirectionUnreliable; break;
      case 'distanceUnavailable': text = phrases.distanceUnavailable; break;
      case 'distanceToDestination': text = phrases.distanceToDestination(values.name || '', Number(values.distanceMeters)); break;
      case 'cancelled': text = phrases.cancelled; break;
      case 'rejected': text = phrases.rejected; break;
      case 'selectPrompt': text = phrases.selectPrompt; break;
    }
    const errorKeys = new Set([
      'noResults', 'searchError', 'locationPermissionDenied', 'locationServicesDisabled',
      'locationTimeout', 'locationUnavailable', 'routeError', 'routeNotFound',
      'routeTooLong', 'unsupportedLanguage',
    ]);
    if (errorKeys.has(effect.key)) {
      set({ navigationError: text });
      triggerWarningHaptic();
    } else if (effect.key === 'turnPrompt') {
      triggerTurnHaptic(String(values.instruction || text));
    } else if (effect.key === 'nearDestination') {
      triggerArrivalHaptic();
    } else if (effect.key === 'gpsWeak') {
      triggerRerouteHaptic();
    } else if (effect.key === 'routeReady') {
      triggerSuccessHaptic();
    }
    announceForScreenReader(text);
    const listenOnceAfterSpeech = ['chooseDestination', 'confirmDestination', 'selectPrompt'].includes(effect.key);
    const queuedGuidanceKeys = [
      'routeReady', 'gpsWeak', 'turnPrompt', 'nearDestination', 'repeatInstruction',
      'remainingRouteDistance', 'initialDirection', 'initialDirectionUnreliable', 'cancelled',
    ];
    if (get().isVoiceMuted) {
      set({ lastAnnouncement: text, voiceState: 'idle', listenOnceAfterSpeech: false });
      return;
    }

    if (queuedGuidanceKeys.includes(effect.key)) {
      set({ lastAnnouncement: text, listenOnceAfterSpeech: false });
      void import('../services/continuousVisionManager').then(({ continuousVisionManager }) => {
        if (get().navigationState.lastSpeech === effect) {
          continuousVisionManager.enqueueNavigationPrompt(text);
        }
      }).catch((error: unknown) => {
        console.error('[Navigation] Could not queue spoken guidance:', error);
      });
      return;
    }

    set({ lastAnnouncement: text, voiceState: 'speaking', listenOnceAfterSpeech });
    // Navigation strings are already localized; bypass store.speak's backend translation.
    void speakAnnouncement(text, { rate: store.speechRate, interrupt: true, languageCode: language });
  };

  dispatchNavigationAction = (action: NavigationAction) => {
    if (action.type === 'SET_DESTINATION' || action.type === 'CANCEL' || action.type === 'REJECT') {
      set({
        navigationError: null,
        routeOptions: [],
        selectedRouteOptionId: null,
        isLoadingRouteOptions: false,
      });
    } else if (action.type === 'CONFIRM' || action.type === 'ROUTE_COMPLETE' || action.type === 'SELECT') {
      set({ navigationError: null });
    }
    const previousState = get().navigationState;
    const result = reduceNavigation(previousState, action);
    if (result.state !== previousState) set({ navigationState: result.state });
    if (action.type === 'ROUTE_COMPLETE' && result.state.route === action.route) {
      routeTrackerState = createRouteTrackerState(routeTrackerState.lastRerouteAt);
      if (get().activeMode !== 'navigate') {
        set({ activeMode: 'navigate' });
      }
    }
    if (previousState.status === 'NAVIGATING' && result.state.status !== 'NAVIGATING') {
      routeTrackerState = createRouteTrackerState();
      lastNavigationFix = null;
      void import('../services/continuousVisionManager').then(({ continuousVisionManager }) => {
        continuousVisionManager.clearNavigationPrompts();
      }).catch((error: unknown) => {
        console.error('[Navigation] Could not clear queued guidance:', error);
      });
    }
    if (
      (action.type === 'SEARCH_COMPLETE' || action.type === 'SELECT' || action.type === 'ROUTE_FAILED') &&
      result.state.status === 'CONFIRMING' &&
      result.state.selectedPlace &&
      (previousState.status !== 'CONFIRMING' || previousState.selectedPlace?.id !== result.state.selectedPlace.id)
    ) {
      void get().loadRouteOptionsForSelectedPlace();
    }
    for (const effect of result.effects) {
      if (effect.type === 'speak') speakNavigation(effect);
      else if (effect.type === 'search') {
        void (async () => {
          try {
            const customOrigin = get().navigationOriginMode === 'custom' ? get().customOriginPlace : null;
            const cached = get().liveUserPosition;
            const isFresh = cached && (Date.now() - cached.timestamp) < 15000;
            const location = customOrigin
              ? { lat: customOrigin.lat, lon: customOrigin.lon }
              : isFresh
                ? { lat: cached.lat, lon: cached.lon }
                : await getCurrentFix(Location, Location.Accuracy.Balanced);
            const travelMode = get().navigationTravelMode;
            const radiusMeters = travelMode === 'pedestrian'
              ? undefined
              : travelMode === 'bicycle'
                ? 25000
                : 50000;
            const places = await searchPlaces(effect.query, location, { radiusMeters });
            dispatchNavigationAction({ type: 'SEARCH_COMPLETE', searchId: effect.searchId, places });
          } catch (error) {
            if (error instanceof LocationFixError) {
              dispatchNavigationAction({
                type: 'LOCATION_FAILED',
                searchId: effect.searchId,
                reason: error.reason,
              });
            } else {
              dispatchNavigationAction({ type: 'SEARCH_FAILED', searchId: effect.searchId });
            }
          }
        })();
      } else {
        if (effect.rerouting) {
          void import('../services/continuousVisionManager').then(({ continuousVisionManager }) => {
            continuousVisionManager.clearNavigationPrompts();
          }).catch((error: unknown) => {
            console.error('[Navigation] Could not clear prompts before rerouting:', error);
          });
        }
        const preloadedOptions = get().routeOptions;
        const selectedId = get().selectedRouteOptionId;
        const preloadedSelected = !effect.rerouting && preloadedOptions.length > 0
          ? (preloadedOptions.find((r) => r.id === selectedId) || preloadedOptions[0])
          : null;
        if (preloadedSelected) {
          const cached = get().liveUserPosition;
          const language: 'en' | 'hi' = get().activeLanguageCode === 'hi' ? 'hi' : 'en';
          dispatchNavigationAction({
            type: 'ROUTE_COMPLETE',
            routeRequestId: effect.routeRequestId,
            route: preloadedSelected,
            language,
            currentPosition: cached ? { lat: cached.lat, lon: cached.lon } : undefined,
          });
          continue;
        }
        void (async () => {
          const language: 'en' | 'hi' = get().activeLanguageCode === 'hi' ? 'hi' : 'en';
          try {
            const customOrigin = !effect.rerouting && get().navigationOriginMode === 'custom'
              ? get().customOriginPlace
              : null;
            const cached = get().liveUserPosition;
            const isFresh = cached && (Date.now() - cached.timestamp) < 15000;
            const origin = effect.origin ||
              (customOrigin
                ? { lat: customOrigin.lat, lon: customOrigin.lon }
                : isFresh
                  ? { lat: cached.lat, lon: cached.lon }
                  : await getCurrentFix(Location, Location.Accuracy.Balanced));
            const travelMode = get().navigationTravelMode;
            const route = await requestWalkingRoute(
              origin,
              { lat: effect.place.lat, lon: effect.place.lon },
              language,
              travelMode === 'pedestrian' ? {} : { mode: travelMode },
            );
            dispatchNavigationAction({
              type: 'ROUTE_COMPLETE',
              routeRequestId: effect.routeRequestId,
              route,
              language,
              currentPosition: origin,
            });
          } catch (error) {
            if (error instanceof LocationFixError) {
              dispatchNavigationAction({
                type: 'ROUTE_FAILED',
                routeRequestId: effect.routeRequestId,
                reason: error.reason,
              });
              return;
            }
            const reason = error instanceof RouteRequestError
              ? error.code === 'ROUTE_TOO_LONG'
                ? 'tooLong'
                : error.code === 'ROUTE_NOT_FOUND'
                  ? 'notFound'
                  : error.code === 'UNSUPPORTED_LANGUAGE'
                    ? 'unsupportedLanguage'
                    : 'failed'
              : 'failed';
            dispatchNavigationAction({
              type: 'ROUTE_FAILED',
              routeRequestId: effect.routeRequestId,
              reason,
            });
          }
        })();
      }
    }
  };

  return ({
  // Voice System
  voiceState: 'idle',
  setVoiceState: (state) => set({ voiceState: state }),
  continuousVoiceEnabled: false,
  setContinuousVoiceEnabled: (enabled) => set({ continuousVoiceEnabled: enabled, isVoiceLoopActive: enabled }),
  lastAnnouncement: 'NAVIDOOR AI Vision Assist Ready. Tap mic or rotate wheel.',
  speechRate: 1.0,
  setSpeechRate: (rate) => set({ speechRate: rate }),
  isVoiceMuted: false,
  setVoiceMuted: (muted) => {
    set({ isVoiceMuted: muted });
    if (muted) {
      stopSpeech();
      void import('../services/continuousVisionManager').then(({ continuousVisionManager }) => {
        continuousVisionManager.clearNavigationPrompts();
      }).catch(() => {});
    } else {
      unlockWebSpeech();
    }
  },
  toggleVoiceMute: () => {
    const next = !get().isVoiceMuted;
    get().setVoiceMuted(next);
  },
  speak: async (text, interrupt = true) => {
    if (!text || !text.trim()) return;
    if (get().isVoiceMuted) {
      set({ lastAnnouncement: text.trim() });
      return;
    }
    const activeLang = get().activeLanguageCode;
    let finalSpeechText = text.trim();
    
    console.log(`[VOICE] TTS started: ${new Date().toISOString()} | Text: "${finalSpeechText}"`);
    
    // Auto-translate any text containing English words to active language before TTS readout
    const hasEnglishWords = /[a-zA-Z]/.test(finalSpeechText);
    if (activeLang !== 'en' && hasEnglishWords) {
      try {
        finalSpeechText = await requestTranslation(finalSpeechText, activeLang);
      } catch (e) {}
    }

    set({ lastAnnouncement: finalSpeechText, voiceState: 'speaking', listenOnceAfterSpeech: false });
    console.log(`[VOICE][TTS] Start: ${new Date().toISOString()} text="${finalSpeechText}"`);
    try {
      await speakAnnouncement(finalSpeechText, { rate: get().speechRate, interrupt, languageCode: activeLang });
    } catch (error) {
      console.error('[VOICE] TTS start failed:', error);
      set({ voiceState: 'idle' });
    }
  },
  stopVoice: () => {
    set({ voiceState: 'idle', isReadingAloud: false, listenOnceAfterSpeech: false });
    stopSpeech();
  },

  startVoiceListening: async () => {
    if (get().voiceState === 'listening') return;
    get().stopVoice();
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (get().voiceState !== 'idle') return;
    set({ voiceState: 'listening', lastAnnouncement: '🎤 Listening... Speak now.' });
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}

    const started = await voiceRecordingService.startRecording(get().activeLanguageCode, async (recordingResult) => {
      console.log(`[VOICE] Recording stopped: duration=${recordingResult.durationMs}ms bytes=${recordingResult.blob?.size || 0} speechDetected=${recordingResult.speechDetected}`);
      console.log('[VOICE] Recording finalized; preparing transcription', {
        hasUri: Boolean(recordingResult.uri),
        hasBlob: Boolean(recordingResult.blob),
        liveTranscriptLength: recordingResult.liveTranscript.length,
      });
      if (!recordingResult.speechDetected || recordingResult.durationMs < 500) {
        console.log(`[VOICE] Ignoring short/no-speech recording (${recordingResult.durationMs}ms)`);
        set({ voiceState: 'idle' });
        return;
      }
      set({ voiceState: 'thinking', lastAnnouncement: 'Processing your voice...' });
      try {
        let autoText = recordingResult.liveTranscript ? recordingResult.liveTranscript.trim() : '';
        if (!autoText && (recordingResult.blob || recordingResult.uri)) {
          const text = await requestWhisperSTT(
            recordingResult.blob,
            get().activeLanguageCode,
            recordingResult.uri || 'device_mic'
          );
          if (text) autoText = text.trim();
        }
        console.log(`[VOICE] STT result (${autoText.length} chars): ${autoText || '<empty>'}`);
        if ((!autoText || autoText.length < 2) && !get().voiceSearchForNavigationPending) {
          set({ voiceState: 'idle' });
          return;
        }
        if (autoText) set({ lastAnnouncement: `You: ${autoText}` });
        await get().processVoiceInput(autoText);
      } catch (e) {
        console.error('[VOICE] Failed to process recorded speech:', e);
        set({ lastAnnouncement: 'I could not process that recording. Please try again.' });
        set({ voiceState: 'idle' });
      }
    });
    if (!started) {
      console.error('[VOICE] Microphone start failed; returning to idle');
      set({ voiceState: 'idle', continuousVoiceEnabled: false, isVoiceLoopActive: false, lastAnnouncement: 'Microphone unavailable. Check permission and try again.' });
      return;
    }
  },

  stopVoiceListening: async () => {
    if (get().voiceState !== 'listening') return;
    set({ voiceState: 'thinking', lastAnnouncement: '⚙️ Processing speech...' });
    try {
      const result = await voiceRecordingService.stopRecording();
      let textToProcess = result.liveTranscript ? result.liveTranscript.trim() : '';

      if (!textToProcess && !result.speechDetected && result.durationMs < 500) {
        console.log(`[VOICE] Ignoring manual stop recording (${result.durationMs}ms, speech=${result.speechDetected})`);
        set({ voiceState: 'idle' });
        return;
      }

      if (!textToProcess && (result.blob || result.uri)) {
        const text = await requestWhisperSTT(
          result.blob,
          get().activeLanguageCode,
          result.uri || 'device_mic'
        );
        if (text) textToProcess = text.trim();
      }

      console.log(`[VOICE] STT result (${textToProcess.length} chars): ${textToProcess || '<empty>'}`);
      await get().processVoiceInput(textToProcess);
    } catch (e) {
      console.error('[VOICE] Failed to process stopped recording:', e);
      set({ voiceState: 'idle', lastAnnouncement: 'I could not process that recording. Please try again.' });
    }
  },

  processVoiceInput: async (input: string) => {
    const cleanInput = (input || '').trim();
    const activeLang = get().activeLanguageCode;

    if (cleanInput) set({ lastAnnouncement: `You: ${cleanInput}` });

    const emergencyCommand = parseEmergencyCommand(cleanInput);
    if (emergencyCommand) {
      set({ voiceSearchForNavigationPending: false });
      if (emergencyCommand.action === 'triggerSosAlert') get().triggerSosAlert();
      else if (emergencyCommand.action === 'openSosModal') get().setSosModalOpen(true);
      return;
    }

    const navIntent = parseNavIntent(cleanInput, get().navigationState);
    if (navIntent) {
      set({ voiceState: 'idle', voiceSearchForNavigationPending: false });
      get().dispatchNavigation(navIntent);
      return;
    }

    const exitCommand = isVoiceExitCommand(cleanInput);
    console.log(`[VOICE][EXIT CHECK] transcript="${cleanInput}" words=${cleanInput.split(/\s+/).filter(Boolean).length} exit=${exitCommand}`);
    if (exitCommand) {
      console.log('[VOICE] Exit command detected before AI request');
      set({ voiceSearchForNavigationPending: false, isVoiceLoopActive: false, continuousVoiceEnabled: false });
      get().stopVoiceListening().catch((error) => {
        console.warn('[NavidoorStore] Voice exit cleanup failed:', error);
      });
      get().stopVoice();
      return;
    }

    if (get().voiceSearchForNavigationPending) {
      set({ voiceSearchForNavigationPending: false, voiceState: 'idle' });
      if (cleanInput && cleanInput.length >= 2) {
        get().searchNavigationDestination(cleanInput);
      } else {
        get().speak("I didn't hear a destination. Please tap the microphone and say a place name.");
      }
      return;
    }

    const transcriptWithoutTags = cleanInput.replace(/[\[\(](?:clapping|applause|music|noise|silence|blank audio|blank_audio|laughter|laughing|cough|coughing|breathing|traffic|horn|crowd|chatter)[\]\)]/gi, '').replace(/[.,!?;:'"\s]/g, '').toLowerCase();
    const onlySoundTags = cleanInput.length > 0 && transcriptWithoutTags.length === 0;
    const punctuationOnly = cleanInput.length > 0 && !/[\p{L}\p{N}]/u.test(cleanInput);
    const fillerOnly = transcriptWithoutTags === 'you';
    const droppedReason = !cleanInput ? 'empty' : onlySoundTags ? 'sound-tag-only' : fillerOnly ? 'filler-only' : punctuationOnly ? 'punctuation-only' : null;
    if (droppedReason) {
      console.log(`[VOICE][STT] Dropped transcript: "${cleanInput}" reason=${droppedReason}; returning to listening without AI/TTS`);
      set({ voiceState: 'idle' });
      return;
    }

    if (!cleanInput || cleanInput.length < 2) {
      console.log(`[VOICE] Empty/Invalid STT transcription received.`);
      set({ voiceState: 'idle' });
      const repeatMap: Record<string, string> = {
        en: "I didn't catch that. Please repeat.",
        hi: 'मैं समझ नहीं पाया। कृपया फिर से बोलें।',
        mr: 'मला समजले नाही. कृपया पुन्हा बोला.',
        gu: 'હું સમજી શક્યો નથી. કૃપા કરીને ફરી બોलो.',
        pa: 'ਮੈਂ ਸਮਝ ਨਹੀਂ ਸਕਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਬੋਲੋ।',
        bn: 'আমি বুঝতে পারিনি। দয়া করে আবার বলুন।',
        ta: 'எனக்கு புரியவில்லை. தயவுசெய்து மீண்டும் சொல்லவும்.',
        te: 'నాకు అర్ధం కాలేదు. దయచేసి మళ్ళీ చెప్పండి.',
        kn: 'ನನಗೆ ಅರ್ಥವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ.',
        ml: 'എനിക്ക് മനസ്സിലായില്ല. ദയവായി വീണ്ടും പറയുക.',
      };
      get().speak(repeatMap[activeLang] || repeatMap.en);
      return;
    }

    set({ voiceState: 'thinking' });
    const parsed = voiceCommandProcessor.parseCommand(cleanInput);

    if (parsed.isCommand) {
      console.log(`[VOICE] Handling UI command action=${parsed.action}; skipping LLM`);
      const activeLang = get().activeLanguageCode;
      const t = getTranslation(activeLang);

      if (parsed.action === 'openProfileModal') {
        get().setIsProfileModalOpen(true);
        const msg = activeLang === 'mr' ? 'प्रोफाईल आणि भाषा सेटिंग्ज उघडत आहे.' : (activeLang === 'hi' ? 'प्रोफाइल और भाषा सेटिंग्स खोली जा रही हैं।' : 'Opening Profile and Language settings.');
        get().speak(msg);
      } else if (parsed.action === 'logoutUser') {
        get().setIsProfileModalOpen(false);
        get().setFamilyUser(null);
        get().setFamilyConnectedUserPhone(null);
        get().setFamilyConnectedUserData(null);
        get().setFamilyConnectionStatus('idle');
        get().setUserRole('undecided');
        get().setIsFirstTimeUser(false);
        const msg = activeLang === 'mr' ? 'लॉग आउट झाले. सेटअप पुन्हा सुरू करत आहे.' : (activeLang === 'hi' ? 'लॉग आउट हो गए। सेटअप फिर से शुरू हो रहा है।' : 'Logged out. Returning to role selection screen.');
        get().speak(msg);
      } else if (parsed.action === 'closeModal') {
        get().setIsProfileModalOpen(false);
        get().setSosModalOpen(false);
        get().setFamilyCompanionOpen(false);
        const msg = activeLang === 'mr' ? 'स्क्रीन बंद करत आहे.' : (activeLang === 'hi' ? 'स्क्रीन बंद की जा रही है।' : 'Closing screen.');
        get().speak(msg);
      } else if (parsed.action === 'updateUserName' && parsed.valueString) {
        get().setUserName(parsed.valueString);
        const msg = activeLang === 'mr' ? `नाव ${parsed.valueString} अद्यतनित केले.` : (activeLang === 'hi' ? `नाम ${parsed.valueString} अपडेट किया गया।` : `Name updated to ${parsed.valueString}.`);
        get().speak(msg);
      } else if (parsed.action === 'updateUserPhone' && parsed.valueString) {
        get().setUserPhone(parsed.valueString);
        const msg = activeLang === 'mr' ? `फोन नंबर ${parsed.valueString} जतन केला.` : (activeLang === 'hi' ? `फोन नंबर ${parsed.valueString} सहेजा गया।` : `Phone number updated to ${parsed.valueString}.`);
        get().speak(msg);
      } else if (parsed.action === 'switchLanguage' && parsed.targetLanguage) {
        get().setActiveLanguageCode(parsed.targetLanguage);
        if (parsed.targetLanguageName) {
          get().setUserLanguage(parsed.targetLanguageName);
        }
        const langTrans = getTranslation(parsed.targetLanguage);
        get().speak(langTrans.languageChanged);
      } else if (parsed.action === 'switchMode' && parsed.targetMode) {
        get().setActiveMode(parsed.targetMode);
      } else if (parsed.action === 'cycleNextMode') {
        get().cycleNextMode();
      } else if (parsed.action === 'addMedicine' && parsed.valueString) {
        get().addMedicine(parsed.valueString);
        get().setActiveMode('medical');
        const msg = activeLang === 'mr' ? `नवीन औषध ${parsed.valueString} जोडले.` : (activeLang === 'hi' ? `नई दवा ${parsed.valueString} जोड़ी गई।` : `Added new medicine: ${parsed.valueString}.`);
        get().speak(msg);
      } else if (parsed.action === 'deleteMedicine') {
        const meds = get().medicines || [];
        let target = meds[0];
        if (parsed.valueString) {
          const match = meds.find(m => m.name.toLowerCase().includes(parsed.valueString!.toLowerCase()));
          if (match) target = match;
        }
        if (target) {
          get().deleteMedicine(target.id);
          get().setActiveMode('medical');
        } else {
          const msg = activeLang === 'mr' ? 'काढण्यासाठी कोणतेही औषध सापडले नाही.' : (activeLang === 'hi' ? 'हटाने के लिए कोई दवा नहीं मिली।' : 'No matching medicine found to delete.');
          get().speak(msg);
        }
      } else if (parsed.action === 'confirmMedicine') {
        const meds = get().medicines;
        if (meds && meds.length > 0) {
          get().confirmMedicineTaken(meds[0].id);
        } else {
          const msg = activeLang === 'mr' ? 'कोणतेही औषध निश्चित करण्यासाठी नाही.' : (activeLang === 'hi' ? 'पुष्टि करने के लिए कोई दवा नहीं है।' : 'No scheduled medicines to confirm.');
          get().speak(msg);
        }
      } else if (parsed.action === 'updateTheme' && parsed.targetTheme) {
        get().setThemeMode(parsed.targetTheme);
        const msg = activeLang === 'mr' ? 'थीम मोड बदलला.' : (activeLang === 'hi' ? 'थीम बदल दी गई है।' : `Theme updated to ${parsed.targetTheme} mode.`);
        get().speak(msg);
      } else if (parsed.action === 'updateSpeechRate' && parsed.rateValue) {
        get().setSpeechRate(parsed.rateValue);
        const msg = activeLang === 'mr' ? 'आवाजाची गती बदलली.' : (activeLang === 'hi' ? 'आवाज की गति बदल दी गई है।' : `Speech rate updated.`);
        get().speak(msg);
      } else if (parsed.action === 'updateFontScale' && parsed.targetFontScale) {
        get().setFontScale(parsed.targetFontScale);
        const msg = activeLang === 'mr' ? 'मजकुराचा आकार बदलला.' : (activeLang === 'hi' ? 'टेक्स्ट का आकार बदल दिया गया है।' : `Text size updated.`);
        get().speak(msg);
      } else if (parsed.action === 'openSosModal') {
        get().setSosModalOpen(true);
        const msg = activeLang === 'mr' ? 'आणीबाणी संपर्क स्क्रीन उघडत आहे.' : (activeLang === 'hi' ? 'आपातकालीन स्क्रीन खोली जा रही है।' : 'Opening emergency SOS screen.');
        get().speak(msg);
      } else if (parsed.action === 'openFamilyCompanion') {
        get().setFamilyCompanionOpen(true);
        const msg = activeLang === 'mr' ? 'कौटुंबिक काळजीवाहू स्क्रीन उघडत आहे.' : (activeLang === 'hi' ? 'फैमिली कंपैनियन स्क्रीन खोली जा रही है।' : 'Opening Family Companion screen.');
        get().speak(msg);
      } else if (parsed.action === 'cyclePrevMode') {
        get().cyclePrevMode();
      } else if (parsed.action === 'toggleTorch') {
        get().toggleTorch();
      } else if (parsed.action === 'setTorch') {
        if (parsed.boolValue !== undefined) {
          get().setTorchOn(parsed.boolValue);
        } else {
          get().toggleTorch();
        }
      } else if (parsed.action === 'toggleCameraFacing') {
        get().toggleCameraFacing();
      } else if (parsed.action === 'setCameraFacing') {
        if (parsed.cameraFacing) {
          get().setCameraFacing(parsed.cameraFacing);
        } else {
          get().toggleCameraFacing();
        }
      } else if (parsed.action === 'runLiveYoloScan') {
        get().runLiveYoloScan();
      } else if (parsed.action === 'capturePhoto') {
        get().capturePhotoAndAnalyze();
      } else if (parsed.action === 'toggleDetection') {
        get().toggleDetection();
      } else if (parsed.action === 'repeatAnnouncement') {
        const last = get().lastAnnouncement;
        const fallback = activeLang === 'mr' ? 'नेव्हिडूर सिस्टीम सज्ज आहे.' : (activeLang === 'hi' ? 'नेवीडूर सिस्टम तैयार है।' : 'Navidoor assist is ready.');
        get().speak(last || fallback, true);
      } else if (parsed.action === 'triggerSosAlert') {
        get().triggerSosAlert();
      } else if (parsed.action === 'toggleSpatialAudio') {
        get().toggleSpatialAudio();
      } else if (parsed.action === 'voiceSearch') {
        const results = voiceSearchService.search(parsed.searchQuery || input, get().medicines);
        if (results.length > 0) {
          get().speak(`${results[0].title}. ${results[0].detail}`);
        } else {
          const msg = activeLang === 'mr' ? 'कोणतेही शोध निकाल सापडले नाहीत.' : (activeLang === 'hi' ? 'कोई खोज परिणाम नहीं मिले।' : `No search results found.`);
          get().speak(msg);
        }
      }
      if (get().voiceState === 'thinking') set({ voiceState: 'idle' });
      return;
    }

    // Interactive Real-Time Voice Conversation Q&A & NLP Intent Engine
    try {
      const visionSnapshot = get().visionSnapshot;
      const snapshotAgeMs = visionSnapshot?.capturedAt ? Date.now() - visionSnapshot.capturedAt : Infinity;
      console.log(`[VOICE] Attaching vision snapshot: count=${visionSnapshot?.objects?.length || 0} labels=${(visionSnapshot?.objects || []).map((o: any) => o.label).join(',') || '<none>'} ageMs=${Number.isFinite(snapshotAgeMs) ? snapshotAgeMs : 'unknown'} status=${snapshotAgeMs <= 3000 ? 'fresh' : 'stale/missing'}`);
      const liveContext = {
        detectedObjects: get().detectedObjects,
        visionSnapshot: get().visionSnapshot,
        activeMode: get().activeMode,
        torchOn: get().torchOn
      };
      const { answer, intent } = await voiceConversationService.processUserSpeech(input, get().activeLanguageCode, liveContext);

      if (intent) {
        if (intent.action === 'logoutUser') {
          get().setIsProfileModalOpen(false);
          get().setFamilyUser(null);
          get().setFamilyConnectedUserPhone(null);
          get().setFamilyConnectedUserData(null);
          get().setFamilyConnectionStatus('idle');
          get().setUserRole('navidoor_user');
          get().setActiveMode('home');
          get().setIsFirstTimeUser(false);
        } else if (intent.action === 'openProfileModal') {
          get().setIsProfileModalOpen(true);
        } else if (intent.action === 'openSosModal') {
          get().setSosModalOpen(true);
        } else if (intent.action === 'openFamilyCompanion') {
          get().setFamilyCompanionOpen(true);
        } else if (intent.action === 'closeModal') {
          get().setIsProfileModalOpen(false);
          get().setSosModalOpen(false);
          get().setFamilyCompanionOpen(false);
          get().setDesignSystemOpen(false);
        } else if (intent.action === 'switchLanguage' && intent.targetLanguage) {
          get().setActiveLanguageCode(intent.targetLanguage);
          if (intent.targetLanguageName) get().setUserLanguage(intent.targetLanguageName);
        } else if (intent.action === 'switchMode' && intent.targetMode) {
          get().setActiveMode(intent.targetMode);
        } else if (intent.action === 'cycleNextMode') {
          get().cycleNextMode();
        } else if (intent.action === 'updateProfile') {
          if ((intent.updateField === 'userName' || intent.field === 'userName') && intent.updateValue) get().setUserName(intent.updateValue);
          if ((intent.updateField === 'userPhone' || intent.field === 'userPhone') && intent.updateValue) get().setUserPhone(intent.updateValue);
        } else if (intent.action === 'manageMedication') {
          if (intent.subAction === 'add' && intent.medicationName) {
            get().addMedicine(intent.medicationName);
            get().setActiveMode('medical');
          } else if (intent.subAction === 'delete') {
            const meds = get().medicines || [];
            let target = meds[0];
            if (intent.medicationName) {
              const match = meds.find(m => m.name.toLowerCase().includes(intent.medicationName.toLowerCase()));
              if (match) target = match;
            }
            if (target) get().deleteMedicine(target.id);
            get().setActiveMode('medical');
          } else if (intent.subAction === 'confirm') {
            const meds = get().medicines;
            if (meds && meds.length > 0) get().confirmMedicineTaken(meds[0].id);
          }
        } else if (intent.action === 'updateSettings') {
          if (intent.theme) {
            const themeMap: Record<string, ThemeMode> = {
              dark: 'highContrastDark',
              light: 'standard',
              'high-contrast': 'highContrastAmber'
            };
            get().setThemeMode(themeMap[intent.theme] || 'highContrastDark');
          }
          if (intent.speechRate) get().setSpeechRate(intent.speechRate);
          if (intent.fontScale) get().setFontScale(intent.fontScale);
        } else if (intent.action === 'cyclePrevMode') {
          get().cyclePrevMode();
        } else if (intent.action === 'triggerSosAlert') {
          get().triggerSosAlert();
        } else if (intent.action === 'toggleTorch') {
          get().toggleTorch();
        } else if (intent.action === 'setTorch') {
          if (intent.boolValue !== undefined) get().setTorchOn(intent.boolValue);
          else get().toggleTorch();
        } else if (intent.action === 'toggleCameraFacing') {
          get().toggleCameraFacing();
        } else if (intent.action === 'setCameraFacing') {
          if (intent.cameraFacing) get().setCameraFacing(intent.cameraFacing);
          else get().toggleCameraFacing();
        } else if (intent.action === 'runOcrScan' || (intent as any).action === 'readSign' || (intent as any).action === 'readDocument' || (intent as any).action === 'readMedicine' || (intent as any).action === 'readBusBoard') {
          get().setActiveMode('read');
          get().runOcrScan('glance', (intent as any).categoryHint);
        } else if (intent.action === 'runLiveYoloScan') {
          get().runLiveYoloScan();
        } else if (intent.action === 'capturePhoto') {
          get().capturePhotoAndAnalyze();
        } else if (intent.action === 'toggleDetection') {
          get().toggleDetection();
        } else if (intent.action === 'repeatAnnouncement') {
          const last = get().lastAnnouncement;
          get().speak(last || 'Navidoor assist is ready.', true);
        } else if (intent.action === 'toggleSpatialAudio') {
          get().toggleSpatialAudio();
        }
      }

      if (/^(?:good morning|good afternoon|good evening|hello|hi|hey|namaste|namaskar)$/i.test(cleanInput.replace(/[!.,?]/g, '').trim())) {
        const personalized = buildPersonalizedGreeting(get().userName, activeLang, new Date(), false);
        const promptSuffix = activeLang === 'hi'
          ? ' मैं आपकी क्या मदद कर सकता हूँ?'
          : activeLang === 'mr'
            ? ' मी तुम्हाला कशी मदत करू शकतो?'
            : ' How can I help you today?';
        get().speak(`${personalized}${promptSuffix}`);
        return;
      }

      if (answer) {
        get().speak(answer);
      } else {
        set({ voiceState: 'idle' });
      }
    } catch (err: any) {
      console.error('[NavidoorStore] Voice AI Assistant Error:', err.message || err);
      get().stopVoice();
      get().speak('AI assistant is temporarily unavailable.');
    }
  },

  // User Profile
  userName: 'Rahul Kumara',
  setUserName: (name) => {
    set({ userName: name });
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
    offlineSyncService.sendOrQueue('PUT', '/api/user/profile', {
      phone: get().userPhone,
      name,
    }).catch(() => {});
  },
  userPhone: '+91 6205903996',
  setUserPhone: (phone) => {
    set({ userPhone: phone });
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
    offlineSyncService.sendOrQueue('PUT', '/api/user/profile', {
      phone,
      name: get().userName,
    }).catch(() => {});
  },
  userLanguage: 'English (US)',
  activeLanguageCode: 'en',
  setUserLanguage: (lang) => {
    set({ userLanguage: lang });
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
  },
  setActiveLanguageCode: (code) => {
    const displayName = LANGUAGE_DISPLAY_NAMES[code] || 'English (US)';
    set({ activeLanguageCode: code, userLanguage: displayName });
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
    offlineSyncService.sendOrQueue('PUT', '/api/user/profile', {
      phone: get().userPhone,
      languageCode: code,
    }).catch(() => {});
    const t = getTranslation(code);
    get().speak(t.languageChanged);
  },
  isFirstTimeUser: false,
  setIsFirstTimeUser: (firstTime) => set({ isFirstTimeUser: firstTime }),

  // Active Mode & Navigation History
  activeMode: 'home',
  modeHistory: [],
  lastVisionMode: 'assist',
  lastNavigateMode: 'navigate',
  isVoiceLoopActive: false,
  setVoiceLoopActive: (active) => set({ isVoiceLoopActive: active, continuousVoiceEnabled: active }),
  toggleVoiceLoop: () => set((state) => {
    const next = !state.isVoiceLoopActive;
    return { isVoiceLoopActive: next, continuousVoiceEnabled: next };
  }),
  setActiveMode: (mode) => {
    const prevMode = get().activeMode;
    const prevHistory = get().modeHistory;
    let nextHistory = prevHistory;

    if (mode === 'home') {
      nextHistory = [];
    } else if (prevMode !== mode) {
      const lastEntry = prevHistory[prevHistory.length - 1];
      nextHistory = lastEntry === prevMode ? prevHistory : [...prevHistory.slice(-14), prevMode];
    }

    const patch: Partial<NavidoorState> = {
      activeMode: mode,
      modeHistory: nextHistory,
    };
    if (mode === 'assist' || mode === 'read' || mode === 'medicine') {
      patch.lastVisionMode = mode;
    } else if (mode === 'navigate' || mode === 'transport' || mode === 'location') {
      patch.lastNavigateMode = mode;
    }

    set(patch);
    try {
      Haptics.selectionAsync();
    } catch (e) {}

    const t = getTranslation(get().activeLanguageCode);
    const modeInfo = t.modes[mode] || { name: mode.toUpperCase(), description: `${mode.toUpperCase()} mode selected` };
    const insight: ContextInsight = { id: `c-${mode}`, text: modeInfo.description, type: 'info' };
    set({ currentInsight: insight });
    
    get().speak(`${modeInfo.name}. ${modeInfo.description}`);
  },

  goBackMode: () => {
    const history = get().modeHistory;
    const targetMode: NavMode = history.length > 0 ? history[history.length - 1] : 'home';
    const nextHistory = history.length > 0 ? history.slice(0, -1) : [];

    set({
      activeMode: targetMode,
      modeHistory: targetMode === 'home' ? [] : nextHistory,
    });
    try {
      Haptics.selectionAsync();
    } catch (e) {}

    const t = getTranslation(get().activeLanguageCode);
    const modeInfo = t.modes[targetMode] || { name: targetMode.toUpperCase(), description: `${targetMode.toUpperCase()} mode selected` };
    set({ currentInsight: { id: `c-${targetMode}`, text: modeInfo.description, type: 'info' } });
    get().speak(targetMode === 'home' ? 'Returning to Home screen.' : `Back to ${modeInfo.name}.`);
  },

  rotateWheelToMode: (mode) => {
    get().setActiveMode(mode);
  },
  cycleNextMode: () => {
    const primaryTabs: NavMode[] = ['home', 'assist', 'navigate', 'settings'];
    const curr = get().activeMode;
    const mapped: NavMode =
      curr === 'read' || curr === 'medicine'
        ? 'assist'
        : curr === 'transport' || curr === 'location'
          ? 'navigate'
          : curr === 'languages'
            ? 'settings'
            : primaryTabs.includes(curr)
              ? curr
              : 'home';
    const currIdx = primaryTabs.indexOf(mapped);
    const nextIdx = (currIdx + 1) % primaryTabs.length;
    get().rotateWheelToMode(primaryTabs[nextIdx]);
  },
  cyclePrevMode: () => {
    const primaryTabs: NavMode[] = ['home', 'assist', 'navigate', 'settings'];
    const curr = get().activeMode;
    const mapped: NavMode =
      curr === 'read' || curr === 'medicine'
        ? 'assist'
        : curr === 'transport' || curr === 'location'
          ? 'navigate'
          : curr === 'languages'
            ? 'settings'
            : primaryTabs.includes(curr)
              ? curr
              : 'home';
    const currIdx = primaryTabs.indexOf(mapped);
    const prevIdx = (currIdx - 1 + primaryTabs.length) % primaryTabs.length;
    get().rotateWheelToMode(primaryTabs[prevIdx]);
  },

  spatialAudioEnabled: true,
  toggleSpatialAudio: () => {
    const next = !get().spatialAudioEnabled;
    set({ spatialAudioEnabled: next });
    const t = getTranslation(get().activeLanguageCode);
    get().speak(next ? t.actions.spatialAudioOn : t.actions.spatialAudioOff);
    if (next) playObstacleBeep(880, 150);
  },
  hapticFeedbackEnabled: true,
  toggleHapticFeedback: () => {
    const next = !get().hapticFeedbackEnabled;
    setHapticsEnabled(next);
    set({ hapticFeedbackEnabled: next });
    if (next) triggerSuccessHaptic();
    const msg = next
      ? 'Haptic feedback enabled for turns and navigation alerts.'
      : 'Haptic feedback disabled.';
    announceForScreenReader(msg);
    void get().speak(msg);
  },
  screenReaderEnabled: false,
  setScreenReaderEnabled: (enabled) => set({ screenReaderEnabled: enabled }),

  currentInsight: { id: 'c-1', text: '✓ Path ahead is clear.', type: 'success' },
  setCurrentInsight: (insight) => set({ currentInsight: insight }),

  isSimulatedCamera: false,
  setSimulatedCamera: (simulated) => set({ isSimulatedCamera: simulated }),
  cameraFacing: 'back',
  setCameraFacing: (facing) => {
    set({ cameraFacing: facing });
    const t = getTranslation(get().activeLanguageCode);
    get().speak(facing === 'front' ? t.actions.frontCamera : t.actions.rearCamera);
  },
  toggleCameraFacing: () => {
    const next = get().cameraFacing === 'back' ? 'front' : 'back';
    set({ cameraFacing: next });
    const t = getTranslation(get().activeLanguageCode);
    get().speak(next === 'front' ? t.actions.frontCamera : t.actions.rearCamera);
  },
  torchOn: false,
  setTorchOn: (on) => {
    set({ torchOn: on });
    const t = getTranslation(get().activeLanguageCode);
    get().speak(on ? t.actions.flashlightOn : t.actions.flashlightOff);
  },
  toggleTorch: () => {
    const next = !get().torchOn;
    set({ torchOn: next });
    const t = getTranslation(get().activeLanguageCode);
    get().speak(next ? t.actions.flashlightOn : t.actions.flashlightOff);
  },
  isDetectionActive: true,
  toggleDetection: () => {
    const next = !get().isDetectionActive;
    set({ isDetectionActive: next });
    const t = getTranslation(get().activeLanguageCode);
    get().speak(next ? t.actions.visionActive : t.actions.visionPaused);
  },
  detectedObjects: INITIAL_OBJECTS,
  visionSnapshot: null,
  generateSceneDescription: () => {
    const mode = get().activeMode;
    const t = getTranslation(get().activeLanguageCode);
    let desc = t.sceneDescriptions.assist;

    if (mode === 'read') {
      desc = t.sceneDescriptions.read;
    } else if (mode === 'medicine') {
      desc = t.sceneDescriptions.medicine;
    } else if (mode === 'transport') {
      desc = t.sceneDescriptions.transport;
    } else if (mode === 'navigate') {
      desc = t.sceneDescriptions.navigate;
    }

    set({ 
      lastAnnouncement: desc, 
      currentInsight: { id: `c-${Date.now()}`, text: desc, type: 'info' }
    });
    get().speak(desc);
  },

  capturedPhotoUri: null as string | null,
  isCapturedPhotoModalOpen: false,
  setIsCapturedPhotoModalOpen: (open: boolean) => set({ isCapturedPhotoModalOpen: open }),

  cameraRef: null as any,
  setCameraRef: (ref: any) => set({ cameraRef: ref }),
  singleScanHandler: null as ((() => void) | null),
  setSingleScanHandler: (fn: (() => void) | null) => set({ singleScanHandler: fn }),
  frameCaptureHandler: null as ((opts?: { quality?: number; maxWidth?: number }) => Promise<{ base64: string | null; uri: string | null; cleanup?: () => Promise<void> }>) | null,
  setFrameCaptureHandler: (fn: ((opts?: { quality?: number; maxWidth?: number }) => Promise<{ base64: string | null; uri: string | null; cleanup?: () => Promise<void> }>) | null) => set({ frameCaptureHandler: fn }),
  triggerYoloScan: () => {
    const s = get();
    const isVisionMode = ['assist', 'navigate', 'read', 'medicine', 'transport'].includes(s.activeMode);
    const isProfileOrModalActive = 
      s.isFirstTimeUser || 
      s.isProfileModalOpen || 
      s.isSosModalOpen || 
      s.isFamilyCompanionOpen || 
      s.isDesignSystemOpen || 
      s.userRole !== 'navidoor_user';

    if (!isVisionMode || isProfileOrModalActive) {
      console.log('[Store] triggerYoloScan ignored: perception not needed or profile setup is active.');
      return;
    }

    if (s.activeMode === 'read') {
      get().runOcrScan('glance');
      return;
    }
    if (s.activeMode === 'medicine') {
      get().runOcrScan('deep', 'medicine_label');
      return;
    }
    if (s.activeMode === 'transport') {
      get().runOcrScan('glance', 'bus_board');
      return;
    }
    const fn = get().singleScanHandler;
    if (fn) {
      fn();
    } else {
      get().runLiveYoloScan();
    }
  },
  capturePhotoAndAnalyze: async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch (e) {}

    const activeMode = get().activeMode;
    const captureFn = get().frameCaptureHandler;
    const camera = get().cameraRef;
    let photoUri = 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=800&auto=format&fit=crop&q=80';
    let base64Data: string | undefined = undefined;

    if (captureFn) {
      try {
        const cap = await captureFn({ quality: 0.7, maxWidth: 1280 });
        if (cap?.uri) photoUri = cap.uri;
        if (cap?.base64) base64Data = cap.base64;
      } catch (err) {
        console.warn('Unified frame capture fallback:', err);
      }
    } else if (camera && typeof camera.takePictureAsync === 'function') {
      try {
        const photo = await camera.takePictureAsync({ base64: true, quality: 0.6, shutterSound: false });
        if (photo?.uri) photoUri = photo.uri;
        if (photo?.base64) base64Data = photo.base64;
      } catch (err) {
        console.warn('Native camera photo capture fallback:', err);
      }
    }

    set({ capturedPhotoUri: photoUri, isCapturedPhotoModalOpen: true });

    if (activeMode === 'read' || activeMode === 'medicine' || activeMode === 'transport') {
      const hint = activeMode === 'medicine' ? 'medicine_label' : (activeMode === 'transport' ? 'bus_board' : undefined);
      await get().runOcrScan('deep', hint, base64Data);
      return;
    }

    // Send frame to YOLO AI Vision service
    if (base64Data) {
      try {
        const yoloResult = await yoloVisionService.analyzeFrame(base64Data, get().activeLanguageCode);
        if (yoloResult && yoloResult.success && yoloResult.detections?.length > 0) {
          const newObjects: DetectedObject[] = yoloResult.detections.map((d, idx) => ({
            id: `yolo-${Date.now()}-${idx}`,
            label: `${d.class.toUpperCase()} ${d.distance_meters}m`,
            emojiIcon: d.class === 'person' ? '👤' : (d.class === 'car' || d.class === 'bus' ? '🚌' : '⚠️'),
            category: d.class === 'person' ? 'person' : (d.risk_level === 'CRITICAL' ? 'hazard' : 'obstacle'),
            confidence: d.confidence,
            distanceMeters: d.distance_meters,
            direction: d.zone.toLowerCase() as any,
            xRatio: d.normalized_bbox ? d.normalized_bbox[0] : 0.5,
            yRatio: d.normalized_bbox ? d.normalized_bbox[1] : 0.5,
            isHazard: d.risk_level === 'CRITICAL' || d.risk_level === 'WARNING'
          }));

          set({
            detectedObjects: newObjects,
            lastAnnouncement: yoloResult.voice_guidance,
            currentInsight: { id: `c-${Date.now()}`, text: yoloResult.voice_guidance, type: 'warning' }
          });
          get().speak(yoloResult.voice_guidance, true);
          return;
        }
      } catch (err) {
        console.warn('[YOLO analyze error]:', err);
      }
    }

    get().speak('Photo captured! Displaying scanned image and text analysis.', true);
    get().generateSceneDescription();
  },

  runLiveYoloScan: async () => {
    const s = get();
    const isVisionMode = ['assist', 'navigate', 'read', 'medicine', 'transport'].includes(s.activeMode);
    const isProfileOrModalActive = 
      s.isFirstTimeUser || 
      s.isProfileModalOpen || 
      s.isSosModalOpen || 
      s.isFamilyCompanionOpen || 
      s.isDesignSystemOpen || 
      s.userRole !== 'navidoor_user';

    if (!isVisionMode || isProfileOrModalActive) {
      console.log('[Store] runLiveYoloScan ignored: perception not needed or profile setup is active.');
      return;
    }

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}

    const camera = get().cameraRef;
    if (!camera || typeof camera.takePictureAsync !== 'function') {
      const demoGuidance = 'YOLO Vision: Person detected 1.8 meters ahead. Path is clear on your right.';
      set({ lastAnnouncement: demoGuidance });
      get().speak(demoGuidance, true);
      return;
    }

    try {
      get().speak('Scanning with YOLO...', false);
      const photo = await camera.takePictureAsync({ base64: true, quality: 0.35 });
      if (photo?.base64) {
        const yoloResult = await yoloVisionService.analyzeFrame(photo.base64, get().activeLanguageCode);
        if (yoloResult && yoloResult.success) {
          const newObjects: DetectedObject[] = (yoloResult.detections || []).map((d, idx) => ({
            id: `yolo-${Date.now()}-${idx}`,
            label: `${d.class.toUpperCase()} ${d.distance_meters}m`,
            emojiIcon: d.class === 'person' ? '👤' : (d.class === 'car' || d.class === 'bus' ? '🚌' : '⚠️'),
            category: d.class === 'person' ? 'person' : (d.risk_level === 'CRITICAL' ? 'hazard' : 'obstacle'),
            confidence: d.confidence,
            distanceMeters: d.distance_meters,
            direction: d.zone.toLowerCase() as any,
            xRatio: d.normalized_bbox ? d.normalized_bbox[0] : 0.5,
            yRatio: d.normalized_bbox ? d.normalized_bbox[1] : 0.5,
            isHazard: d.risk_level === 'CRITICAL' || d.risk_level === 'WARNING'
          }));

          const announcement = yoloResult.voice_guidance || 'Clear path ahead.';
          set({
            detectedObjects: newObjects,
            lastAnnouncement: announcement,
            currentInsight: { id: `c-${Date.now()}`, text: announcement, type: 'info' }
          });
          get().speak(announcement, true);
        }
      }
    } catch (err: any) {
      console.warn('Live YOLO scan error:', err);
    }
  },

  themeMode: 'standard',
  setThemeMode: (theme) => {
    set({ themeMode: theme });
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
    offlineSyncService.sendOrQueue('PUT', '/api/user/profile', {
      phone: get().userPhone,
      themeMode: theme,
    }).catch(() => {});
    speakAnnouncement(`${theme} theme enabled.`);
  },
  fontScale: 'normal',
  setFontScale: (scale) => {
    set({ fontScale: scale });
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
    offlineSyncService.sendOrQueue('PUT', '/api/user/profile', {
      phone: get().userPhone,
      fontScale: scale,
    }).catch(() => {});
    speakAnnouncement(`Font scale set to ${scale}.`);
  },

  navigationState: initialNavigationState,
  navigationTravelMode: 'pedestrian' as TravelMode,
  setNavigationTravelMode: (mode) => {
    set({ navigationTravelMode: mode });
    const nav = get().navigationState;
    if (nav.status === 'CONFIRMING' && nav.selectedPlace) {
      void get().loadRouteOptionsForSelectedPlace();
    } else if (nav.status === 'NAVIGATING' && nav.selectedPlace) {
      const cached = get().liveUserPosition;
      dispatchNavigationAction({
        type: 'REROUTE',
        origin: cached ? { lat: cached.lat, lon: cached.lon } : undefined,
      });
    }
  },
  navigationOriginMode: 'gps',
  customOriginPlace: null,
  setCustomOriginPlace: (place) => {
    if (!place) {
      set({ navigationOriginMode: 'gps', customOriginPlace: null });
    } else {
      set({ navigationOriginMode: 'custom', customOriginPlace: place });
    }
    const nav = get().navigationState;
    if (nav.status === 'CONFIRMING' && nav.selectedPlace) {
      void get().loadRouteOptionsForSelectedPlace();
    }
  },
  useCurrentLocationAsOrigin: () => {
    set({ navigationOriginMode: 'gps', customOriginPlace: null });
    const nav = get().navigationState;
    if (nav.status === 'CONFIRMING' && nav.selectedPlace) {
      void get().loadRouteOptionsForSelectedPlace();
    }
  },
  nearbyFacilities: [],
  selectedFacilityCategory: 'all',
  selectedFacilityId: null,
  isLoadingFacilities: false,
  facilitiesError: null,
  showFacilitiesSheet: false,
  setShowFacilitiesSheet: (open) => set({ showFacilitiesSheet: open }),
  loadNearbyFacilities: async (category) => {
    const targetCategory = category ?? get().selectedFacilityCategory;
    set({
      selectedFacilityCategory: targetCategory,
      isLoadingFacilities: true,
      facilitiesError: null,
      showFacilitiesSheet: true,
    });
    try {
      const customOrigin = get().navigationOriginMode === 'custom' ? get().customOriginPlace : null;
      const cached = get().liveUserPosition;
      const isFresh = cached && (Date.now() - cached.timestamp) < 15000;
      const origin = customOrigin
        ? { lat: customOrigin.lat, lon: customOrigin.lon }
        : isFresh
          ? { lat: cached.lat, lon: cached.lon }
          : await getCurrentFix(Location, Location.Accuracy.Balanced);
      const facilities = await fetchNearbyFacilities(origin, targetCategory, 2500);
      set({
        nearbyFacilities: facilities,
        selectedFacilityId: facilities[0]?.id ?? null,
        isLoadingFacilities: false,
        facilitiesError: facilities.length === 0 ? 'No matching nearby facilities found within 2.5 km.' : null,
      });
      if (facilities.length > 0) {
        triggerSuccessHaptic();
        const top = facilities[0];
        announceForScreenReader(
          `Found ${facilities.length} nearby places. Closest is ${top.name}, ${top.distanceMeters} meters away.`,
        );
      } else {
        triggerWarningHaptic();
        announceForScreenReader('No matching nearby facilities found nearby.');
      }
    } catch (error) {
      const msg = error instanceof LocationFixError
        ? 'Location access is required to find nearby facilities. Enable GPS or choose a starting point.'
        : (error instanceof Error ? error.message : 'Could not load nearby facilities.');
      triggerWarningHaptic();
      announceForScreenReader(msg);
      set({
        isLoadingFacilities: false,
        facilitiesError: msg,
      });
    }
  },
  selectFacilityById: (facilityId) => set({ selectedFacilityId: facilityId }),
  navigateToFacility: (facility) => {
    unlockWebSpeech();
    const destinationPlace: PlaceResult = {
      id: facility.id,
      name: facility.name,
      area: facility.area,
      lat: facility.lat,
      lon: facility.lon,
      distanceMeters: facility.distanceMeters,
    };
    set({
      activeMode: 'navigate',
      showFacilitiesSheet: false,
      selectedFacilityId: facility.id,
      navigationError: null,
    });
    const nextSearchId = get().navigationState.searchId + 1;
    set((state) => ({
      navigationState: {
        ...state.navigationState,
        status: 'SEARCHING',
        query: facility.name,
        searchId: nextSearchId,
        places: [],
        selectedPlace: null,
        route: null,
      },
    }));
    dispatchNavigationAction({
      type: 'SEARCH_COMPLETE',
      searchId: nextSearchId,
      places: [destinationPlace],
    });
  },
  clearNearbyFacilities: () => set({
    nearbyFacilities: [],
    selectedFacilityId: null,
    facilitiesError: null,
    showFacilitiesSheet: false,
  }),
  routeOptions: [],
  selectedRouteOptionId: null,
  isLoadingRouteOptions: false,
  selectRouteOption: (routeId) => set({ selectedRouteOptionId: routeId }),
  loadRouteOptionsForSelectedPlace: async () => {
    const nav = get().navigationState;
    const place = nav.selectedPlace;
    if (!place || nav.status !== 'CONFIRMING') return;
    const searchIdSnapshot = nav.searchId;
    const travelMode = get().navigationTravelMode;
    const language: 'en' | 'hi' = get().activeLanguageCode === 'hi' ? 'hi' : 'en';

    set({ isLoadingRouteOptions: true, routeOptions: [], selectedRouteOptionId: null, navigationError: null });
    try {
      const customOrigin = get().navigationOriginMode === 'custom' ? get().customOriginPlace : null;
      const cached = get().liveUserPosition;
      const isFresh = cached && (Date.now() - cached.timestamp) < 15000;
      const origin = customOrigin
        ? { lat: customOrigin.lat, lon: customOrigin.lon }
        : isFresh
          ? { lat: cached.lat, lon: cached.lon }
          : await getCurrentFix(Location, Location.Accuracy.Balanced);
      const options = await requestRouteOptions(
        origin,
        { lat: place.lat, lon: place.lon },
        language,
        { mode: travelMode },
      );
      const currentNav = get().navigationState;
      if (currentNav.status !== 'CONFIRMING' ||
          currentNav.searchId !== searchIdSnapshot ||
          currentNav.selectedPlace?.id !== place.id ||
          get().navigationTravelMode !== travelMode) {
        return;
      }
      set({
        routeOptions: options,
        selectedRouteOptionId: options[0]?.id || null,
        isLoadingRouteOptions: false,
      });
      if (options.length > 0) {
        triggerSuccessHaptic();
        const best = options[0];
        const mins = Math.max(1, Math.round(best.durationSeconds / 60));
        announceForScreenReader(
          `${options.length} route ${options.length === 1 ? 'option' : 'options'} ready. Primary route is ${Math.round(best.distanceMeters)} meters, about ${mins} minutes.`,
        );
      }
    } catch (error) {
      const currentNav = get().navigationState;
      if (currentNav.searchId !== searchIdSnapshot) return;
      const errMsg = error instanceof Error ? error.message : 'Could not load route options.';
      triggerWarningHaptic();
      announceForScreenReader(errMsg);
      set({
        isLoadingRouteOptions: false,
        navigationError: errMsg,
      });
    }
  },
  voiceSearchForNavigationPending: false,
  startNavigationVoiceSearch: async () => {
    if (get().voiceState === 'listening') {
      set({ voiceSearchForNavigationPending: false });
      await get().stopVoiceListening();
      return;
    }
    set({ voiceSearchForNavigationPending: true });
    await get().startVoiceListening();
  },
  liveUserPosition: null,
  setLiveUserPosition: (pos) => set({ liveUserPosition: pos }),
  liveUserAddress: null,
  setLiveUserAddress: (address) => set({ liveUserAddress: address }),
  navigationError: null,
  setNavigationError: (error) => set({ navigationError: error }),
  searchNavigationDestination: (rawQuery) => {
    const query = extractDestinationQuery(rawQuery);
    if (!query) return;
    if (get().activeMode !== 'navigate') {
      set({ activeMode: 'navigate' });
    }
    dispatchNavigationAction({ type: 'SET_DESTINATION', query });
  },
  selectNavigationPlace: (index, startImmediately = false) => {
    dispatchNavigationAction({ type: 'SELECT', index });
    if (startImmediately) {
      dispatchNavigationAction({ type: 'CONFIRM' });
    }
  },
  confirmNavigationRoute: () => {
    triggerActionHaptic();
    dispatchNavigationAction({ type: 'CONFIRM' });
  },
  cancelNavigation: () => {
    triggerActionHaptic();
    set({ navigationError: null });
    dispatchNavigationAction({ type: 'CANCEL' });
  },
  repeatNavigationInstruction: () => dispatchNavigationAction({ type: 'REPEAT' }),
  dispatchNavigation: (intent) => dispatchNavigationAction(intent),
  updateNavigationFix: (fix) => {
    set({
      liveUserPosition: {
        lat: fix.lat,
        lon: fix.lon,
        accuracy: Number.isFinite(fix.accuracy) ? fix.accuracy : null,
        heading: get().liveUserPosition?.heading ?? null,
        speed: get().liveUserPosition?.speed ?? null,
        timestamp: fix.timestamp,
      },
    });
    const navigation = get().navigationState;
    if (navigation.status !== 'NAVIGATING' || !navigation.route) return;
    const expectedRouteLanguage: 'en' | 'hi' = get().activeLanguageCode === 'hi' ? 'hi' : 'en';
    if (navigation.routeLanguage && navigation.routeLanguage !== expectedRouteLanguage) {
      get().syncNavigationLanguage();
      return;
    }

    lastNavigationFix = fix;
    const result = updateRouteTracker(navigation.route, routeTrackerState, fix, Date.now());
    routeTrackerState = result.state;
    const event = result.events[0];
    dispatchNavigationAction({
      type: 'TRACKING_UPDATE',
      progressMeters: result.state.progressMeters,
      remainingMeters: result.remainingMeters,
      currentInstruction: result.currentInstruction,
      currentPosition: { lat: fix.lat, lon: fix.lon },
      gpsWeak: event?.type === 'gpsWeak',
      turnPrompt: event?.type === 'turn'
        ? { stage: event.stage, instruction: event.instruction }
        : undefined,
      nearDestination: event?.type === 'nearDestination',
    });
    if (event?.type === 'reroute') {
      triggerRerouteHaptic();
      announceForScreenReader('Off route detected. Recalculating walking route.');
      dispatchNavigationAction({
        type: 'REROUTE',
        origin: { lat: fix.lat, lon: fix.lon },
      });
    }
  },
  announceInitialDirection: (direction) => {
    const language = get().activeLanguageCode;
    const directionLabels: Record<RelativeDirection, string> = language === 'hi'
      ? {
        ahead: 'सीधे सामने',
        slightRight: 'थोड़ा दाईं ओर',
        right: 'दाईं ओर',
        behind: 'पीछे',
        left: 'बाईं ओर',
        slightLeft: 'थोड़ा बाईं ओर',
      }
      : {
        ahead: 'straight ahead',
        slightRight: 'slightly to your right',
        right: 'to your right',
        behind: 'behind you',
        left: 'to your left',
        slightLeft: 'slightly to your left',
      };
    dispatchNavigationAction(direction
      ? { type: 'GUIDANCE_PROMPT', key: 'initialDirection', values: { direction: directionLabels[direction] } }
      : { type: 'GUIDANCE_PROMPT', key: 'initialDirectionUnreliable' });
  },
  announceNavigationGpsWeak: () => {
    dispatchNavigationAction({ type: 'GUIDANCE_PROMPT', key: 'gpsWeak' });
  },
  syncNavigationLanguage: () => {
    const navigation = get().navigationState;
    if (navigation.status !== 'NAVIGATING') return;
    const language: 'en' | 'hi' = get().activeLanguageCode === 'hi' ? 'hi' : 'en';
    if (navigation.routeLanguage !== language) {
      const fixAge = lastNavigationFix ? Date.now() - lastNavigationFix.timestamp : Number.POSITIVE_INFINITY;
      const recentFix = lastNavigationFix &&
        fixAge >= -5000 && fixAge <= 10000 &&
        lastNavigationFix.accuracy >= 0 && lastNavigationFix.accuracy <= 20
        ? { lat: lastNavigationFix.lat, lon: lastNavigationFix.lon }
        : undefined;
      dispatchNavigationAction({ type: 'REROUTE', origin: recentFix });
    }
  },
  listenOnceAfterSpeech: false,
  consumeListenOnceAfterSpeech: () => {
    const listenOnce = get().listenOnceAfterSpeech;
    if (listenOnce) set({ listenOnceAfterSpeech: false });
    return listenOnce;
  },

  activeReadText: 'PHARMACY PRESCRIPTION - DR. SMITH. TAKE 1 TABLET DAILY WITH WATER AFTER MEAL.',
  isReadingAloud: false,
  toggleReadAloud: () => {
    const next = !get().isReadingAloud;
    if (!next) {
      get().stopVoice();
      return;
    }
    set({ isReadingAloud: true });
    const sentences = get().ocrSentences;
    const idx = Math.max(0, Math.min(get().ocrSentenceIndex, sentences.length - 1));
    const currentText = sentences[idx] || get().activeReadText || get().lastAnnouncement || 'No text detected to read.';
    get().speak(currentText, true);
  },

  // Module 5 — OCR Reading Assistant Implementation
  ocrLines: [] as OCRLine[],
  ocrSentences: splitIntoReadableChunks('PHARMACY PRESCRIPTION - DR. SMITH. TAKE 1 TABLET DAILY WITH WATER AFTER MEAL.'),
  ocrSentenceIndex: 0,
  isDocumentReaderOpen: false,
  setDocumentReaderOpen: (open: boolean) => set({ isDocumentReaderOpen: open }),
  detectedOcrCategory: null as OCRCategory | null,
  ocrStructuredData: null as any,
  ocrLanguageInfo: null as OCRResult['languageInfo'],
  isOcrScanning: false,

  nextOcrSentence: () => {
    const sentences = get().ocrSentences;
    if (!sentences.length) return;
    const nextIdx = Math.min(get().ocrSentenceIndex + 1, sentences.length - 1);
    set({ ocrSentenceIndex: nextIdx, isReadingAloud: true });
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {}
    get().speak(sentences[nextIdx], true);
  },

  prevOcrSentence: () => {
    const sentences = get().ocrSentences;
    if (!sentences.length) return;
    const prevIdx = Math.max(get().ocrSentenceIndex - 1, 0);
    set({ ocrSentenceIndex: prevIdx, isReadingAloud: true });
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {}
    get().speak(sentences[prevIdx], true);
  },

  replayOcrSentence: () => {
    const sentences = get().ocrSentences;
    const idx = Math.max(0, Math.min(get().ocrSentenceIndex, Math.max(0, sentences.length - 1)));
    const target = sentences[idx] || get().activeReadText || get().lastAnnouncement;
    if (!target) return;
    set({ isReadingAloud: true });
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {}
    get().speak(target, true);
  },

  selectOcrSentence: (index: number) => {
    const sentences = get().ocrSentences;
    if (!sentences.length) return;
    const clamped = Math.max(0, Math.min(index, sentences.length - 1));
    set({ ocrSentenceIndex: clamped, isReadingAloud: true });
    try {
      Haptics.selectionAsync();
    } catch (e) {}
    get().speak(sentences[clamped], true);
  },

  clearOcrResults: () => {
    set({
      ocrLines: [],
      ocrSentences: [],
      ocrSentenceIndex: 0,
      detectedOcrCategory: null,
      ocrStructuredData: null,
      ocrLanguageInfo: null,
      activeReadText: ''
    });
  },

  runOcrScan: async (mode = 'glance', categoryHint?: string, preCapturedBase64?: string) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}

    const activeMode = get().activeMode;
    const resolvedHint =
      categoryHint ||
      (activeMode === 'medicine' ? 'medicine_label' : activeMode === 'transport' ? 'bus_board' : undefined);

    let base64Data: string | null = preCapturedBase64 || null;
    let cleanupFn: (() => Promise<void>) | undefined;

    if (!base64Data) {
      const captureFn = get().frameCaptureHandler;
      const camera = get().cameraRef;
      const quality = mode === 'deep' ? 0.7 : 0.45;
      const maxWidth = mode === 'deep' ? 1280 : 960;

      if (captureFn) {
        const cap = await captureFn({ quality, maxWidth });
        base64Data = cap?.base64 || null;
        cleanupFn = cap?.cleanup;
      } else if (camera && typeof camera.takePictureAsync === 'function') {
        const photo = await camera.takePictureAsync({ base64: true, quality, shutterSound: false });
        base64Data = photo?.base64 || null;
      }
    }

    if (!base64Data) {
      const demoByMode: Record<string, { summary: string; text: string; category: OCRCategory }> = {
        medicine: {
          summary: 'OCR Demo: Paracetamol 500mg Tablets. Expiry 12/28.',
          text: 'PARACETAMOL TABLETS 500mg\nEXPIRY 12/28',
          category: 'medicine_label',
        },
        transport: {
          summary: 'OCR Demo: Bus route 204. Destination: Dadar via Sion.',
          text: 'BUS 204\nDADAR VIA SION',
          category: 'bus_board',
        },
        read: {
          summary: 'OCR Demo: Mahatma Gandhi Road sign detected. Central Junction ahead.',
          text: 'MAHATMA GANDHI ROAD\nCENTRAL JUNCTION',
          category: 'signboard',
        },
      };
      const demo = demoByMode[activeMode] || demoByMode.read;
      set({
        lastAnnouncement: demo.summary,
        activeReadText: demo.text,
        ocrSentences: splitIntoReadableChunks(demo.text),
        ocrSentenceIndex: 0,
        detectedOcrCategory: demo.category,
        ocrLines: [
          { text: demo.text.split('\n')[0], confidence: 0.95, normalized_bbox: [0.1, 0.3, 0.9, 0.42] },
        ],
      });
      get().speak(demo.summary, true);
      return;
    }

    try {
      set({ isOcrScanning: true });
      get().speak(mode === 'deep' ? 'Capturing high definition text...' : 'Scanning text...', false);
      const ocrResult = await ocrVisionService.analyzeFrame(
        base64Data,
        get().activeLanguageCode,
        mode,
        resolvedHint,
        mode === 'deep',
        undefined,
        false,
        get().userPhone
      );

      if (ocrResult?.busy) {
        return;
      }

      if (ocrResult && ocrResult.success) {
        const announcement = ocrResult.spokenSummary || 'No clear text detected.';
        const sentences = splitIntoReadableChunks(ocrResult.text || '', ocrResult.lines || []);
        const newHistoryItem: OcrHistoryEntry = {
          id: `ocr-${Date.now()}`,
          category: ocrResult.category || 'unknown',
          rawText: ocrResult.text || '',
          spokenSummary: announcement,
          structuredData: ocrResult.structuredData,
          language: get().activeLanguageCode,
          createdAt: new Date().toISOString(),
        };
        set((state) => ({
          ocrLines: ocrResult.lines || [],
          ocrSentences: sentences.length > 0 ? sentences : (announcement ? [announcement] : []),
          ocrSentenceIndex: 0,
          detectedOcrCategory: ocrResult.category,
          ocrStructuredData: ocrResult.structuredData,
          ocrLanguageInfo: ocrResult.languageInfo || null,
          activeReadText: ocrResult.text || '',
          lastAnnouncement: announcement,
          ocrHistory: ocrResult.text ? [newHistoryItem, ...state.ocrHistory].slice(0, 25) : state.ocrHistory,
          currentInsight: {
            id: `ocr-${Date.now()}`,
            text: announcement,
            type: ocrResult.quality?.is_blurry ? 'warning' : 'info',
          },
        }));
        offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
        if (ocrResult.text) {
          try {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } catch (e) {}
        }
        if (mode === 'deep' && ocrResult.audioBase64) {
          await playBase64Audio(ocrResult.audioBase64, announcement, {
            rate: get().speechRate,
            interrupt: true,
            languageCode: get().activeLanguageCode,
          });
        } else {
          get().speak(announcement, true);
        }
      } else if (ocrResult?.quality?.is_blurry) {
        const guidance = ocrResult.spokenSummary || 'Image blurry, please hold phone steady.';
        set({ lastAnnouncement: guidance });
        get().speak(guidance, true);
      } else {
        get().speak('No readable text found in frame.', true);
      }
    } catch (err: any) {
      console.warn('[runOcrScan error]:', err);
      get().speak('Could not complete text scan.', true);
    } finally {
      set({ isOcrScanning: false });
      if (cleanupFn) {
        await cleanupFn().catch(() => {});
      }
    }
  },

  medicines: INITIAL_MEDICINES,
  detectedMedicine: null,
  medicineVoiceRemindersEnabled: true,
  toggleMedicineVoiceReminders: () => {
    const next = !get().medicineVoiceRemindersEnabled;
    set({ medicineVoiceRemindersEnabled: next });
    const msg = next
      ? 'Medicine voice reminders enabled.'
      : 'Medicine voice reminders disabled.';
    announceForScreenReader(msg);
    void get().speak(msg);
  },
  activeMedicineReminder: null,
  setActiveMedicineReminder: (slot) => set({ activeMedicineReminder: slot }),
  isLoadingMedicines: false,
  medicinesError: null,
  refreshMedicinesFromBackend: async () => {
    set({ isLoadingMedicines: true, medicinesError: null });
    try {
      const baseUrl = await discoverBackendUrl();
      const res = await fetch(`${baseUrl}/api/medicines?phone=${encodeURIComponent(get().userPhone)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      if (payload?.success && Array.isArray(payload.medicines)) {
        set({ medicines: payload.medicines, isLoadingMedicines: false, medicinesError: null });
        offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
        return;
      }
      throw new Error(payload?.error || 'Could not load medicines');
    } catch (err) {
      set({
        isLoadingMedicines: false,
        medicinesError: err instanceof Error ? err.message : 'Unable to reach server; showing saved offline schedule.',
      });
    }
  },
  addMedicine: (name, details = {}) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const todayKey = getLocalDateKey();
    const frequency = details.frequency || 'once_daily';
    const rawTimes = Array.isArray(details.reminderTimes) && details.reminderTimes.length > 0
      ? details.reminderTimes
      : [normalizeTimeString(details.nextScheduledTime) || '08:00'];
    const reminderTimes = Array.from(
      new Set(rawTimes.map((t) => normalizeTimeString(t)).filter((t): t is string => Boolean(t))),
    ).sort();
    const startDate = details.startDate && /^\d{4}-\d{2}-\d{2}$/.test(details.startDate)
      ? details.startDate
      : todayKey;
    const isOngoing = details.isOngoing ?? (!details.durationDays && !details.endDate);
    const durationDays = isOngoing ? null : (details.durationDays ?? null);
    const endDate = isOngoing
      ? null
      : (details.endDate || computeEndDateFromDuration(startDate, durationDays, false));

    const newMed: MedicineInfo = {
      id: `med-${Date.now()}`,
      name: cleanName,
      dosage: details.dosage || '1 Tablet',
      frequency,
      reminderTimes: frequency === 'as_needed' ? [] : (reminderTimes.length > 0 ? reminderTimes : ['08:00']),
      durationDays,
      isOngoing,
      startDate,
      endDate,
      instructions: details.instructions || 'After food',
      notes: details.notes ?? null,
      voiceRemindersEnabled: details.voiceRemindersEnabled ?? true,
      isActive: details.isActive ?? true,
      remainingPills: typeof details.remainingPills === 'number'
        ? details.remainingPills
        : (durationDays ? durationDays * Math.max(1, reminderTimes.length) : 20),
      nextScheduledTime: reminderTimes[0] || details.nextScheduledTime || '08:00',
      prescribedFor: details.prescribedFor || 'General Health',
      sourceType: details.sourceType || 'manual',
      aiMetadata: details.aiMetadata ?? null,
      logs: [],
    };
    set((state) => ({
      medicines: [newMed, ...(state.medicines || [])],
      medicinesError: null,
    }));
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
    offlineSyncService.sendOrQueue('POST', '/api/medicines', {
      phone: get().userPhone,
      ...newMed,
    }).then((res) => {
      if (res.synced && res.data?.medicine?.id) {
        set((state) => ({
          medicines: state.medicines.map((m) =>
            m.id === newMed.id ? { ...res.data.medicine, logs: res.data.medicine.logs || m.logs || [] } : m
          ),
        }));
        offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
      }
    }).catch(() => {});
  },
  updateMedicine: (medicineId, updates) => {
    const existing = get().medicines.find((m) => m.id === medicineId);
    if (!existing) return;
    const isOngoing = updates.isOngoing ?? existing.isOngoing ?? true;
    const startDate = updates.startDate ?? existing.startDate ?? getLocalDateKey();
    const durationDays = isOngoing ? null : (updates.durationDays !== undefined ? updates.durationDays : existing.durationDays ?? null);
    const endDate = isOngoing
      ? null
      : (updates.endDate !== undefined
        ? updates.endDate
        : computeEndDateFromDuration(startDate, durationDays ?? null, false));

    const merged: MedicineInfo = {
      ...existing,
      ...updates,
      startDate,
      isOngoing,
      durationDays,
      endDate,
      nextScheduledTime: (updates.reminderTimes && updates.reminderTimes[0]) || existing.nextScheduledTime,
    };

    set((state) => ({
      medicines: state.medicines.map((m) => (m.id === medicineId ? merged : m)),
      medicinesError: null,
    }));
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
    offlineSyncService.sendOrQueue('PUT', `/api/medicines/${encodeURIComponent(medicineId)}`, {
      phone: get().userPhone,
      ...merged,
    }).then((res) => {
      if (res.synced && res.data?.medicine) {
        set((state) => ({
          medicines: state.medicines.map((m) =>
            m.id === medicineId ? { ...res.data.medicine, logs: res.data.medicine.logs || m.logs || [] } : m
          ),
        }));
        offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
      }
    }).catch(() => {});
  },
  recordMedicineDose: (medicineId, status, options = {}) => {
    const targetDate = options.scheduledDate || getLocalDateKey();
    const targetTime = normalizeTimeString(options.scheduledTime) || getLocalTimeKey();
    const snoozeMinutes = options.snoozeMinutes ?? 15;
    const snoozedUntil = status === 'SNOOZED'
      ? new Date(Date.now() + snoozeMinutes * 60000).toISOString()
      : null;

    let targetMedName = '';
    set((state) => ({
      activeMedicineReminder:
        state.activeMedicineReminder?.medicationId === medicineId &&
        state.activeMedicineReminder?.scheduledDate === targetDate &&
        state.activeMedicineReminder?.scheduledTime === targetTime
          ? null
          : state.activeMedicineReminder,
      medicines: state.medicines.map((m) => {
        if (m.id !== medicineId) return m;
        targetMedName = m.name;
        const logs: MedicationLogEntry[] = Array.isArray(m.logs) ? [...m.logs] : [];
        const existingIdx = logs.findIndex(
          (l) => l.scheduledDate === targetDate && normalizeTimeString(l.scheduledTime) === targetTime,
        );
        const alreadyTaken = existingIdx >= 0 && logs[existingIdx].status === 'TAKEN';
        const nextEntry: MedicationLogEntry = {
          id: existingIdx >= 0 ? logs[existingIdx].id : `log-${Date.now()}`,
          medicationId: medicineId,
          status,
          scheduledDate: targetDate,
          scheduledTime: targetTime,
          snoozedUntil,
          note: options.note || null,
          takenAt: new Date().toISOString(),
        };
        if (existingIdx >= 0) logs[existingIdx] = nextEntry;
        else logs.unshift(nextEntry);

        const nextPills = status === 'TAKEN' && !alreadyTaken
          ? Math.max(0, (m.remainingPills ?? 0) - 1)
          : (m.remainingPills ?? 0);
        return { ...m, remainingPills: nextPills, logs };
      }),
    }));

    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
    offlineSyncService.sendOrQueue('POST', `/api/medicines/${encodeURIComponent(medicineId)}/dose`, {
      status,
      scheduledDate: targetDate,
      scheduledTime: targetTime,
      snoozeMinutes,
      note: options.note,
    }).catch(() => {});

    if (status === 'TAKEN') {
      triggerSuccessHaptic();
      const msg = targetMedName
        ? `Marked ${targetMedName} as taken.`
        : 'Dose confirmed and logged into your schedule.';
      announceForScreenReader(msg);
      if (!get().isVoiceMuted) void speakAnnouncement(msg);
    } else if (status === 'SKIPPED') {
      triggerWarningHaptic();
      const msg = targetMedName ? `Marked ${targetMedName} dose as skipped.` : 'Dose marked as skipped.';
      announceForScreenReader(msg);
      if (!get().isVoiceMuted) void speakAnnouncement(msg);
    } else if (status === 'SNOOZED') {
      triggerActionHaptic();
      const msg = targetMedName
        ? `Reminder snoozed for ${snoozeMinutes} minutes for ${targetMedName}.`
        : `Reminder snoozed for ${snoozeMinutes} minutes.`;
      announceForScreenReader(msg);
      if (!get().isVoiceMuted) void speakAnnouncement(msg);
    }
  },
  confirmMedicineTaken: (medicineId) => {
    get().recordMedicineDose(medicineId, 'TAKEN');
  },
  deleteMedicine: (medicineId) => {
    const medToDelete = get().medicines.find((m) => m.id === medicineId);
    set((state) => ({
      medicines: state.medicines.filter((m) => m.id !== medicineId),
      activeMedicineReminder:
        state.activeMedicineReminder?.medicationId === medicineId ? null : state.activeMedicineReminder,
    }));
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
    offlineSyncService.sendOrQueue('DELETE', `/api/medicines/${encodeURIComponent(medicineId)}`).catch(() => {});
    if (medToDelete) {
      triggerWarningHaptic();
      const msg = `Deleted ${medToDelete.name} from your medications list.`;
      announceForScreenReader(msg);
      if (!get().isVoiceMuted) speakAnnouncement(msg);
    }
  },

  // Hybrid Offline Cache & Neon Sync Implementation (Phase 4)
  medicalProfile: INITIAL_MEDICAL_PROFILE,
  updateMedicalProfile: (profile) => {
    const updated = { ...get().medicalProfile, ...profile };
    set({ medicalProfile: updated });
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
    offlineSyncService.sendOrQueue('PUT', '/api/medical-profile', {
      phone: get().userPhone,
      ...updated,
    }).catch(() => {});
  },
  ocrHistory: [] as OcrHistoryEntry[],
  isSyncingData: false,
  lastSyncedAt: null as number | null,

  hydrateFromStorageAndBackend: async () => {
    // 1. Instant local cache load (0ms offline startup)
    const cached = await offlineSyncService.loadLocalSnapshot();
    if (cached) {
      set((state) => {
        const nextLangCode = cached.activeLanguageCode || state.activeLanguageCode;
        const nextUserLang = cached.userLanguage || LANGUAGE_DISPLAY_NAMES[nextLangCode] || state.userLanguage;
        const restoredRole =
          cached.userRole === 'family_member' && cached.familyUser
            ? 'family_member'
            : 'navidoor_user';
        return {
          userName: cached.userName || state.userName,
          userPhone: cached.userPhone || state.userPhone,
          activeLanguageCode: nextLangCode,
          userLanguage: nextUserLang,
          userRole: restoredRole,
          familyUser: cached.familyUser ?? state.familyUser,
          familyConnectedUserPhone: cached.familyConnectedUserPhone ?? state.familyConnectedUserPhone,
          familyConnectionStatus: cached.familyConnectionStatus ?? state.familyConnectionStatus,
          themeMode: cached.themeMode || state.themeMode,
          fontScale: cached.fontScale || state.fontScale,
          speechRate: typeof cached.speechRate === 'number' ? cached.speechRate : state.speechRate,
          medicalProfile: cached.medicalProfile || state.medicalProfile,
          emergencyContacts: cached.emergencyContacts?.length ? cached.emergencyContacts : state.emergencyContacts,
          medicines: cached.medicines?.length ? cached.medicines : state.medicines,
          ocrHistory: Array.isArray(cached.ocrHistory) ? cached.ocrHistory : state.ocrHistory,
        };
      });
    }

    // 2. Background sync queue flush + Neon bootstrap pull
    set({ isSyncingData: true });
    try {
      await offlineSyncService.flushSyncQueue();
      const phone = get().userPhone;
      const bootstrap = await offlineSyncService.fetchBootstrap(phone);
      if (bootstrap && bootstrap.success && bootstrap.user) {
        set((state) => {
          const nextLangCode = bootstrap.user.languageCode || state.activeLanguageCode;
          return {
            userName: bootstrap.user.name || state.userName,
            activeLanguageCode: nextLangCode,
            userLanguage: LANGUAGE_DISPLAY_NAMES[nextLangCode] || state.userLanguage,
            themeMode: bootstrap.user.themeMode || state.themeMode,
            fontScale: bootstrap.user.fontScale || state.fontScale,
            speechRate: typeof bootstrap.user.speechRate === 'number' ? bootstrap.user.speechRate : state.speechRate,
          medicalProfile: bootstrap.medicalProfile
            ? {
                bloodGroup: bootstrap.medicalProfile.bloodGroup || state.medicalProfile.bloodGroup,
                allergies: Array.isArray(bootstrap.medicalProfile.allergies) ? bootstrap.medicalProfile.allergies : state.medicalProfile.allergies,
                chronicConditions: Array.isArray(bootstrap.medicalProfile.chronicConditions) ? bootstrap.medicalProfile.chronicConditions : state.medicalProfile.chronicConditions,
                primaryPhysician: bootstrap.medicalProfile.primaryPhysician || state.medicalProfile.primaryPhysician,
                notes: bootstrap.medicalProfile.notes || undefined,
              }
            : state.medicalProfile,
          emergencyContacts: bootstrap.emergencyContacts?.length ? bootstrap.emergencyContacts : state.emergencyContacts,
          medicines: bootstrap.medications?.length ? bootstrap.medications : state.medicines,
          ocrHistory: Array.isArray(bootstrap.ocrScans) && bootstrap.ocrScans.length ? bootstrap.ocrScans : state.ocrHistory,
          lastSyncedAt: Date.now(),
        };
      });
        await offlineSyncService.saveLocalSnapshot(snapshotFromState(get()));
      }
    } catch (err) {
      console.warn('[Store] Background Neon hydration skipped (offline):', err);
    } finally {
      set({ isSyncingData: false });
    }
  },

  refreshOcrHistory: async () => {
    set({ isSyncingData: true });
    try {
      const scans = await offlineSyncService.fetchOcrHistory(get().userPhone, 25);
      if (scans) {
        set({ ocrHistory: scans, lastSyncedAt: Date.now() });
        await offlineSyncService.saveLocalSnapshot(snapshotFromState(get()));
      }
    } finally {
      set({ isSyncingData: false });
    }
  },

  isProfileModalOpen: false,
  setIsProfileModalOpen: (open: boolean) => set({ isProfileModalOpen: open }),

  isSosModalOpen: false,
  setSosModalOpen: (open) => set({ isSosModalOpen: open }),
  emergencyContacts: INITIAL_EMERGENCY_CONTACTS,
  addEmergencyContact: (contact) => {
    const newContact: EmergencyContact = {
      id: `ec-${Date.now()}`,
      ...contact,
    };
    set((state) => ({
      emergencyContacts: [...state.emergencyContacts, newContact],
    }));
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
    offlineSyncService.sendOrQueue('POST', '/api/emergency-contacts', {
      phone: get().userPhone,
      name: contact.name,
      relation: contact.relation,
      contactPhone: contact.phone,
      isPrimary: contact.isPrimary,
    }).catch(() => {});
  },
  deleteEmergencyContact: (id) => {
    set((state) => ({
      emergencyContacts: state.emergencyContacts.filter((c) => c.id !== id),
    }));
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
    offlineSyncService.sendOrQueue('DELETE', `/api/emergency-contacts/${encodeURIComponent(id)}`).catch(() => {});
  },
  triggerSosAlert: () => {
    if (get().userRole === 'undecided') {
      set({ userRole: 'navidoor_user' });
    }
    set({ isSosModalOpen: true });
    speakAnnouncement('Emergency alert activated. Location broadcasting to Sunita Sharma.');
    playObstacleBeep(1200, 400);
    try {
      socketClient.emitEmergencySOS('Live GPS Location broadcasted via Emergency SOS');
    } catch (e) {}
    offlineSyncService.sendOrQueue('POST', '/api/sos', {
      phone: get().userPhone,
      address: 'Live GPS Location broadcasted via Emergency SOS',
    }).catch(() => {});
  },

  isFamilyCompanionOpen: false,
  setFamilyCompanionOpen: (open) => set({ isFamilyCompanionOpen: open }),
  isFamilyQrModalOpen: false,
  setIsFamilyQrModalOpen: (open) => set({ isFamilyQrModalOpen: open }),
  isFamilyScannerModalOpen: false,
  setIsFamilyScannerModalOpen: (open) => set({ isFamilyScannerModalOpen: open }),
  activePairingConnection: null,
  setActivePairingConnection: (conn) => set({ activePairingConnection: conn }),
  disconnectActivePairing: async () => {
    const conn = get().activePairingConnection;
    if (conn && conn.id) {
      try {
        await familyPairingService.disconnectConnection(conn.id);
      } catch (e) {}
    }
    set({
      activePairingConnection: null,
      familyConnectionStatus: 'idle',
      familyConnectedUserPhone: null,
      familyConnectedUserData: null,
    });
    get().speak('Family companion disconnected.');
  },

  isDesignSystemOpen: false,
  setDesignSystemOpen: (open) => set({ isDesignSystemOpen: open }),

  // Family Mode implementation
  userRole: 'navidoor_user',
  setUserRole: (role) => {
    set({ userRole: role });
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
  },
  familyUser: null,
  setFamilyUser: (user) => {
    set({ familyUser: user });
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
  },
  familyConnectedUserPhone: null,
  setFamilyConnectedUserPhone: (phone) => {
    set({ familyConnectedUserPhone: phone });
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
  },
  familyConnectionStatus: 'idle',
  setFamilyConnectionStatus: (status) => {
    set({ familyConnectionStatus: status });
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
  },
  familyConnectedUserData: null,
  setFamilyConnectedUserData: (data) => set({ familyConnectedUserData: data }),
  familyRequests: [],
  setFamilyRequests: (requests) => set({ familyRequests: requests }),
  activeSosAlert: null,
  setActiveSosAlert: (alert) => set({ activeSosAlert: alert }),
  });
});
