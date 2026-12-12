const assert = require('node:assert/strict');
const test = require('node:test');
const {
  MedicationValidationError,
  buildScheduleForDate,
  computeAdherenceStats,
  getLocalDateKey,
  normalizeTimeString,
  validateMedicationPayload,
} = require('./medicationScheduleService');
const databaseService = require('./databaseService');

test('validates medicine payloads, computes endDate from durationDays, and rejects invalid dates', () => {
  const valid = validateMedicationPayload({
    name: 'Paracetamol 500 mg',
    dosage: '1 tablet',
    frequency: 'twice_daily',
    reminderTimes: ['08:00', '20:00'],
    startDate: '2026-12-08',
    durationDays: 5,
    isOngoing: false,
    instructions: 'After food',
    notes: 'With warm water',
  });
  assert.equal(valid.name, 'Paracetamol 500 mg');
  assert.deepEqual(valid.reminderTimes, ['08:00', '20:00']);
  assert.equal(valid.endDate, '2026-12-12');
  assert.equal(valid.sourceType, 'manual');

  assert.throws(() => validateMedicationPayload({ dosage: '1 tablet' }), MedicationValidationError);
  assert.throws(() => validateMedicationPayload({
    name: 'Test',
    startDate: '2026-12-10',
    endDate: '2026-12-08',
    isOngoing: false,
  }), MedicationValidationError);
  assert.equal(normalizeTimeString('8:05 PM'), '20:05');
});

test('builds daily schedule with pending, missed, snoozed, and taken states and avoids duplicates', async () => {
  const phone = '+919999000111';
  const med = await databaseService.addMedication({
    phone,
    name: 'Metformin 500 mg',
    dosage: '1 tablet',
    frequency: 'twice_daily',
    reminderTimes: ['07:00', '21:00'],
    startDate: '2026-12-08',
    isOngoing: true,
    instructions: 'After meals',
    remainingPills: 10,
  });
  assert.ok(med.id);

  const now = new Date(2026, 11, 8, 13, 0);
  const dateKey = getLocalDateKey(now);
  const initialSlots = buildScheduleForDate([med], dateKey, now);
  assert.equal(initialSlots.length, 2);
  assert.equal(initialSlots[0].status, 'MISSED'); // 07:00 passed >45m ago
  assert.equal(initialSlots[1].status, 'PENDING'); // 21:00 upcoming

  // Mark 21:00 slot TAKEN twice on same date/time: pill count must decrement only once!
  const firstConfirm = await databaseService.confirmMedicationTaken({
    medicationId: med.id,
    status: 'TAKEN',
    scheduledDate: dateKey,
    scheduledTime: '21:00',
  });
  assert.equal(firstConfirm.medication.remainingPills, 9);

  const duplicateConfirm = await databaseService.confirmMedicationTaken({
    medicationId: med.id,
    status: 'TAKEN',
    scheduledDate: dateKey,
    scheduledTime: '21:00',
  });
  assert.equal(duplicateConfirm.medication.remainingPills, 9);

  const stats = computeAdherenceStats([duplicateConfirm.medication], now);
  assert.equal(stats.daily.taken, 1);
  assert.equal(stats.daily.missed, 1);
  assert.equal(stats.daily.adherencePercent, 50);

  // Edit and delete clean up
  const updated = await databaseService.updateMedication(med.id, { dosage: '2 tablets' });
  assert.equal(updated.dosage, '2 tablets');
  await databaseService.deleteMedication(med.id);
});
