import { useEffect, useRef } from 'react';
import {
  buildScheduleForDate,
  buildVoiceReminderText,
  formatDisplayTime,
  getLocalDateKey,
  isDoseDueForReminder,
} from '../services/medicine/medicineSchedule';
import { sendMedicineReminderTelegramAlert } from '../services/safetyAlertService';
import { useNavidoorStore } from '../store/useNavidoorStore';
import { announceForScreenReader } from '../utils/accessibilityUtils';
import { triggerActionHaptic } from '../utils/hapticUtils';
import { showBrowserMedicineNotification } from '../utils/notificationUtils';
import { speakAnnouncement } from '../utils/speechUtils';

/**
 * Foreground medicine reminder & missed-dose checker.
 * Evaluates scheduled times every 20s while the app/browser tab is active,
 * announces due doses locally, and sends deduplicated Telegram alerts
 * to linked emergency contacts when enabled.
 */
export function useMedicineReminders(): void {
  const medicines = useNavidoorStore((s) => s.medicines);
  const voiceRemindersEnabled = useNavidoorStore((s) => s.medicineVoiceRemindersEnabled);
  const telegramRemindersEnabled = useNavidoorStore((s) => s.medicineTelegramAlertsEnabled);
  const emergencyContacts = useNavidoorStore((s) => s.emergencyContacts);
  const userPhone = useNavidoorStore((s) => s.userPhone);
  const userName = useNavidoorStore((s) => s.userName);
  const isVoiceMuted = useNavidoorStore((s) => s.isVoiceMuted);
  const speechRate = useNavidoorStore((s) => s.speechRate);
  const activeLanguageCode = useNavidoorStore((s) => s.activeLanguageCode);
  const setActiveMedicineReminder = useNavidoorStore((s) => s.setActiveMedicineReminder);

  const triggeredReminderKeysRef = useRef<Set<string>>(new Set());
  const sentTelegramKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const hasLinkedTelegramContact = emergencyContacts.some(
      (c) => c.telegramLinked && c.telegramAlertsEnabled !== false
    );

    const checkDueReminders = () => {
      const now = new Date();
      const todayKey = getLocalDateKey(now);
      const slots = buildScheduleForDate(medicines, todayKey, now);

      // 1. Send deduplicated Telegram alerts for newly missed doses
      if (telegramRemindersEnabled && hasLinkedTelegramContact && userPhone) {
        for (const slot of slots) {
          if (slot.status !== 'MISSED') continue;
          const missedKey = `${slot.slotKey}|missed`;
          if (sentTelegramKeysRef.current.has(missedKey)) continue;
          sentTelegramKeysRef.current.add(missedKey);
          void sendMedicineReminderTelegramAlert({
            phone: userPhone,
            userName,
            medicationId: slot.medicationId,
            medicationName: slot.medicationName,
            dosage: slot.dosage,
            instructions: slot.instructions,
            scheduledDate: slot.scheduledDate,
            scheduledTime: slot.scheduledTime,
            eventType: 'missed',
          });
        }
      }

      // 2. Check due doses for voice + haptic + browser + optional Telegram reminder
      for (const slot of slots) {
        if (!isDoseDueForReminder(slot, now)) continue;
        const reminderToken = `${slot.slotKey}|${slot.snoozedUntil || 'initial'}`;
        if (triggeredReminderKeysRef.current.has(reminderToken)) continue;
        triggeredReminderKeysRef.current.add(reminderToken);

        const spoken = buildVoiceReminderText(slot);
        setActiveMedicineReminder(slot);
        triggerActionHaptic();
        announceForScreenReader(spoken);

        if (telegramRemindersEnabled && hasLinkedTelegramContact && userPhone) {
          const dueKey = `${slot.slotKey}|due`;
          if (!sentTelegramKeysRef.current.has(dueKey)) {
            sentTelegramKeysRef.current.add(dueKey);
            void sendMedicineReminderTelegramAlert({
              phone: userPhone,
              userName,
              medicationId: slot.medicationId,
              medicationName: slot.medicationName,
              dosage: slot.dosage,
              instructions: slot.instructions,
              scheduledDate: slot.scheduledDate,
              scheduledTime: slot.scheduledTime,
              eventType: 'due',
            });
          }
        }

        if (voiceRemindersEnabled && !isVoiceMuted) {
          void speakAnnouncement(spoken, {
            rate: speechRate,
            interrupt: false,
            languageCode: activeLanguageCode,
          }).catch(() => {
            showBrowserMedicineNotification(
              `Medicine Reminder (${formatDisplayTime(slot.scheduledTime)})`,
              spoken,
              slot.slotKey,
            );
          });
        } else {
          showBrowserMedicineNotification(
            `Medicine Reminder (${formatDisplayTime(slot.scheduledTime)})`,
            spoken,
            slot.slotKey,
          );
        }
        break; // Announce one due dose cleanly per tick; subsequent ones fire on next check or dismissal
      }
    };

    checkDueReminders();
    const timer = setInterval(checkDueReminders, 20000);
    return () => clearInterval(timer);
  }, [
    medicines,
    voiceRemindersEnabled,
    telegramRemindersEnabled,
    emergencyContacts,
    userPhone,
    userName,
    isVoiceMuted,
    speechRate,
    activeLanguageCode,
    setActiveMedicineReminder,
  ]);
}
