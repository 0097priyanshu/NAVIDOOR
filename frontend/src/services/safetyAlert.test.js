const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const web = require('react-native-web');
const { emergencyWhatsappUrl } = require('./profile');

const noop = () => {};
const syncCalls = [];
const sync = {
  saveLocalSnapshot: async () => {},
  loadLocalSnapshot: async () => null,
  flushSyncQueue: async () => ({ remaining: 0 }),
  sendOrQueue: async (...args) => { syncCalls.push(args); return { synced: true }; },
  fetchBootstrap: async () => null,
};
const gps = {
  Accuracy: { Balanced: 3, High: 5 },
  getForegroundPermissionsAsync: async () => ({ granted: false }),
  requestForegroundPermissionsAsync: async () => ({ granted: false }),
  getCurrentPositionAsync: async () => { throw new Error('unavailable'); },
};
const mocks = {
  'react-native': {
    ...web,
    Modal: ({ visible, children }) => (visible ? React.createElement(web.View, null, children) : null),
  },
  'react-native-safe-area-context': { SafeAreaView: web.View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) },
  'react-native-svg': { __esModule: true, default: () => null },
  'expo-linear-gradient': { LinearGradient: web.View },
  'expo-status-bar': { StatusBar: () => null },
  'lucide-react-native': require('lucide-react'),
  'expo-speech': { stop: noop },
  'expo-haptics': {},
  'expo-location': gps,
  'expo-audio': {},
  'expo-file-system': { File: class {}, Paths: { document: '' } },
  accessibilityUtils: { announceForScreenReader: noop },
  hapticUtils: new Proxy({}, { get: () => noop }),
  offlineSyncService: { offlineSyncService: sync },
  socketClient: { socketClient: { disconnect: noop, emitEmergencySOS: noop } },
  voiceRecordingService: {},
  voiceAssistantBackend: { SUPPORTED_LANGUAGES_META: [{ code: 'en', name: 'English', flag: '🇬🇧' }] },
  routeService: {},
  familyPairingService: {},
  ocrVisionService: {},
  yoloVisionService: {},
  voiceConversationService: {},
};

const original = Module._load;
Module._load = function (id, ...args) {
  const name = id.startsWith('.') ? id.split('/').pop() : id;
  return mocks[name] ?? original.call(this, id, ...args);
};

const { useNavidoorStore: store } = require('../store/useNavidoorStore');
mocks.useNavidoorStore = { useNavidoorStore: (select = (state) => state) => select(store.getState()) };
const { SettingsPanel } = require('../components/overlays/panels/SettingsPanel');
const { SOSModal } = require('../components/sos/SOSModal');
Module._load = original;

test.beforeEach(() => {
  syncCalls.length = 0;
  store.setState({ ...store.getInitialState(), isVoiceMuted: true });
});

test('emergencyWhatsappUrl formats SOS details with and without GPS and rejects invalid numbers', () => {
  const contact = { id: '1', name: 'Meera', relation: 'Daughter', phone: '9876543210' };
  const withGps = new URL(emergencyWhatsappUrl({
    userName: 'Asha Rao',
    userPhone: '+919999888877',
    contact,
    fix: { lat: 18.5204, lon: 73.8567, timestamp: Date.now() },
    address: 'Shivajinagar, Pune',
    context: 'Need assistance',
    triggerSource: 'triple_tap',
    medicalProfile: { bloodGroup: 'B+', allergies: ['Sulfa'], chronicConditions: [] },
    timestamp: '2026-12-31T09:00:00.000Z',
  }));
  assert.equal(withGps.pathname, '/919876543210');
  const text = withGps.searchParams.get('text');
  assert.match(text, /EMERGENCY SOS ALERT/);
  assert.match(text, /Asha Rao/);
  assert.match(text, /Blood Group: B\+/);
  assert.match(text, /Allergies: Sulfa/);
  assert.match(text, /Shivajinagar, Pune/);
  assert.match(text, /maps\.google\.com\/\?q=18\.5204,73\.8567/);

  const withoutGps = new URL(emergencyWhatsappUrl({ userName: 'Asha', contact, fix: null }));
  assert.match(withoutGps.searchParams.get('text'), /Location unavailable/);

  assert.equal(emergencyWhatsappUrl({ userName: 'Asha', contact: { ...contact, phone: '123' } }), null);
});

