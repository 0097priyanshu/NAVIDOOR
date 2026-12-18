import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform, Dimensions } from 'react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { supportsLocal } from '../../services/localOcr';
import { ACCESSIBILITY, COLORS, getThemeColors } from '../../theme/designSystem';
import { getAccessibleFontMultiplier } from '../../services/ocrReaderHelper';
import {
  Sparkles,
  Volume2,
  VolumeX,
  Eye,
  BookOpen,
  Camera,
  Pill,
  Bus,
  MapPin,
  Compass,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';



const CATEGORY_META: Record<string, { label: string; icon: string; color: string }> = {
  hospital_department: { label: 'HOSPITAL DEPT', icon: '🏢', color: '#D9533F' },
  bus_board: { label: 'BUS BOARD', icon: '🚌', color: '#D97706' },
  medicine_label: { label: 'MEDICINE', icon: '💊', color: '#153E35' },
  door_label: { label: 'DOOR SIGN', icon: '🚪', color: '#1F5649' },
  document: { label: 'DOCUMENT', icon: '📜', color: '#2E7D63' },
  notice: { label: 'NOTICE', icon: '⚠️', color: '#D97706' },
  menu: { label: 'MENU', icon: '🍽️', color: '#1F5649' },
  product_label: { label: 'PRODUCT', icon: '🏷️', color: '#2E7D63' },
  signboard: { label: 'SIGNBOARD', icon: '🛑', color: '#153E35' },
};

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
type VisionOverlayProps = React.PropsWithChildren<{
  hasPreview?: boolean;
  signZoom?: boolean;
  onToggleSignZoom?: () => void;
}>;

export const AIVisionOverlay: React.FC<VisionOverlayProps> = ({
  children, hasPreview = true, signZoom = false, onToggleSignZoom,
}) => {
  const { 
    lastAnnouncement, 
    speak, 
    activeMode,
    setActiveMode,
    isFirstTimeUser,
    isProfileOpen,
    isSosModalOpen,
    isFamilyCompanionOpen,
    isDesignSystemOpen,
    userRole,
    detectedObjects,
    ocrLines,
    ocrSentences,
    ocrSentenceIndex,
    nextOcrSentence,
    prevOcrSentence,
    setDocumentReaderOpen,
    detectedOcrCategory,
    activeReadText,
    isReadingAloud,
    toggleReadAloud,
    runOcrScan,
    liveReadEnabled, toggleDetection,
    isOcrScanning, phoneOcr, phoneState, togglePhoneOcr, activeLanguageCode,
    themeMode,
    fontScale,
  } = useNavidoorStore();

  const colors = getThemeColors(themeMode);
  const fontMult = getAccessibleFontMultiplier(fontScale);

  const isVisionMode = ['assist', 'navigate', 'read', 'medicine', 'transport'].includes(activeMode);
  const isProfileOrModalActive = 
    isFirstTimeUser || 
    isProfileOpen ||
    isSosModalOpen || 
    isFamilyCompanionOpen || 
    isDesignSystemOpen || 
    userRole !== 'navidoor_user';

  if (!isVisionMode || isProfileOrModalActive) return null;

  const isReadMode = activeMode === 'read';
  const isMedicineMode = activeMode === 'medicine';
  const isTransportMode = activeMode === 'transport';
  const showOcrBoxes = isMedicineMode || isTransportMode;
  const isVisionSectionTab = activeMode === 'assist' || activeMode === 'read' || activeMode === 'medicine';
  const transcript = activeReadText || lastAnnouncement;

  const handleSpeechReplay = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {}
    const text = isReadMode ? transcript : lastAnnouncement;
    if (text) {
      speak(text, true);
    }
  };

  const handleQuickScan = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
    runOcrScan('glance');
  };

  const handleDeepScan = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch (e) {}
    runOcrScan('deep');
  };

  const catMeta = detectedOcrCategory && CATEGORY_META[detectedOcrCategory]
    ? CATEGORY_META[detectedOcrCategory]
    : { label: 'READING ASSISTANT', icon: '📖', color: COLORS.forestGreen };

  const boxes = hasPreview && showOcrBoxes && ocrLines && ocrLines.length > 0 && (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {ocrLines.slice(0, 6).map((line, idx) => {
        const bbox = line.normalized_bbox || [0.1, 0.2 + idx * 0.1, 0.9, 0.28 + idx * 0.1];
        const left = Math.max(12, Math.min(SCREEN_WIDTH - 80, bbox[0] * SCREEN_WIDTH));
        const top = Math.max(80, Math.min(SCREEN_HEIGHT - 260, bbox[1] * SCREEN_HEIGHT));
        const width = Math.max(70, Math.min(SCREEN_WIDTH - 24, (bbox[2] - bbox[0]) * SCREEN_WIDTH));
        const height = Math.max(30, (bbox[3] - bbox[1]) * SCREEN_HEIGHT);

        return (
          <View
            key={`ocr-box-${idx}`}
            style={[
              styles.ocrBoundingBox,
              { borderColor: catMeta.color },
              isMedicineMode ? {
                top: `${bbox[1] * 100}%`,
                left: `${bbox[0] * 100}%`,
                width: `${(bbox[2] - bbox[0]) * 100}%`,
                minHeight: `${(bbox[3] - bbox[1]) * 100}%`,
              } : { top, left, width, minHeight: height },
            ]}
          >
            <View style={[styles.ocrBadge, { backgroundColor: catMeta.color }]}>
              <Text style={styles.ocrBadgeText} numberOfLines={1}>
                {catMeta.icon} {line.text}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );

  return (
    <>
      {/* OCR text is shown once, in reading order, below the camera preview. */}
      {isMedicineMode ? (
        <View style={styles.scannerFrame}>
          {children}
          {boxes}
        </View>
      ) : boxes}

      {/* B. If in YOLO mode, display only the single primary YOLO Obstacle Bounding Box */}
      {!isReadMode && activeMode !== 'medicine' && detectedObjects && detectedObjects.length > 0 && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {detectedObjects.slice(0, 1).map((obj) => {
            const isHazard = obj.isHazard || obj.distanceMeters < 2.0;
            const borderColor = isHazard ? '#EF4444' : '#10B981';
            const bgColor = isHazard ? 'rgba(239, 68, 68, 0.18)' : 'rgba(16, 185, 129, 0.18)';
            const topPos = Math.max(190, Math.min(430, (obj.yRatio || 0.4) * 500));
            const leftPos = Math.max(24, Math.min(220, (obj.xRatio || 0.3) * 300));

            return (
              <View
                key={obj.id}
                style={[
                  styles.yoloBoundingBox,
                  {
                    top: topPos,
                    left: leftPos,
                    borderColor,
                    backgroundColor: bgColor,
                  }
                ]}
              >
                <View style={[styles.yoloBadge, { backgroundColor: borderColor }]}>
                  <Text style={styles.yoloBadgeText}>
                    {obj.emojiIcon} {obj.label}
                  </Text>
                </View>
                <Text style={[styles.yoloDistanceTag, { color: borderColor }]}>
                  {obj.distanceMeters}m • {obj.direction?.toUpperCase()}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      {/* 2. ACCESSIBLE VOICE & OCR HUD CARDS (Navigate mode uses its own turn-by-turn HUD) */}
      {activeMode !== 'navigate' && (
        <View style={isMedicineMode ? styles.inlineHud : styles.voiceHudContainer} pointerEvents="box-none">
        {isVisionSectionTab && (
          <View style={styles.subModeStrip}>
            {[
              { id: 'assist' as const, label: 'Indoor Guide' },
              { id: 'read' as const, label: 'Read Text' },
              { id: 'medicine' as const, label: 'Medicine' },
            ].map((sub) => {
              const active = activeMode === sub.id;
              return (
                <TouchableOpacity
                  key={sub.id}
                  style={[styles.subModePill, isMedicineMode && styles.inlineTab, active && styles.subModePillActive]}
                  onPress={() => setActiveMode(sub.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${sub.label} mode`}
                >
                  <Text style={[styles.subModePillText, isMedicineMode && styles.inlineText, active && styles.subModePillTextActive]}>
                    {sub.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {isReadMode ? (
          // DEDICATED OCR READING ASSISTANT HUD CARD
          <View
            style={[
              styles.ocrHudCard,
              themeMode === 'highContrastAmber' && { backgroundColor: '#181100', borderColor: '#FFD700' },
              themeMode === 'highContrastDark' && { backgroundColor: '#0B1A16', borderColor: '#34D399' },
            ]}
          >
            {/* Header row with Category Badge & Reader Open Button */}
            <View style={styles.ocrHeaderRow}>
              <TouchableOpacity
                accessibilityRole="switch"
                accessibilityLabel="Automatic text reading"
                accessibilityState={{ checked: liveReadEnabled }}
                onPress={toggleDetection}
                style={[styles.ocrCatPill, { minHeight: 44, justifyContent: 'center', backgroundColor: liveReadEnabled ? catMeta.color : '#555' }]}>
                <Text style={styles.ocrCatPillText}>
                  {liveReadEnabled ? 'AUTO ON' : 'AUTO OFF'}
                </Text>
              </TouchableOpacity>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                {onToggleSignZoom && (
                  <TouchableOpacity
                    onPress={onToggleSignZoom} disabled={isOcrScanning}
                    style={[styles.signZoom, { backgroundColor: signZoom ? '#FFD700' : '#153E35' }]}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: signZoom, disabled: isOcrScanning }}
                    accessibilityLabel="Zoom for distant signs"
                    accessibilityHint="Center the sign in the camera before zooming"
                  >
                    <Text style={[styles.ocrOpenReaderText, { color: signZoom ? '#153E35' : '#FFFFFF' }]}>
                      {signZoom ? 'ZOOM OUT' : 'ZOOM IN'}
                    </Text>
                  </TouchableOpacity>
                )}
                {isOcrScanning && <Text style={styles.ocrScanningTag}>SCANNING...</Text>}
                {ocrSentences.length > 0 && (
                  <TouchableOpacity
                    style={[styles.ocrOpenReaderPill, { borderColor: colors.accent }]}
                    onPress={() => setDocumentReaderOpen(true)}
                    accessibilityLabel="Open full accessible document reader"
                    accessibilityRole="button"
                  >
                    <BookOpen size={12} color={themeMode === 'highContrastAmber' ? '#FFD700' : COLORS.forestGreen} />
                    <Text
                      style={[
                        styles.ocrOpenReaderText,
                        { color: themeMode === 'highContrastAmber' ? '#FFD700' : COLORS.forestGreen },
                      ]}
                    >
                      READER
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {Platform.OS === 'android' && (supportsLocal(activeLanguageCode) || phoneOcr) && (
              <TouchableOpacity
                accessibilityRole="switch" accessibilityState={{ checked: phoneOcr, disabled: isOcrScanning }}
                accessibilityLabel="Read on this phone" onPress={togglePhoneOcr} disabled={isOcrScanning}
                style={{ minHeight: 44, justifyContent: 'center', borderRadius: 10, backgroundColor: '#153E35' }}>
                <Text accessibilityLiveRegion="polite" style={{ color: 'white', textAlign: 'center', fontWeight: '700' }}>
                  {!phoneOcr ? 'Server OCR - Tap for offline reading' :
                    !supportsLocal(activeLanguageCode) ? 'Unsupported language - Tap for server' :
                    phoneState === 'ready' ? 'Offline OCR - Tap for server' :
                    phoneState === 'error' ? 'Reader unavailable - Tap for server' : 'Loading phone reader...'}
                </Text>
              </TouchableOpacity>
            )}

            {/* Main Text Content */}
            <TouchableOpacity
              style={styles.ocrTextContainer}
              onPress={handleSpeechReplay}
              accessibilityLabel={`Read aloud: ${transcript}`}
              accessibilityHint="Tap to listen to scanned text again"
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.ocrHudText,
                  {
                    fontSize: Math.round(14 * fontMult),
                    lineHeight: Math.round(20 * fontMult),
                    color: themeMode === 'highContrastAmber' ? '#FFD700' : themeMode === 'highContrastDark' ? '#FFFFFF' : COLORS.forestGreenDark,
                  },
                ]}
                numberOfLines={4}
              >
                {transcript || 'Point camera at any sign, label, or document to read.'}
              </Text>
            </TouchableOpacity>

            {/* Sentence Stepper when multi-sentence text is active */}
            {ocrSentences.length > 1 && (
              <View style={styles.ocrStepperRow}>
                <TouchableOpacity
                  onPress={prevOcrSentence}
                  disabled={ocrSentenceIndex <= 0}
                  style={[styles.ocrStepChip, ocrSentenceIndex <= 0 && { opacity: 0.4 }]}
                  accessibilityLabel="Previous sentence"
                  accessibilityRole="button"
                >
                  <ChevronLeft size={14} color={COLORS.forestGreen} />
                  <Text style={styles.ocrStepChipText}>PREV</Text>
                </TouchableOpacity>
                <Text style={styles.ocrStepCounter}>{`${ocrSentenceIndex + 1} / ${ocrSentences.length}`}</Text>
                <TouchableOpacity
                  onPress={nextOcrSentence}
                  disabled={ocrSentenceIndex >= ocrSentences.length - 1}
                  style={[styles.ocrStepChip, ocrSentenceIndex >= ocrSentences.length - 1 && { opacity: 0.4 }]}
                  accessibilityLabel="Next sentence"
                  accessibilityRole="button"
                >
                  <Text style={styles.ocrStepChipText}>NEXT</Text>
                  <ChevronRight size={14} color={COLORS.forestGreen} />
                </TouchableOpacity>
              </View>
            )}

            {/* Interactive Control Action Bar */}
            <View style={styles.ocrActionRow}>
              {/* Play / Pause Toggle */}
              <TouchableOpacity
                style={[styles.ocrActionBtn, isReadingAloud ? styles.ocrActionBtnActive : styles.ocrActionBtnPrimary]}
                onPress={toggleReadAloud}
                accessibilityLabel={isReadingAloud ? 'Pause reading aloud' : 'Read scanned text out loud'}
                accessibilityRole="button"
              >
                {isReadingAloud ? <VolumeX size={16} color="#FFFFFF" /> : <Volume2 size={16} color="#FFFFFF" />}
                <Text style={styles.ocrActionBtnText}>{isReadingAloud ? 'PAUSE' : 'LISTEN'}</Text>
              </TouchableOpacity>

              {/* Quick Glance Scan Button */}
              <TouchableOpacity
                style={styles.ocrActionBtnSecondary}
                onPress={handleQuickScan}
                disabled={isOcrScanning}
                accessibilityLabel="Glance, scan once now"
                accessibilityHint="Takes a quick snapshot even when automatic reading is paused"
                accessibilityRole="button"
              >
                <Eye size={16} color={COLORS.forestGreen} />
                <Text style={styles.ocrActionBtnTextSecondary}>GLANCE</Text>
              </TouchableOpacity>

              {/* Deep High-Resolution Capture Button */}
              <TouchableOpacity
                style={styles.ocrActionBtnSecondary}
                onPress={handleDeepScan}
                disabled={isOcrScanning}
                accessibilityLabel="Deep, scan a document"
                accessibilityHint="Uses a higher quality image for pages and small print"
                accessibilityRole="button"
              >
                <Camera size={16} color={COLORS.forestGreen} />
                <Text style={styles.ocrActionBtnTextSecondary}>DEEP</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          // STANDARD YOLO / MEDICINE / BUS ASSISTANCE VOICE HUD CARD
          <View style={styles.contextualHudStack}>
            <TouchableOpacity 
              style={styles.voiceHudCard}
              onPress={handleSpeechReplay}
              accessibilityLabel={`AI Voice Guidance: ${lastAnnouncement}`}
              accessibilityHint="Tap to replay spatial voice description out loud"
              accessibilityRole="button"
            >
              <View style={styles.voiceIconBadge}>
                {isMedicineMode ? (
                  <Pill size={18} color="#153E35" />
                ) : isTransportMode ? (
                  <Bus size={18} color="#153E35" />
                ) : (
                  <Sparkles size={18} color={COLORS.forestGreen} />
                )}
              </View>
              <Text style={styles.voiceHudText} numberOfLines={isMedicineMode ? undefined : 2}>
                {lastAnnouncement ||
                  (isMedicineMode
                    ? 'Medicine assistant ready. Scan a label or open your prescription schedule.'
                    : isTransportMode
                      ? 'Public transport assistant ready. Scan a bus board or check nearby stops.'
                      : 'AI Vision active. Scanning surroundings...')}
              </Text>
              <View style={styles.replayBadge}>
                <Volume2 size={16} color="#FFFFFF" />
              </View>
            </TouchableOpacity>

            {isMedicineMode && (
              <View style={[styles.contextActionsRow, styles.inlineActions]}>
                <TouchableOpacity
                  style={[styles.contextPrimaryBtn, styles.inlineAction]}
                  onPress={() => runOcrScan('glance', 'medicine_label')}
                  accessibilityLabel="Scan medicine label"
                  accessibilityRole="button"
                >
                  <Camera size={16} color="#FFFFFF" />
                  <Text style={[styles.contextPrimaryText, styles.inlineText]}>Scan Label</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.contextSecondaryBtn, styles.inlineAction]}
                  onPress={() => setActiveMode('medical')}
                  accessibilityLabel="Open prescription schedule and medical ID"
                  accessibilityRole="button"
                >
                  <Pill size={16} color={COLORS.forestGreen} />
                  <Text style={[styles.contextSecondaryText, styles.inlineText]}>Prescriptions</Text>
                </TouchableOpacity>
              </View>
            )}

            {isTransportMode && (
              <View style={styles.contextActionsRow}>
                <TouchableOpacity
                  style={styles.contextPrimaryBtn}
                  onPress={() => runOcrScan('glance', 'bus_board')}
                  accessibilityLabel="Scan bus board or route number"
                  accessibilityRole="button"
                >
                  <Bus size={16} color="#FFFFFF" />
                  <Text style={styles.contextPrimaryText}>Scan Bus</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.contextSecondaryBtn}
                  onPress={() => setActiveMode('location')}
                  accessibilityLabel="Open nearby bus stops and GPS"
                  accessibilityRole="button"
                >
                  <MapPin size={16} color={COLORS.forestGreen} />
                  <Text style={styles.contextSecondaryText}>Nearby Stops</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.contextSecondaryBtn}
                  onPress={() => setActiveMode('navigate')}
                  accessibilityLabel="Open outdoor map navigation"
                  accessibilityRole="button"
                >
                  <Compass size={16} color={COLORS.forestGreen} />
                  <Text style={styles.contextSecondaryText}>Map</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
        </View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  scannerFrame: { overflow: 'hidden', borderRadius: 18 },
  ocrBoundingBox: {
    position: 'absolute', borderWidth: 2, borderRadius: 8,
    backgroundColor: 'rgba(21, 62, 53, 0.15)', padding: 4, zIndex: 16,
  },
  ocrBadge: { alignSelf: 'flex-start', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  ocrBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  inlineHud: { gap: 10 },
  inlineTab: { minHeight: ACCESSIBILITY.minTouchTargetSize, minWidth: 0, paddingHorizontal: 4 },
  inlineText: { flexShrink: 1, maxWidth: '100%', textAlign: 'center' },
  inlineActions: { flexWrap: 'wrap' },
  inlineAction: { flexBasis: 'auto', minHeight: ACCESSIBILITY.minTouchTargetSize, maxWidth: '100%' },
  voiceHudContainer: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 168 : (Platform.OS === 'android' ? 148 : 128),
    left: 16,
    right: 16,
    zIndex: 20,
    alignItems: 'center',
    gap: 8,
  },
  subModeStrip: {
    width: '100%',
    flexDirection: 'row',
    gap: 6,
    backgroundColor: 'rgba(250, 248, 242, 0.94)',
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
  },
  subModePill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 12,
  },
  subModePillActive: {
    backgroundColor: COLORS.forestGreen,
  },
  subModePillText: {
    color: COLORS.forestGreenDark,
    fontSize: 12,
    fontWeight: '800',
  },
  subModePillTextActive: {
    color: '#FFFFFF',
  },
  contextualHudStack: {
    width: '100%',
    gap: 8,
  },
  contextActionsRow: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  contextPrimaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.forestGreen,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  contextPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
  contextSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(250, 248, 242, 0.96)',
    borderWidth: 1.2,
    borderColor: COLORS.sageBorder,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  contextSecondaryText: {
    color: COLORS.forestGreenDark,
    fontSize: 12.5,
    fontWeight: '800',
  },
  voiceHudCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1.5,
    borderColor: COLORS.sageBorder,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 10,
    shadowColor: COLORS.forestGreenDark,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 8,
  },
  voiceIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.sageCard,
    justifyContent: 'center',
    alignItems: 'center',
  },
  voiceHudText: {
    flex: 1,
    color: COLORS.forestGreenDark,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  replayBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.forestGreen,
    justifyContent: 'center',
    alignItems: 'center',
  },
  yoloBoundingBox: {
    position: 'absolute',
    borderWidth: 2.5,
    borderRadius: 12,
    padding: 6,
    minWidth: 110,
    zIndex: 15,
  },
  yoloBadge: {
    alignSelf: 'flex-start',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginBottom: 4,
  },
  yoloBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  yoloDistanceTag: {
    fontSize: 11,
    fontWeight: '800',
  },
  // OCR Specialized Styles
  ocrHudCard: {
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1.5,
    borderColor: COLORS.sageBorder,
    borderRadius: 20,
    padding: 14,
    gap: 10,
    shadowColor: COLORS.forestGreenDark,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 10,
  },
  ocrHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  ocrCatPill: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  ocrCatPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  ocrScanningTag: {
    color: COLORS.forestGreen,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  ocrTextContainer: {
    paddingVertical: 2,
  },
  ocrHudText: {
    color: COLORS.forestGreenDark,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
  },
  ocrActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  ocrActionBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingVertical: 8,
    gap: 6,
  },
  ocrActionBtnPrimary: {
    backgroundColor: COLORS.forestGreen,
  },
  ocrActionBtnActive: {
    backgroundColor: COLORS.coralSos,
  },
  ocrActionBtnSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.sageCard,
    borderWidth: 1,
    borderColor: COLORS.sageBorder,
    borderRadius: 12,
    paddingVertical: 8,
    gap: 5,
  },
  ocrActionBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  ocrActionBtnTextSecondary: {
    color: COLORS.forestGreenDark,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  signZoom: {
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  ocrOpenReaderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  ocrOpenReaderText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  ocrStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  ocrStepChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: COLORS.sageCard,
  },
  ocrStepChipText: {
    color: COLORS.forestGreenDark,
    fontSize: 10,
    fontWeight: '900',
  },
  ocrStepCounter: {
    color: COLORS.oliveMuted,
    fontSize: 11,
    fontWeight: '800',
  },
});
