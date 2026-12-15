import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMissedDoseGuidance,
  buildScheduleForDate,
  buildVoiceReminderText,
  computeAdherenceStats,
  isDoseDueForReminder,
} from './medicineSchedule';
import type { MedicineInfo } from '../../types';

test('builds today schedule, detects missed doses without doubling advice, and tracks adherence', () => {
  const med: MedicineInfo = {
    id: 'm-1',
    name: 'Paracetamol 500 mg',
    dosage: '1 tablet',
    frequency: 'twice_daily',
    reminderTimes: ['08:00', '20:00'],
    startDate: '2026-12-08',
    isOngoing: true,
    instructions: 'After food',
    remainingPills: 10,
    nextScheduledTime: '08:00',
    prescribedFor: 'Fever',
    voiceRemindersEnabled: true,
    logs: [
      {
        id: 'l-1',
        medicationId: 'm-1',
        status: 'TAKEN',
        scheduledDate: '2026-12-08',
        scheduledTime: '20:00',
        takenAt: '2026-12-08T14:30:00.000Z',
      },
    ],
  };

  const now = new Date(2026, 11, 8, 13, 15);
  const slots = buildScheduleForDate([med], '2026-12-08', now);
  assert.equal(slots.length, 2);
  assert.equal(slots[0].status, 'MISSED');
  assert.equal(slots[1].status, 'TAKEN');

  const missedText = buildMissedDoseGuidance(slots[0]);
  assert.match(missedText, /Do not double/i);
  assert.match(missedText, /pharmacist|doctor/i);

  const stats = computeAdherenceStats([med], now);
  assert.equal(stats.daily.taken, 1);
  assert.equal(stats.daily.missed, 1);
  assert.equal(stats.daily.adherencePercent, 50);
});

test('formats voice reminder text and evaluates due window accurately', () => {
  const med: MedicineInfo = {
    id: 'm-2',
    name: 'Vitamin D3',
    dosage: '1 capsule',
    frequency: 'once_daily',
    reminderTimes: ['13:10'],
    startDate: '2026-12-08',
    isOngoing: true,
    instructions: 'With lunch',
    remainingPills: 30,
    nextScheduledTime: '13:10',
    prescribedFor: 'Supplement',
    voiceRemindersEnabled: true,
    logs: [],
  };

  const atDue = new Date(2026, 11, 8, 13, 15);
  const dueSlots = buildScheduleForDate([med], '2026-12-08', atDue);
  assert.equal(dueSlots.length, 1);
  assert.equal(isDoseDueForReminder(dueSlots[0], atDue), true);

  const spoken = buildVoiceReminderText(dueSlots[0]);
  assert.equal(spoken, "It's time to take your Vitamin D3, 1 capsule. With lunch.");

  const beforeDue = new Date(2026, 11, 8, 12, 30);
  assert.equal(isDoseDueForReminder(dueSlots[0], beforeDue), false);
});
