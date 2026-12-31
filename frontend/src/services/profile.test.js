const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const web = require('react-native-web');
const { safetyReadiness, cleanPhone, initials, isFreshFix, whatsappUrl } = require('./profile');

const noop = () => {};
const writes = [];
let saved;
const sync = {
  saveLocalSnapshot: async data => { saved = structuredClone(data); },
  loadLocalSnapshot: async () => saved,
  flushSyncQueue: async () => ({ remaining: 0 }),
  sendOrQueue: async (...args) => { writes.push(args); return { synced: true }; },
  fetchBootstrap: async () => null,
};
const gps = {
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: async () => ({ granted: false }),
  requestForegroundPermissionsAsync: async () => ({ granted: true }),
  getCurrentPositionAsync: async () => ({ coords: { latitude: 19.123, longitude: 74.567 }, timestamp: Date.now() }),
};
const mocks = {
  'react-native': web, 'react-native-safe-area-context': { SafeAreaView: web.View },
  'react-native-svg': { __esModule: true, default: () => null },
  'expo-linear-gradient': { LinearGradient: web.View }, 'expo-status-bar': { StatusBar: () => null },
  'lucide-react-native': require('lucide-react'),
  'expo-speech': { stop: noop }, 'expo-haptics': {}, 'expo-location': gps, 'expo-audio': {},
  'expo-file-system/legacy': {}, accessibilityUtils: { announceForScreenReader: noop },
  hapticUtils: new Proxy({}, { get: () => noop }), offlineSyncService: { offlineSyncService: sync },
  socketClient: { socketClient: { disconnect: noop } },
  voiceRecordingService: {}, voiceAssistantBackend: {}, routeService: {}, familyPairingService: {},
  ocrVisionService: {}, yoloVisionService: {}, voiceConversationService: {},
};
const original = Module._load;
Module._load = function (id, ...args) {
  const name = id.startsWith('.') ? id.split('/').pop() : id;
  return mocks[name] ?? original.call(this, id, ...args);
};
const { useNavidoorStore: store } = require('../store/useNavidoorStore');
// React SSR uses Zustand's initial snapshot. Expose the current test snapshot to the renderer.
mocks.useNavidoorStore = { useNavidoorStore: (select = state => state) => select(store.getState()) };
const { readSafetyFix, safetyArea } = require('../hooks/useSafetySharing');
const { ProfileScreen } = require('../components/profile/ProfileScreen');
const { profileTheme } = require('../components/profile/profileStyles');
const { ProfileDetails } = require('../components/profile/ProfileDetails');
mocks['react-native-safe-area-context'].SafeAreaProvider = React.Fragment;
mocks['react-native-safe-area-context'].useSafeAreaInsets = () => ({ top: 24, bottom: 24, left: 0, right: 0 });
mocks.useContinuousVoiceLoop = { useContinuousVoiceLoop: noop };
mocks.useNavigationTracking = { useNavigationTracking: noop };
mocks.useMedicineReminders = { useMedicineReminders: noop };
mocks.useSafetySharing = { useSafetySharing: () => 'off' };
mocks.voiceAssistantBackend.SUPPORTED_LANGUAGES_META = [{ code: 'en', name: 'English', flag: '🇬🇧' }];
const { HomeDashboard } = require('../components/home/HomeDashboard');
const { SettingsPanel } = require('../components/overlays/panels/SettingsPanel');
for (const component of [
  'CameraViewCanvas', 'CameraHeader', 'HomeDashboard', 'CameraControlsOverlay',
  'SettingsPanel', 'EmergencyPanel', 'LanguagesPanel', 'HistoryPanel', 'FamilyPanel', 'LocationPanel', 'MedicalInfoPanel',
  'VoiceOnboardingModal', 'SOSModal', 'FamilyCompanionModal', 'FamilyQRCodeModal', 'DesignSystemModal',
  'SectionToastNotification', 'FamilyAuthScreen', 'FamilyModeContainer', 'FamilyRequestReceivedModal',
  'RoleSelectionScreen',
]) mocks[component] = { [component]: () => component };
const App = require('../../App').default;
Module._load = original;

const state = store.getState;
const reset = () => store.setState({ ...store.getInitialState(), isVoiceMuted: true });
const contact = { name: 'Alex', phone: '9000000001', relation: 'Sibling' };
test.beforeEach(() => {
  saved = null;
  writes.length = 0;
  reset();
});

