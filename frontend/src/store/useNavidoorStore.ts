import { cleanPhone, contactNumber, primaryFirst, type AppearanceChoice } from '../services/profile';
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
  ActiveSosSession,
  SosTriggerSource,
  ContextInsight,
  SupportedLanguageCode,
  OCRCategory,
  OCRLine,
  OCRResult,
  MedicalProfileInfo,
  OcrHistoryEntry
} from '../types';
import { ocrVisionService } from '../services/ocrVisionService';
import {
  dispatchSosAlertRemote,
  fetchEmergencyContactsRemote,
  resolveSosAlertRemote,
  sendSosLocationUpdateRemote,
} from '../services/safetyAlertService';
import { splitIntoReadableChunks } from '../services/ocrReaderHelper';
import { offlineSyncService } from '../services/offlineSyncService';
import { speakAnnouncement, isCriticalSpeechActive, stopSpeech, playObstacleBeep, unlockWebSpeech } from '../utils/speechUtils';
import { getTranslation, recordingFailure, voiceMessages } from '../utils/translations';
import { parseEmergencyCommand, voiceCommandProcessor } from '../services/voiceCommandProcessor';
import { voiceSearchService } from '../services/voiceSearchService';
import { voiceConversationService } from '../services/voiceConversationService';
import * as Haptics from 'expo-haptics';
import { requestTranslation, requestWhisperSTT } from '../services/voiceAssistantBackend';
import { resolveRecordingTranscript } from '../services/voiceTranscription';
import { voiceRecordingService, type VoiceRecordingResult } from '../services/voiceRecordingService';
import { socketClient } from '../services/socketClient';
import { yoloVisionService } from '../services/yoloVisionService';
import { familyPairingService } from '../services/familyPairingService';
import { isVoiceExitCommand } from '../utils/voiceExit';
import { createAudioPlayer } from 'expo-audio';
import { itineraryOverview, extractPlan, isPlanRequest, nearbyQuery, remainingStops, walkVia } from '../services/navigation/walkingPlan';
import { maxLocationAgeMs } from '../services/navigation/puneServiceArea.json';
import { isInPuneRegion } from '../services/navigation/puneFacilitiesCatalog';
import { nearbyChoice, parseNavIntent, extractDestinationQuery, NavIntent } from '../services/navigation/navIntent';
import { initialNavigationState, NavigationAction, NavigationState, NavSpeechEffect, reduceNavigation } from '../services/navigation/navMachine';
import { getCurrentFix, LocationCoordinates, LocationFixError, PlaceResult, searchPlaces } from '../services/navigation/placeSearch';
import { distanceBetween, estimateRemainingSeconds, getRouteSteps, NavigationFix, RelativeDirection, createRouteTrackerState, updateRouteTracker } from '../services/navigation/routeTracker';
import { RouteRequestError, TravelMode, requestWalkingRoute } from '../services/navigation/routeService';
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
  triggerMicHaptic,
  triggerArrivalHaptic,
  triggerRerouteHaptic,
  triggerSuccessHaptic,
  triggerTurnHaptic,
  triggerWarningHaptic,
} from '../utils/hapticUtils';
import * as Location from 'expo-location';
import { Linking } from 'react-native';

interface NavidoorState {
  // Voice System First
  voiceState: VoiceState;
  voiceTranscript: string;
  voiceReply: string;
  voiceError: string;
  microphoneReady: boolean;
  setVoiceState: (state: VoiceState) => void;
  continuousVoiceEnabled: boolean;
  setContinuousVoiceEnabled: (enabled: boolean) => void;
  lastAnnouncement: string;
  speak: (text: string, interrupt?: boolean) => Promise<void> | void;
  stopVoice: () => void;
  cancelVoiceInput: () => void;
  speakNavigationMessage: (text: string, listenOnce?: boolean) => void;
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
  selectNavigationPlace: (index: number) => void;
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
  returningUser: { name: string; phone: string } | null;
  biometricEnabled: boolean;
  setBiometricEnabled: (enabled: boolean) => void;
  signInReturningUser: () => Promise<{ ok: boolean; name?: string }>;
  signInWithPhoneLookup: (phoneInput: string) => Promise<{ ok: boolean; name?: string; message: string }>;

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
  waitForLiveOcr: (() => Promise<void>) | null;
  setWaitForLiveOcr: (fn: (() => Promise<void>) | null) => void;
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
  medicineTelegramAlertsEnabled: boolean;
  toggleMedicineTelegramAlerts: () => void;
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

  appearance: AppearanceChoice;
  setAppearance: (value: AppearanceChoice) => void;
  liveLocationSharing: boolean;
  setLiveLocationSharing: (enabled: boolean) => void;
  savePersonalDetails: (name: string, phone: string) => void;
  signOut: () => void;
  confirmProfileSignOut: boolean;
  isProfileOpen: boolean;
  setProfileOpen: (open: boolean) => void;

  isSosModalOpen: boolean;
  setSosModalOpen: (open: boolean) => void;
  isCallConfirmOpen: boolean;
  setCallConfirmOpen: (open: boolean) => void;
  triggerEmergencyCallConfirm: () => void;
  suppressSosTapsUntil: number;
  suppressGlobalSosTaps: (ms?: number) => void;
  emergencyContacts: EmergencyContact[];
  addEmergencyContact: (contact: Omit<EmergencyContact, 'id'>) => void;
  updateEmergencyContact: (id: string, patch: Partial<EmergencyContact> & { unlinkTelegram?: boolean }) => void;
  setPrimaryEmergencyContact: (id: string) => void;
  refreshEmergencyContacts: () => Promise<EmergencyContact[] | null>;
  deleteEmergencyContact: (id: string) => void;
  activeSosSession: ActiveSosSession | null;
  triggerSosAlert: (options?: { source?: SosTriggerSource; context?: string }) => void;
  dispatchActiveSos: (overrides?: { fix?: { lat: number; lon: number; accuracy?: number | null; timestamp: number } | null; address?: string | null; context?: string }) => Promise<void>;
  updateActiveSosLocation: (fix: { lat: number; lon: number; accuracy?: number | null; timestamp: number; speed?: number | null }, address?: string | null) => Promise<void>;
  resolveActiveSos: (reason?: 'cancelled' | 'false_alarm' | 'resolved') => Promise<void>;
  callPrimaryEmergencyContact: () => void;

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

const INITIAL_MEDICAL_PROFILE: MedicalProfileInfo = {
  bloodGroup: '',
  allergies: [],
  chronicConditions: [],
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
  userRole: s.userRole,
  returningUser: s.returningUser || (s.userPhone ? { name: s.userName || 'NAVIDOOR User', phone: s.userPhone } : null),
  biometricEnabled: Boolean(s.biometricEnabled),
  appearance: s.appearance,
  liveLocationSharing: s.liveLocationSharing,
  activePairingConnection: s.activePairingConnection && {
    id: s.activePairingConnection.id,
    locationKey: s.activePairingConnection.locationKey,
    companionPhone: s.activePairingConnection.companionPhone,
    companionName: s.activePairingConnection.companionName,
    navidoorPhone: s.activePairingConnection.navidoorPhone,
  },
  familyUser: s.familyUser || null,
  familyConnectedUserPhone: s.familyConnectedUserPhone || null,
  familyConnectionStatus: s.familyConnectionStatus || 'idle',
  activeLanguageCode: s.activeLanguageCode,
  themeMode: s.themeMode,
  fontScale: s.fontScale,
  speechRate: s.speechRate,
  medicineTelegramAlertsEnabled: s.medicineTelegramAlertsEnabled,
  medicalProfile: s.medicalProfile,
  emergencyContacts: s.emergencyContacts,
  medicines: s.medicines,
  ocrHistory: s.ocrHistory,
});