test('SettingsPanel renders integrated Emergency Contacts, Telegram status, and medicine reminder toggle', () => {
  store.setState({
    userName: 'Asha Rao',
    userPhone: '+919999888877',
    emergencyContacts: [
      {
        id: 'ec_1',
        name: 'Meera',
        relation: 'Daughter',
        phone: '+919876543210',
        isPrimary: true,
        telegramLinked: true,
        telegramUsername: 'meera_tg',
        telegramAlertsEnabled: true,
      },
      {
        id: 'ec_2',
        name: 'Ravi',
        relation: 'Son',
        phone: '+919876543211',
        isPrimary: false,
        telegramLinked: false,
      },
    ],
  });

  const html = renderToStaticMarkup(React.createElement(SettingsPanel));
  for (const snippet of [
    'EMERGENCY CONTACTS &amp; TELEGRAM',
    'Meera',
    'Telegram Linked (@meera_tg)',
    'Test Alert',
    'Ravi',
    'Telegram Not Linked',
    'Link Telegram',
    'WhatsApp',
    'Add Emergency Contact',
    'Medicine Reminders on Telegram',
  ]) {
    assert.ok(html.includes(snippet), `Expected SettingsPanel to include: ${snippet}`);
  }
});

test('SOSModal removes hardcoded fake GPS coordinates and shows honest Telegram/WhatsApp/112 options', () => {
  const state = store.getState();
  state.addEmergencyContact({ name: 'Meera', relation: 'Daughter', phone: '9876543210' });
  state.triggerSosAlert({ source: 'home_button', context: 'Testing SOS' });

  const countdownHtml = renderToStaticMarkup(React.createElement(SOSModal));
  assert.doesNotMatch(countdownHtml, /37\.7749|122\.4194/);
  assert.match(countdownHtml, /SEND ALERT NOW/);
  assert.match(countdownHtml, /CANCEL SOS/);

  // Simulate dispatched state with unconfigured Telegram so fallback UI shows clearly
  store.setState({
    activeSosSession: {
      ...store.getState().activeSosSession,
      dispatched: true,
      delivery: { status: 'unconfigured', telegramConfigured: false },
    },
  });
  const activeHtml = renderToStaticMarkup(React.createElement(SOSModal));
  assert.doesNotMatch(activeHtml, /37\.7749|122\.4194/);
  assert.match(activeHtml, /TELEGRAM NOT CONFIGURED/);
  assert.match(activeHtml, /SEND SOS ON WHATSAPP/);
  assert.match(activeHtml, /Call Meera/);
  assert.match(activeHtml, /Call 112/);
  assert.match(activeHtml, /END EMERGENCY SESSION/);
});

test('store triggerSosAlert deduplicates rapid triggers and contact updates sync cleanly', () => {
  const s = store.getState();
  s.setUserPhone('+919999888877');
  s.addEmergencyContact({ name: 'Meera', relation: 'Daughter', phone: '9876543210' });
  s.addEmergencyContact({ name: 'Ravi', relation: 'Son', phone: '9876543211' });

  const [first, second] = store.getState().emergencyContacts;
  s.setPrimaryEmergencyContact(second.id);
  assert.equal(store.getState().emergencyContacts[0].id, second.id);
  assert.equal(store.getState().emergencyContacts[0].isPrimary, true);
  assert.equal(store.getState().emergencyContacts[1].isPrimary, false);
  assert.ok(syncCalls.some(([m, p, b]) => m === 'PUT' && p === `/api/emergency-contacts/${second.id}` && b.isPrimary === true));

  s.updateEmergencyContact(first.id, { telegramLinked: true, telegramUsername: 'meera', unlinkTelegram: true });
  const updatedFirst = store.getState().emergencyContacts.find((c) => c.id === first.id);
  assert.equal(updatedFirst.telegramLinked, false);
  assert.equal(updatedFirst.telegramUsername, null);

  s.triggerSosAlert({ source: 'triple_tap' });
  const firstEventId = store.getState().activeSosSession.clientEventId;
  s.triggerSosAlert({ source: 'voice_command' });
  assert.equal(store.getState().activeSosSession.clientEventId, firstEventId);
  assert.equal(store.getState().activeSosSession.triggerSource, 'triple_tap');
});
