import { useEffect, useRef } from 'react';
import {
  buildScheduleForDate,
  buildVoiceReminderText,
  formatDisplayTime,
  getLocalDateKey,
  isDoseDueForReminder,
} from '../services/medicine/medicineSchedule';
import { useNavidoorStore } from '../store/useNavidoorStore';
import { announceForScreenReader } from '../utils/accessibilityUtils';
import { triggerActionHaptic } from '../utils/hapticUtils';
import { showBrowserMedicineNotification } from '../utils/notificationUtils';
import { speakAnnouncement } from '../utils/speechUtils';

/**
 * Foreground medicine reminder & missed-dose checker.
 * Evaluates scheduled times every 20s while the app/browser tab is active
 * and ensures each dose slot or snooze triggers at most one reminder.
 */
export function useMedicineReminders(): void {
  const medicines = useNavidoorStore((s) => s.medicines);
  const voiceRemindersEnabled = useNavidoorStore((s) => s.medicineVoiceRemindersEnabled);
  const isVoiceMuted = useNavidoorStore((s) => s.isVoiceMuted);
  const speechRate = useNavidoorStore((s) => s.speechRate);
  const activeLanguageCode = useNavidoorStore((s) => s.activeLanguageCode);
  const setActiveMedicineReminder = useNavidoorStore((s) => s.setActiveMedicineReminder);

  const triggeredReminderKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const checkDueReminders = () => {
      const now = new Date();
      const todayKey = getLocalDateKey(now);
      const slots = buildScheduleForDate(medicines, todayKey, now);

      for (const slot of slots) {
        if (!isDoseDueForReminder(slot, now)) continue;
        const reminderToken = `${slot.slotKey}|${slot.snoozedUntil || 'initial'}`;
        if (triggeredReminderKeysRef.current.has(reminderToken)) continue;
        triggeredReminderKeysRef.current.add(reminderToken);

        const spoken = buildVoiceReminderText(slot);
        setActiveMedicineReminder(slot);
        triggerActionHaptic();
        announceForScreenReader(spoken);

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
    isVoiceMuted,
    speechRate,
    activeLanguageCode,
    setActiveMedicineReminder,
  ]);
}
