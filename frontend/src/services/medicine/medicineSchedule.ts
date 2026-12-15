import type {
  AdherencePeriodSummary,
  MedicationLogEntry,
  MedicineAdherenceStats,
  MedicineDoseSlot,
  MedicineFrequency,
  MedicineInfo,
} from '../../types';

export const FREQUENCY_OPTIONS: Array<{
  id: MedicineFrequency;
  label: string;
  defaultTimes: string[];
}> = [
  { id: 'once_daily', label: 'Once daily', defaultTimes: ['08:00'] },
  { id: 'twice_daily', label: 'Twice daily', defaultTimes: ['08:00', '20:00'] },
  { id: 'thrice_daily', label: '3 times daily', defaultTimes: ['08:00', '14:00', '20:00'] },
  { id: 'four_times_daily', label: '4 times daily', defaultTimes: ['08:00', '12:00', '16:00', '20:00'] },
  { id: 'as_needed', label: 'As needed', defaultTimes: [] },
  { id: 'custom', label: 'Custom', defaultTimes: ['09:00'] },
];

export const INSTRUCTION_PRESETS: string[] = [
  'After food',
  'Before food',
  'With water',
  'With breakfast',
  'Before sleep',
  'Empty stomach',
];

export const MISSED_GRACE_MINUTES = 45;

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalTimeKey(date: Date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateKey(dt);
}

export function normalizeTimeString(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match24 = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(trimmed);
  if (match24) {
    return `${String(Number(match24[1])).padStart(2, '0')}:${match24[2]}`;
  }
  const match12 = /^(\d{1,2}):([0-5]\d)\s*(AM|PM)(?:\s+today)?$/i.exec(trimmed);
  if (match12) {
    let hour = Number(match12[1]);
    const min = match12[2];
    const period = match12[3].toUpperCase();
    if (hour < 1 || hour > 12) return null;
    if (period === 'AM' && hour === 12) hour = 0;
    else if (period === 'PM' && hour !== 12) hour += 12;
    return `${String(hour).padStart(2, '0')}:${min}`;
  }
  return null;
}

export function formatDisplayTime(timeKey: string): string {
  const norm = normalizeTimeString(timeKey);
  if (!norm) return timeKey;
  const [h, m] = norm.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
}

export function toMinutesOfDay(timeKey: string): number | null {
  const norm = normalizeTimeString(timeKey);
  if (!norm) return null;
  const [h, m] = norm.split(':').map(Number);
  return h * 60 + m;
}

export function getFrequencyLabel(frequency?: MedicineFrequency): string {
  return FREQUENCY_OPTIONS.find((f) => f.id === frequency)?.label || 'Once daily';
}

export function computeEndDateFromDuration(startDate: string, durationDays: number | null, isOngoing: boolean): string | null {
  if (isOngoing || !durationDays || durationDays < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    return null;
  }
  return addDaysToDateKey(startDate, durationDays - 1);
}

export function isMedicineActiveOnDate(med: MedicineInfo, dateKey: string): boolean {
  if (med.isActive === false) return false;
  const start = med.startDate && /^\d{4}-\d{2}-\d{2}$/.test(med.startDate) ? med.startDate : dateKey;
  if (dateKey < start) return false;
  if (!med.isOngoing && med.endDate && /^\d{4}-\d{2}-\d{2}$/.test(med.endDate) && dateKey > med.endDate) {
    return false;
  }
  return true;
}

