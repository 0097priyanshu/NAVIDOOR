import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Calendar,
  Check,
  Clock,
  Edit3,
  History,
  Pill,
  Plus,
  RefreshCw,
  SkipForward,
  Trash2,
  Volume2,
  X,
} from 'lucide-react-native';
import {
  FREQUENCY_OPTIONS,
  INSTRUCTION_PRESETS,
  buildMissedDoseGuidance,
  buildScheduleForDate,
  buildVoiceReminderText,
  computeAdherenceStats,
  computeEndDateFromDuration,
  formatDisplayTime,
  getFrequencyLabel,
  getLocalDateKey,
  normalizeTimeString,
} from '../../../services/medicine/medicineSchedule';
import { useNavidoorStore } from '../../../store/useNavidoorStore';
import { ACCESSIBILITY, COLORS } from '../../../theme/designSystem';
import { CameraHeader } from '../../header/CameraHeader';
import { CameraViewCanvas } from '../../camera/CameraViewCanvas';
import { CameraControlsOverlay } from '../../camera/CameraControlsOverlay';
import { VoiceMicButton } from '../../common/VoiceMicOverlay';
import type { MedicineDoseSlot, MedicineFrequency, MedicineInfo } from '../../../types';
import { announceForScreenReader } from '../../../utils/accessibilityUtils';
import {
  triggerActionHaptic,
  triggerSelectionHaptic,
  triggerSuccessHaptic,
  triggerWarningHaptic,
} from '../../../utils/hapticUtils';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../../../utils/notificationUtils';
import { speakAnnouncement, unlockWebSpeech } from '../../../utils/speechUtils';

interface FormState {
  editingId: string | null;
  name: string;
  dosage: string;
  frequency: MedicineFrequency;
  reminderTimes: string[];
  timeInput: string;
  isOngoing: boolean;
  durationDays: string;
  startDate: string;
  endDate: string;
  instructions: string;
  notes: string;
  remainingPills: string;
  prescribedFor: string;
}

function createInitialFormState(): FormState {
  const today = getLocalDateKey();
  return {
    editingId: null,
    name: '',
    dosage: '1 tablet',
    frequency: 'once_daily',
    reminderTimes: ['08:00'],
    timeInput: '',
    isOngoing: true,
    durationDays: '7',
    startDate: today,
    endDate: computeEndDateFromDuration(today, 7, false) || '',
    instructions: 'After food',
    notes: '',
    remainingPills: '20',
    prescribedFor: '',
  };
}

const STATUS_STYLE_MAP: Record<
  MedicineDoseSlot['status'],
  { label: string; bg: string; text: string }
> = {
  TAKEN: { label: 'Taken', bg: '#DCFCE7', text: '#166534' },
  PENDING: { label: 'Pending', bg: '#E4ECE2', text: '#153E35' },
  SNOOZED: { label: 'Snoozed', bg: '#EDE9FE', text: '#5B21B6' },
  SKIPPED: { label: 'Skipped', bg: '#E2E8F0', text: '#475569' },
  MISSED: { label: 'Missed', bg: '#FEE2E2', text: '#B91C1C' },
};

