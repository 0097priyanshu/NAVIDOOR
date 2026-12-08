import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Image, ScrollView } from 'react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { getThemeColors, ACCESSIBILITY } from '../../theme/designSystem';
import { getAccessibleFontMultiplier } from '../../services/ocrReaderHelper';
import {
  X,
  Volume2,
  VolumeX,
  Camera,
  Sparkles,
  FileText,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react-native';

export const CapturedPhotoPreviewModal: React.FC = () => {
  const {
    isCapturedPhotoModalOpen,
    setIsCapturedPhotoModalOpen,
    isDocumentReaderOpen,
    setDocumentReaderOpen,
    capturedPhotoUri,
    activeMode,
    activeReadText,
    detectedOcrCategory,
    ocrSentences,
    ocrSentenceIndex,
    ocrLanguageInfo,
    isReadingAloud,
    lastAnnouncement,
    themeMode,
    fontScale,
    nextOcrSentence,
    prevOcrSentence,
    replayOcrSentence,
    selectOcrSentence,
    toggleReadAloud,
    speak,
    stopVoice,
  } = useNavidoorStore();

  const colors = getThemeColors(themeMode);
  const fontMult = getAccessibleFontMultiplier(fontScale);
  const isHighContrast = themeMode !== 'standard';
  const modalVisible = Boolean(isCapturedPhotoModalOpen || isDocumentReaderOpen);

  const handleClose = () => {
    stopVoice();
    setIsCapturedPhotoModalOpen(false);
    setDocumentReaderOpen(false);
  };

  const getAnalysisResultText = () => {
    switch (activeMode) {
      case 'read': {
        const cat = detectedOcrCategory ? detectedOcrCategory.toUpperCase().replace('_', ' ') : 'PRINTED TEXT';
        return `${cat}: ${activeReadText || lastAnnouncement || 'No text detected in photo. Please hold steady and try again.'}`;
      }
      case 'medicine':
        return `MEDICINE LABEL: ${activeReadText || lastAnnouncement || 'Scanning medicine label... Hold bottle or strip steady.'}`;
      case 'transport':
        return `BUS / TRANSIT BOARD: ${activeReadText || lastAnnouncement || 'Scanning bus route signboard... Hold steady.'}`;
      case 'navigate':
        return `NAVIGATION SCENE: ${lastAnnouncement || 'Surroundings scanned cleanly.'}`;
      default:
        return `AI VISION SCENE: ${lastAnnouncement || 'Surroundings captured clearly.'}`;
    }
  };

  const analysisText = getAnalysisResultText();
  const hasSentences = ocrSentences && ocrSentences.length > 0;
  const clampedIndex = hasSentences ? Math.max(0, Math.min(ocrSentenceIndex, ocrSentences.length - 1)) : 0;
  const isOcrMode = ['read', 'medicine', 'transport'].includes(activeMode) || isDocumentReaderOpen;

  const handleReadFullText = () => {
    const body = activeReadText || analysisText;
    speak(body.replace(/[\n"]/g, ' '), true);
  };

  const displayUri =
    capturedPhotoUri || 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=800&auto=format&fit=crop&q=80';

  const surfaceBg = isHighContrast ? colors.bgCard : '#CBD5E1';
  const subCardBg = isHighContrast ? colors.bgHeader : '#E2E8F0';
  const cardBorder = isHighContrast ? colors.accent : '#64748B';
  const activeSentenceBg = themeMode === 'highContrastAmber' ? '#332400' : isHighContrast ? '#0F172A' : '#DBEAFE';

  return (
    <Modal
      visible={modalVisible}
      transparent
      statusBarTranslucent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <View style={styles.backdrop}>
        <View style={[styles.modalCard, { backgroundColor: surfaceBg, borderColor: cardBorder, borderWidth: isHighContrast ? 2 : 0 }]}>
          {/* Header */}
          <View style={[styles.headerRow, { borderBottomColor: cardBorder }]}>
            <View style={styles.titleGroup}>
              <Sparkles size={20} color={colors.accent} />
              <Text style={[styles.headerTitle, { color: colors.textPrimary, fontSize: Math.round(14 * fontMult) }]}>
                {isDocumentReaderOpen && !isCapturedPhotoModalOpen ? 'ACCESSIBLE DOCUMENT READER' : 'CAPTURED PHOTO SCAN'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeBtn}
              accessibilityLabel="Close document reader"
              accessibilityRole="button"
            >
              <X size={24} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator contentContainerStyle={{ paddingBottom: 14 }}>
            {/* Captured Photo Image Container (only when photo preview is open) */}
            {isCapturedPhotoModalOpen && (
              <View style={[styles.imageCard, { borderColor: cardBorder }]}>
                <Image source={{ uri: displayUri }} style={styles.photoImage} resizeMode="cover" />
                <View style={[styles.imageOverlayBadge, { backgroundColor: colors.buttonPrimary }]}>
                  <CheckCircle2 size={16} color={colors.buttonText} />
                  <Text style={[styles.badgeText, { color: colors.buttonText }]}>PHOTO CAPTURED & ANALYZED</Text>
                </View>
              </View>
            )}

            {/* OCR & AI Vision Scrollable Sentence Reader Box */}
            <View style={[styles.analysisCard, { backgroundColor: subCardBg, borderColor: cardBorder }]}>
              <View style={styles.analysisHeader}>
                <View style={styles.titleGroup}>
                  <FileText size={18} color={colors.accent} />
                  <Text style={[styles.analysisTag, { color: colors.accent, fontSize: Math.round(11 * fontMult) }]}>
                    {detectedOcrCategory ? detectedOcrCategory.toUpperCase().replace('_', ' ') : 'EXTRACTED TEXT'}
                  </Text>
                </View>
                {hasSentences && (
                  <Text style={[styles.progressTag, { color: colors.textSecondary, fontSize: Math.round(11 * fontMult) }]}>
                    {`Sentence ${clampedIndex + 1} / ${ocrSentences.length}`}
                  </Text>
                )}
              </View>

              {ocrLanguageInfo?.fallback_used && ocrLanguageInfo.fallback_reason && (
                <Text style={[styles.fallbackNote, { color: colors.textSecondary, fontSize: Math.round(12 * fontMult) }]}>
                  {ocrLanguageInfo.fallback_reason}
                </Text>
              )}

              {isOcrMode && hasSentences ? (
                <View style={styles.sentenceList}>
                  {ocrSentences.map((sentence, idx) => {
                    const isSelected = idx === clampedIndex;
                    return (
                      <TouchableOpacity
                        key={`reader-sentence-${idx}`}
                        onPress={() => selectOcrSentence(idx)}
                        accessibilityRole="button"
                        accessibilityLabel={`Sentence ${idx + 1} of ${ocrSentences.length}: ${sentence}`}
                        accessibilityHint="Tap to read this sentence aloud"
                        style={[
                          styles.sentenceItem,
                          {
                            borderLeftColor: isSelected ? colors.accent : 'transparent',
                            backgroundColor: isSelected ? activeSentenceBg : 'transparent',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.analysisBodyText,
                            {
                              color: colors.textPrimary,
                              fontSize: Math.round(16 * fontMult),
                              lineHeight: Math.round(24 * fontMult),
                              fontWeight: isSelected ? '800' : '600',
                            },
                          ]}
                        >
                          {sentence}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <Text
                  style={[
                    styles.analysisBodyText,
                    {
                      color: colors.textPrimary,
                      fontSize: Math.round(16 * fontMult),
                      lineHeight: Math.round(24 * fontMult),
                    },
                  ]}
                >
                  {analysisText}
                </Text>
              )}
            </View>

            {/* Sentence-by-Sentence Navigation Bar */}
            {isOcrMode && hasSentences && (
              <View style={styles.sentenceNavRow}>
                <TouchableOpacity
                  style={[
                    styles.navStepBtn,
                    {
                      borderColor: colors.accent,
                      opacity: clampedIndex <= 0 ? 0.45 : 1,
                    },
                  ]}
                  disabled={clampedIndex <= 0}
                  onPress={prevOcrSentence}
                  accessibilityLabel="Previous sentence"
                  accessibilityRole="button"
                >
                  <ChevronLeft size={20} color={colors.accent} />
                  <Text style={[styles.navStepText, { color: colors.accent, fontSize: Math.round(12 * fontMult) }]}>PREV</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.navStepBtn, { borderColor: colors.accent }]}
                  onPress={replayOcrSentence}
                  accessibilityLabel="Replay current sentence"
                  accessibilityRole="button"
                >
                  <RotateCcw size={18} color={colors.accent} />
                  <Text style={[styles.navStepText, { color: colors.accent, fontSize: Math.round(12 * fontMult) }]}>REPLAY</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.navStepBtn,
                    {
                      borderColor: colors.accent,
                      opacity: clampedIndex >= ocrSentences.length - 1 ? 0.45 : 1,
                    },
                  ]}
                  disabled={clampedIndex >= ocrSentences.length - 1}
                  onPress={nextOcrSentence}
                  accessibilityLabel="Next sentence"
                  accessibilityRole="button"
                >
                  <Text style={[styles.navStepText, { color: colors.accent, fontSize: Math.round(12 * fontMult) }]}>NEXT</Text>
                  <ChevronRight size={20} color={colors.accent} />
                </TouchableOpacity>
              </View>
            )}

            {/* Primary Accessible Action Buttons */}
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[
                  styles.readAloudBtn,
                  { backgroundColor: isReadingAloud ? colors.hazardBg : colors.buttonPrimary },
                ]}
                onPress={isOcrMode ? toggleReadAloud : handleReadFullText}
                accessibilityLabel={isReadingAloud ? 'Stop reading aloud' : 'Read full scanned text out loud'}
                accessibilityRole="button"
              >
                {isReadingAloud ? (
                  <VolumeX size={20} color={colors.buttonText} />
                ) : (
                  <Volume2 size={20} color={colors.buttonText} />
                )}
                <Text style={[styles.readAloudBtnText, { color: colors.buttonText, fontSize: Math.round(14 * fontMult) }]}>
                  {isReadingAloud ? 'STOP AUDIO' : 'READ OUT LOUD'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.retakeBtn, { borderColor: colors.accent, backgroundColor: subCardBg }]}
                onPress={handleClose}
                accessibilityLabel={isCapturedPhotoModalOpen ? 'Retake Photo' : 'Close Reader'}
                accessibilityRole="button"
              >
                <Camera size={18} color={colors.accent} />
                <Text style={[styles.retakeBtnText, { color: colors.accent, fontSize: Math.round(13 * fontMult) }]}>
                  {isCapturedPhotoModalOpen ? 'RE-TAKE' : 'CLOSE'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    zIndex: 9999,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#CBD5E1',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '90%',
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#94A3B8',
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1.0,
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageCard: {
    width: '100%',
    height: 210,
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 14,
    position: 'relative',
    backgroundColor: '#94A3B8',
    borderWidth: 1.5,
    borderColor: '#64748B',
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  imageOverlayBadge: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0284C7',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  analysisCard: {
    backgroundColor: '#E2E8F0',
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: '#64748B',
  },
  analysisHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  analysisTag: {
    color: '#0284C7',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  progressTag: {
    fontSize: 11,
    fontWeight: '800',
  },
  fallbackNote: {
    fontStyle: 'italic',
    marginBottom: 8,
  },
  sentenceList: {
    gap: 8,
  },
  sentenceItem: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderLeftWidth: 4,
  },
  analysisBodyText: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 24,
  },
  sentenceNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  navStepBtn: {
    flex: 1,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  navStepText: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  readAloudBtn: {
    flex: 2,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0284C7',
    borderRadius: 18,
    paddingVertical: 14,
  },
  readAloudBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  retakeBtn: {
    flex: 1,
    minHeight: ACCESSIBILITY.minTouchTargetSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#94A3B8',
    borderWidth: 1.5,
    borderColor: '#0284C7',
    borderRadius: 18,
    paddingVertical: 14,
  },
  retakeBtnText: {
    color: '#0284C7',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
});
