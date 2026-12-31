// Navidoor Accessibility Assistant Core Types

export type NavMode = 
  | 'home'
  | 'assist'
  | 'navigate'
  | 'read'
  | 'medicine'
  | 'transport'
  | 'location'
  | 'emergency'
  | 'family'
  | 'history'
  | 'settings'
  | 'languages'
  | 'medical';

export type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type ThemeMode = 'standard' | 'highContrastDark' | 'highContrastAmber';

export type FontScale = 'normal' | 'large' | 'extraLarge';

export interface DetectedObject {
  id: string;
  classId?: number;
  label: string;
  emojiIcon: string;
  category: 'obstacle' | 'person' | 'door' | 'text' | 'sign' | 'furniture' | 'hazard';
  confidence: number;
  distanceMeters: number;
  direction: 'left' | 'center' | 'right';
  xRatio: number;
  yRatio: number;
  x2Ratio?: number;
  y2Ratio?: number;
  isHazard?: boolean;
}

export type MedicineFrequency =
  | 'once_daily'
  | 'twice_daily'
  | 'thrice_daily'
  | 'four_times_daily'
  | 'as_needed'
  | 'custom';

export type MedicationLogStatus = 'TAKEN' | 'SKIPPED' | 'MISSED' | 'SNOOZED';

export interface MedicationLogEntry {
  id: string;
  medicationId: string;
  status: MedicationLogStatus;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  snoozedUntil?: string | null;
  note?: string | null;
  takenAt: string;
}

export interface MedicineInfo {
  id: string;
  name: string;
  dosage: string;
  frequency?: MedicineFrequency;
  reminderTimes?: string[];
  durationDays?: number | null;
  isOngoing?: boolean;
  startDate?: string;
  endDate?: string | null;
  instructions: string;
  notes?: string | null;
  voiceRemindersEnabled?: boolean;
  isActive?: boolean;
  remainingPills: number;
  nextScheduledTime: string;
  prescribedFor: string;
  expiryDate?: string | null;
  sourceType?: 'manual' | 'yolo' | 'ocr' | string;
  aiMetadata?: Record<string, any> | null;
  logs?: MedicationLogEntry[];
}

export interface MedicineDoseSlot {
  slotKey: string;
  medicationId: string;
  medicationName: string;
  dosage: string;
  instructions: string;
  notes?: string | null;
  scheduledDate: string;
  scheduledTime: string;
  status: 'PENDING' | MedicationLogStatus;
  snoozedUntil: string | null;
  voiceRemindersEnabled: boolean;
}

export interface AdherencePeriodSummary {
  total: number;
  taken: number;
  skipped: number;
  missed: number;
  pending: number;
  adherencePercent: number;
}

export interface MedicineAdherenceStats {
  dateKey: string;
  daily: AdherencePeriodSummary;
  weekly: AdherencePeriodSummary;
}

export interface EmergencyContact {
  id: string;
  name: string;
  relation: string;
  phone: string;
  isPrimary?: boolean;
  telegramLinked?: boolean;
  telegramUsername?: string | null;
  telegramFirstName?: string | null;
  telegramLinkedAt?: string | null;
  telegramAlertsEnabled?: boolean;
}

export type SosTriggerSource =
  | 'home_button'
  | 'header_button'
  | 'triple_tap'
  | 'voice_command'
  | 'profile_button'
  | 'manual';

export interface SosDeliveryRecipient {
  contactId: string;
  name: string;
  sent: boolean;
  error?: string | null;
  liveTracking?: boolean;
}

export interface SosDeliverySummary {
  status: 'pending' | 'sending' | 'sent' | 'partial' | 'no_linked_contacts' | 'unconfigured' | 'failed' | 'offline';
  telegramConfigured?: boolean;
  linkedContactCount?: number;
  disabledContactCount?: number;
  sentCount?: number;
  failedCount?: number;
  sentAt?: string;
  mapsUrl?: string | null;
  recipients?: SosDeliveryRecipient[];
  error?: string | null;
}

export interface ActiveSosSession {
  clientEventId: string;
  alertId: string | null;
  triggerSource: SosTriggerSource;
  context?: string;
  triggeredAt: string;
  dispatched: boolean;
  liveTrackingActive: boolean;
  lastFix: { lat: number; lon: number; accuracy?: number | null; timestamp: number } | null;
  lastAddress: string | null;
  lastLocationSentAt: number | null;
  delivery: SosDeliverySummary;
}

export type SupportedLanguageCode = 
  | 'en' 
  | 'hi' 
  | 'mr' 
  | 'gu' 
  | 'pa' 
  | 'bn' 
  | 'ta' 
  | 'te' 
  | 'kn' 
  | 'ml';

export interface LanguageMeta {
  code: SupportedLanguageCode;
  name: string;
  nativeName: string;
  flag: string;
  whisperLang: string;
}

export interface VoiceBackendStatus {
  online: boolean;
  whisperEngine: 'whisper.cpp' | 'unavailable';
  activeLanguage: SupportedLanguageCode;
  supportedLanguages: SupportedLanguageCode[];
}

export interface ContextInsight {
  id: string;
  text: string;
  type: 'info' | 'warning' | 'hazard' | 'success';
}

export type OCRCategory =
  | 'signboard'
  | 'door_label'
  | 'hospital_department'
  | 'bus_board'
  | 'medicine_label'
  | 'document'
  | 'notice'
  | 'menu'
  | 'product_label'
  | 'unknown';

export interface OCRLine {
  text: string;
  confidence: number;
  normalized_bbox: [number, number, number, number]; // [x1, y1, x2, y2]
  line_text?: string;
}

export interface OCRResult {
  success: boolean;
  busy?: boolean;
  cancelled?: boolean;
  timedOut?: boolean;
  starting?: boolean;
  text: string;
  lines: OCRLine[];
  category: OCRCategory;
  structuredData?: any;
  spokenSummary: string;
  quality?: {
    is_blurry: boolean;
    score?: number;
    user_guidance?: string;
  };
  languageInfo?: {
    requested: string;
    ocr_languages: string[];
    native_script_supported: boolean;
    fallback_used: boolean;
    fallback_reason?: string | null;
  } | null;
  inferenceTimeMs?: number;
  audioBase64?: string | null;
  audioUrl?: string | null;
  error?: string;
}

export interface MedicalProfileInfo {
  bloodGroup: string;
  allergies: string[];
  chronicConditions: string[];
  primaryPhysician?: string;
  notes?: string;
}

export interface OcrHistoryEntry {
  id: string;
  category: OCRCategory | string;
  rawText: string;
  spokenSummary: string;
  structuredData?: any;
  language: SupportedLanguageCode | string;
  createdAt: string;
}

export interface PendingSyncItem {
  id: string;
  method: 'POST' | 'PUT' | 'DELETE';
  endpoint: string;
  body?: any;
  createdAt: number;
}