test('Home, Settings and Profile end with one non-interactive, labelled journey illustration', t => {
  t.mock.method(Module, '_load', (id, ...args) =>
    id.endsWith('/navidoor-logo.png') ? { uri: 'navidoor-logo.png' } : original.call(Module, id, ...args));
  const label = 'Illustration of two children with walking canes and a guide dog crossing a pedestrian crosswalk ' +
    'while actively navigating with the Navidoor phone app, with the text: Safe crossings, confident journeys. ' +
    'Guided by Navidoor across every street, one step at a time.';
  for (const [screen, mode, previous, fontScale] of [
    [HomeDashboard, 'home', 'Emergency SOS', 'normal'],
    [SettingsPanel, 'settings', 'Select language English', 'large'],
    [ProfileScreen, 'home', 'Triple-tap anywhere', 'extraLarge'],
  ]) {
    store.setState({ userRole: 'navidoor_user', isFirstTimeUser: false, activeMode: mode, fontScale });
    const html = renderToStaticMarkup(React.createElement(screen, { sharingStatus: 'off' }));
    const marker = 'aria-label="' + label + '"';
    assert.equal(html.split(marker).length - 1, 1);
    assert.ok(html.includes(previous) && html.indexOf(previous) < html.indexOf(marker));
    const footer = html.slice(html.lastIndexOf('<div', html.indexOf(marker)));
    assert.match(footer, /role="img"/);
    assert.match(footer, /aria-hidden="true"/);
    assert.match(footer, />Safe crossings, confident journeys\.</);
    assert.match(footer, />Guided by Navidoor across every street, one step at a time\.</);
    assert.doesNotMatch(footer, /role="button"|tabindex="0"/);
  }
});

test('profile uses real identity, approved controls and a dedicated back action', () => {
  state().savePersonalDetails('Sam Lee', '9000000002');
  state().updateMedicalProfile({ bloodGroup: 'B+', allergies: ['Sesame'], primaryPhysician: 'Doctor Lee' });
  state().addEmergencyContact(contact);
  state().setProfileOpen(true);
  const html = renderToStaticMarkup(React.createElement(ProfileScreen, { sharingStatus: 'off' }));
  for (const text of ['Sam Lee', 'SL', 'Sesame', 'Doctor Lee', 'Call Alex', 'Safety readiness',
    'Share location on WhatsApp', 'Back to previous screen', 'English', 'हिन्दी', 'मराठी']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /Navigation &amp; alerts|Haptic turn feedback|Proximity beeps|Spoken guidance|role="dialog"/i);
  assert.match(html, /role="progressbar"/);
  assert.ok(html.includes('aria-valuenow="3"'), 'Readiness progress value');
});

test('the app replaces the home and camera screen with Profile until Back', () => {
  store.setState({ userRole: 'navidoor_user', activeMode: 'home' });
  const render = () => renderToStaticMarkup(React.createElement(App));
  assert.ok(render().includes('HomeDashboard'));
  state().setProfileOpen(true);
  const page = render();
  assert.ok(page.includes('Safety readiness') && page.includes('SOSModal'));
  assert.ok(!page.includes('HomeDashboard') && !page.includes('CameraViewCanvas') && !page.includes('CameraHeader'));
  state().setProfileOpen(false);
  assert.ok(render().includes('HomeDashboard'));
});

test('Settings hides the floating Talk control and keeps all four tab routes', () => {
  store.setState({ userRole: 'navidoor_user', activeMode: 'settings', isFirstTimeUser: false });
  const render = () => renderToStaticMarkup(React.createElement(App));
  const settings = render();
  assert.doesNotMatch(settings, /hands-free voice conversation|>TALK</);
  for (const tab of ['Home', 'Vision', 'Navigate', 'Settings']) {
    assert.ok(settings.includes('aria-label="' + tab + ' tab"'));
  }
  store.setState({ activeMode: 'assist' });
  assert.match(render(), /Start hands-free voice conversation/);
});

