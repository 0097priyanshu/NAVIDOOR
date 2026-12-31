/**
 * NAVIDOOR Integrated SOS & Safety Alert Service
 *
 * Centralizes:
 * - Customized emergency SOS alert formatting (user details, Medical ID, context, GPS, Maps link, timestamp)
 * - Deduplication via clientEventId + in-flight locking + per-user cooldown window
 * - Telegram delivery (sendMessage + live sendLocation) with per-chatId recipient deduplication
 * - Live location tracking updates (editMessageLiveLocation, rate-limited per chat)
 * - SOS resolution/cancellation (stopMessageLiveLocation + follow-up text)
 * - Test alerts & deduplicated medicine reminder alerts
 */

const { escapeHtml } = require('./telegramService');
const { normalizePhone } = require('../lib/phoneUtils');

const DEFAULT_DEDUPE_WINDOW_MS = 30000;
const LIVE_PERIOD_SECONDS = 900; // 15 minutes native Telegram live location
const MIN_LOCATION_UPDATE_INTERVAL_MS = 5000;
const TEST_ALERT_COOLDOWN_MS = 10000;
const MAX_REMINDER_KEYS = 500;

const TRIGGER_LABELS = {
  home_button: 'Home Screen SOS Button',
  header_button: 'Top Header SOS Button',
  triple_tap: 'Triple-Tap Emergency Gesture',
  voice_command: 'Voice Emergency Command',
  profile_button: 'Profile Safety ID SOS',
  socket: 'Real-Time SOS Signal',
  manual: 'Manual SOS Trigger',
};

function isValidCoords(lat, lon) {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180 &&
    (lat !== 0 || lon !== 0)
  );
}

function buildGoogleMapsLink(lat, lon) {
  if (!isValidCoords(lat, lon)) return null;
  return `https://maps.google.com/?q=${lat},${lon}`;
}

function formatReadableTimestamp(isoOrDate) {
  const date = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toISOString();
  const formatted = date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  });
  return `${formatted} IST (${date.toISOString()})`;
}

function formatMedicalSummaryLines(medicalProfile) {
  if (!medicalProfile) return [];
  const lines = [];
  if (medicalProfile.bloodGroup && String(medicalProfile.bloodGroup).trim()) {
    lines.push(`• Blood Group: <b>${escapeHtml(medicalProfile.bloodGroup)}</b>`);
  }
  if (Array.isArray(medicalProfile.allergies) && medicalProfile.allergies.length > 0) {
    lines.push(`• Allergies: ${escapeHtml(medicalProfile.allergies.join(', '))}`);
  }
  if (Array.isArray(medicalProfile.chronicConditions) && medicalProfile.chronicConditions.length > 0) {
    lines.push(`• Conditions: ${escapeHtml(medicalProfile.chronicConditions.join(', '))}`);
  }
  if (medicalProfile.primaryPhysician && String(medicalProfile.primaryPhysician).trim()) {
    lines.push(`• Physician: ${escapeHtml(medicalProfile.primaryPhysician)}`);
  }
  if (medicalProfile.notes && String(medicalProfile.notes).trim()) {
    lines.push(`• Notes: ${escapeHtml(medicalProfile.notes)}`);
  }
  return lines;
}

