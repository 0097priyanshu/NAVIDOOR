const test = require('node:test');
const assert = require('node:assert/strict');
const { createTelegramService, escapeHtml } = require('./telegramService');
const {
  createSosAlertService,
  buildGoogleMapsLink,
  formatSosMessage,
  isValidCoords,
} = require('./sosAlertService');
const databaseService = require('./databaseService');
const { setupSocketIO } = require('./socketService');

function makeMockTelegramFetch() {
  const calls = [];
  let nextMsgId = 100;
  const fetchImpl = async (url, init = {}) => {
    const method = url.split('/').pop().split('?')[0];
    const body = init.body ? JSON.parse(init.body) : {};
    calls.push({ url, method, body });

    if (method === 'getMe') {
      return { ok: true, status: 200, json: async () => ({ ok: true, result: { username: 'navidoor_test_bot' } }) };
    }
    if (method === 'sendMessage' || method === 'sendLocation') {
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, result: { message_id: nextMsgId++, chat: { id: body.chat_id } } }),
      };
    }
    if (method === 'editMessageLiveLocation' || method === 'stopMessageLiveLocation') {
      return { ok: true, status: 200, json: async () => ({ ok: true, result: true }) };
    }
    return { ok: false, status: 400, json: async () => ({ ok: false, description: 'Unknown method' }) };
  };
  return { fetchImpl, calls };
}

test('telegram public status never exposes bot token or webhook secret and verifies webhook headers', () => {
  const secretToken = '123456:TEST_SUPER_SECRET_TOKEN';
  const tg = createTelegramService({
    getEnv: () => ({
      TELEGRAM_BOT_TOKEN: secretToken,
      TELEGRAM_BOT_USERNAME: '@navidoor_safety_bot',
      TELEGRAM_WEBHOOK_SECRET: 'hook_secret_xyz',
      NODE_ENV: 'test',
    }),
  });

  const pub = tg.getPublicStatus();
  assert.equal(pub.configured, true);
  assert.equal(pub.botUsername, 'navidoor_safety_bot');
  assert.equal(pub.webhookSecretConfigured, true);
  assert.ok(!JSON.stringify(pub).includes(secretToken));
  assert.ok(!JSON.stringify(pub).includes('hook_secret_xyz'));
  assert.equal(tg.verifyWebhookSecret('hook_secret_xyz'), true);
  assert.equal(tg.verifyWebhookSecret('wrong'), false);
  assert.equal(tg.verifyWebhookSecret(''), false);
});