export const useNavidoorStore = create<NavidoorState>((set, get, api) => {
  // Prevent a slow startup read from replacing newer edits or restoring a signed-out profile.
  let profileRevision = 0;
  const saveProfile = (sync = true) => {
    profileRevision++;
    const state = get();
    void offlineSyncService.saveLocalSnapshot(snapshotFromState(state)).catch(() => {});
    if (sync && cleanPhone(state.userPhone)) {
      void offlineSyncService.sendOrQueue('PUT', '/api/user/profile', {
        phone: state.userPhone, name: state.userName, languageCode: state.activeLanguageCode,
        themeMode: state.themeMode, fontScale: state.fontScale, speechRate: state.speechRate,
      }).catch(() => {});
    }
  };

  // Invalidate callbacks even when the recorder has already handed off to transcription.
  let voiceEpoch = 0;
  let conversationNumber = 0;
  let nearbyEpoch = 0;
  let nextSpokenStep = 0;
  let pendingStops: string[] | null = null;
  const localized = (en: string, hi: string, mr: string) =>
    get().activeLanguageCode === 'hi' ? hi : get().activeLanguageCode === 'mr' ? mr : en;
  let navigationSpeaker: typeof import('../services/continuousVisionManager').continuousVisionManager | undefined;
  const cancelVoiceInput = () => {
    voiceEpoch++;
    pendingStops = null;
    if (get().voiceState === 'listening') void voiceRecordingService.stopRecording().catch(() => {});
    const { voiceState } = get();
    set({
      voiceSearchForNavigationPending: false,
      listenOnceAfterSpeech: false,
      ...(voiceState === 'listening' || voiceState === 'thinking' ? { voiceState: 'idle' as const } : {}),
    });
  };

  const cancelNavigationListening = () => {
    navigationSpeaker?.clearNavigationPrompts();
    cancelVoiceInput();
  };

  const reportVoiceFailure = (message: string, pauseLoop = false) => {
    set({
      voiceState: isCriticalSpeechActive() ? 'speaking' : 'idle',
      voiceSearchForNavigationPending: false,
      lastAnnouncement: message,
      ...(pauseLoop ? {
        continuousVoiceEnabled: false, isVoiceLoopActive: false,
        voiceError: get().isVoiceLoopActive ? message : '',
      } : {}),
    });
    if (!get().isVoiceMuted && !isCriticalSpeechActive()) void get().speak(message);
  };

  const micCue = (ready: boolean) => {
    if ((!get().isVoiceLoopActive && get().activeMode !== 'navigate') || isCriticalSpeechActive()) return;
    triggerMicHaptic(ready);
    if (get().isVoiceMuted) return;
    try {
      const player = createAudioPlayer(ready
        ? require('../../assets/mic-ready.wav')
        : require('../../assets/mic-processing.wav'));
      setTimeout(() => player.remove(), 1500);
      player.play();
    } catch {
      // Audio focus or browser autoplay can be unavailable. Keep haptics and the live label.
    }
  };

  const submitRecording = async (result: VoiceRecordingResult, epoch: number, automatic: boolean) => {
    if (epoch !== voiceEpoch) return;
    set({ microphoneReady: false });
    micCue(false);
    const language = get().activeLanguageCode;
    let text: string;
    if (!result.uri && !result.blob && !result.liveTranscript && get().isVoiceLoopActive) {
      return reportVoiceFailure(voiceMessages(language).mic, true);
    }
    if (!result.liveTranscript?.trim() && !result.speechDetected && (automatic || result.durationMs < 500)) {
      if (get().voiceSearchForNavigationPending || !get().isVoiceLoopActive) {
        reportVoiceFailure(voiceMessages(language).empty);
      } else set({ voiceState: 'idle' });
      return;
    }
    set({ voiceState: 'thinking' });
    try {
      text = await resolveRecordingTranscript(result, language, requestWhisperSTT);
    } catch (error) {
      if (epoch === voiceEpoch) reportVoiceFailure(recordingFailure(language, error), true);
      return;
    }
    if (epoch !== voiceEpoch) return;
    if (!text) return reportVoiceFailure(voiceMessages(language).empty);
    if (get().isVoiceLoopActive) set({ voiceTranscript: text, voiceReply: '' });
    await get().processVoiceInput(text);
  };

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
      case 'outsideServiceArea': text = phrases.outsideServiceArea; break;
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
      'outsideServiceArea', 'locationTimeout', 'locationUnavailable', 'routeError', 'routeNotFound',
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
      navigationSpeaker?.clearNavigationPrompts();
      triggerWarningHaptic();
    } else if (effect.key === 'routeReady') {
      triggerSuccessHaptic();
    }
    const nav = store.navigationState;
    if (effect.key === 'confirmDestination' && nav.itinerary?.via.length) {
      const names = nav.itinerary.via.map(place => place.name).join(', ');
      text = localized(`Walk from here via ${names}. `, `यहाँ से ${names} होकर पैदल। `, `इथून ${names} मार्गे पायी. `) + text;
    }
    if (effect.key === 'chooseDestination' && nav.itinerary) text = `${nav.query}. ${text}`;
    if (effect.key === 'routeReady' && nav.route) {
      if (nav.route.safetyInfo?.provider === 'osrm') {
        text += localized(' Backup foot route. Check crossings and sidewalks.', ' वैकल्पिक पैदल मार्ग। सड़क और फुटपाथ जाँचें।', ' पर्यायी पायी मार्ग. रस्ता आणि पदपथ तपासा.');
      }
    }
    if (effect.key === 'nearDestination' && nav.route && nav.selectedPlace &&
        distanceBetween(nav.selectedPlace, nav.route.shape[nav.route.shape.length - 1]) > 15) {
      text = localized('End of the mapped path. The entrance is unverified.', 'नक्शे का रास्ता समाप्त। प्रवेश द्वार की पुष्टि नहीं हुई।', 'नकाशातील मार्ग संपला. प्रवेशद्वार तपासा.');
    }
    announceForScreenReader(text);
    const listenOnceAfterSpeech = ['chooseDestination', 'confirmDestination', 'selectPrompt'].includes(effect.key);
    get().speakNavigationMessage(text, listenOnceAfterSpeech);
  };

  dispatchNavigationAction = (action: NavigationAction) => {
    if (['SET_DESTINATION', 'CANCEL', 'CONFIRM', 'REJECT', 'SELECT'].includes(action.type)) {
      cancelNavigationListening();
      set({ navigationError: null });
    } else if (action.type === 'ROUTE_COMPLETE') {
      set({ navigationError: null });
    }
    if (['SET_DESTINATION', 'CANCEL', 'CONFIRM'].includes(action.type)) {
      nearbyEpoch++;
      set({ isLoadingFacilities: false, showFacilitiesSheet: false });
    }
    const previousState = get().navigationState;
    const result = reduceNavigation(previousState, action);
    if (result.state !== previousState) set({ navigationState: result.state });
    if (action.type === 'ROUTE_COMPLETE' && result.state.route === action.route) {
      navigationSpeaker?.clearNavigationPrompts();
      nextSpokenStep = 0;
      lastNavigationFix = null;
      routeTrackerState = createRouteTrackerState(routeTrackerState.lastRerouteAt);
      if (get().activeMode !== 'navigate') {
        set({ activeMode: 'navigate' });
      }
    }
    if (previousState.status === 'NAVIGATING' && result.state.status !== 'NAVIGATING') {
      routeTrackerState = createRouteTrackerState();
      lastNavigationFix = null;
      navigationSpeaker?.clearNavigationPrompts();
    }
    for (const effect of result.effects) {
      if (effect.type === 'speak') speakNavigation(effect);
      else if (effect.type === 'search') {
        void (async () => {
          try {
            const customOrigin = get().navigationOriginMode === 'custom' ? get().customOriginPlace : null;
            const cached = get().liveUserPosition;
            const isFresh = cached && Date.now() >= cached.timestamp && Date.now() - cached.timestamp < maxLocationAgeMs;
            const location = customOrigin
              ? { lat: customOrigin.lat, lon: customOrigin.lon }
              : isFresh
                ? { lat: cached.lat, lon: cached.lon, timestamp: cached.timestamp }
                : await getCurrentFix(Location, Location.Accuracy.Balanced);
            const travelMode = get().navigationTravelMode;
            const radiusMeters = travelMode === 'pedestrian'
              ? undefined
              : travelMode === 'bicycle'
                ? 25000
                : 50000;
            const result = await searchPlaces(effect.query, location, { radiusMeters });
            if (get().navigationState.status !== 'SEARCHING' || get().navigationState.searchId !== effect.searchId) return;
            if (result.status === 'ok' || result.status === 'empty') {
              dispatchNavigationAction({ type: 'SEARCH_COMPLETE', searchId: effect.searchId, places: result.places });
            } else if (result.status === 'location_unavailable') {
              dispatchNavigationAction({ type: 'LOCATION_FAILED', searchId: effect.searchId, reason: 'unavailable' });
            } else if (result.status === 'outside_service_area') {
              dispatchNavigationAction({ type: 'SEARCH_FAILED', searchId: effect.searchId, outsideServiceArea: true });
            } else {
              dispatchNavigationAction({ type: 'SEARCH_FAILED', searchId: effect.searchId });
            }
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
          navigationSpeaker?.clearNavigationPrompts();
        }
        void (async () => {
          const language: 'en' | 'hi' = get().activeLanguageCode === 'hi' ? 'hi' : 'en';
          try {
            const customOrigin = !effect.rerouting && get().navigationOriginMode === 'custom'
              ? get().customOriginPlace
              : null;
            const cached = get().liveUserPosition;
            const isFresh = cached && cached.timestamp <= Date.now() && Date.now() - cached.timestamp < maxLocationAgeMs;
            const origin = effect.origin ||
              (customOrigin
                ? { lat: customOrigin.lat, lon: customOrigin.lon }
                : isFresh
                  ? { lat: cached.lat, lon: cached.lon }
                  : await getCurrentFix(Location, Location.Accuracy.Balanced));
            const travelMode = get().navigationTravelMode;
            const via = effect.rerouting && previousState.route
              ? remainingStops(previousState.route, previousState.navigationProgressMeters)
              : previousState.itinerary?.via;
            const current = () => get().navigationState.routeRequestId === effect.routeRequestId;
            if (!current()) return;
            const route = via?.length
              ? await walkVia(origin, via, effect.place, language, current)
              : await requestWalkingRoute(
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
                    : error.code === 'OUTSIDE_SERVICE_AREA' ? 'outsideServiceArea' : 'failed'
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
  voiceTranscript: '',
  voiceReply: '',
  voiceError: '',
  microphoneReady: false,
  voiceState: 'idle',
  setVoiceState: (state) => set({ voiceState: state }),
  continuousVoiceEnabled: false,
  setContinuousVoiceEnabled: (enabled) => get().setVoiceLoopActive(enabled),
  lastAnnouncement: 'NAVIDOOR AI Vision Assist Ready. Tap mic or rotate wheel.',
  speechRate: 1.0,
  setSpeechRate: (rate) => { set({ speechRate: rate }); saveProfile(); },
  isVoiceMuted: false,
  setVoiceMuted: (muted) => {
    set({ isVoiceMuted: muted });
    if (muted) {
      if (!isCriticalSpeechActive()) {
        stopSpeech();
        if (get().voiceState === 'speaking') set({ voiceState: 'idle' });
      }
      navigationSpeaker?.clearNavigationPrompts();
    } else {
      unlockWebSpeech();
    }
  },
  toggleVoiceMute: () => {
    const next = !get().isVoiceMuted;
    get().setVoiceMuted(next);
  },
  speakNavigationMessage: (text, listenOnce = false) => {
    set({ lastAnnouncement: text, ...(get().isVoiceLoopActive && { voiceReply: text }) });
    if (get().isVoiceMuted) return;
    const epoch = voiceEpoch;
    void import('../services/continuousVisionManager').then(({ continuousVisionManager }) => {
      if (epoch === voiceEpoch && !get().isVoiceMuted) {
        navigationSpeaker = continuousVisionManager;
        navigationSpeaker.enqueueNavigationPrompt(text, listenOnce);
      }
    }).catch((error: unknown) => console.error('[Navigation] Could not queue guidance:', error));
  },
  speak: async (text, interrupt = true) => {
    if (!text || !text.trim()) return;
    if (get().isVoiceMuted) {
      set({ lastAnnouncement: text.trim(), ...(get().isVoiceLoopActive && { voiceReply: text.trim() }) });
      if (get().voiceState === 'thinking') set({ voiceState: 'idle' });
      return;
    }
    const epoch = voiceEpoch;
    const activeLang = get().activeLanguageCode;
    let finalSpeechText = text.trim();

    // Auto-translate any text containing English words to active language before TTS readout
    const hasEnglishWords = /[a-zA-Z]/.test(finalSpeechText);
    if (activeLang !== 'en' && hasEnglishWords) {
      try {
        finalSpeechText = await requestTranslation(finalSpeechText, activeLang);
      } catch (e) {}
    }

    if (epoch !== voiceEpoch || get().isVoiceMuted || isCriticalSpeechActive()) return;
    set({ lastAnnouncement: finalSpeechText, ...(get().isVoiceLoopActive && { voiceReply: finalSpeechText }), voiceState: 'speaking', listenOnceAfterSpeech: false });
    try {
      await speakAnnouncement(finalSpeechText, { rate: get().speechRate, interrupt, languageCode: activeLang });
    } catch (error) {
      console.error('[VOICE] TTS start failed:', error);
      set({ voiceState: 'idle' });
    }
  },
  cancelVoiceInput,
  stopVoice: () => {
    cancelNavigationListening();
    if (isCriticalSpeechActive()) return;
    stopSpeech();
    set({ voiceState: 'idle', isReadingAloud: false, listenOnceAfterSpeech: false });
  },

  startVoiceListening: async () => {
    if (get().voiceState === 'listening' || isCriticalSpeechActive()) return;
    const epoch = ++voiceEpoch;
    stopSpeech();
    set({ voiceState: 'idle', isReadingAloud: false, listenOnceAfterSpeech: false });
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (epoch !== voiceEpoch || get().voiceState !== 'idle') return;
    set({ voiceState: 'listening', microphoneReady: false });
    if (!get().isVoiceLoopActive && get().activeMode !== 'navigate') {
      try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); } catch {}
    }

    const started = await voiceRecordingService.startRecording(get().activeLanguageCode, (result) => {
      return submitRecording(result, epoch, true).catch((error) => {
        if (epoch === voiceEpoch) reportVoiceFailure(recordingFailure(get().activeLanguageCode, error));
      });
    }, get().isVoiceLoopActive).catch(() => false);
    if (epoch !== voiceEpoch) {
      if (started && get().voiceState !== 'listening') await voiceRecordingService.stopRecording().catch(() => {});
      return;
    }
    if (!started) reportVoiceFailure(voiceMessages(get().activeLanguageCode).mic, true);
    else if (get().voiceState === 'listening') {
      set({ microphoneReady: true });
      micCue(true);
    }
  },

  stopVoiceListening: async () => {
    if (get().voiceState !== 'listening') return;
    const epoch = ++voiceEpoch;
    set({ voiceState: 'thinking' });
    try {
      await submitRecording(await voiceRecordingService.stopRecording(), epoch, false);
    } catch (error) {
      if (epoch === voiceEpoch) reportVoiceFailure(recordingFailure(get().activeLanguageCode, error));
    }
  },

  processVoiceInput: async (input: string) => {
    const epoch = voiceEpoch;
    const cleanInput = (input || '').trim();
    const activeLang = get().activeLanguageCode;

    const emergencyCommand = parseEmergencyCommand(cleanInput);
    if (get().isVoiceLoopActive && /^(stop listening|end conversation|close assistant|सुनना बंद करो|ऐकणे थांबवा)[.!?।]*$/i.test(cleanInput)) {
      get().setVoiceLoopActive(false);
      return;
    }
    if (emergencyCommand) {
      set({ voiceSearchForNavigationPending: false });
      if (emergencyCommand.action === 'triggerSosAlert') get().triggerSosAlert({ source: 'voice_command', context: cleanInput });
      else if (emergencyCommand.action === 'openSosModal') get().setSosModalOpen(true);
      return;
    }

    const nav = get().navigationState;
    const navIntent = parseNavIntent(cleanInput, nav);
    const inMap = get().activeMode === 'navigate' || nav.status === 'NAVIGATING';
    const answer = (message: string, listen = false) => {
      set({ voiceState: 'idle', voiceSearchForNavigationPending: false });
      get().speakNavigationMessage(message, listen);
    };
    const phrases = getTranslation(activeLang).navigation || getTranslation('en').navigation!;
    if (inMap && /where am i|my (?:current )?location|main kaha|मैं कहाँ|मैं कहां|मी कुठे/i.test(cleanInput)) {
      const pos = get().liveUserPosition;
      if (!pos || pos.timestamp > Date.now() || Date.now() - pos.timestamp > maxLocationAgeMs) return answer(phrases.locationUnavailable);
      if (!isInPuneRegion(pos.lat, pos.lon)) return answer(phrases.outsideServiceArea);
      const address = get().liveUserAddress || `${pos.lat.toFixed(5)}, ${pos.lon.toFixed(5)}`;
      return answer(localized(`Near ${address}.`, `${address} के पास।`, `${address} जवळ.`) +
        (pos.accuracy != null && pos.accuracy > 20 ? ' ' + phrases.gpsWeak : ''));
    }
    if (inMap && /how (?:much time|long)|time (?:is )?left|\beta\b|when .*arrive|कितना समय|किती वेळ|kitna (?:time|samay)/i.test(cleanInput)) {
      if (!nav.route || nav.status !== 'NAVIGATING') return answer(phrases.distanceUnavailable);
      if (routeTrackerState.gpsWeak) return answer(phrases.gpsWeak);
      const meters = nav.remainingRouteDistanceMeters ?? nav.route.distanceMeters;
      const mins = Math.max(1, Math.round(estimateRemainingSeconds(nav.route, meters) / 60));
      return answer(phrases.remainingRouteDistance(meters) + localized(` About ${mins} minutes.`, ` करीब ${mins} मिनट।`, ` सुमारे ${mins} मिनिटे.`));
    }
    if (inMap && /^(?:(?:read|tell me|show)(?: me)? (?:the |my )?)?(?:(?:route |next |more )?steps?|itinerary|route plan|what(?:'s| is) next|अगला मोड़|पुढचे वळण)[?.!।]*$/i.test(cleanInput)) {
      if (!nav.route || nav.status !== 'NAVIGATING') return answer(phrases.distanceUnavailable);
      if (routeTrackerState.gpsWeak) return answer(phrases.gpsWeak);
      const steps = getRouteSteps(nav.route, nav.navigationProgressMeters).filter(step => step.status !== 'completed');
      if (/itinerary|route plan/i.test(cleanInput)) {
        set({ voiceState: 'idle', voiceSearchForNavigationPending: false });
        const points = await itineraryOverview(nav.route, steps);
        const latest = get().navigationState;
        if (epoch !== voiceEpoch || latest.route !== nav.route || latest.status !== 'NAVIGATING' ||
            latest.lastSpeech !== nav.lastSpeech || latest.routeRequestId !== nav.routeRequestId ||
            get().voiceState !== 'idle' || isCriticalSpeechActive()) return;
        const intro = localized('Route overview', 'मार्ग का सारांश', 'मार्गाचा आढावा');
        get().speakNavigationMessage([intro, ...points, nav.selectedPlace?.name].filter(Boolean).join('. '));
        return;
      }
      const start = /(?:next|more) steps/i.test(cleanInput) ? nextSpokenStep : 0;
      const page = steps.filter(step => step.index >= start).slice(0, 3);
      if (!page.length) return answer(localized('End of the route steps.', 'मार्ग के निर्देश समाप्त।', 'मार्गाच्या सूचना संपल्या.'));
      nextSpokenStep = page[page.length - 1].index + 1;
      return answer(page.map(step => `${step.index + 1}. ${step.instruction}`).join(' '));
    }
    if (inMap && get().showFacilitiesSheet && !['CONFIRMING', 'CHOOSING'].includes(nav.status)) {
      const choice = nearbyChoice(cleanInput);
      if (choice) {
        const facility = get().nearbyFacilities[choice - 1];
        if (facility && nav.status === 'NAVIGATING') {
          return answer(localized('Say stop navigation first.', 'पहले नेविगेशन बंद करो बोलें।', 'आधी नेव्हिगेशन बंद करा म्हणा.'));
        }
        if (facility) return get().navigateToFacility(facility);
        return answer(phrases.selectPrompt, true);
      }
    }
    const category = nearbyQuery(cleanInput);
    if (inMap && category && ['CHOOSING', 'CONFIRMING'].includes(nav.status)) {
      return answer(localized('Say cancel first to search nearby.', 'पहले रद्द करें बोलें।', 'आधी रद्द करा म्हणा.'));
    }
    if (inMap && category && !/\b(?:from|via)\b/i.test(cleanInput)) {
      set({ voiceState: 'idle', voiceSearchForNavigationPending: false });
      await get().loadNearbyFacilities(category);
      return;
    }
    if (pendingStops && (isVoiceExitCommand(cleanInput) || /^(?:no|cancel|नहीं|नाही)[.!?]?$/i.test(cleanInput))) {
      pendingStops = null;
      return answer(phrases.cancelled);
    }
    if ((!navIntent || navIntent.type === 'SET_DESTINATION') && (pendingStops || isPlanRequest(cleanInput))) {
      if (nav.status === 'NAVIGATING') {
        return answer(localized('Say stop navigation before starting a new route.', 'पहले नेविगेशन बंद करो बोलें।', 'आधी नेव्हिगेशन बंद करा म्हणा.'));
      }
      const pending = pendingStops;
      pendingStops = null;
      const plan = pending
        ? { source: null, stops: pending, destination: navIntent?.query || cleanInput }
        : await extractPlan(cleanInput, activeLang);
      if (epoch !== voiceEpoch || get().navigationState.searchId !== nav.searchId) return;
      const via = plan?.source ? [plan.source, ...plan.stops] : plan?.stops ?? [];
      if (!plan?.destination && navIntent?.query && !plan && !/\b(?:from|via|se|to)$|\bvia\b|पासून| से /i.test(cleanInput)) {
        set({ activeMode: 'navigate', voiceState: 'idle' });
        dispatchNavigationAction(navIntent);
        return;
      }
      if (!plan?.destination || (plan.stops.length > 3 && !pending)) {
        pendingStops = via.length <= 4 ? via : [];
        return answer(localized('Where would you like to walk?', 'आप पैदल कहाँ जाना चाहते हैं?', 'तुम्हाला पायी कुठे जायचे आहे?'), true);
      }
      const [query, ...remaining] = [...via, plan.destination];
      set({ activeMode: 'navigate', navigationTravelMode: 'pedestrian', navigationOriginMode: 'gps', customOriginPlace: null, voiceState: 'idle' });
      dispatchNavigationAction({ type: 'SET_DESTINATION', query, remaining });
      return;
    }
    if (navIntent) {
      set({ voiceState: 'idle', voiceSearchForNavigationPending: false });
      if (navIntent.type === 'SET_DESTINATION') set({ activeMode: 'navigate' });
      get().dispatchNavigation(navIntent);
      return;
    }

    const exitCommand = isVoiceExitCommand(cleanInput);
    if (exitCommand) {
      console.log('[VOICE] Exit command detected before AI request');
      set({ voiceSearchForNavigationPending: false, isVoiceLoopActive: false, continuousVoiceEnabled: false });
      get().stopVoice();
      return;
    }

    if (get().voiceSearchForNavigationPending) {
      set({ voiceSearchForNavigationPending: false, voiceState: 'idle' });
      if (cleanInput && cleanInput.length >= 2) {
        get().searchNavigationDestination(cleanInput);
      } else {
        get().speakNavigationMessage(voiceMessages(activeLang).empty);
      }
      return;
    }

    const transcriptWithoutTags = cleanInput.replace(/[\[\(](?:clapping|applause|music|noise|silence|blank audio|blank_audio|laughter|laughing|cough|coughing|breathing|traffic|horn|crowd|chatter)[\]\)]/gi, '').replace(/[.,!?;:'"\s]/g, '').toLowerCase();
    const onlySoundTags = cleanInput.length > 0 && transcriptWithoutTags.length === 0;
    const punctuationOnly = cleanInput.length > 0 && !/[\p{L}\p{N}]/u.test(cleanInput);
    const fillerOnly = transcriptWithoutTags === 'you';
    const droppedReason = !cleanInput ? 'empty' : onlySoundTags ? 'sound-tag-only' : fillerOnly ? 'filler-only' : punctuationOnly ? 'punctuation-only' : null;
    if (droppedReason) {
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
        get().setProfileOpen(true);
        const msg = activeLang === 'mr' ? 'प्रोफाईल आणि भाषा सेटिंग्ज उघडत आहे.' : (activeLang === 'hi' ? 'प्रोफाइल और भाषा सेटिंग्स खोली जा रही हैं।' : 'Opening Profile and Language settings.');
        get().speak(msg);
      } else if (parsed.action === 'logoutUser') {
        get().setProfileOpen(true);
        set({ confirmProfileSignOut: true });
      } else if (parsed.action === 'closeModal') {
        get().setProfileOpen(false);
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
        get().triggerSosAlert({ source: 'voice_command', context: cleanInput });
      } else if (parsed.action === 'toggleSpatialAudio') {
        get().toggleSpatialAudio();
      } else if (parsed.action === 'voiceSearch') {
        const results = voiceSearchService.search(parsed.searchQuery || '', get().medicines);
        if (!parsed.searchQuery) {
          get().speak(voiceMessages(activeLang).search);
        } else if (results.length > 0) {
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
        voiceConversation: get().isVoiceLoopActive,
        conversationNumber,
        detectedObjects: get().detectedObjects,
        visionSnapshot: get().visionSnapshot,
        activeMode: get().activeMode,
        torchOn: get().torchOn
      };
      const { answer, intent } = await voiceConversationService.processUserSpeech(input, get().activeLanguageCode, liveContext);
      if (epoch !== voiceEpoch) return;

      if (intent) {
        if (intent.action === 'logoutUser') {
          get().setProfileOpen(true);
          set({ confirmProfileSignOut: true });
          return;
        } else if (intent.action === 'openProfileModal') {
          get().setProfileOpen(true);
        } else if (intent.action === 'openSosModal') {
          get().setSosModalOpen(true);
        } else if (intent.action === 'openFamilyCompanion') {
          get().setFamilyCompanionOpen(true);
        } else if (intent.action === 'closeModal') {
          get().setProfileOpen(false);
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
          get().triggerSosAlert({ source: 'voice_command', context: cleanInput });
        } else if ((intent as any).action === 'callFamily') {
          get().callPrimaryEmergencyContact();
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
        await get().speak(answer);
      } else {
        set({ voiceState: 'idle' });
      }
    } catch (err: any) {
      if (epoch !== voiceEpoch) return;
      reportVoiceFailure(voiceMessages(activeLang).chat);
    }
  },

  // User Profile
  userName: '',
  userPhone: '',
  savePersonalDetails: (name, phone) => {
    const nextPhone = cleanPhone(phone);
    const previous = cleanPhone(get().userPhone);
    set({
      userName: name.trim(), userPhone: nextPhone,
      ...(previous && previous !== nextPhone ? {
        liveLocationSharing: false, activePairingConnection: null, familyConnectionStatus: 'idle' as const,
        familyConnectedUserPhone: null, familyConnectedUserData: null,
      } : {}),
    });
    saveProfile();
  },
  setUserName: (name) => get().savePersonalDetails(name, get().userPhone),
  setUserPhone: (phone) => {
    if (cleanPhone(phone)) get().savePersonalDetails(get().userName, phone);
  },
  userLanguage: 'English (US)',
  activeLanguageCode: 'en',
  setUserLanguage: (lang) => {
    set({ userLanguage: lang });
    saveProfile(false);
  },
  setActiveLanguageCode: (code) => {
    const displayName = LANGUAGE_DISPLAY_NAMES[code] || 'English';
    set({ activeLanguageCode: code, userLanguage: displayName });
    saveProfile();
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
  setVoiceLoopActive: (active) => {
    if (active && get().isVoiceLoopActive) return;
    if (!active) get().stopVoice();
    else {
      conversationNumber++;
      unlockWebSpeech();
    }
    set({ isVoiceLoopActive: active, continuousVoiceEnabled: active,
      voiceError: '', voiceTranscript: '', voiceReply: '', microphoneReady: false });
  },
  toggleVoiceLoop: () => get().setVoiceLoopActive(!get().isVoiceLoopActive),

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
  waitForLiveOcr: null as ((() => Promise<void>) | null),
  setWaitForLiveOcr: (fn: (() => Promise<void>) | null) => set({ waitForLiveOcr: fn }),
  triggerYoloScan: () => {
    const s = get();
    const isVisionMode = ['assist', 'navigate', 'read', 'medicine', 'transport'].includes(s.activeMode);
    const isProfileOrModalActive = 
      s.isFirstTimeUser || 
      s.isProfileOpen ||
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
      s.isProfileOpen ||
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
    saveProfile();
  },
  appearance: 'light',
  setAppearance: (appearance) => { set({ appearance }); saveProfile(false); },
  liveLocationSharing: false,
  setLiveLocationSharing: (liveLocationSharing) => { set({ liveLocationSharing }); saveProfile(false); },
  fontScale: 'normal',
  setFontScale: (fontScale) => { set({ fontScale }); saveProfile(); },

  navigationState: initialNavigationState,
  navigationTravelMode: 'pedestrian' as TravelMode,
  setNavigationTravelMode: (mode) => {
    set({ navigationTravelMode: mode });
    const nav = get().navigationState;
    if (nav.status === 'NAVIGATING' && nav.selectedPlace) {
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
  },
  useCurrentLocationAsOrigin: () => {
    set({ navigationOriginMode: 'gps', customOriginPlace: null });
  },
  nearbyFacilities: [],
  selectedFacilityCategory: 'all',
  selectedFacilityId: null,
  isLoadingFacilities: false,
  facilitiesError: null,
  showFacilitiesSheet: false,
  setShowFacilitiesSheet: (open) => {
    if (!open) nearbyEpoch++;
    set({ showFacilitiesSheet: open, ...(!open && { isLoadingFacilities: false }) });
  },
  loadNearbyFacilities: async (category) => {
    const request = ++nearbyEpoch;
    const targetCategory = category ?? get().selectedFacilityCategory;
    set({
      selectedFacilityCategory: targetCategory,
      nearbyFacilities: [],
      isLoadingFacilities: true,
      facilitiesError: null,
      showFacilitiesSheet: true,
    });
    try {
      const customOrigin = get().navigationOriginMode === 'custom' ? get().customOriginPlace : null;
      const cached = get().liveUserPosition;
      const isFresh = cached && cached.timestamp <= Date.now() && Date.now() - cached.timestamp < maxLocationAgeMs;
      const origin = customOrigin
        ? { lat: customOrigin.lat, lon: customOrigin.lon }
        : isFresh
          ? { lat: cached.lat, lon: cached.lon }
          : await getCurrentFix(Location, Location.Accuracy.Balanced);
      const result = await fetchNearbyFacilities(origin, targetCategory, 2500);
      if (request !== nearbyEpoch) return;
      const facilities = result.places;
      const phrases = getTranslation(get().activeLanguageCode).navigation || getTranslation('en').navigation!;
      if (result.status === 'unavailable' || result.status === 'outside_service_area') {
        const message = result.status === 'outside_service_area' ? phrases.outsideServiceArea : phrases.nearbyUnavailable;
        set({ nearbyFacilities: [], selectedFacilityId: null, isLoadingFacilities: false, facilitiesError: message });
        get().speakNavigationMessage(message);
        return;
      }
      set({
        nearbyFacilities: facilities,
        selectedFacilityId: facilities[0]?.id ?? null,
        isLoadingFacilities: false,
        facilitiesError: facilities.length === 0 ? 'No matching nearby facilities found within 2.5 km.' : null,
      });
      if (facilities.length > 0) {
        triggerSuccessHaptic();
        const list = facilities.slice(0, 3).map((item, i) =>
          phrases.placeChoice(i + 1, item.name, item.area, item.distanceMeters)).join('. ');
        const message = (result.source === 'local' ? phrases.nearbyLocal + ' ' : '') + list +
          localized('. Say a number to walk there.', '। पैदल जाने के लिए नंबर बोलें।', '. पायी जाण्यासाठी क्रमांक सांगा.');
        announceForScreenReader(message);
        get().speakNavigationMessage(message, true);
      } else {
        triggerWarningHaptic();
        announceForScreenReader(phrases.noResults);
        get().speakNavigationMessage(phrases.noResults);
      }
    } catch (error) {
      if (request !== nearbyEpoch) return;
      const phrases = getTranslation(get().activeLanguageCode).navigation || getTranslation('en').navigation!;
      const msg = error instanceof LocationFixError ? phrases.locationUnavailable : phrases.nearbyUnavailable;
      get().speakNavigationMessage(msg);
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
    cancelNavigationListening();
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
      navigationTravelMode: 'pedestrian',
      selectedFacilityId: facility.id,
      navigationError: null,
    });
    const nextSearchId = get().navigationState.searchId + 1;
    set((state) => ({
      navigationState: {
        ...state.navigationState,
        status: 'SEARCHING',
        itinerary: undefined,
        routeRequestId: state.navigationState.routeRequestId + 1,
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
  clearNearbyFacilities: () => {
    nearbyEpoch++;
    set({
      isLoadingFacilities: false,
      nearbyFacilities: [],
      selectedFacilityId: null,
      facilitiesError: null,
      showFacilitiesSheet: false,
    });
  },
  voiceSearchForNavigationPending: false,
  startNavigationVoiceSearch: async () => {
    if (get().voiceState === 'listening') {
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
  selectNavigationPlace: (index) => {
    dispatchNavigationAction({ type: 'SELECT', index });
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
    if (!isInPuneRegion(fix.lat, fix.lon)) return get().announceNavigationGpsWeak();
    const navigation = get().navigationState;
    if (navigation.status !== 'NAVIGATING' || !navigation.route ||
        (lastNavigationFix && fix.timestamp <= lastNavigationFix.timestamp)) return;
    const expectedRouteLanguage: 'en' | 'hi' = get().activeLanguageCode === 'hi' ? 'hi' : 'en';
    if (navigation.routeLanguage && navigation.routeLanguage !== expectedRouteLanguage) {
      get().syncNavigationLanguage();
      return;
    }

    const result = updateRouteTracker(navigation.route, routeTrackerState, fix, Date.now());
    if (result.state.gpsWeak) return get().announceNavigationGpsWeak();
    const firstReliableFix = !lastNavigationFix || routeTrackerState.gpsWeak;
    lastNavigationFix = fix;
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
    routeTrackerState = result.state;
    const event = result.events[0];
    dispatchNavigationAction({
      type: 'TRACKING_UPDATE',
      progressMeters: result.state.progressMeters,
      remainingMeters: result.remainingMeters,
      currentInstruction: result.currentInstruction,
      currentPosition: { lat: fix.lat, lon: fix.lon },
      turnPrompt: event?.type === 'turn'
        ? { stage: event.stage, instruction: event.instruction }
        : undefined,
      nearDestination: event?.type === 'nearDestination',
    });
    if (firstReliableFix && !event && !result.state.offRouteFixes) {
      const step = getRouteSteps(navigation.route, result.state.progressMeters).find(item => item.status === 'active');
      if (step && step.type !== 4) get().speakNavigationMessage(step.instruction);
    }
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
    const directionLabels: Record<RelativeDirection, string> = language === 'mr'
      ? {
        ahead: 'समोर', slightRight: 'थोडे उजवीकडे', right: 'उजवीकडे',
        behind: 'मागे', left: 'डावीकडे', slightLeft: 'थोडे डावीकडे',
      }
      : language === 'hi'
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
    if (get().navigationState.status !== 'NAVIGATING' || routeTrackerState.gpsWeak) return;
    routeTrackerState = { ...routeTrackerState, gpsWeak: true, offRouteFixes: 0 };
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

    if (get().isOcrScanning) return;
    set({ isOcrScanning: true });
    try {
      // Preserve the view at tap time when inference is already underway.
      const pendingLive = get().waitForLiveOcr?.();
      if (!ocrVisionService.isBusy) await pendingLive;
      if (get().activeMode !== activeMode) return;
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
        const message = 'Camera image unavailable. Check camera access and try again.';
        get().clearOcrResults();
        set({ lastAnnouncement: message });
        get().speak(message, true);
        return;
      }

      get().speak('Scanning text...', true);
      await pendingLive;
      if (get().activeMode !== activeMode) return;
      const scan = () => ocrVisionService.analyzeFrame(
        base64Data!,
        get().activeLanguageCode,
        mode,
        resolvedHint,
        mode === 'deep' && activeMode !== 'read',
        undefined,
        false,
        get().userPhone
      );
      let ocrResult = await scan();
      if (ocrResult.busy && !ocrResult.cancelled && await ocrVisionService.waitForAvailableEngine()) {
        if (get().activeMode !== activeMode) return;
        ocrResult = await scan();
      }
      if (get().activeMode !== activeMode) return;

      if (ocrResult?.busy) {
        const msg = 'Scanner is busy with the previous frame. Please try again.';
        set({ lastAnnouncement: msg });
        if (!ocrResult.cancelled) {
          get().speak(msg, true);
        }
        return;
      }

      if (ocrResult && ocrResult.success) {
        const announcement = activeMode === 'read' && ocrResult.text
          ? ocrResult.text
          : ocrResult.spokenSummary || 'No clear text detected.';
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
          await speakAnnouncement(announcement, {
            audioBase64: ocrResult.audioBase64,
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
        const fallbackMsg = ocrResult?.spokenSummary || 'No readable text found in frame.';
        set({ lastAnnouncement: fallbackMsg });
        get().speak(fallbackMsg, true);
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
  medicineTelegramAlertsEnabled: true,
  toggleMedicineTelegramAlerts: () => {
    const next = !get().medicineTelegramAlertsEnabled;
    set({ medicineTelegramAlertsEnabled: next });
    offlineSyncService.saveLocalSnapshot(snapshotFromState(get())).catch(() => {});
    const msg = next
      ? 'Telegram medicine reminders enabled for linked contacts.'
      : 'Telegram medicine reminders paused.';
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
    saveProfile(false);
    if (!get().userPhone) return;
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
    const revision = profileRevision;
    const cached = await offlineSyncService.loadLocalSnapshot();
    if (profileRevision !== revision) return;
    if (cached) {
      set((state) => {
        const nextLangCode = cached.activeLanguageCode || state.activeLanguageCode;
        const nextUserLang = cached.userLanguage || LANGUAGE_DISPLAY_NAMES[nextLangCode] || state.userLanguage;
        const restoredRole = cached.userRole === 'undecided' ? 'undecided' :
          cached.userRole === 'family_member' && cached.familyUser ? 'family_member' : 'navidoor_user';
        return {
          appearance: cached.appearance ?? state.appearance,
          liveLocationSharing: cached.liveLocationSharing ?? false,
          activePairingConnection: cached.activePairingConnection ?? null,
          userName: cached.userName || state.userName,
          userPhone: cached.userPhone || state.userPhone,
          returningUser: cached.returningUser ?? (cached.userPhone ? { name: cached.userName || 'NAVIDOOR User', phone: cached.userPhone } : state.returningUser),
          biometricEnabled: cached.biometricEnabled ?? state.biometricEnabled,
          activeLanguageCode: nextLangCode,
          userLanguage: nextUserLang,
          userRole: restoredRole,
          familyUser: cached.familyUser ?? state.familyUser,
          familyConnectedUserPhone: cached.familyConnectedUserPhone ?? state.familyConnectedUserPhone,
          familyConnectionStatus: cached.familyConnectionStatus ?? state.familyConnectionStatus,
          themeMode: cached.themeMode || state.themeMode,
          fontScale: cached.fontScale || state.fontScale,
          speechRate: typeof cached.speechRate === 'number' ? cached.speechRate : state.speechRate,
          medicineTelegramAlertsEnabled: cached.medicineTelegramAlertsEnabled ?? state.medicineTelegramAlertsEnabled,
          medicalProfile: cached.medicalProfile || state.medicalProfile,
          emergencyContacts: primaryFirst(cached.emergencyContacts ?? state.emergencyContacts),
          medicines: cached.medicines?.length ? cached.medicines : state.medicines,
          ocrHistory: Array.isArray(cached.ocrHistory) ? cached.ocrHistory : state.ocrHistory,
        };
      });
    }

    // 2. Background sync queue flush + Neon bootstrap pull
    set({ isSyncingData: true });
    try {
      const { remaining } = await offlineSyncService.flushSyncQueue();
      if (remaining || profileRevision !== revision || !get().userPhone) return;
      const phone = get().userPhone;
      const bootstrap = await offlineSyncService.fetchBootstrap(phone);
      if (profileRevision === revision && bootstrap?.success && bootstrap.user) {
        set((state) => {
          const nextLangCode = bootstrap.user.languageCode || state.activeLanguageCode;
          return {
            userName: bootstrap.user.name === 'NAVIDOOR User' ? state.userName : bootstrap.user.name || state.userName,
            activeLanguageCode: nextLangCode,
            userLanguage: LANGUAGE_DISPLAY_NAMES[nextLangCode] || state.userLanguage,
            themeMode: bootstrap.user.themeMode || state.themeMode,
            fontScale: bootstrap.user.fontScale || state.fontScale,
            speechRate: typeof bootstrap.user.speechRate === 'number' ? bootstrap.user.speechRate : state.speechRate,
            medicalProfile: bootstrap.medicalProfile
              ? {
                  bloodGroup: bootstrap.medicalProfile.bloodGroup ?? '',
                  allergies: Array.isArray(bootstrap.medicalProfile.allergies) ? bootstrap.medicalProfile.allergies : state.medicalProfile.allergies,
                  chronicConditions: Array.isArray(bootstrap.medicalProfile.chronicConditions) ? bootstrap.medicalProfile.chronicConditions : state.medicalProfile.chronicConditions,
                  primaryPhysician: bootstrap.medicalProfile.primaryPhysician ?? '',
                  notes: bootstrap.medicalProfile.notes || undefined,
                }
              : state.medicalProfile,
            // A new account can have contacts created on-device before a phone was supplied.
            emergencyContacts: primaryFirst(bootstrap.emergencyContacts?.length ? bootstrap.emergencyContacts : state.emergencyContacts),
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

  isProfileOpen: false,
  confirmProfileSignOut: false,
  setProfileOpen: (open) => {
    if (open) cancelVoiceInput();
    set({ isProfileOpen: open, confirmProfileSignOut: false });
  },
  returningUser: null,
  biometricEnabled: false,
  setBiometricEnabled: (enabled) => {
    set({ biometricEnabled: enabled });
    saveProfile(false);
  },
  signOut: () => {
    get().stopVoice();
    if (get().navigationState.status !== 'IDLE') get().dispatchNavigation({ type: 'CANCEL' });
    socketClient.disconnect();
    const prevPhone = get().userPhone;
    const prevName = get().userName;
    const prevBio = get().biometricEnabled;
    const savedReturning =
      prevPhone || (prevName && prevName !== 'NAVIDOOR User')
        ? { name: prevName || 'NAVIDOOR User', phone: prevPhone || '' }
        : get().returningUser;
    set({
      ...api.getInitialState(),
      userRole: 'undecided',
      isFirstTimeUser: false,
      returningUser: savedReturning,
      biometricEnabled: prevBio,
    });
    saveProfile(false);
  },
  signInReturningUser: async () => {
    const saved = get().returningUser;
    if (!saved) return { ok: false };
    if (saved.phone) {
      const lookup = await get().signInWithPhoneLookup(saved.phone);
      if (lookup.ok) return { ok: true, name: lookup.name };
    }
    profileRevision++;
    set({
      userName: saved.name || 'NAVIDOOR User',
      userPhone: saved.phone || '',
      userRole: 'navidoor_user',
      isFirstTimeUser: false,
    });
    saveProfile(false);
    return { ok: true, name: saved.name || 'NAVIDOOR User' };
  },
  signInWithPhoneLookup: async (phoneInput) => {
    const cleaned = cleanPhone(phoneInput);
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length < 7) {
      return { ok: false, message: 'Please provide a valid phone number.' };
    }

    const bootstrap = await offlineSyncService.fetchBootstrap(cleaned);
    if (bootstrap?.success && bootstrap.user) {
      profileRevision++;
      const nextLangCode: SupportedLanguageCode = bootstrap.user.languageCode || get().activeLanguageCode;
      const nextName =
        bootstrap.user.name && bootstrap.user.name !== 'NAVIDOOR User'
          ? bootstrap.user.name
          : get().returningUser?.name || 'NAVIDOOR User';
      set((state) => ({
        userName: nextName,
        userPhone: cleaned,
        returningUser: { name: nextName, phone: cleaned },
        userRole: 'navidoor_user',
        isFirstTimeUser: false,
        activeLanguageCode: nextLangCode,
        userLanguage: LANGUAGE_DISPLAY_NAMES[nextLangCode] || state.userLanguage,
        themeMode: bootstrap.user.themeMode || state.themeMode,
        fontScale: bootstrap.user.fontScale || state.fontScale,
        speechRate: typeof bootstrap.user.speechRate === 'number' ? bootstrap.user.speechRate : state.speechRate,
        medicalProfile: bootstrap.medicalProfile
          ? {
              bloodGroup: bootstrap.medicalProfile.bloodGroup ?? '',
              allergies: Array.isArray(bootstrap.medicalProfile.allergies) ? bootstrap.medicalProfile.allergies : state.medicalProfile.allergies,
              chronicConditions: Array.isArray(bootstrap.medicalProfile.chronicConditions) ? bootstrap.medicalProfile.chronicConditions : state.medicalProfile.chronicConditions,
              primaryPhysician: bootstrap.medicalProfile.primaryPhysician ?? '',
              notes: bootstrap.medicalProfile.notes || undefined,
            }
          : state.medicalProfile,
        emergencyContacts: primaryFirst(bootstrap.emergencyContacts?.length ? bootstrap.emergencyContacts : state.emergencyContacts),
        medicines: bootstrap.medications?.length ? bootstrap.medications : state.medicines,
        ocrHistory: Array.isArray(bootstrap.ocrScans) && bootstrap.ocrScans.length ? bootstrap.ocrScans : state.ocrHistory,
        lastSyncedAt: Date.now(),
      }));
      saveProfile(false);
      return { ok: true, name: nextName, message: `Welcome back, ${nextName}.` };
    }

    const saved = get().returningUser;
    if (saved?.phone && contactNumber(saved.phone) === contactNumber(cleaned)) {
      profileRevision++;
      set({
        userName: saved.name || 'NAVIDOOR User',
        userPhone: saved.phone,
        userRole: 'navidoor_user',
        isFirstTimeUser: false,
      });
      saveProfile(false);
      return { ok: true, name: saved.name || 'NAVIDOOR User', message: `Welcome back, ${saved.name || 'User'}.` };
    }

    return { ok: false, message: 'No saved account found for that phone number.' };
  },

  isSosModalOpen: false,
  setSosModalOpen: (open) => set({ isSosModalOpen: open }),
  isCallConfirmOpen: false,
  setCallConfirmOpen: (open) => set({ isCallConfirmOpen: open }),
  triggerEmergencyCallConfirm: () => {
    const contacts = get().emergencyContacts || [];
    const primary = contacts.find((c) => c.isPrimary) || contacts[0];
    const targetName =
      primary?.name ||
      get().familyConnectedUserData?.userName ||
      get().familyConnectedUserData?.name ||
      'Family Member';
    const targetPhone = (primary?.phone || get().familyConnectedUserPhone || '').trim();

    set({ suppressSosTapsUntil: Date.now() + 1500 });
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); } catch {}

    if (!targetPhone) {
      get().speak('No emergency contact phone number saved.', true);
      return;
    }

    set({ isCallConfirmOpen: true });
    get().speak(`Call ${targetName}? Double tap anywhere to confirm, or wait to cancel.`, true);
  },
  suppressSosTapsUntil: 0,
  suppressGlobalSosTaps: (ms = 1400) => set({ suppressSosTapsUntil: Date.now() + ms }),
  emergencyContacts: [],
  addEmergencyContact: (contact) => {
    const contacts = get().emergencyContacts;
    const phone = cleanPhone(contact.phone);
    if (!phone || !contact.name.trim() || contacts.some(c => contactNumber(c.phone) === contactNumber(phone))) return;
    const id = `ec-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const newContact: EmergencyContact = {
      ...contact,
      phone,
      id,
      isPrimary: contacts.length === 0,
      telegramLinked: false,
      telegramAlertsEnabled: true,
    };
    set({ emergencyContacts: [...contacts, newContact] });
    saveProfile(false);
    if (get().userPhone) void offlineSyncService.sendOrQueue('POST', '/api/emergency-contacts', {
      phone: get().userPhone, clientId: id, name: newContact.name, relation: newContact.relation,
      contactPhone: phone, isPrimary: newContact.isPrimary,
    }).catch(() => {});
  },
  updateEmergencyContact: (id, patch) => {
    const { unlinkTelegram, ...fields } = patch;
    set((state) => {
      const updatedList = state.emergencyContacts.map((c) => {
        if (c.id !== id) return fields.isPrimary ? { ...c, isPrimary: false } : c;
        return {
          ...c,
          ...fields,
          ...(unlinkTelegram ? {
            telegramLinked: false,
            telegramUsername: null,
            telegramFirstName: null,
            telegramLinkedAt: null,
          } : {}),
        };
      });
      return { emergencyContacts: primaryFirst(updatedList) };
    });
    saveProfile(false);
    if (get().userPhone) {
      void offlineSyncService.sendOrQueue('PUT', `/api/emergency-contacts/${encodeURIComponent(id)}`, {
        ...(fields.name !== undefined ? { name: fields.name } : {}),
        ...(fields.relation !== undefined ? { relation: fields.relation } : {}),
        ...(fields.phone !== undefined ? { contactPhone: cleanPhone(fields.phone) || fields.phone } : {}),
        ...(fields.isPrimary !== undefined ? { isPrimary: fields.isPrimary } : {}),
        ...(fields.telegramAlertsEnabled !== undefined ? { telegramAlertsEnabled: fields.telegramAlertsEnabled } : {}),
        ...(unlinkTelegram ? { unlinkTelegram: true } : {}),
      }).catch(() => {});
    }
  },
  setPrimaryEmergencyContact: (id) => {
    get().updateEmergencyContact(id, { isPrimary: true });
  },
  refreshEmergencyContacts: async () => {
    const phone = get().userPhone;
    if (!phone) return null;
    const remote = await fetchEmergencyContactsRemote(phone);
    if (!remote) return null;
    if (remote.length > 0 || get().emergencyContacts.length === 0) {
      set({ emergencyContacts: primaryFirst(remote) });
      saveProfile(false);
    }
    return remote;
  },
  deleteEmergencyContact: (id) => {
    set((state) => ({ emergencyContacts: primaryFirst(state.emergencyContacts.filter(c => c.id !== id)) }));
    saveProfile(false);
    if (get().userPhone) void offlineSyncService.sendOrQueue('DELETE', `/api/emergency-contacts/${encodeURIComponent(id)}`).catch(() => {});
  },
  activeSosSession: null,
  triggerSosAlert: (options = {}) => {
    if (get().userRole === 'undecided') {
      set({ userRole: 'navidoor_user' });
    }
    const existing = get().activeSosSession;
    // Prevent duplicate SOS sessions if user triggers repeatedly while modal is open
    if (get().isSosModalOpen && existing) {
      return;
    }

    const clientEventId = `sos_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const livePos = get().liveUserPosition;
    const hasFreshPos = livePos && Date.now() - livePos.timestamp <= maxLocationAgeMs && (livePos.lat !== 0 || livePos.lon !== 0);
    const session: ActiveSosSession = {
      clientEventId,
      alertId: null,
      triggerSource: options.source || 'manual',
      context: options.context,
      triggeredAt: new Date().toISOString(),
      dispatched: false,
      liveTrackingActive: false,
      lastFix: hasFreshPos
        ? { lat: livePos.lat, lon: livePos.lon, accuracy: livePos.accuracy, timestamp: livePos.timestamp }
        : null,
      lastAddress: hasFreshPos ? get().liveUserAddress : null,
      lastLocationSentAt: null,
      delivery: { status: 'pending' },
    };

    set({ isSosModalOpen: true, activeSosSession: session });
    cancelVoiceInput();
    const message = voiceMessages(get().activeLanguageCode).sos;
    set({ lastAnnouncement: message });
    void import('../services/continuousVisionManager').then(({ continuousVisionManager }) => {
      continuousVisionManager.enqueueEmergencyPrompt(message);
    }).catch(() => speakAnnouncement(message, { languageCode: get().activeLanguageCode, critical: true }));
    playObstacleBeep(1200, 400);
  },
  dispatchActiveSos: async (overrides = {}) => {
    const current = get().activeSosSession;
    if (!current || current.dispatched || current.delivery.status === 'sending') {
      return;
    }

    const fix = overrides.fix !== undefined ? overrides.fix : current.lastFix;
    const address = overrides.address !== undefined ? overrides.address : current.lastAddress;
    const context = overrides.context !== undefined ? overrides.context : current.context;

    set({
      activeSosSession: {
        ...current,
        lastFix: fix || current.lastFix,
        lastAddress: address || current.lastAddress,
        context,
        delivery: { ...current.delivery, status: 'sending' },
      },
    });

    const destination = get().navigationState?.selectedPlace?.name || undefined;
    const payload = {
      clientEventId: current.clientEventId,
      phone: get().userPhone,
      userName: get().userName,
      triggerSource: current.triggerSource,
      context: context || (destination ? `Navigating to ${destination}` : undefined),
      destination,
      ...(fix ? { latitude: fix.lat, longitude: fix.lon, accuracy: fix.accuracy ?? undefined } : {}),
      ...(address ? { address } : {}),
      timestamp: current.triggeredAt,
      medicalProfile: get().medicalProfile,
    };

    // Real-time socket emission carries the same clientEventId so backend strictly deduplicates
    try {
      socketClient.emitEmergencySOS({
        ...payload,
        location: address || (fix ? `${fix.lat.toFixed(5)}, ${fix.lon.toFixed(5)}` : 'Location unavailable'),
      });
    } catch {}

    const result = await dispatchSosAlertRemote(payload);
    const latest = get().activeSosSession;
    if (!latest || latest.clientEventId !== current.clientEventId) return;

    const delivery = result.delivery || {
      status: result.success ? 'sent' : 'offline',
      error: result.error || null,
    };

    set({
      activeSosSession: {
        ...latest,
        alertId: result.alert?.id || latest.alertId,
        dispatched: true,
        liveTrackingActive: Boolean(result.alert?.id && result.delivery?.telegramConfigured),
        delivery: {
          ...delivery,
          status: delivery.status || (result.success ? 'sent' : 'failed'),
        },
      },
    });
  },
  updateActiveSosLocation: async (fix, address = null) => {
    const current = get().activeSosSession;
    if (!current || !fix || (!fix.lat && !fix.lon)) return;

    const now = Date.now();
    // Always store the freshest fix locally for WhatsApp fallback & UI display
    set({
      activeSosSession: {
        ...current,
        lastFix: { lat: fix.lat, lon: fix.lon, accuracy: fix.accuracy, timestamp: fix.timestamp },
        lastAddress: address || current.lastAddress,
      },
    });

    if (!current.dispatched || !current.alertId) return;
    if (current.lastLocationSentAt && now - current.lastLocationSentAt < 6000) return;

    set({
      activeSosSession: {
        ...get().activeSosSession!,
        lastLocationSentAt: now,
      },
    });

    await sendSosLocationUpdateRemote(current.alertId, {
      phone: get().userPhone,
      latitude: fix.lat,
      longitude: fix.lon,
      accuracy: fix.accuracy ?? undefined,
      address: address || current.lastAddress,
      speed: fix.speed ?? undefined,
    });
  },
  resolveActiveSos: async (reason = 'cancelled') => {
    const current = get().activeSosSession;
    set({ isSosModalOpen: false, activeSosSession: null });
    if (current?.dispatched && current.alertId) {
      await resolveSosAlertRemote(current.alertId, reason);
    }
  },
  callPrimaryEmergencyContact: () => {
    const contacts = get().emergencyContacts || [];
    const primary = contacts.find((c) => c.isPrimary) || contacts[0];
    const fallbackName = get().familyConnectedUserData?.userName || get().familyConnectedUserData?.name || 'Family Member';
    const fallbackPhone = get().familyConnectedUserPhone || '';
    const targetName = primary?.name || fallbackName;
    const targetPhone = (primary?.phone || fallbackPhone).trim();

    if (!targetPhone) {
      const msg = 'No emergency contact phone number saved.';
      set({ lastAnnouncement: msg });
      get().speak(msg, true);
      return;
    }

    const sanitizedPhone = targetPhone.replace(/[^+\d]/g, '');
    const msg = `Calling ${targetName} now.`;
    set({ lastAnnouncement: msg });
    get().speak(msg, true);
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); } catch {}
    Linking.openURL(`tel:${sanitizedPhone}`).catch(() => {
      get().speak(`Could not open phone dialer for ${targetName}.`, true);
    });
  },

  isFamilyCompanionOpen: false,
  setFamilyCompanionOpen: (open) => set({ isFamilyCompanionOpen: open }),
  isFamilyQrModalOpen: false,
  setIsFamilyQrModalOpen: (open) => set({ isFamilyQrModalOpen: open }),
  isFamilyScannerModalOpen: false,
  setIsFamilyScannerModalOpen: (open) => set({ isFamilyScannerModalOpen: open }),
  activePairingConnection: null,
  setActivePairingConnection: (conn) => {
    set({ activePairingConnection: conn, liveLocationSharing: false });
    saveProfile(false);
  },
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
    get().setLiveLocationSharing(false);
    get().speak('Family companion disconnected.');
  },

  isDesignSystemOpen: false,
  setDesignSystemOpen: (open) => set({ isDesignSystemOpen: open }),

  // Family Mode implementation
  userRole: 'undecided',
  setUserRole: (role) => {
    set({ userRole: role, isProfileOpen: false });
    saveProfile(false);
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
    set({ familyConnectionStatus: status, ...(status === 'connected' ? {} : { liveLocationSharing: false }) });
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
