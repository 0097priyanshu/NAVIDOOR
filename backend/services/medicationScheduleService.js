/**
 * Modular Medication Scheduling, Validation, Missed-Dose Detection & Adherence Engine.
 * Designed with extensible sourceType/aiMetadata hooks for future YOLO & OCR integrations.
 */

const VALID_FREQUENCIES = new Set([
  'once_daily',
  'twice_daily',
  'thrice_daily',
  'four_times_daily',
  'as_needed',
  'custom',
]);

const DEFAULT_TIMES_BY_FREQUENCY = {
  once_daily: ['08:00'],
  twice_daily: ['08:00', '20:00'],
  thrice_daily: ['08:00', '14:00', '20:00'],
  four_times_daily: ['08:00', '12:00', '16:00', '20:00'],
  as_needed: [],
  custom: ['08:00'],
};

const VALID_LOG_STATUSES = new Set(['TAKEN', 'SKIPPED', 'MISSED', 'SNOOZED']);
const MISSED_GRACE_MINUTES = 45;

class MedicationValidationError extends Error {
  constructor(message, code = 'INVALID_MEDICATION_INPUT', status = 400) {
    super(message);
    this.name = 'MedicationValidationError';
    this.code = code;
    this.status = status;
  }
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getLocalTimeKey(date = new Date()) {
  const hours = String(date.getHours()).padStart(2, '0');
  const mins = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${mins}`;
}

function addDaysToDateKey(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateKey(dt);
}

function normalizeTimeString(raw) {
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

function toMinutes(timeKey) {
  const norm = normalizeTimeString(timeKey);
  if (!norm) return null;
  const [h, m] = norm.split(':').map(Number);
  return h * 60 + m;
}

function validateMedicationPayload(input = {}, options = {}) {
  const isUpdate = Boolean(options.isUpdate);
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!isUpdate && !name) {
    throw new MedicationValidationError('Medicine name is required.');
  }
  if (input.name !== undefined && !name) {
    throw new MedicationValidationError('Medicine name cannot be empty.');
  }
  if (name.length > 120) {
    throw new MedicationValidationError('Medicine name must be 120 characters or fewer.');
  }

  const frequencyRaw = typeof input.frequency === 'string' && input.frequency.trim()
    ? input.frequency.trim()
    : 'once_daily';
  if (!VALID_FREQUENCIES.has(frequencyRaw)) {
    throw new MedicationValidationError('Unsupported dosing frequency.');
  }

  let reminderTimes = [];
  if (Array.isArray(input.reminderTimes)) {
    for (const rawTime of input.reminderTimes) {
      const normalized = normalizeTimeString(String(rawTime));
      if (!normalized) {
        throw new MedicationValidationError(`Invalid reminder time "${rawTime}". Use HH:mm format.`);
      }
      if (!reminderTimes.includes(normalized)) reminderTimes.push(normalized);
    }
    reminderTimes.sort();
  } else if (typeof input.nextScheduledTime === 'string' && input.nextScheduledTime.trim()) {
    const parsedSingle = normalizeTimeString(input.nextScheduledTime);
    reminderTimes = parsedSingle ? [parsedSingle] : [...(DEFAULT_TIMES_BY_FREQUENCY[frequencyRaw] || ['08:00'])];
  } else if (!isUpdate) {
    reminderTimes = [...(DEFAULT_TIMES_BY_FREQUENCY[frequencyRaw] || ['08:00'])];
  }

  if (frequencyRaw !== 'as_needed' && reminderTimes.length === 0 && !isUpdate) {
    throw new MedicationValidationError('Please select at least one reminder time for scheduled medicine.');
  }

  const todayKey = getLocalDateKey();
  const startDate = typeof input.startDate === 'string' && input.startDate.trim()
    ? input.startDate.trim()
    : todayKey;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    throw new MedicationValidationError('Start date must use YYYY-MM-DD format.');
  }

  const isOngoing = input.isOngoing !== undefined ? Boolean(input.isOngoing) : (!input.durationDays && !input.endDate);
  let durationDays = input.durationDays != null && input.durationDays !== '' ? Number(input.durationDays) : null;
  if (durationDays !== null && (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3650)) {
    throw new MedicationValidationError('Duration days must be a whole number between 1 and 3650.');
  }

  let endDate = typeof input.endDate === 'string' && input.endDate.trim() ? input.endDate.trim() : null;
  if (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    throw new MedicationValidationError('End date must use YYYY-MM-DD format.');
  }
  if (!isOngoing) {
    if (!endDate && durationDays) {
      endDate = addDaysToDateKey(startDate, durationDays - 1);
    } else if (endDate && endDate < startDate) {
      throw new MedicationValidationError('End date cannot be earlier than start date.');
    } else if (endDate && !durationDays) {
      const [sy, sm, sd] = startDate.split('-').map(Number);
      const [ey, em, ed] = endDate.split('-').map(Number);
      const diffMs = new Date(ey, em - 1, ed).getTime() - new Date(sy, sm - 1, sd).getTime();
      durationDays = Math.max(1, Math.round(diffMs / 86400000) + 1);
    }
  } else {
    endDate = null;
    durationDays = null;
  }

  const remainingPills = input.remainingPills != null && input.remainingPills !== ''
    ? Math.max(0, Math.round(Number(input.remainingPills)))
    : (durationDays ? durationDays * Math.max(1, reminderTimes.length) : 20);
  if (!Number.isFinite(remainingPills)) {
    throw new MedicationValidationError('Remaining pills must be a valid number.');
  }

  return {
    ...(name ? { name } : {}),
    dosage: typeof input.dosage === 'string' && input.dosage.trim() ? input.dosage.trim() : '1 Tablet',
    frequency: frequencyRaw,
    ...(reminderTimes.length > 0 || frequencyRaw === 'as_needed' ? { reminderTimes } : {}),
    durationDays,
    isOngoing,
    startDate,
    endDate,
    instructions: typeof input.instructions === 'string' && input.instructions.trim()
      ? input.instructions.trim()
      : 'Take as prescribed',
    notes: typeof input.notes === 'string' && input.notes.trim() ? input.notes.trim() : null,
    voiceRemindersEnabled: input.voiceRemindersEnabled !== undefined ? Boolean(input.voiceRemindersEnabled) : true,
    isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
    remainingPills,
    nextScheduledTime: reminderTimes[0] || (typeof input.nextScheduledTime === 'string' ? input.nextScheduledTime : 'As needed'),
    prescribedFor: typeof input.prescribedFor === 'string' && input.prescribedFor.trim()
      ? input.prescribedFor.trim()
      : 'General Health',
    expiryDate: typeof input.expiryDate === 'string' && input.expiryDate.trim() ? input.expiryDate.trim() : null,
    sourceType: typeof input.sourceType === 'string' && input.sourceType.trim() ? input.sourceType.trim() : 'manual',
    aiMetadata: input.aiMetadata ?? null,
  };
}

function isMedicationActiveOnDate(med, dateKey) {
  if (med.isActive === false) return false;
  const start = med.startDate && /^\d{4}-\d{2}-\d{2}$/.test(med.startDate) ? med.startDate : dateKey;
  if (dateKey < start) return false;
  if (!med.isOngoing && med.endDate && /^\d{4}-\d{2}-\d{2}$/.test(med.endDate) && dateKey > med.endDate) {
    return false;
  }
  return true;
}

function buildScheduleForDate(medications = [], dateKey = getLocalDateKey(), now = new Date(), graceMinutes = MISSED_GRACE_MINUTES) {
  const todayKey = getLocalDateKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const slots = [];

  for (const med of medications) {
    if (!isMedicationActiveOnDate(med, dateKey)) continue;
    const times = Array.isArray(med.reminderTimes) && med.reminderTimes.length > 0
      ? med.reminderTimes
      : (med.frequency === 'as_needed' ? [] : [normalizeTimeString(med.nextScheduledTime) || '08:00']);

    const logs = Array.isArray(med.logs) ? med.logs : [];
    for (const rawTime of times) {
      const timeKey = normalizeTimeString(rawTime);
      if (!timeKey) continue;
      const slotMin = toMinutes(timeKey);

      const matchingLog = logs.find((l) => {
        const logDate = l.scheduledDate || (l.takenAt ? getLocalDateKey(new Date(l.takenAt)) : null);
        const logTime = l.scheduledTime ? normalizeTimeString(l.scheduledTime) : timeKey;
        return logDate === dateKey && logTime === timeKey;
      });

      let status = 'PENDING';
      let snoozedUntil = null;
      if (matchingLog) {
        if (matchingLog.status === 'SNOOZED' && matchingLog.snoozedUntil) {
          snoozedUntil = matchingLog.snoozedUntil;
          const snoozeDate = new Date(matchingLog.snoozedUntil);
          status = snoozeDate.getTime() > now.getTime() ? 'SNOOZED' : 'PENDING';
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

function computeAdherenceStats(medications = [], now = new Date()) {
  const todayKey = getLocalDateKey(now);
  const todaySlots = buildScheduleForDate(medications, todayKey, now);

  const summarize = (slots) => {
    let taken = 0;
    let skipped = 0;
    let missed = 0;
    let pending = 0;
    let snoozed = 0;
    for (const s of slots) {
      if (s.status === 'TAKEN') taken += 1;
      else if (s.status === 'SKIPPED') skipped += 1;
      else if (s.status === 'MISSED') missed += 1;
      else if (s.status === 'SNOOZED') snoozed += 1;
      else pending += 1;
    }
    const completedDenominator = taken + skipped + missed;
    const adherencePercent = completedDenominator > 0 ? Math.round((taken / completedDenominator) * 100) : 100;
    return {
      total: slots.length,
      taken,
      skipped,
      missed,
      pending: pending + snoozed,
      adherencePercent,
    };
  };

  const weeklySlots = [];
  for (let offset = 6; offset >= 0; offset--) {
    const dk = addDaysToDateKey(todayKey, -offset);
    weeklySlots.push(...buildScheduleForDate(medications, dk, now));
  }

  return {
    dateKey: todayKey,
    daily: summarize(todaySlots),
    weekly: summarize(weeklySlots),
  };
}

module.exports = {
  VALID_FREQUENCIES,
  VALID_LOG_STATUSES,
  MISSED_GRACE_MINUTES,
  MedicationValidationError,
  getLocalDateKey,
  getLocalTimeKey,
  addDaysToDateKey,
  normalizeTimeString,
  validateMedicationPayload,
  buildScheduleForDate,
  computeAdherenceStats,
};