export function buildScheduleForDate(
  medicines: MedicineInfo[],
  dateKey: string = getLocalDateKey(),
  now: Date = new Date(),
  graceMinutes: number = MISSED_GRACE_MINUTES,
): MedicineDoseSlot[] {
  const todayKey = getLocalDateKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const slots: MedicineDoseSlot[] = [];

  for (const med of medicines) {
    if (!isMedicineActiveOnDate(med, dateKey)) continue;

    const times = Array.isArray(med.reminderTimes) && med.reminderTimes.length > 0
      ? med.reminderTimes
      : (med.frequency === 'as_needed' ? [] : [normalizeTimeString(med.nextScheduledTime) || '08:00']);

    const logs: MedicationLogEntry[] = Array.isArray(med.logs) ? med.logs : [];
    for (const rawTime of times) {
      const timeKey = normalizeTimeString(rawTime);
      if (!timeKey) continue;
      const slotMin = toMinutesOfDay(timeKey);

      const matchingLog = logs.find((l) => {
        const logDate = l.scheduledDate || (l.takenAt ? getLocalDateKey(new Date(l.takenAt)) : null);
        const logTime = l.scheduledTime ? normalizeTimeString(l.scheduledTime) : timeKey;
        return logDate === dateKey && logTime === timeKey;
      });

      let status: MedicineDoseSlot['status'] = 'PENDING';
      let snoozedUntil: string | null = null;
      if (matchingLog) {
        if (matchingLog.status === 'SNOOZED' && matchingLog.snoozedUntil) {
          snoozedUntil = matchingLog.snoozedUntil;
          status = new Date(matchingLog.snoozedUntil).getTime() > now.getTime() ? 'SNOOZED' : 'PENDING';
        } else {
          status = matchingLog.status;
        }
      } else if (dateKey < todayKey) {
        status = 'MISSED';
      } else if (dateKey === todayKey && slotMin !== null && nowMinutes > slotMin + graceMinutes) {
        status = 'MISSED';
      }

      slots.push({
        slotKey: `${med.id}|${dateKey}|${timeKey}`,
        medicationId: med.id,
        medicationName: med.name,
        dosage: med.dosage || '1 Tablet',
        instructions: med.instructions || 'Take as prescribed',
        notes: med.notes || null,
        scheduledDate: dateKey,
        scheduledTime: timeKey,
        status,
        snoozedUntil,
        voiceRemindersEnabled: med.voiceRemindersEnabled !== false,
      });
    }
  }

  slots.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
  return slots;
}

export function buildMissedDoseGuidance(slot: Pick<MedicineDoseSlot, 'medicationName' | 'dosage' | 'scheduledTime'>): string {
  return `Missed ${formatDisplayTime(slot.scheduledTime)} dose of ${slot.medicationName} (${slot.dosage}). Do not double your next dose; follow your prescription or consult a doctor or pharmacist.`;
}

export function buildVoiceReminderText(slot: Pick<MedicineDoseSlot, 'medicationName' | 'dosage' | 'instructions'>): string {
  const instr = slot.instructions ? `. ${slot.instructions}.` : '.';
  return `It's time to take your ${slot.medicationName}, ${slot.dosage}${instr}`;
}

export function isDoseDueForReminder(slot: MedicineDoseSlot, now: Date = new Date()): boolean {
  if (!slot.voiceRemindersEnabled) return false;
  if (slot.status === 'TAKEN' || slot.status === 'SKIPPED' || slot.status === 'MISSED') return false;

  if (slot.status === 'SNOOZED' && slot.snoozedUntil) {
    const snoozeMs = new Date(slot.snoozedUntil).getTime();
    return now.getTime() >= snoozeMs && now.getTime() <= snoozeMs + MISSED_GRACE_MINUTES * 60000;
  }

  const todayKey = getLocalDateKey(now);
  if (slot.scheduledDate !== todayKey) return false;
  const slotMin = toMinutesOfDay(slot.scheduledTime);
  if (slotMin === null) return false;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return nowMin >= slotMin && nowMin <= slotMin + MISSED_GRACE_MINUTES;
}

function summarizeSlots(slots: MedicineDoseSlot[]): AdherencePeriodSummary {
  let taken = 0;
  let skipped = 0;
  let missed = 0;
  let pending = 0;
  for (const s of slots) {
    if (s.status === 'TAKEN') taken += 1;
    else if (s.status === 'SKIPPED') skipped += 1;
    else if (s.status === 'MISSED') missed += 1;
    else pending += 1;
  }
  const denom = taken + skipped + missed;
  return {
    total: slots.length,
    taken,
    skipped,
    missed,
    pending,
    adherencePercent: denom > 0 ? Math.round((taken / denom) * 100) : 100,
  };
}

export function computeAdherenceStats(medicines: MedicineInfo[], now: Date = new Date()): MedicineAdherenceStats {
  const todayKey = getLocalDateKey(now);
  const dailySlots = buildScheduleForDate(medicines, todayKey, now);
  const weeklySlots: MedicineDoseSlot[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    weeklySlots.push(...buildScheduleForDate(medicines, addDaysToDateKey(todayKey, -offset), now));
  }
  return {
    dateKey: todayKey,
    daily: summarizeSlots(dailySlots),
    weekly: summarizeSlots(weeklySlots),
  };
}