function formatSosMessage({
  user,
  medicalProfile,
  triggerSource,
  context,
  destination,
  latitude,
  longitude,
  accuracy,
  address,
  timestamp,
  alertId,
}) {
  const name = user?.name || 'NAVIDOOR User';
  const phone = user?.phone || 'Not provided';
  const sourceLabel = TRIGGER_LABELS[triggerSource] || triggerSource || 'Emergency SOS Trigger';
  const mapsLink = buildGoogleMapsLink(latitude, longitude);
  const medicalLines = formatMedicalSummaryLines(medicalProfile);

  const lines = [
    `<b>EMERGENCY SOS ALERT — NAVIDOOR</b>`,
    ``,
    `<b>User:</b> ${escapeHtml(name)}`,
    `<b>Phone:</b> ${escapeHtml(phone)}`,
    `<b>Trigger:</b> ${escapeHtml(sourceLabel)}`,
  ];

  if (context && String(context).trim()) {
    lines.push(`<b>Context:</b> ${escapeHtml(String(context).trim().slice(0, 300))}`);
  }
  if (destination && String(destination).trim()) {
    lines.push(`<b>Active Destination:</b> ${escapeHtml(String(destination).trim().slice(0, 160))}`);
  }

  lines.push(``);
  if (mapsLink) {
    const accText = Number.isFinite(accuracy) ? ` (±${Math.round(accuracy)}m)` : '';
    lines.push(`<b>GPS Location:</b> <code>${latitude.toFixed(6)}, ${longitude.toFixed(6)}</code>${escapeHtml(accText)}`);
    if (address && String(address).trim()) {
      lines.push(`<b>Area:</b> ${escapeHtml(address)}`);
    }
    lines.push(`<b>Google Maps:</b> ${mapsLink}`);
    lines.push(`<i>Live location pin follows below (updates automatically while SOS is active).</i>`);
  } else {
    lines.push(`<b>GPS Location:</b> Unavailable at trigger time (waiting for fresh GPS fix)`);
    if (address && String(address).trim() && !/not attached/i.test(address)) {
      lines.push(`<b>Last Info:</b> ${escapeHtml(address)}`);
    }
  }

  if (medicalLines.length > 0) {
    lines.push(``, `<b>Medical ID:</b>`, ...medicalLines);
  }

  lines.push(
    ``,
    `<b>Time:</b> ${escapeHtml(formatReadableTimestamp(timestamp))}`,
    alertId ? `<b>Alert ID:</b> <code>${escapeHtml(alertId)}</code>` : ''
  );

  return lines.filter((line) => line !== null && line !== undefined && line !== '' || line === '').join('\n').trim();
}

function formatResolutionMessage({ user, reason, timestamp, alertId }) {
  const name = user?.name || 'NAVIDOOR User';
  const reasonLabel = reason === 'false_alarm' || reason === 'cancelled'
    ? 'Cancelled / Marked safe by user'
    : 'Emergency session ended by user';
  return [
    `<b>SOS ALERT ENDED — NAVIDOOR</b>`,
    ``,
    `<b>User:</b> ${escapeHtml(name)}`,
    `<b>Status:</b> ${escapeHtml(reasonLabel)}`,
    `<b>Time:</b> ${escapeHtml(formatReadableTimestamp(timestamp))}`,
    alertId ? `<b>Alert ID:</b> <code>${escapeHtml(alertId)}</code>` : '',
  ].filter(Boolean).join('\n');
}

function formatMedicineReminderMessage({
  user,
  medicationName,
  dosage,
  instructions,
  scheduledTime,
  scheduledDate,
  eventType = 'due',
}) {
  const name = user?.name || 'NAVIDOOR User';
  const heading = eventType === 'missed'
    ? '<b>MISSED MEDICINE ALERT — NAVIDOOR</b>'
    : '<b>MEDICINE REMINDER — NAVIDOOR</b>';
  const statusLine = eventType === 'missed'
    ? `<b>${escapeHtml(name)}</b> has not confirmed this scheduled dose yet.`
    : `Reminder for <b>${escapeHtml(name)}</b>: Scheduled dose is due now.`;

  return [
    heading,
    ``,
    statusLine,
    `<b>Medicine:</b> ${escapeHtml(medicationName || 'Medication')}`,
    dosage ? `<b>Dosage:</b> ${escapeHtml(dosage)}` : '',
    scheduledTime ? `<b>Scheduled Time:</b> ${escapeHtml(scheduledTime)}${scheduledDate ? ` (${escapeHtml(scheduledDate)})` : ''}` : '',
    instructions ? `<b>Instructions:</b> ${escapeHtml(instructions)}` : '',
    `<b>Time:</b> ${escapeHtml(formatReadableTimestamp(new Date()))}`,
  ].filter(Boolean).join('\n');
}