test('secure one-time Telegram linking supports /start, blocks replay/expiry, checks /status and /stop', async t => {
  t.mock.getter(databaseService, 'db', () => null);
  const { fetchImpl, calls } = makeMockTelegramFetch();
  const tg = createTelegramService({
    getEnv: () => ({ TELEGRAM_BOT_TOKEN: 'test:token', TELEGRAM_BOT_USERNAME: 'navidoor_test_bot', NODE_ENV: 'test' }),
    fetchImpl,
  });

  const phone = '+919800001111';
  await databaseService.ensureUser({ phone, name: 'Asha Rao' });
  const contact = await databaseService.addEmergencyContact({
    phone,
    name: 'Meera Rao',
    relation: 'Daughter',
    contactPhone: '+919800002222',
  });
  assert.equal(contact.telegramLinked, false);
  assert.equal('telegramChatId' in contact, false);

  const { rawToken, tokenHash } = tg.generateLinkToken();
  assert.notEqual(rawToken, tokenHash);
  const deepLink = tg.buildDeepLink('navidoor_test_bot', rawToken);
  assert.match(deepLink, /^https:\/\/t\.me\/navidoor_test_bot\?start=[A-Za-z0-9_-]+$/);

  await databaseService.createTelegramLinkToken({
    userPhone: phone,
    userName: 'Asha Rao',
    contactId: contact.id,
    contactName: contact.name,
    tokenHash,
    expiresAt: new Date(Date.now() + 60000),
  });

  // First /start succeeds
  const linkRes = await tg.handleIncomingUpdate({
    update_id: 1,
    message: { chat: { id: 777001 }, from: { username: 'meera_r', first_name: 'Meera' }, text: `/start ${rawToken}` },
  }, { databaseService });
  assert.equal(linkRes.command, 'linked');

  // Client-facing list shows linked metadata WITHOUT leaking raw telegramChatId
  const list = await databaseService.listEmergencyContacts(phone);
  const linked = list.find((c) => c.id === contact.id);
  assert.equal(linked.telegramLinked, true);
  assert.equal(linked.telegramUsername, 'meera_r');
  assert.equal('telegramChatId' in linked, false);

  // Duplicate webhook delivery with same update_id is deduplicated
  const dupUpdate = await tg.handleIncomingUpdate({
    update_id: 1,
    message: { chat: { id: 777001 }, from: { username: 'meera_r' }, text: `/start ${rawToken}` },
  }, { databaseService });
  assert.equal(dupUpdate.deduplicated, true);

  // Replay with a different update_id is rejected because token is already used
  const replay = await tg.handleIncomingUpdate({
    update_id: 2,
    message: { chat: { id: 888999 }, from: { username: 'attacker' }, text: `/start ${rawToken}` },
  }, { databaseService });
  assert.equal(replay.command, 'start_failed');
  assert.equal(replay.reason, 'used');

  // /status reports active link
  const statusRes = await tg.handleIncomingUpdate({
    update_id: 3,
    message: { chat: { id: 777001 }, text: '/status' },
  }, { databaseService });
  assert.equal(statusRes.command, 'status');
  assert.equal(statusRes.count, 1);

  // Expired token is rejected
  const expired = tg.generateLinkToken();
  await databaseService.createTelegramLinkToken({
    userPhone: phone,
    userName: 'Asha Rao',
    contactId: contact.id,
    tokenHash: expired.tokenHash,
    expiresAt: new Date(Date.now() - 1000),
  });
  const expiredRes = await tg.handleIncomingUpdate({
    update_id: 4,
    message: { chat: { id: 777002 }, text: `/start ${expired.rawToken}` },
  }, { databaseService });
  assert.equal(expiredRes.command, 'start_failed');
  assert.equal(expiredRes.reason, 'expired');

  // /stop unlinks cleanly
  const stopRes = await tg.handleIncomingUpdate({
    update_id: 5,
    message: { chat: { id: 777001 }, text: '/stop' },
  }, { databaseService });
  assert.equal(stopRes.command, 'unlinked');
  assert.equal(stopRes.unlinkedCount, 1);
  assert.ok(calls.some((c) => c.method === 'sendMessage' && /Unlinked from NAVIDOOR/.test(c.body.text)));
});

test('SOS formatting escapes HTML, includes medical ID, context, GPS, Google Maps link and handles missing GPS', () => {
  assert.equal(isValidCoords(18.5204, 73.8567), true);
  assert.equal(isValidCoords(0, 0), false);
  assert.equal(isValidCoords(NaN, 73.85), false);
  assert.equal(buildGoogleMapsLink(18.5204, 73.8567), 'https://maps.google.com/?q=18.5204,73.8567');
  assert.equal(buildGoogleMapsLink(0, 0), null);
  assert.equal(escapeHtml('<script>'), '&lt;script&gt;');

  const html = formatSosMessage({
    user: { name: 'Riya <Test>', phone: '+919876543210' },
    medicalProfile: {
      bloodGroup: 'O+',
      allergies: ['Penicillin'],
      chronicConditions: ['Asthma'],
      primaryPhysician: 'Dr. Kulkarni',
    },
    triggerSource: 'triple_tap',
    context: 'Fell near staircase',
    destination: 'Pune Station',
    latitude: 18.5204,
    longitude: 73.8567,
    accuracy: 12,
    address: 'Shivajinagar, Pune',
    timestamp: '2026-12-31T09:00:00.000Z',
    alertId: 'sos_abc123',
  });

  assert.match(html, /Riya &lt;Test&gt;/);
  assert.match(html, /\+919876543210/);
  assert.match(html, /Triple-Tap Emergency Gesture/);
  assert.match(html, /Fell near staircase/);
  assert.match(html, /Pune Station/);
  assert.match(html, /O\+/);
  assert.match(html, /Penicillin/);
  assert.match(html, /Asthma/);
  assert.match(html, /Dr\. Kulkarni/);
  assert.match(html, /https:\/\/maps\.google\.com\/\?q=18\.5204,73\.8567/);
  assert.match(html, /sos_abc123/);

  const noGpsHtml = formatSosMessage({
    user: { name: 'Riya', phone: '+919876543210' },
    triggerSource: 'voice_command',
    alertId: 'sos_nogps',
  });
  assert.match(noGpsHtml, /Unavailable at trigger time/);
  assert.doesNotMatch(noGpsHtml, /maps\.google\.com/);
});