test('Medicine keeps one header, scanner, microphone and footer when returning from Profile', () => {
  store.setState({ userRole: 'navidoor_user', activeMode: 'medicine', isFirstTimeUser: false });
  const render = () => renderToStaticMarkup(React.createElement(App));
  const checkMedicine = () => {
    const html = render();
    const items = ['CameraHeader', 'Medicine Assistant', 'Voice Reminders', 'CameraViewCanvas',
      'SCHEDULE (', 'CameraControlsOverlay', 'Start hands-free voice conversation', 'Vision tab'];
    let previous = -1;
    for (const item of items) {
      assert.equal(html.split(item).length - 1, 1, item);
      assert.ok(html.indexOf(item) > previous, item);
      previous = html.indexOf(item);
    }
  };
  checkMedicine();
  state().setProfileOpen(true);
  assert.doesNotMatch(render(), /CameraHeader|CameraViewCanvas|Medicine Assistant|Vision tab/);
  state().setProfileOpen(false);
  checkMedicine();
});

test('opening and leaving Profile preserves the active mode and pending route choice', async () => {
  const navigationState = { ...state().navigationState, status: 'CONFIRMING' };
  store.setState({ activeMode: 'navigate', modeHistory: ['home', 'read'], navigationState });
  await state().processVoiceInput('open profile');
  assert.equal(state().isProfileOpen, true);
  state().setProfileOpen(false);
  assert.equal(state().activeMode, 'navigate');
  assert.deepEqual(state().modeHistory, ['home', 'read']);
  assert.equal(state().navigationState, navigationState);
});

test('readiness follows actual saved fields, unique emergency numbers and live opt-in', () => {
  assert.equal(safetyReadiness(state()).done, 0);
  assert.equal(safetyReadiness(state()).next.key, 'personal');
  state().savePersonalDetails('Sam', '9000000002');
  state().updateMedicalProfile({ bloodGroup: 'B-' });
  state().addEmergencyContact(contact);
  state().addEmergencyContact({ ...contact, phone: '+91 90000 00001' });
  assert.equal(state().emergencyContacts.length, 1);
  assert.equal(safetyReadiness(state()).next.key, 'sharing');
  state().setLiveLocationSharing(true);
  state().addEmergencyContact({ ...contact, name: 'Jo', phone: '9000000003' });
  assert.equal(safetyReadiness(state()).done, 5);
  assert.equal(safetyReadiness(state()).next, undefined);
});

test('offline snapshot restores profile, display, speech, medical, pairing and contact settings', async () => {
  state().savePersonalDetails('Sam', '+91 90000 00002');
  state().setActiveLanguageCode('mr');
  state().setFontScale('large');
  state().setThemeMode('highContrastDark');
  state().setAppearance('auto');
  state().setSpeechRate(1.25);
  state().updateMedicalProfile({ primaryPhysician: 'Doctor Lee' });
  state().addEmergencyContact(contact);
  state().setActivePairingConnection({ id: 'pair', companionPhone: '9000000004' });
  state().setFamilyConnectionStatus('connected');
  state().setLiveLocationSharing(true);
  reset();
  await state().hydrateFromStorageAndBackend();
  for (const key of ['userName', 'userPhone', 'activeLanguageCode', 'fontScale', 'themeMode',
    'appearance', 'speechRate', 'medicalProfile', 'emergencyContacts', 'liveLocationSharing', 'activePairingConnection']) {
    assert.deepEqual(state()[key], saved[key], key);
  }
  assert.equal(state().speechRate, 1.25);
  assert.equal(state().activeLanguageCode, 'mr');
  assert.ok(writes.some(([, path, data]) => path === '/api/user/profile' && data.speechRate === 1.25));
  state().setUserPhone('9000000005');
  assert.equal(state().liveLocationSharing, false);
  assert.equal(state().activePairingConnection, null);
});

test('contacts saved before entering a mobile number survive an empty server profile', async t => {
  state().addEmergencyContact(contact);
  state().savePersonalDetails('Sam', '9000000002');
  t.mock.method(sync, 'fetchBootstrap', async () => ({ success: true, user: { name: 'Sam' }, emergencyContacts: [] }));
  reset();
  await state().hydrateFromStorageAndBackend();
  assert.equal(state().emergencyContacts[0].name, contact.name);
});

test('removal promotes a backup, uses the same sync id and preserves an empty list', async () => {
  state().setUserPhone('9000000002');
  state().addEmergencyContact(contact);
  state().addEmergencyContact({ ...contact, name: 'Jo', phone: '9000000003' });
  const id = state().emergencyContacts[0].id;
  assert.equal(writes[1][2].clientId, id);
  state().deleteEmergencyContact(id);
  assert.deepEqual(writes.at(-1), ['DELETE', '/api/emergency-contacts/' + id]);
  assert.equal(state().emergencyContacts[0].isPrimary, true);
  state().deleteEmergencyContact(state().emergencyContacts[0].id);
  reset();
  await state().hydrateFromStorageAndBackend();
  assert.deepEqual(state().emergencyContacts, []);
});