export const MedicineAssistantPanel: React.FC = () => {
  const medicines = useNavidoorStore((s) => s.medicines);
  const isLoadingMedicines = useNavidoorStore((s) => s.isLoadingMedicines);
  const medicinesError = useNavidoorStore((s) => s.medicinesError);
  const medicineVoiceRemindersEnabled = useNavidoorStore((s) => s.medicineVoiceRemindersEnabled);
  const toggleMedicineVoiceReminders = useNavidoorStore((s) => s.toggleMedicineVoiceReminders);
  const activeMedicineReminder = useNavidoorStore((s) => s.activeMedicineReminder);
  const refreshMedicinesFromBackend = useNavidoorStore((s) => s.refreshMedicinesFromBackend);
  const addMedicine = useNavidoorStore((s) => s.addMedicine);
  const updateMedicine = useNavidoorStore((s) => s.updateMedicine);
  const recordMedicineDose = useNavidoorStore((s) => s.recordMedicineDose);
  const deleteMedicine = useNavidoorStore((s) => s.deleteMedicine);
  const speechRate = useNavidoorStore((s) => s.speechRate);
  const activeLanguageCode = useNavidoorStore((s) => s.activeLanguageCode);
  const appearance = useNavidoorStore((s) => s.appearance);
  const scheme = useColorScheme();
  const dark = appearance === 'dark' || (appearance === 'auto' && scheme === 'dark');

  const { fontScale } = useWindowDimensions();
  // Allow adjacent fields and action groups to wrap before they squeeze the text.
  const contentColumn = [styles.column, { flexBasis: 138 * fontScale }];
  const formColumn = [styles.column, styles.fieldGroup, { flexBasis: 145 * fontScale }];
  const statColumn = [styles.column, styles.statBox, { flexBasis: 110 * fontScale }, dark && styles.subCardDark];
  const scroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const formTop = useRef(0);
  const scrollToForm = useRef(false);
  const isFirstTimeUser = useNavidoorStore(s => s.isFirstTimeUser);
  const [showForm, setShowForm] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [form, setForm] = useState<FormState>(createInitialFormState);
  const [formError, setFormError] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState(getBrowserNotificationPermission);

  const now = new Date();
  const todayKey = getLocalDateKey(now);

  const todaySchedule = useMemo(
    () => buildScheduleForDate(medicines, todayKey, now),
    [medicines, todayKey],
  );
  const adherence = useMemo(
    () => computeAdherenceStats(medicines, now),
    [medicines],
  );

  const missedSlots = useMemo(
    () => todaySchedule.filter((s) => s.status === 'MISSED'),
    [todaySchedule],
  );
  const upcomingSlots = useMemo(
    () => todaySchedule.filter((s) => s.status === 'PENDING' || s.status === 'SNOOZED'),
    [todaySchedule],
  );

  const recentHistory = useMemo(() => {
    const entries: Array<{
      id: string;
      medName: string;
      dosage: string;
      status: string;
      whenText: string;
      scheduledDate?: string | null;
      scheduledTime?: string | null;
    }> = [];
    for (const med of medicines) {
      for (const log of med.logs || []) {
        entries.push({
          id: log.id,
          medName: med.name,
          dosage: med.dosage || '1 tablet',
          status: log.status,
          scheduledDate: log.scheduledDate,
          scheduledTime: log.scheduledTime,
          whenText: log.scheduledDate && log.scheduledTime
            ? `${log.scheduledDate} • ${formatDisplayTime(log.scheduledTime)}`
            : new Date(log.takenAt).toLocaleString(),
        });
      }
    }
    entries.sort((a, b) => b.whenText.localeCompare(a.whenText));
    return entries.slice(0, 30);
  }, [medicines]);

  const revealForm = () => {
    scrollToForm.current = !showForm;
    if (showForm) scroll.current?.scrollTo({ y: formTop.current, animated: true });
    setShowForm(true);
  };

  const openAddForm = () => {
    triggerActionHaptic();
    setForm(createInitialFormState());
    setFormError(null);
    revealForm();
  };

  const openEditForm = (med: MedicineInfo) => {
    triggerSelectionHaptic();
    const today = getLocalDateKey();
    const start = med.startDate && /^\d{4}-\d{2}-\d{2}$/.test(med.startDate) ? med.startDate : today;
    const isOngoing = med.isOngoing ?? (!med.durationDays && !med.endDate);
    setForm({
      editingId: med.id,
      name: med.name,
      dosage: med.dosage || '1 tablet',
      frequency: med.frequency || 'once_daily',
      reminderTimes: Array.isArray(med.reminderTimes) && med.reminderTimes.length > 0
        ? med.reminderTimes
        : [normalizeTimeString(med.nextScheduledTime) || '08:00'],
      timeInput: '',
      isOngoing,
      durationDays: String(med.durationDays || 7),
      startDate: start,
      endDate: med.endDate || '',
      instructions: med.instructions || 'After food',
      notes: med.notes || '',
      remainingPills: String(med.remainingPills ?? 20),
      prescribedFor: med.prescribedFor || '',
    });
    setFormError(null);
    revealForm();
  };

  const handleFrequencyChange = (freq: MedicineFrequency) => {
    triggerSelectionHaptic();
    const preset = FREQUENCY_OPTIONS.find((f) => f.id === freq);
    setForm((prev) => ({
      ...prev,
      frequency: freq,
      reminderTimes: preset ? [...preset.defaultTimes] : prev.reminderTimes,
    }));
  };

  const handleAddTimeSlot = () => {
    const normalized = normalizeTimeString(form.timeInput);
    if (!normalized) {
      setFormError('Enter a valid time like 09:30 or 9:30 AM.');
      triggerWarningHaptic();
      return;
    }
    triggerSelectionHaptic();
    setFormError(null);
    setForm((prev) => ({
      ...prev,
      reminderTimes: prev.reminderTimes.includes(normalized)
        ? prev.reminderTimes
        : [...prev.reminderTimes, normalized].sort(),
      timeInput: '',
    }));
  };

  const handleRemoveTimeSlot = (timeKey: string) => {
    triggerSelectionHaptic();
    setForm((prev) => ({
      ...prev,
      reminderTimes: prev.reminderTimes.filter((t) => t !== timeKey),
    }));
  };

  const handleSaveMedicine = () => {
    unlockWebSpeech();
    const name = form.name.trim();
    if (!name) {
      setFormError('Please enter the medicine name.');
      triggerWarningHaptic();
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate.trim())) {
      setFormError('Start date must use YYYY-MM-DD format.');
      triggerWarningHaptic();
      return;
    }
    if (form.frequency !== 'as_needed' && form.reminderTimes.length === 0) {
      setFormError('Add at least one reminder time for scheduled medicine.');
      triggerWarningHaptic();
      return;
    }

    const parsedDuration = form.isOngoing ? null : Math.max(1, parseInt(form.durationDays, 10) || 7);
    const computedEnd = form.isOngoing
      ? null
      : (form.endDate.trim() || computeEndDateFromDuration(form.startDate.trim(), parsedDuration, false));
    if (!form.isOngoing && computedEnd && computedEnd < form.startDate.trim()) {
      setFormError('End date cannot be earlier than start date.');
      triggerWarningHaptic();
      return;
    }

    const parsedPills = Math.max(0, parseInt(form.remainingPills, 10) || 20);
    const details: Partial<MedicineInfo> = {
      dosage: form.dosage.trim() || '1 tablet',
      frequency: form.frequency,
      reminderTimes: form.frequency === 'as_needed' ? [] : form.reminderTimes,
      durationDays: parsedDuration,
      isOngoing: form.isOngoing,
      startDate: form.startDate.trim(),
      endDate: computedEnd,
      instructions: form.instructions.trim() || 'After food',
      notes: form.notes.trim() || null,
      remainingPills: parsedPills,
      prescribedFor: form.prescribedFor.trim() || 'General Health',
      nextScheduledTime: form.reminderTimes[0] || 'As needed',
      voiceRemindersEnabled: medicineVoiceRemindersEnabled,
      sourceType: 'manual',
    };

    if (form.editingId) {
      updateMedicine(form.editingId, details);
      updateMedicine(form.editingId, { name });
      const msg = `Updated ${name} schedule.`;
      announceForScreenReader(msg);
      void speakAnnouncement(msg, { rate: speechRate, languageCode: activeLanguageCode });
    } else {
      addMedicine(name, details);
      const msg = `Added ${name}, ${details.dosage}, ${getFrequencyLabel(form.frequency)}.`;
      announceForScreenReader(msg);
      void speakAnnouncement(msg, { rate: speechRate, languageCode: activeLanguageCode });
    }

    triggerSuccessHaptic();
    setFormError(null);
    setShowForm(false);
  };

  const handleEnableBrowserNotifications = async () => {
    triggerActionHaptic();
    const res = await requestBrowserNotificationPermission();
    setNotifPermission(res);
  };

  const handleSpeakSlot = (slot: MedicineDoseSlot) => {
    unlockWebSpeech();
    triggerSelectionHaptic();
    const spoken = buildVoiceReminderText(slot);
    announceForScreenReader(spoken);
    void speakAnnouncement(spoken, { rate: speechRate, interrupt: true, languageCode: activeLanguageCode });
  };

  const content = (
    <ScrollView
      ref={scroll}
      style={styles.scroll}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      removeClippedSubviews={false}
    >
      <CameraHeader />
      {/* 1. HEADER & QUICK ACTIONS */}
      <View style={[styles.headerCard, dark && styles.cardDark]}>
        <View style={styles.headerTopRow}>
          <View style={styles.titleRow}>
            <View style={styles.iconCircle}>
              <Pill size={20} color="#FFFFFF" />
            </View>
            <View style={styles.titleText}>
              <Text style={[styles.headerTitle, dark && styles.textDark]} accessibilityRole="header">
                Medicine Assistant
              </Text>
              <Text style={[styles.headerSub, dark && styles.textMutedDark]}>
                {medicines.length} active • {upcomingSlots.length} upcoming today
              </Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.refreshBtn, dark && styles.subCardDark]}
              onPress={() => {
                triggerSelectionHaptic();
                void refreshMedicinesFromBackend();
              }}
              accessibilityRole="button"
              accessibilityLabel="Refresh medicines from database"
            >
              {isLoadingMedicines ? (
                <ActivityIndicator size="small" color={dark ? '#A7F3D0' : COLORS.forestGreen} />
              ) : (
                <RefreshCw size={16} color={dark ? '#A7F3D0' : COLORS.forestGreen} />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.addBtn}
              onPress={showForm ? () => setShowForm(false) : openAddForm}
              accessibilityRole="button"
              accessibilityLabel={showForm ? 'Close medicine form' : 'Add new medicine'}
            >
              {showForm ? <X size={16} color="#FFFFFF" /> : <Plus size={16} color="#FFFFFF" />}
              <Text style={styles.addBtnText}>{showForm ? 'Close' : 'Add'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Voice Reminders Switch + Browser Notification Permission */}
        <View style={[styles.reminderPrefRow, dark && styles.subCardDark]}>
          <View style={styles.reminderPrefLabelWrap}>
            {medicineVoiceRemindersEnabled ? (
              <Bell size={16} color={dark ? '#34D399' : COLORS.forestGreen} />
            ) : (
              <BellOff size={16} color={dark ? '#A8B8B0' : '#64748B'} />
            )}
            <Text style={[styles.reminderPrefText, dark && styles.textDark]}>Voice Reminders</Text>
          </View>
          <Switch
            value={medicineVoiceRemindersEnabled}
            onValueChange={() => {
              triggerSelectionHaptic();
              toggleMedicineVoiceReminders();
            }}
            trackColor={{ false: '#94A3B8', true: COLORS.forestGreen }}
            accessibilityRole="switch"
            accessibilityLabel="Medicine voice reminders"
            accessibilityState={{ checked: medicineVoiceRemindersEnabled }}
          />
        </View>

        {Platform.OS === 'web' && notifPermission === 'default' && (
          <TouchableOpacity
            style={styles.notifPermBtn}
            onPress={() => void handleEnableBrowserNotifications()}
            accessibilityRole="button"
            accessibilityLabel="Enable browser fallback notifications"
          >
            <Bell size={14} color="#153E35" />
            <Text style={styles.notifPermText}>
              Enable browser notifications when voice is muted
            </Text>
          </TouchableOpacity>
        )}

        {medicinesError && (
          <View style={styles.errorStrip} accessibilityLiveRegion="polite">
            <AlertTriangle size={14} color="#B45309" />
            <Text style={styles.errorStripText}>{medicinesError}</Text>
          </View>
        )}
      </View>

      {/* ACTIVE DUE VOICE REMINDER BANNER */}
      {activeMedicineReminder && (
        <View style={styles.activeReminderCard} accessibilityLiveRegion="assertive">
          <View style={styles.activeReminderHeader}>
            <Bell size={18} color="#FFFFFF" />
            <Text style={styles.activeReminderTitle}>
              Due Now ({formatDisplayTime(activeMedicineReminder.scheduledTime)})
            </Text>
            <TouchableOpacity
              style={styles.repeatButton}
              onPress={() => handleSpeakSlot(activeMedicineReminder)}
              accessibilityRole="button"
              accessibilityLabel="Repeat voice reminder"
            >
              <Volume2 size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          <Text style={styles.activeReminderBody}>
            {activeMedicineReminder.medicationName} • {activeMedicineReminder.dosage} ({activeMedicineReminder.instructions})
          </Text>
          <View style={styles.doseActionsRow}>
            <TouchableOpacity
              style={styles.takenActionBtn}
              onPress={() => recordMedicineDose(activeMedicineReminder.medicationId, 'TAKEN', activeMedicineReminder)}
              accessibilityRole="button"
              accessibilityLabel={`Mark ${activeMedicineReminder.medicationName} as taken`}
            >
              <Check size={14} color="#FFFFFF" />
              <Text style={styles.doseActionWhiteText}>Take</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.skipActionBtn}
              onPress={() => recordMedicineDose(activeMedicineReminder.medicationId, 'SKIPPED', activeMedicineReminder)}
              accessibilityRole="button"
              accessibilityLabel={`Skip ${activeMedicineReminder.medicationName}`}
            >
              <SkipForward size={14} color="#0F172A" />
              <Text style={styles.doseActionDarkText}>Skip</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.snoozeActionBtn}
              onPress={() => recordMedicineDose(activeMedicineReminder.medicationId, 'SNOOZED', { ...activeMedicineReminder, snoozeMinutes: 15 })}
              accessibilityRole="button"
              accessibilityLabel={`Remind me in 15 minutes for ${activeMedicineReminder.medicationName}`}
            >
              <Clock size={14} color="#5B21B6" />
              <Text style={styles.snoozeActionText}>Later (15m)</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 2. ADD / EDIT MEDICINE FORM */}
      {showForm && (
        <View
          style={styles.sectionCard}
          onLayout={({ nativeEvent }) => {
            formTop.current = nativeEvent.layout.y;
            if (scrollToForm.current) {
              scrollToForm.current = false;
              scroll.current?.scrollTo({ y: formTop.current, animated: true });
            }
          }}
        >
          <Text style={styles.sectionHeading}>
            {form.editingId ? 'EDIT MEDICINE' : 'ADD NEW MEDICINE'}
          </Text>

          {formError && (
            <View style={styles.formErrorBox} accessibilityLiveRegion="assertive">
              <Text style={styles.formErrorText}>{formError}</Text>
            </View>
          )}

          <Text style={styles.fieldLabel}>Medicine Name *</Text>
          <TextInput
            style={styles.input}
            value={form.name}
            onChangeText={(v) => setForm((p) => ({ ...p, name: v }))}
            placeholder="e.g., Paracetamol 500 mg"
            placeholderTextColor="#64748B"
            accessibilityLabel="Medicine name"
          />

          <View style={styles.twoColRow}>
            <View style={formColumn}>
              <Text style={styles.fieldLabel}>Dosage</Text>
              <TextInput
                style={styles.input}
                value={form.dosage}
                onChangeText={(v) => setForm((p) => ({ ...p, dosage: v }))}
                placeholder="e.g., 1 tablet, 500 mg"
                placeholderTextColor="#64748B"
                accessibilityLabel="Dosage"
              />
            </View>
            <View style={formColumn}>
              <Text style={styles.fieldLabel}>Pills / Stock</Text>
              <TextInput
                style={styles.input}
                value={form.remainingPills}
                onChangeText={(v) => setForm((p) => ({ ...p, remainingPills: v }))}
                keyboardType="numeric"
                placeholder="20"
                placeholderTextColor="#64748B"
                accessibilityLabel="Remaining pills count"
              />
            </View>
          </View>

          <Text style={styles.fieldLabel}>Frequency</Text>
          <View style={styles.chipWrap}>
            {FREQUENCY_OPTIONS.map((opt) => {
              const active = form.frequency === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.choiceChip, active && styles.choiceChipActive]}
                  onPress={() => handleFrequencyChange(opt.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {form.frequency !== 'as_needed' && (
            <>
              <Text style={styles.fieldLabel}>Reminder Times</Text>
              <View style={styles.chipWrap}>
                {form.reminderTimes.map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={styles.timePill}
                    accessibilityRole="button"
                    onPress={() => handleRemoveTimeSlot(t)}
                    accessibilityLabel={`Remove reminder time ${formatDisplayTime(t)}`}
                  >
                    <Clock size={12} color="#153E35" />
                    <Text style={styles.timePillText}>{formatDisplayTime(t)}</Text>
                    <X size={12} color="#64748B" />
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.inlineInputRow}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={form.timeInput}
                  onChangeText={(v) => setForm((p) => ({ ...p, timeInput: v }))}
                  placeholder="Add time (e.g., 14:30 or 2:30 PM)"
                  placeholderTextColor="#64748B"
                  accessibilityLabel="Add reminder time"
                />
                <TouchableOpacity
                  style={styles.smallAddBtn}
                  onPress={handleAddTimeSlot}
                  accessibilityRole="button"
                  accessibilityLabel="Add reminder time slot"
                >
                  <Plus size={16} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </>
          )}

          <Text style={styles.fieldLabel}>Duration</Text>
          <View style={styles.chipWrap}>
            <TouchableOpacity
              accessibilityRole="button" accessibilityState={{ selected: form.isOngoing }}
              style={[styles.choiceChip, form.isOngoing && styles.choiceChipActive]}
              onPress={() => setForm((p) => ({ ...p, isOngoing: true, endDate: '' }))}
            >
              <Text style={[styles.choiceChipText, form.isOngoing && styles.choiceChipTextActive]}>
                Ongoing
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button" accessibilityState={{ selected: !form.isOngoing }}
              style={[styles.choiceChip, !form.isOngoing && styles.choiceChipActive]}
              onPress={() => {
                const days = Math.max(1, parseInt(form.durationDays, 10) || 7);
                setForm((p) => ({
                  ...p,
                  isOngoing: false,
                  endDate: computeEndDateFromDuration(p.startDate, days, false) || '',
                }));
              }}
            >
              <Text style={[styles.choiceChipText, !form.isOngoing && styles.choiceChipTextActive]}>
                Fixed Days
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.twoColRow}>
            <View style={formColumn}>
              <Text style={styles.fieldLabel}>Start Date (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.input}
                value={form.startDate}
                onChangeText={(v) => setForm((p) => ({ ...p, startDate: v }))}
                placeholder="2026-12-08"
                placeholderTextColor="#64748B"
                accessibilityLabel="Start date"
              />
            </View>
            {!form.isOngoing && (
              <View style={formColumn}>
                <Text style={styles.fieldLabel}>Days</Text>
                <TextInput
                  style={styles.input}
                  value={form.durationDays}
                  onChangeText={(v) => {
                    const num = Math.max(1, parseInt(v, 10) || 1);
                    setForm((p) => ({
                      ...p,
                      durationDays: v,
                      endDate: computeEndDateFromDuration(p.startDate, num, false) || p.endDate,
                    }));
                  }}
                  keyboardType="numeric"
                  placeholder="7"
                  placeholderTextColor="#64748B"
                  accessibilityLabel="Duration in days"
                />
              </View>
            )}
          </View>

          {!form.isOngoing && (
            <>
              <Text style={styles.fieldLabel}>End Date (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.input}
                value={form.endDate}
                onChangeText={(v) => setForm((p) => ({ ...p, endDate: v }))}
                placeholder="2026-12-14"
                placeholderTextColor="#64748B"
                accessibilityLabel="End date"
              />
            </>
          )}

          <Text style={styles.fieldLabel}>Instructions</Text>
          <View style={styles.chipWrap}>
            {INSTRUCTION_PRESETS.map((preset) => {
              const active = form.instructions.toLowerCase() === preset.toLowerCase();
              return (
                <TouchableOpacity
                  key={preset}
                  style={[styles.choiceChip, active && styles.choiceChipActive]}
                  onPress={() => setForm((p) => ({ ...p, instructions: preset }))}
                >
                  <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                    {preset}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TextInput
            style={styles.input}
            value={form.instructions}
            onChangeText={(v) => setForm((p) => ({ ...p, instructions: v }))}
            placeholder="e.g., After food with water"
            placeholderTextColor="#64748B"
            accessibilityLabel="Instructions"
          />

          <Text style={styles.fieldLabel}>Additional Notes (optional)</Text>
          <TextInput
            style={styles.input}
            value={form.notes}
            onChangeText={(v) => setForm((p) => ({ ...p, notes: v }))}
            placeholder="Doctor advice, refill note, etc."
            placeholderTextColor="#64748B"
            accessibilityLabel="Additional notes"
          />

          <View style={styles.formButtonsRow}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => setShowForm(false)}
              accessibilityRole="button"
              accessibilityLabel="Cancel medicine form"
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.saveBtn}
              onPress={handleSaveMedicine}
              accessibilityRole="button"
              accessibilityLabel="Save medicine"
            >
              <Check size={16} color="#FFFFFF" />
              <Text style={styles.saveBtnText}>{form.editingId ? 'Update Medicine' : 'Save Medicine'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <CameraViewCanvas />

      {/* 3. ADHERENCE & CONSISTENCY STATS */}
      <View style={[styles.sectionCard, dark && styles.cardDark]}>
        <Text style={[styles.sectionHeading, dark && styles.textAccentDark]}>ADHERENCE & CONSISTENCY</Text>
        <View style={styles.statsGrid}>
          <View style={statColumn}>
            <Text style={[styles.statNumber, dark && styles.textAccentDark]}>{adherence.daily.adherencePercent}%</Text>
            <Text style={[styles.statLabel, dark && styles.textDark]}>Today</Text>
            <Text style={[styles.statDetail, dark && styles.textMutedDark]}>
              {adherence.daily.taken} taken • {adherence.daily.pending} pending
            </Text>
          </View>
          <View style={statColumn}>
            <Text style={[styles.statNumber, dark && styles.textAccentDark]}>{adherence.weekly.adherencePercent}%</Text>
            <Text style={[styles.statLabel, dark && styles.textDark]}>7-Day Weekly</Text>
            <Text style={[styles.statDetail, dark && styles.textMutedDark]}>
              {adherence.weekly.taken} taken • {adherence.weekly.missed} missed
            </Text>
          </View>
        </View>
        <View style={styles.progressTrack} accessibilityLabel={`Weekly medication adherence ${adherence.weekly.adherencePercent} percent`}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.max(4, Math.min(100, adherence.weekly.adherencePercent))}%` },
            ]}
          />
        </View>
      </View>

      {/* 4. MISSED DOSE ALERTS (SAFE MEDICAL GUIDANCE) */}
      {missedSlots.length > 0 && (
        <View style={styles.missedSectionCard} accessibilityLiveRegion="polite">
          <View style={styles.missedHeaderRow}>
            <AlertTriangle size={17} color="#B91C1C" />
            <Text style={styles.missedHeaderTitle}>
              MISSED DOSES ({missedSlots.length})
            </Text>
          </View>
          {missedSlots.map((slot) => (
            <View key={`miss-${slot.slotKey}`} style={styles.missedAlertBox}>
              <Text style={styles.missedGuidanceText}>
                {buildMissedDoseGuidance(slot)}
              </Text>
              <View style={styles.missedMiniActions}>
                <TouchableOpacity
                  style={styles.skipActionBtn}
                  onPress={() => recordMedicineDose(slot.medicationId, 'SKIPPED', slot)}
                  accessibilityRole="button"
                  accessibilityLabel={`Mark missed dose of ${slot.medicationName} as skipped`}
                >
                  <Text style={styles.doseActionDarkText}>Acknowledge / Skip</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* 5. TODAY'S SCHEDULE & UPCOMING REMINDERS */}
      <View style={[styles.sectionCard, dark && styles.cardDark]}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionHeading, dark && styles.textAccentDark]}>TODAY'S SCHEDULE ({todaySchedule.length})</Text>
          <TouchableOpacity
            style={styles.historyToggleBtn}
            onPress={() => {
              triggerSelectionHaptic();
              setShowHistory((prev) => !prev);
            }}
            accessibilityRole="button"
            accessibilityLabel="Toggle medication history"
          >
            <History size={14} color={COLORS.forestGreen} />
            <Text style={styles.historyToggleText}>
              {showHistory ? 'Hide History' : `History (${recentHistory.length})`}
            </Text>
          </TouchableOpacity>
        </View>

        {todaySchedule.length === 0 ? (
          <View style={styles.emptyBox}>
            <Calendar size={24} color="#64748B" />
            <Text style={styles.emptyTitle}>No doses scheduled today</Text>
            <Text style={styles.emptySub}>
              Tap "+ Add" above to schedule your medicines and voice reminders.
            </Text>
          </View>
        ) : (
          <View style={styles.cardsStack}>
            {todaySchedule.map((slot) => {
              const badge = STATUS_STYLE_MAP[slot.status];
              const canAct = slot.status === 'PENDING' || slot.status === 'SNOOZED';
              return (
                <View key={slot.slotKey} style={styles.doseCard}>
                  <View style={styles.doseTopRow}>
                    <View style={contentColumn}>
                      <Text style={styles.doseTimeText}>
                        {formatDisplayTime(slot.scheduledTime)}
                      </Text>
                      <Text style={styles.doseMedTitle}>{slot.medicationName}</Text>
                      <Text style={styles.doseSubText}>
                        {slot.dosage} • {slot.instructions}
                      </Text>
                    </View>
                    <View style={styles.doseTopRight}>
                      <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.statusBadgeText, { color: badge.text }]}>
                          {badge.label}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.voiceTestIconBtn}
                        onPress={() => handleSpeakSlot(slot)}
                        accessibilityRole="button"
                        accessibilityLabel={`Speak reminder for ${slot.medicationName}`}
                      >
                        <Volume2 size={15} color={COLORS.forestGreen} />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {canAct && (
                    <View style={styles.doseActionsRow}>
                      <TouchableOpacity
                        style={styles.takenActionBtn}
                        onPress={() => recordMedicineDose(slot.medicationId, 'TAKEN', slot)}
                        accessibilityRole="button"
                        accessibilityLabel={`Mark ${slot.medicationName} at ${formatDisplayTime(slot.scheduledTime)} as taken`}
                      >
                        <Check size={14} color="#FFFFFF" />
                        <Text style={styles.doseActionWhiteText}>Mark Taken</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.skipActionBtn}
                        onPress={() => recordMedicineDose(slot.medicationId, 'SKIPPED', slot)}
                        accessibilityRole="button"
                        accessibilityLabel={`Skip ${slot.medicationName}`}
                      >
                        <SkipForward size={14} color="#0F172A" />
                        <Text style={styles.doseActionDarkText}>Skip</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.snoozeActionBtn}
                        onPress={() => recordMedicineDose(slot.medicationId, 'SNOOZED', { ...slot, snoozeMinutes: 15 })}
                        accessibilityRole="button"
                        accessibilityLabel={`Remind me later for ${slot.medicationName}`}
                      >
                        <Clock size={14} color="#5B21B6" />
                        <Text style={styles.snoozeActionText}>Later</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {showHistory && (
          <View style={styles.historyWrap}>
            <Text style={styles.subHeading}>MEDICATION & MISSED DOSE HISTORY</Text>
            {recentHistory.length === 0 ? (
              <Text style={styles.emptySub}>No dose history recorded yet.</Text>
            ) : (
              recentHistory.map((item) => {
                const badge = STATUS_STYLE_MAP[(item.status as MedicineDoseSlot['status']) || 'TAKEN'] || STATUS_STYLE_MAP.TAKEN;
                return (
                  <View key={item.id} style={styles.historyRow}>
                    <View style={contentColumn}>
                      <Text style={styles.historyTitle}>{item.medName} ({item.dosage})</Text>
                      <Text style={styles.historyWhen}>{item.whenText}</Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.statusBadgeText, { color: badge.text }]}>
                        {badge.label}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}
      </View>

      {/* 6. ACTIVE MEDICINES LIST (MANAGE, EDIT, DELETE) */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionHeading}>ACTIVE MEDICINES ({medicines.length})</Text>
        {medicines.length === 0 ? (
          <View style={styles.emptyBox}>
            <Pill size={24} color="#64748B" />
            <Text style={styles.emptyTitle}>No medicines added yet</Text>
            <Text style={styles.emptySub}>
              Add your prescribed medicines with dosage, schedule times, and instructions.
            </Text>
          </View>
        ) : (
          <View style={styles.cardsStack}>
            {medicines.map((med) => {
              const timesText = Array.isArray(med.reminderTimes) && med.reminderTimes.length > 0
                ? med.reminderTimes.map(formatDisplayTime).join(' • ')
                : med.nextScheduledTime;
              const durationText = med.isOngoing === false && med.startDate
                ? `${med.durationDays ? `${med.durationDays}d ` : ''}(${med.startDate} → ${med.endDate || 'End'})`
                : 'Ongoing';
              return (
                <View key={med.id} style={styles.activeMedCard}>
                  <View style={contentColumn}>
                    <Text style={styles.doseMedTitle}>{med.name}</Text>
                    <Text style={styles.doseSubText}>
                      {med.dosage} • {getFrequencyLabel(med.frequency)} • {med.instructions}
                    </Text>
                    <Text style={styles.medMetaLine}>
                      Times: {timesText} | {durationText} | {med.remainingPills} left
                    </Text>
                    {med.notes ? (
                      <Text style={styles.medNotesLine}>Note: {med.notes}</Text>
                    ) : null}
                  </View>
                  <View style={styles.medIconActions}>
                    <TouchableOpacity
                      style={styles.editIconBtn}
                      onPress={() => openEditForm(med)}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${med.name}`}
                    >
                      <Edit3 size={16} color={COLORS.forestGreen} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.deleteIconBtn}
                      onPress={() => deleteMedicine(med.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${med.name}`}
                    >
                      <Trash2 size={16} color="#E11D48" />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );

  return (
    <>
      {content}
      {!isFirstTimeUser && (
        <View style={styles.tools}>
          <CameraControlsOverlay />
          <View style={styles.mic}><VoiceMicButton /></View>
        </View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  scroll: { flex: 1, minHeight: 0 },
  container: {
    width: '100%', maxWidth: 572, alignSelf: 'center',
    paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, gap: 12,
  },
  tools: {
    width: '100%', maxWidth: 572, alignSelf: 'center',
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingVertical: 8,
  },
  mic: { maxWidth: '33%' },
  repeatButton: {
    minWidth: ACCESSIBILITY.minTouchTargetSize, minHeight: ACCESSIBILITY.minTouchTargetSize,
    alignItems: 'center', justifyContent: 'center',
  },
  headerCard: {
    backgroundColor: '#FAF8F2',
    borderRadius: 20,
    padding: 15,
    borderWidth: 1.5,
    borderColor: COLORS.sageBorder,
    gap: 10,
  },
  headerTopRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleText: { flexShrink: 1, minWidth: 0, paddingRight: 4 },
  titleRow: {
    flexGrow: 1, maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.forestGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '900',
  },
  headerSub: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  headerActions: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refreshBtn: {
    width: ACCESSIBILITY.minTouchTargetSize,
    height: ACCESSIBILITY.minTouchTargetSize,
    borderRadius: ACCESSIBILITY.minTouchTargetSize / 2,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    minHeight: ACCESSIBILITY.minTouchTargetSize, maxWidth: '100%', justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.forestGreen,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 18,
  },
  addBtnText: {
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  reminderPrefRow: {
    minHeight: ACCESSIBILITY.minTouchTargetSize, gap: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  reminderPrefLabelWrap: {
    flex: 1, minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  reminderPrefText: {
    flexShrink: 1,
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
  },
  notifPermBtn: {
    minHeight: ACCESSIBILITY.minTouchTargetSize, maxWidth: '100%', justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E4ECE2',
    borderWidth: 1,
    borderColor: '#C7D6C4',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  notifPermText: {
    flex: 1,
    color: '#153E35',
    fontSize: 12,
    fontWeight: '700',
  },
  errorStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  errorStripText: {
    flex: 1,
    color: '#92400E',
    fontSize: 12,
    fontWeight: '700',
  },
  activeReminderCard: {
    backgroundColor: COLORS.forestGreen,
    borderRadius: 18,
    padding: 14,
    gap: 8,
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
  },
  activeReminderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  activeReminderTitle: {
    flex: 1,
    color: '#D1FAE5',
    fontSize: 13,
    fontWeight: '900',
  },
  activeReminderBody: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 15,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    gap: 10,
  },
  sectionHeaderRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionHeading: {
    maxWidth: '100%',
    color: COLORS.forestGreen,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  subHeading: {
    color: '#334155',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  statsGrid: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 10,
  },
  statBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 11,
  },
  statNumber: {
    color: COLORS.forestGreen,
    fontSize: 22,
    fontWeight: '900',
  },
  statLabel: {
    color: '#0F172A',
    fontSize: 12.5,
    fontWeight: '800',
  },
  statDetail: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#16A34A',
    borderRadius: 4,
  },
  missedSectionCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 8,
  },
  missedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  missedHeaderTitle: {
    flexShrink: 1,
    color: '#991B1B',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  missedAlertBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    gap: 6,
  },
  missedGuidanceText: {
    color: '#7F1D1D',
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 18,
  },
  missedMiniActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  historyToggleBtn: {
    marginLeft: 'auto',
    minHeight: ACCESSIBILITY.minTouchTargetSize, maxWidth: '100%', justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.sageCard,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  historyToggleText: {
    flexShrink: 1,
    color: COLORS.forestGreen,
    fontSize: 11.5,
    fontWeight: '800',
  },
  cardsStack: {
    gap: 9,
  },
  doseCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 9,
  },
  doseTopRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  doseTopRight: {
    marginLeft: 'auto', maxWidth: '100%',
    alignItems: 'flex-end',
    gap: 6,
  },
  doseTimeText: {
    color: '#153E35',
    fontSize: 12,
    fontWeight: '900',
  },
  doseMedTitle: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '800',
  },
  doseSubText: {
    color: '#475569',
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 2,
  },
  statusBadge: {
    maxWidth: '100%',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusBadgeText: {
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '900',
  },
  voiceTestIconBtn: {
    width: ACCESSIBILITY.minTouchTargetSize,
    height: ACCESSIBILITY.minTouchTargetSize,
    borderRadius: ACCESSIBILITY.minTouchTargetSize / 2,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doseActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  takenActionBtn: {
    minHeight: ACCESSIBILITY.minTouchTargetSize, maxWidth: '100%', justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#16A34A',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  doseActionWhiteText: {
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  skipActionBtn: {
    minHeight: ACCESSIBILITY.minTouchTargetSize, maxWidth: '100%', justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  doseActionDarkText: {
    flexShrink: 1,
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '800',
  },
  snoozeActionBtn: {
    minHeight: ACCESSIBILITY.minTouchTargetSize, maxWidth: '100%', justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  snoozeActionText: {
    flexShrink: 1,
    color: '#5B21B6',
    fontSize: 12,
    fontWeight: '800',
  },
  historyWrap: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 6,
  },
  historyRow: {
    gap: 8,
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  historyTitle: {
    color: '#0F172A',
    fontSize: 12.5,
    fontWeight: '700',
  },
  historyWhen: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
  },
  activeMedCard: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  column: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  medMetaLine: {
    color: COLORS.forestGreen,
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 3,
  },
  medNotesLine: {
    color: '#475569',
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 2,
  },
  medIconActions: {
    marginLeft: 'auto', maxWidth: '100%', flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editIconBtn: {
    width: ACCESSIBILITY.minTouchTargetSize,
    height: ACCESSIBILITY.minTouchTargetSize,
    borderRadius: 10,
    backgroundColor: COLORS.sageCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteIconBtn: {
    width: ACCESSIBILITY.minTouchTargetSize,
    height: ACCESSIBILITY.minTouchTargetSize,
    borderRadius: 10,
    backgroundColor: '#FFE4E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 16,
    gap: 5,
  },
  emptyTitle: {
    textAlign: 'center',
    color: '#334155',
    fontSize: 14,
    fontWeight: '800',
  },
  emptySub: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  formErrorBox: {
    backgroundColor: '#FEE2E2',
    borderRadius: 10,
    padding: 8,
  },
  formErrorText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '700',
  },
  fieldLabel: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
  },
  input: {
    minHeight: ACCESSIBILITY.minTouchTargetSize, minWidth: 0,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '600',
  },
  twoColRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 8,
  },
  fieldGroup: {
    gap: 4,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  choiceChip: {
    minHeight: ACCESSIBILITY.minTouchTargetSize, maxWidth: '100%', justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  choiceChipActive: {
    backgroundColor: COLORS.forestGreen,
    borderColor: COLORS.forestGreen,
  },
  choiceChipText: {
    flexShrink: 1,
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '700',
  },
  choiceChipTextActive: {
    color: '#FFFFFF',
  },
  timePill: {
    minHeight: ACCESSIBILITY.minTouchTargetSize, maxWidth: '100%', justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.sageCard,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  timePillText: {
    flexShrink: 1,
    color: COLORS.forestGreen,
    fontSize: 12,
    fontWeight: '800',
  },
  inlineInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  smallAddBtn: {
    width: ACCESSIBILITY.minTouchTargetSize,
    height: ACCESSIBILITY.minTouchTargetSize,
    borderRadius: 10,
    backgroundColor: COLORS.forestGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formButtonsRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  cancelBtn: {
    minHeight: ACCESSIBILITY.minTouchTargetSize, maxWidth: '100%', justifyContent: 'center',
    flexGrow: 1, paddingHorizontal: 10,
    backgroundColor: '#E2E8F0',
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelBtnText: {
    color: '#0F172A',
    fontSize: 13.5,
    fontWeight: '800',
  },
  saveBtn: {
    minHeight: ACCESSIBILITY.minTouchTargetSize, maxWidth: '100%',
    flexGrow: 2, paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.forestGreen,
    paddingVertical: 11,
    borderRadius: 12,
  },
  saveBtnText: {
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
  },
  cardDark: {
    backgroundColor: '#282E2B',
    borderColor: '#36423D',
  },
  subCardDark: {
    backgroundColor: '#1E2421',
    borderColor: '#36423D',
  },
  textDark: {
    color: '#F1F1ED',
  },
  textMutedDark: {
    color: '#A8B8B0',
  },
  textAccentDark: {
    color: '#A7F3D0',
  },
});