test('SOS alerts deduplicate concurrent/cooldown triggers, deduplicate chatIds, track live location, and resolve once', async t => {
  t.mock.getter(databaseService, 'db', () => null);
  let clock = 1700000000000;
  const { fetchImpl, calls } = makeMockTelegramFetch();
  const tg = createTelegramService({
    getEnv: () => ({ TELEGRAM_BOT_TOKEN: 'test:token', TELEGRAM_BOT_USERNAME: 'navidoor_test_bot', NODE_ENV: 'test' }),
    fetchImpl,
  });

  const emitted = [];
  const io = { emit: (event, data) => emitted.push({ event, data }) };
  const sos = createSosAlertService({
    databaseService,
    telegramService: tg,
    io,
    dedupeWindowMs: 30000,
    minLocationIntervalMs: 5000,
    nowFn: () => clock,
  });

  const phone = '+919800003333';
  await databaseService.ensureUser({ phone, name: 'Kiran Deshmukh' });
  await databaseService.upsertMedicalProfile({ phone, bloodGroup: 'A+', allergies: ['Peanuts'] });
  const c1 = await databaseService.addEmergencyContact({ phone, name: 'Mom', relation: 'Mother', contactPhone: '+919800004444' });
  const c2 = await databaseService.addEmergencyContact({ phone, name: 'Mom Alt', relation: 'Mother', contactPhone: '+919800004445' });

  // Link BOTH contact entries to the same chatId to verify per-chatId recipient deduplication
  for (const c of [c1, c2]) {
    const tok = tg.generateLinkToken();
    await databaseService.createTelegramLinkToken({
      userPhone: phone,
      userName: 'Kiran Deshmukh',
      contactId: c.id,
      tokenHash: tok.tokenHash,
      expiresAt: new Date(Date.now() + 60000),
    });
    await databaseService.consumeTelegramLinkToken({ tokenHash: tok.tokenHash, chatId: 555001, username: 'mom_tg' });
  }

  // Fire TWO concurrent SOS requests with the same clientEventId (simulating REST + Socket race)
  const [res1, res2] = await Promise.all([
    sos.triggerSos({
      clientEventId: 'evt_race_1',
      phone,
      triggerSource: 'home_button',
      latitude: 18.5204,
      longitude: 73.8567,
      accuracy: 10,
      address: 'FC Road, Pune',
    }),
    sos.triggerSos({
      clientEventId: 'evt_race_1',
      phone,
      triggerSource: 'socket',
      latitude: 18.5204,
      longitude: 73.8567,
    }),
  ]);

  assert.equal(res1.deduplicated, false);
  assert.equal(res2.deduplicated, true);
  assert.equal(res1.delivery.status, 'sent');
  assert.equal(res1.delivery.sentCount, 1);

  const sendMsgCalls = calls.filter((c) => c.method === 'sendMessage');
  const sendLocCalls = calls.filter((c) => c.method === 'sendLocation');
  assert.equal(sendMsgCalls.length, 1);
  assert.equal(sendLocCalls.length, 1);
  assert.equal(sendLocCalls[0].body.live_period, 900);
  assert.equal(emitted.filter((e) => e.event === 'emergency:broadcast').length, 1);

  // Cooldown dedupe with a different clientEventId within 30s
  const cooldownDup = await sos.triggerSos({
    clientEventId: 'evt_spam_2',
    phone,
    triggerSource: 'triple_tap',
  });
  assert.equal(cooldownDup.deduplicated, true);
  assert.equal(calls.filter((c) => c.method === 'sendMessage').length, 1);

  // Live location update within 5s is throttled; after 6s edits the live Telegram pin
  const alertId = res1.alert.id;
  clock += 2000;
  const throttled = await sos.updateSosLocation(alertId, { latitude: 18.5210, longitude: 73.8570 });
  assert.equal(throttled.throttledChats, 1);
  assert.equal(calls.filter((c) => c.method === 'editMessageLiveLocation').length, 0);

  clock += 5000;
  const edited = await sos.updateSosLocation(alertId, { latitude: 18.5220, longitude: 73.8580, accuracy: 8 });
  assert.equal(edited.updatedChats, 1);
  const editCalls = calls.filter((c) => c.method === 'editMessageLiveLocation');
  assert.equal(editCalls.length, 1);
  assert.equal(editCalls[0].body.latitude, 18.5220);

  // Resolve stops live location and notifies once; second resolve is deduplicated
  const resolved1 = await sos.resolveSos(alertId, { reason: 'resolved' });
  const resolved2 = await sos.resolveSos(alertId, { reason: 'resolved' });
  assert.equal(resolved1.deduplicated, false);
  assert.equal(resolved1.notifiedChats, 1);
  assert.equal(resolved2.deduplicated, true);
  assert.equal(calls.filter((c) => c.method === 'stopMessageLiveLocation').length, 1);
  assert.equal(calls.filter((c) => c.method === 'sendMessage').length, 2); // initial + ended
});