test('a delayed bootstrap cannot overwrite a new edit or sign the user back in', async t => {
  state().savePersonalDetails('Before', contact.phone);
  const pending = Promise.withResolvers();
  const started = Promise.withResolvers();
  t.mock.method(sync, 'fetchBootstrap', () => { started.resolve(); return pending.promise; });
  const load = state().hydrateFromStorageAndBackend();
  await started.promise;
  state().savePersonalDetails('After', contact.phone);
  pending.resolve({ success: true, user: { name: 'Old name' } });
  await load;
  assert.equal(state().userName, 'After');
  state().signOut();
  reset();
  await state().hydrateFromStorageAndBackend();
  assert.equal(state().userRole, 'undecided');
  assert.equal(state().userName, '');
  assert.equal(state().userPhone, '');
  assert.equal(state().liveLocationSharing, false);
});

test('the profile respects denied GPS permission and uses the actual device position when granted', async t => {
  const request = t.mock.method(gps, 'requestForegroundPermissionsAsync');
  await assert.rejects(readSafetyFix(false), /permission/);
  assert.equal(request.mock.callCount(), 0);
  const fix = await readSafetyFix(true);
  assert.equal(request.mock.callCount(), 1);
  assert.equal(await safetyArea(fix), '19.1230, 74.5670');
  t.mock.method(gps, 'getCurrentPositionAsync', async () => ({ coords: { latitude: 0, longitude: 0 }, timestamp: Date.now() }));
  await assert.rejects(readSafetyFix(true), /unavailable/);
});

test('WhatsApp drafts require a real fresh fix and target the selected number', () => {
  const fix = { lat: 18.508, lon: 73.86, timestamp: Date.now() };
  assert.equal(cleanPhone('123'), '');
  assert.equal(initials('  Maya  L Patel '), 'MP');
  assert.equal(initials(''), '');
  for (const candidate of [null, { ...fix, lat: 0, lon: 0 }, { ...fix, lon: 181 },
    { ...fix, timestamp: Date.now() - 60000 }, { ...fix, lat: NaN }]) assert.equal(isFreshFix(candidate), false);
  assert.equal(whatsappUrl('Sam', contact, { ...fix, timestamp: 0 }), null);
  const url = new URL(whatsappUrl('Sam & Jo', contact, fix));
  assert.equal(url.pathname, '/919000000001');
  assert.match(url.searchParams.get('text'), /Sam & Jo/);
  assert.match(url.searchParams.get('text'), /18\.508,73\.86/);
});

test('medical and sign-out detail screens render with large high-contrast text', () => {
  const theme = profileTheme(true, true, 'large');
  assert.ok(theme.styles.value.fontSize > profileTheme(false, false, 'normal').styles.value.fontSize);
  assert.equal(theme.styles.card.borderWidth, 2);
  const render = detail => renderToStaticMarkup(React.createElement(ProfileDetails, { theme, detail, back: noop, done: noop }));
  assert.match(render('medical'), /Chronic conditions/);
  assert.match(render('signout'), /Yes, sign out/);
  assert.match(render('add'), /Relationship/);
});

test('conversation panel renders listening, processing, reply, close and recoverable error states', () => {
  store.setState({ userRole: 'navidoor_user', isVoiceLoopActive: true, activeLanguageCode: 'en',
    voiceState: 'listening', microphoneReady: true, themeMode: 'highContrastDark', fontScale: 'extraLarge' });
  const render = () => renderToStaticMarkup(React.createElement(App));
  assert.match(render(), /Listening…/);
  assert.match(render(), /Send now/);
  assert.match(render(), /Close voice assistant/);
  store.setState({ voiceState: 'thinking', voiceTranscript: 'A question' });
  assert.match(render(), /Thinking…/);
  assert.match(render(), /A question/);
  store.setState({ voiceState: 'speaking', voiceReply: 'Paris is the capital.' });
  assert.match(render(), /Speaking…/);
  assert.match(render(), /Paris is the capital/);
  store.setState({ isVoiceLoopActive: false, voiceError: 'Check microphone permission.' });
  assert.match(render(), /Try again/);
  store.setState({ voiceError: '' });
  assert.doesNotMatch(render(), /Close voice assistant/);
});