function uniqueLinkedTelegramRecipients(contacts = []) {
  const seenChatIds = new Set();
  const eligible = [];
  let disabledCount = 0;

  for (const contact of contacts) {
    if (!contact?.telegramChatId) continue;
    if (contact.telegramAlertsEnabled === false) {
      disabledCount++;
      continue;
    }
    const chatId = String(contact.telegramChatId);
    if (seenChatIds.has(chatId)) continue;
    seenChatIds.add(chatId);
    eligible.push({
      contactId: contact.id,
      name: contact.name,
      relation: contact.relation,
      chatId,
    });
  }

  return { eligible, disabledCount };
}

function createSosAlertService({
  databaseService,
  telegramService,
  io = null,
  dedupeWindowMs = Number(process.env.SOS_DEDUPE_WINDOW_MS) || DEFAULT_DEDUPE_WINDOW_MS,
  minLocationIntervalMs = MIN_LOCATION_UPDATE_INTERVAL_MS,
  nowFn = () => Date.now(),
}) {
  let socketIo = io;
  const inflightByEventId = new Map();
  const activeLiveSessions = new Map(); // alertId -> { recipients: [{ chatId, contactId, name, liveMessageId, liveUntil, lastSentAt }], user }
  const lastTestSentAt = new Map(); // contactId or phone -> ts
  const sentReminderKeys = new Set();

  function setIo(nextIo) {
    socketIo = nextIo;
  }

  async function hydrateSession(alertId) {
    if (activeLiveSessions.has(alertId)) return activeLiveSessions.get(alertId);
    const alert = await databaseService.getSosAlertById(alertId);
    if (!alert || alert.status !== 'ACTIVE') return null;
    const deliveryLog = alert.deliveryLog || {};
    const session = {
      alertId: alert.id,
      user: deliveryLog.user || { name: 'NAVIDOOR User', phone: alert.phone || '' },
      recipients: Array.isArray(deliveryLog.recipients) ? deliveryLog.recipients : [],
      lastCoords: isValidCoords(alert.latitude, alert.longitude)
        ? { latitude: alert.latitude, longitude: alert.longitude }
        : null,
    };
    activeLiveSessions.set(alert.id, session);
    return session;
  }

  async function triggerSos(payload = {}) {
    const clientEventId = typeof payload.clientEventId === 'string' && payload.clientEventId.trim()
      ? payload.clientEventId.trim().slice(0, 100)
      : null;

    if (clientEventId && inflightByEventId.has(clientEventId)) {
      const existing = await inflightByEventId.get(clientEventId);
      return { ...existing, deduplicated: true };
    }

    const work = (async () => {
      const rawPhone = normalizePhone(payload.phone);
      const uid = payload.uid || undefined;
      const lat = Number(payload.latitude);
      const lon = Number(payload.longitude);
      const hasCoords = payload.latitude !== undefined && payload.longitude !== undefined && isValidCoords(lat, lon);
      const latitude = hasCoords ? lat : undefined;
      const longitude = hasCoords ? lon : undefined;
      const accuracy = Number.isFinite(Number(payload.accuracy)) ? Number(payload.accuracy) : undefined;
      const triggerSource = payload.triggerSource || payload.source || 'manual';
      const context = typeof payload.context === 'string' ? payload.context.trim().slice(0, 300) : '';
      const destination = typeof payload.destination === 'string' ? payload.destination.trim().slice(0, 160) : '';
      const address = typeof payload.address === 'string' ? payload.address.trim().slice(0, 240) : '';
      const timestamp = payload.timestamp || new Date(nowFn()).toISOString();

      // 1. Check idempotency key first
      if (clientEventId) {
        const existingByKey = await databaseService.findSosAlertByClientEventId(clientEventId);
        if (existingByKey) {
          return {
            success: true,
            deduplicated: true,
            alert: existingByKey,
            delivery: existingByKey.deliveryLog || { status: 'deduplicated' },
            telegramConfigured: telegramService.isConfigured(),
          };
        }
      }

      // 2. Check recent active SOS cooldown for the same user
      if (dedupeWindowMs > 0) {
        const recent = await databaseService.findRecentActiveSos({
          phone: rawPhone,
          uid,
          windowMs: dedupeWindowMs,
        });
        if (recent) {
          // If the duplicate carries fresh GPS that the initial alert lacked, attach it via live location update!
          if (hasCoords && !isValidCoords(recent.latitude, recent.longitude)) {
            await updateSosLocation(recent.id, { latitude, longitude, accuracy, address, force: true }).catch(() => {});
          }
          return {
            success: true,
            deduplicated: true,
            alert: recent,
            delivery: recent.deliveryLog || { status: 'deduplicated' },
            telegramConfigured: telegramService.isConfigured(),
          };
        }
      }

      // 3. Gather user details, Medical ID, and linked Telegram contacts
      const safetyProfile = await databaseService.getUserSafetyProfile({ phone: rawPhone, uid });
      const effectiveUser = {
        name: (payload.userName && String(payload.userName).trim()) || safetyProfile.user?.name || 'NAVIDOOR User',
        phone: rawPhone || safetyProfile.user?.phone || '',
      };
      const effectiveMedical = payload.medicalProfile && typeof payload.medicalProfile === 'object'
        ? {
            bloodGroup: payload.medicalProfile.bloodGroup || safetyProfile.medicalProfile?.bloodGroup || '',
            allergies: Array.isArray(payload.medicalProfile.allergies) && payload.medicalProfile.allergies.length
              ? payload.medicalProfile.allergies
              : (safetyProfile.medicalProfile?.allergies || []),
            chronicConditions: Array.isArray(payload.medicalProfile.chronicConditions) && payload.medicalProfile.chronicConditions.length
              ? payload.medicalProfile.chronicConditions
              : (safetyProfile.medicalProfile?.chronicConditions || []),
            primaryPhysician: payload.medicalProfile.primaryPhysician || safetyProfile.medicalProfile?.primaryPhysician || '',
            notes: payload.medicalProfile.notes || safetyProfile.medicalProfile?.notes || '',
          }
        : safetyProfile.medicalProfile;

      const alert = await databaseService.logSosAlert({
        phone: effectiveUser.phone || rawPhone,
        uid,
        latitude,
        longitude,
        address: address || (hasCoords ? `${latitude.toFixed(5)}, ${longitude.toFixed(5)}` : 'GPS unavailable at trigger'),
        triggerSource,
        context: context || null,
        clientEventId,
      });

      const alertId = alert?.id || `sos_${nowFn()}`;

      // 4. Broadcast once over Socket.IO for any live listeners
      if (socketIo) {
        socketIo.emit('emergency:broadcast', {
          alertId,
          alertType: 'SOS_TRIGGERED',
          phone: effectiveUser.phone || 'Unknown User',
          userName: effectiveUser.name,
          triggerSource,
          context,
          latitude: latitude ?? null,
          longitude: longitude ?? null,
          mapsUrl: hasCoords ? buildGoogleMapsLink(latitude, longitude) : null,
          location: address || (hasCoords ? `${latitude.toFixed(5)}, ${longitude.toFixed(5)}` : 'Location unavailable'),
          timestamp,
        });
      }

      // 5. Deliver customized Telegram alerts to unique linked contacts
      const { eligible, disabledCount } = uniqueLinkedTelegramRecipients(safetyProfile.contacts);
      const telegramConfigured = telegramService.isConfigured();
      const recipientLogs = [];
      let sentCount = 0;
      let failedCount = 0;

      if (telegramConfigured && eligible.length > 0) {
        const messageHtml = formatSosMessage({
          user: effectiveUser,
          medicalProfile: effectiveMedical,
          triggerSource,
          context,
          destination,
          latitude,
          longitude,
          accuracy,
          address,
          timestamp,
          alertId,
        });

        for (const recipient of eligible) {
          const textRes = await telegramService.sendMessage(recipient.chatId, messageHtml);
          let liveMessageId = null;
          let liveUntil = null;

          if (textRes.ok) {
            sentCount++;
            if (hasCoords) {
              const locRes = await telegramService.sendLocation(recipient.chatId, {
                latitude,
                longitude,
                livePeriodSeconds: LIVE_PERIOD_SECONDS,
                horizontalAccuracy: accuracy,
              });
              if (locRes.ok && locRes.result?.message_id) {
                liveMessageId = locRes.result.message_id;
                liveUntil = nowFn() + LIVE_PERIOD_SECONDS * 1000;
              }
            }
          } else {
            failedCount++;
          }

          recipientLogs.push({
            contactId: recipient.contactId,
            name: recipient.name,
            chatId: recipient.chatId,
            sent: textRes.ok,
            error: textRes.ok ? null : (textRes.description || 'Failed to send'),
            textMessageId: textRes.ok ? (textRes.result?.message_id || null) : null,
            liveMessageId,
            liveUntil,
            lastSentAt: textRes.ok ? nowFn() : 0,
            lastLocationAt: liveMessageId ? nowFn() : 0,
          });
        }
      }

      const status = !telegramConfigured
        ? 'unconfigured'
        : eligible.length === 0
          ? 'no_linked_contacts'
          : sentCount === eligible.length
            ? 'sent'
            : sentCount > 0
              ? 'partial'
              : 'failed';

      const delivery = {
        status,
        telegramConfigured,
        linkedContactCount: eligible.length,
        disabledContactCount: disabledCount,
        sentCount,
        failedCount,
        sentAt: new Date(nowFn()).toISOString(),
        mapsUrl: hasCoords ? buildGoogleMapsLink(latitude, longitude) : null,
        recipients: recipientLogs.map(({ contactId, name, sent, error, liveMessageId }) => ({
          contactId,
          name,
          sent,
          error,
          liveTracking: Boolean(liveMessageId),
        })),
      };

      const persistedLog = {
        ...delivery,
        user: effectiveUser,
        recipients: recipientLogs, // server-side chatId preserved for live edits & resolution
      };

      if (alert?.id) {
        await databaseService.updateSosAlertDelivery(alert.id, persistedLog).catch(() => {});
      }

      activeLiveSessions.set(alertId, {
        alertId,
        user: effectiveUser,
        recipients: recipientLogs,
        lastCoords: hasCoords ? { latitude, longitude } : null,
      });

      return {
        success: true,
        deduplicated: false,
        alert: { ...(alert || {}), id: alertId, status: 'ACTIVE', deliveryLog: delivery },
        delivery,
        telegramConfigured,
        linkedContactCount: eligible.length,
      };
    })();

    if (clientEventId) {
      inflightByEventId.set(clientEventId, work);
    }
    try {
      return await work;
    } finally {
      if (clientEventId) {
        inflightByEventId.delete(clientEventId);
      }
    }
  }

  async function updateSosLocation(alertId, payload = {}) {
    const latitude = Number(payload.latitude);
    const longitude = Number(payload.longitude);
    if (!isValidCoords(latitude, longitude)) {
      return { success: false, error: 'Valid GPS coordinates are required.' };
    }
    const accuracy = Number.isFinite(Number(payload.accuracy)) ? Number(payload.accuracy) : undefined;
    const address = typeof payload.address === 'string' ? payload.address.trim().slice(0, 240) : null;
    const force = Boolean(payload.force);

    const session = await hydrateSession(alertId);
    if (!session) {
      return { success: false, error: 'Active SOS alert not found.' };
    }

    const snapshot = await databaseService.logLocationSnapshot({
      phone: payload.phone || session.user?.phone,
      uid: payload.uid,
      latitude,
      longitude,
      address: address || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
      speed: Number.isFinite(Number(payload.speed)) ? Number(payload.speed) : undefined,
      batteryPct: payload.batteryPct || undefined,
    }).catch(() => null);

    let updatedChats = 0;
    let throttledChats = 0;
    let failedChats = 0;
    const now = nowFn();

    if (telegramService.isConfigured()) {
      for (const recipient of session.recipients) {
        if (!recipient.chatId || !recipient.sent) continue;
        if (!force && recipient.lastLocationAt && now - recipient.lastLocationAt < minLocationIntervalMs) {
          throttledChats++;
          continue;
        }

        let res;
        if (recipient.liveMessageId && recipient.liveUntil && now < recipient.liveUntil) {
          res = await telegramService.editMessageLiveLocation(recipient.chatId, recipient.liveMessageId, {
            latitude,
            longitude,
            horizontalAccuracy: accuracy,
          });
          // Fallback: if live period expired server-side or message can no longer be edited, send a new live pin
          if (!res.ok && /expired|can't be edited|not modified/i.test(String(res.description || ''))) {
            if (/not modified/i.test(String(res.description || ''))) {
              recipient.lastLocationAt = now;
              updatedChats++;
              continue;
            }
            const freshLoc = await telegramService.sendLocation(recipient.chatId, {
              latitude,
              longitude,
              livePeriodSeconds: LIVE_PERIOD_SECONDS,
              horizontalAccuracy: accuracy,
            });
            if (freshLoc.ok && freshLoc.result?.message_id) {
              recipient.liveMessageId = freshLoc.result.message_id;
              recipient.liveUntil = now + LIVE_PERIOD_SECONDS * 1000;
              res = freshLoc;
            }
          }
        } else {
          res = await telegramService.sendLocation(recipient.chatId, {
            latitude,
            longitude,
            livePeriodSeconds: LIVE_PERIOD_SECONDS,
            horizontalAccuracy: accuracy,
          });
          if (res.ok && res.result?.message_id) {
            recipient.liveMessageId = res.result.message_id;
            recipient.liveUntil = now + LIVE_PERIOD_SECONDS * 1000;
          }
        }

        if (res.ok) {
          recipient.lastLocationAt = now;
          updatedChats++;
        } else {
          failedChats++;
        }
      }
    }

    session.lastCoords = { latitude, longitude };

    if (socketIo) {
      socketIo.emit('emergency:location', {
        alertId,
        latitude,
        longitude,
        accuracy: accuracy ?? null,
        address,
        mapsUrl: buildGoogleMapsLink(latitude, longitude),
        timestamp: new Date(now).toISOString(),
      });
    }

    return {
      success: true,
      alertId,
      mapsUrl: buildGoogleMapsLink(latitude, longitude),
      updatedChats,
      throttledChats,
      failedChats,
      snapshot,
    };
  }

  async function resolveSos(alertId, { reason = 'cancelled' } = {}) {
    const existing = await databaseService.getSosAlertById(alertId);
    if (existing && existing.status === 'RESOLVED') {
      return { success: true, deduplicated: true, alert: existing };
    }

    const session = await hydrateSession(alertId);
    const resolved = await databaseService.resolveSosAlert(alertId, reason);
    let notifiedChats = 0;

    if (session && telegramService.isConfigured()) {
      const msg = formatResolutionMessage({
        user: session.user,
        reason,
        timestamp: new Date(nowFn()).toISOString(),
        alertId,
      });
      for (const recipient of session.recipients) {
        if (!recipient.chatId || !recipient.sent) continue;
        if (recipient.liveMessageId) {
          await telegramService.stopMessageLiveLocation(recipient.chatId, recipient.liveMessageId).catch(() => {});
        }
        const res = await telegramService.sendMessage(recipient.chatId, msg);
        if (res.ok) notifiedChats++;
      }
    }

    activeLiveSessions.delete(alertId);

    if (socketIo) {
      socketIo.emit('emergency:resolved', {
        alertId,
        reason,
        timestamp: new Date(nowFn()).toISOString(),
      });
    }

    return { success: true, deduplicated: false, alert: resolved, notifiedChats };
  }

  async function sendTestAlert({ phone, uid, contactId, userName } = {}) {
    if (!telegramService.isConfigured()) {
      return {
        success: false,
        code: 'TELEGRAM_NOT_CONFIGURED',
        error: 'Telegram Bot is not configured on the backend. Add TELEGRAM_BOT_TOKEN in backend/.env.',
      };
    }

    const cooldownKey = contactId || normalizePhone(phone) || 'default';
    const lastSent = lastTestSentAt.get(cooldownKey) || 0;
    if (nowFn() - lastSent < TEST_ALERT_COOLDOWN_MS) {
      return {
        success: false,
        code: 'RATE_LIMITED',
        error: 'Please wait a few seconds before sending another test alert.',
      };
    }

    const profile = await databaseService.getUserSafetyProfile({ phone, uid });
    const targetContacts = contactId
      ? profile.contacts.filter((c) => c.id === contactId)
      : profile.contacts;
    const { eligible } = uniqueLinkedTelegramRecipients(targetContacts);

    if (eligible.length === 0) {
      return {
        success: false,
        code: 'NO_LINKED_CONTACT',
        error: 'Link this contact to Telegram first before sending a test alert.',
      };
    }

    const effectiveName = (userName && String(userName).trim()) || profile.user?.name || 'NAVIDOOR User';
    const testMessage = [
      `<b>TEST ALERT — NAVIDOOR Safety</b>`,
      ``,
      `This is a test notification from <b>${escapeHtml(effectiveName)}</b>.`,
      `Your Telegram chat is properly linked and ready to receive emergency SOS alerts.`,
      `<i>No action is required.</i>`,
      ``,
      `<b>Time:</b> ${escapeHtml(formatReadableTimestamp(new Date(nowFn())))}`,
    ].join('\n');

    let sentCount = 0;
    let failedCount = 0;
    for (const recipient of eligible) {
      const res = await telegramService.sendMessage(recipient.chatId, testMessage);
      if (res.ok) sentCount++;
      else failedCount++;
    }

    if (sentCount > 0) lastTestSentAt.set(cooldownKey, nowFn());

    return {
      success: sentCount > 0,
      sentCount,
      failedCount,
      error: sentCount > 0 ? null : 'Failed to deliver Telegram test alert.',
    };
  }

  async function sendMedicineReminderAlert(payload = {}) {
    const {
      phone,
      uid,
      userName,
      medicationId,
      medicationName,
      dosage,
      instructions,
      scheduledDate,
      scheduledTime,
      eventType = 'due',
    } = payload;

    if (!medicationName) {
      return { success: false, error: 'medicationName is required.' };
    }

    const dedupeKey = `${normalizePhone(phone)}|${medicationId || medicationName}|${scheduledDate || ''}|${scheduledTime || ''}|${eventType}`;
    if (sentReminderKeys.has(dedupeKey)) {
      return { success: true, deduplicated: true, sentCount: 0, failedCount: 0 };
    }

    if (!telegramService.isConfigured()) {
      return { success: false, code: 'TELEGRAM_NOT_CONFIGURED', sentCount: 0, failedCount: 0 };
    }

    const profile = await databaseService.getUserSafetyProfile({ phone, uid });
    const { eligible } = uniqueLinkedTelegramRecipients(profile.contacts);
    if (eligible.length === 0) {
      return { success: false, code: 'NO_LINKED_CONTACTS', sentCount: 0, failedCount: 0 };
    }

    const html = formatMedicineReminderMessage({
      user: { name: userName || profile.user?.name || 'NAVIDOOR User' },
      medicationName,
      dosage,
      instructions,
      scheduledDate,
      scheduledTime,
      eventType,
    });

    let sentCount = 0;
    let failedCount = 0;
    for (const recipient of eligible) {
      const res = await telegramService.sendMessage(recipient.chatId, html);
      if (res.ok) sentCount++;
      else failedCount++;
    }

    if (sentCount > 0) {
      sentReminderKeys.add(dedupeKey);
      if (sentReminderKeys.size > MAX_REMINDER_KEYS) {
        const oldest = sentReminderKeys.values().next().value;
        sentReminderKeys.delete(oldest);
      }
    }

    return { success: sentCount > 0, deduplicated: false, sentCount, failedCount };
  }

  return {
    setIo,
    triggerSos,
    updateSosLocation,
    resolveSos,
    sendTestAlert,
    sendMedicineReminderAlert,
  };
}

module.exports = {
  createSosAlertService,
  isValidCoords,
  buildGoogleMapsLink,
  formatSosMessage,
  formatResolutionMessage,
  formatMedicineReminderMessage,
  uniqueLinkedTelegramRecipients,
};