test('test alerts respect rate limit and medicine reminders deduplicate per slot and eventType', async t => {
  t.mock.getter(databaseService, 'db', () => null);
  let clock = 1700001000000;
  const { fetchImpl, calls } = makeMockTelegramFetch();
  const tg = createTelegramService({
    getEnv: () => ({ TELEGRAM_BOT_TOKEN: 'test:token', TELEGRAM_BOT_USERNAME: 'navidoor_test_bot', NODE_ENV: 'test' }),
    fetchImpl,
  });
  const sos = createSosAlertService({ databaseService, telegramService: tg, nowFn: () => clock });

  const phone = '+919800005555';
  await databaseService.ensureUser({ phone, name: 'Suman Patil' });
  const contact = await databaseService.addEmergencyContact({ phone, name: 'Raj', relation: 'Son', contactPhone: '+919800006666' });
  const tok = tg.generateLinkToken();
  await databaseService.createTelegramLinkToken({
    userPhone: phone,
    userName: 'Suman Patil',
    contactId: contact.id,
    tokenHash: tok.tokenHash,
    expiresAt: new Date(Date.now() + 60000),
  });
  await databaseService.consumeTelegramLinkToken({ tokenHash: tok.tokenHash, chatId: 666001 });

  // Test alert cooldown
  const t1 = await sos.sendTestAlert({ phone, contactId: contact.id });
  const t2 = await sos.sendTestAlert({ phone, contactId: contact.id });
  assert.equal(t1.success, true);
  assert.equal(t2.success, false);
  assert.equal(t2.code, 'RATE_LIMITED');

  // Medicine reminder dedupe
  const r1 = await sos.sendMedicineReminderAlert({
    phone,
    medicationId: 'med_1',
    medicationName: 'Metformin 500mg',
    dosage: '1 tablet',
    scheduledDate: '2026-12-31',
    scheduledTime: '08:00',
    eventType: 'due',
  });
  const r2 = await sos.sendMedicineReminderAlert({
    phone,
    medicationId: 'med_1',
    medicationName: 'Metformin 500mg',
    dosage: '1 tablet',
    scheduledDate: '2026-12-31',
    scheduledTime: '08:00',
    eventType: 'due',
  });
  const r3 = await sos.sendMedicineReminderAlert({
    phone,
    medicationId: 'med_1',
    medicationName: 'Metformin 500mg',
    dosage: '1 tablet',
    scheduledDate: '2026-12-31',
    scheduledTime: '08:00',
    eventType: 'missed',
  });
  assert.equal(r1.sentCount, 1);
  assert.equal(r2.deduplicated, true);
  assert.equal(r3.sentCount, 1);
  assert.equal(calls.filter((c) => c.method === 'sendMessage').length, 3); // 1 test + 1 due + 1 missed
});

test('Socket.IO emergency:sos routes through sosAlertService with deduplication', async () => {
  const triggered = [];
  const mockSosService = {
    triggerSos: async (payload) => { triggered.push(payload); return { success: true }; },
  };
  let onConnect;
  const io = {
    sockets: { sockets: new Map() },
    on: (_event, cb) => { onConnect = cb; },
  };
  setupSocketIO(io, { sosAlertService: mockSosService });
  const handlers = {};
  const sock = { id: 'sock1', data: {}, on: (ev, cb) => { handlers[ev] = cb; }, emit: () => {} };
  io.sockets.sockets.set('sock1', sock);
  onConnect(sock);

  await handlers['emergency:sos']({ clientEventId: 'evt_sock_1', phone: '+919800007777', location: 'MG Road' });
  assert.equal(triggered.length, 1);
  assert.equal(triggered[0].clientEventId, 'evt_sock_1');
  assert.equal(triggered[0].address, 'MG Road');
});
