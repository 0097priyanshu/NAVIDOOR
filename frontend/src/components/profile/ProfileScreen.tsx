import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet,
  Switch, Text, TouchableOpacity, View, useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';
import {
  ArrowLeft, ArrowRight, Check, ChevronRight, Contrast, Globe, LogOut, MapPin, Pencil,
  Phone, Plus, Send, ShieldCheck, ShieldAlert, Sun, Type, User, Users, Volume2, type LucideIcon,
} from 'lucide-react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { announceForScreenReader } from '../../utils/accessibilityUtils';
import { triggerSelectionHaptic } from '../../utils/hapticUtils';
import { readSafetyFix, safetyArea } from '../../hooks/useSafetySharing';
import {
  cleanPhone, initials, isContrast, isFreshFix, safetyReadiness, whatsappUrl, type SharingStatus,
} from '../../services/profile';
import { profileTheme, type ProfileTheme } from './profileStyles';
import { ProfileDetails, detailTitles, type Detail } from './ProfileDetails';
import { JourneyFooter } from '../common/JourneyFooter';

const languages = { en: 'English', hi: 'हिन्दी', mr: 'मराठी' } as const;
const sharingText: Record<SharingStatus, string> = {
  off: 'Off · Only share when you choose.',
  waiting: 'Waiting for your companion to open Family location.',
  sent: 'Sending recent GPS updates to your paired companion.',
  unpaired: 'Pair a family companion to share your live location.',
  offline: 'Offline · Location updates paused.',
  permission: 'Paused · Allow location access in device settings.',
  unavailable: 'Waiting for a fresh GPS fix or a connection.',
};

function Choice<T extends string | number>({ theme, icon: Icon, label, value, options, onSelect }: {
  theme: ProfileTheme; icon: LucideIcon; label: string; value: string | number;
  options: readonly (readonly [T, string])[]; onSelect: (choice: T) => void;
}) {
  const { styles: s, c } = theme;
  return (
    <View style={s.section}>
      <View style={s.inline}>
        <Icon color={c.muted} size={18} /><Text style={s.value}>{label}</Text>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={s.segments}>
        {options.map(([choice, title]) => (
          <TouchableOpacity key={choice} style={[s.choice, value === choice && s.selected]}
            accessibilityRole="radio" accessibilityState={{ checked: value === choice }}
            accessibilityLabel={`${label}, ${title}`}
            onPress={() => { triggerSelectionHaptic(); onSelect(choice); }}>
            {value === choice && <Check size={15} color={c.green} />}
            <Text style={[s.actionText, { color: value === choice ? c.green : c.muted }]}>{title}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function Identity({ theme, open }: { theme: ProfileTheme; open: (detail: Detail) => void }) {
  const { c, styles: s } = theme;
  const { userName, activeLanguageCode, userLanguage, userRole, liveUserAddress, liveUserPosition } = useNavidoorStore();
  const [area, setArea] = useState('');
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(0);

  const locate = useCallback(async (ask: boolean) => {
    const id = ++request.current;
    setLocating(true);
    setError('');
    try {
      const fix = await readSafetyFix(ask);
      const label = await safetyArea(fix);
      if (request.current === id) setArea(label);
    } catch {
      if (request.current === id && ask) setError('Location unavailable. Check GPS and permissions.');
    } finally {
      if (request.current === id) setLocating(false);
    }
  }, []);

  useEffect(() => {
    if (isFreshFix(liveUserPosition) && liveUserAddress) {
      setLocating(false);
      setError('');
      setArea(liveUserAddress);
    } else {
      void locate(false);
    }
    return () => { request.current++; };
  }, [liveUserAddress]);

  return <>
    <LinearGradient colors={['#0E342A', '#144538', '#2B6B56']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.cover}>
      <Svg accessible={false} style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 360 122" preserveAspectRatio="none">
        <Defs><Pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse">
          <Circle cx="2" cy="2" r="1" fill="white" opacity={0.14} />
        </Pattern></Defs>
        <Rect width="360" height="122" fill="url(#dots)" />
        <Path d="M-10 98C62 34 116 112 186 64S302 14 380 44" stroke="white" strokeOpacity={0.6}
          strokeWidth={2.5} strokeDasharray="2 8" strokeLinecap="round" fill="none" />
        <Circle cx="304" cy="28" r="14" fill="white" opacity={0.18} />
        <Circle cx="304" cy="28" r="6" fill="white" />
      </Svg>
      <View style={[s.inline, s.tag]}>
        <ShieldCheck size={16} color="#FFFFFF" />
        <Text style={[s.small, { color: '#FFFFFF', flexShrink: 1 }]}>NAVIDOOR Safety ID</Text>
      </View>
    </LinearGradient>
    <View style={s.identity}>
      <View style={[s.wrap, { justifyContent: 'space-between', alignItems: 'flex-end' }]}>
        <View style={s.avatar} accessible={false}>
          {userName.trim() ? <Text style={[s.name, { color: 'white' }]}>{initials(userName)}</Text> : <User size={32} color="white" />}
        </View>
        <TouchableOpacity style={[s.button, s.danger, { borderRadius: 28 }]} accessibilityRole="button"
          accessibilityLabel="Emergency SOS" accessibilityHint="Opens emergency options before sending an alert" onPress={() => open('sos')}>
          <ShieldAlert size={18} color={c.red} /><Text style={[s.actionText, { color: c.red }]}>SOS</Text>
        </TouchableOpacity>
      </View>
      <Text accessibilityRole="header" style={s.name}>{userName.trim() || 'Your safety profile'}</Text>
      <TouchableOpacity disabled={locating} style={[s.inline, { minHeight: 52 }]} accessibilityRole="button"
        accessibilityHint="Refreshes your location without sharing it" onPress={() => locate(true)}>
        <MapPin size={17} color={c.muted} />
        <Text style={[s.label, { flex: 1 }]}>{locating ? 'Finding location…' : error || (area ? `Last location · ${area}` : 'Show my location')}</Text>
        <ChevronRight size={17} color={c.muted} />
      </TouchableOpacity>
      <View style={s.wrap}>
        <View style={[s.chip, { backgroundColor: '#144538' }]}>
          <Text style={[s.small, { color: '#FFFFFF' }]}>{userRole === 'family_member' ? 'Family member' : 'Primary user'}</Text>
        </View>
        <View style={s.chip}><Globe size={14} color={c.muted} />
          <Text style={s.small}>{languages[activeLanguageCode as keyof typeof languages] || userLanguage}</Text>
        </View>
      </View>
    </View>
  </>;
}

export function ProfileScreen({ sharingStatus }: { sharingStatus: SharingStatus }) {
  const state = useNavidoorStore();
  const {
    userName, userPhone, medicalProfile: medical, emergencyContacts, activeLanguageCode,
    appearance, themeMode, fontScale, speechRate, liveLocationSharing, activePairingConnection, familyConnectionStatus,
  } = state;
  const scheme = useColorScheme();
  const dark = appearance === 'auto' ? scheme === 'dark' : appearance === 'dark';
  const contrast = isContrast(themeMode);
  const theme = useMemo(() => profileTheme(dark, contrast, fontScale), [dark, contrast, fontScale]);
  const { styles: s, c } = theme;
  const [detail, setDetail] = useState<Detail | null>(state.confirmProfileSignOut ? 'signout' : null);
  const [contactId, setContactId] = useState<string>();
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const sharingOffset = useRef(0);
  const operation = useRef(0);
  const ready = safetyReadiness(state);

  useEffect(() => {
    if (state.isSosModalOpen) { operation.current++; setBusy(false); }
  }, [state.isSosModalOpen]);

  const open = (next: Detail, id?: string) => {
    triggerSelectionHaptic();
    setNotice('');
    if (next === 'sharing') {
      scroll.current?.scrollTo({ y: sharingOffset.current, animated: true });
      announceForScreenReader('Location and WhatsApp safety');
      return;
    }
    setBusy(false);
    setContactId(id);
    setDetail(next);
  };
  const back = useCallback(() => {
    if (detail) {
      setDetail(null);
      useNavidoorStore.setState({ confirmProfileSignOut: false });
    } else useNavidoorStore.getState().setProfileOpen(false);
  }, [detail]);

  useEffect(() => {
    announceForScreenReader(detail ? detailTitles[detail] : 'User profile and Safety ID');
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') back(); };
    if (Platform.OS === 'web') window.addEventListener('keydown', onKey);
    const sub = Platform.OS === 'android' && detail ? BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    }) : null;
    return () => {
      operation.current++;
      if (Platform.OS === 'web') window.removeEventListener('keydown', onKey);
      sub?.remove();
    };
  }, [detail, back]);

  const feedback = (message: string) => {
    setNotice(message);
    announceForScreenReader(message);
  };
  const share = async (whatsapp: boolean) => {
    if (!whatsapp && liveLocationSharing) {
      state.setLiveLocationSharing(false);
      return;
    }
    if (whatsapp && !emergencyContacts.length) return open('add');
    if (!whatsapp && !cleanPhone(userPhone)) return open('personal');
    if (!whatsapp && !paired) {
      state.setIsFamilyQrModalOpen(true);
      return;
    }
    const id = ++operation.current;
    setBusy(true);
    setNotice('');
    try {
      const fix = await readSafetyFix(true);
      const latest = useNavidoorStore.getState();
      if (id !== operation.current || latest.isSosModalOpen || !latest.isProfileOpen) return;
      if (whatsapp) {
        if (latest.emergencyContacts[0]?.id !== emergencyContacts[0]?.id) return feedback('Contact changed. Please try again.');
        const url = whatsappUrl(userName, emergencyContacts[0], fix);
        if (!url) return feedback('Check the primary contact number and your GPS signal.');
        await Linking.openURL(url);
      } else if (latest.activePairingConnection === activePairingConnection && latest.familyConnectionStatus === 'connected') {
        state.setLiveLocationSharing(true);
      } else feedback('Pairing changed. Please try again.');
    } catch (error) {
      if (id === operation.current) feedback(error instanceof Error && error.message === 'permission'
        ? 'Location permission is required.' : 'Unable to share. Check your GPS and the selected app.');
    } finally {
      if (id === operation.current) setBusy(false);
    }
  };

  const paired = !!activePairingConnection?.id && familyConnectionStatus === 'connected' && activePairingConnection?.companionPhone;
  const locationText = paired
    ? `${activePairingConnection.companionName || 'Paired companion'} · ${sharingText[sharingStatus]}`
    : sharingText.unpaired;
  const personal = [
    { label: 'Full name', value: userName, icon: User },
    { label: 'Mobile number', value: userPhone, icon: Phone },
  ];
  return (
    <SafeAreaView style={s.root}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={s.top}>
        <TouchableOpacity style={s.icon} accessibilityRole="button" accessibilityLabel={detail ? 'Back to profile' : 'Back to previous screen'} onPress={back}>
          <ArrowLeft color={c.ink} size={23} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={[s.title, { flex: 1 }]}>{detail ? detailTitles[detail] : 'User profile'}</Text>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView key={detail ?? 'overview'} ref={scroll} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled"
          onScroll={event => { if (!detail) offset.current = event.nativeEvent.contentOffset.y; }} scrollEventThrottle={100}
          onContentSizeChange={() => { if (!detail && offset.current) scroll.current?.scrollTo({ y: offset.current, animated: false }); }}>
          {detail ? <ProfileDetails theme={theme} detail={detail} contactId={contactId} back={back}
            done={message => { back(); feedback(message); }} /> : <>
            <Identity theme={theme} open={open} />
            <View style={[s.card, { padding: 16, paddingBottom: 5 }]}>
              <View style={[s.wrap, { justifyContent: 'space-between' }]}>
                <Text style={s.value}>Safety readiness</Text>
                <Text style={s.actionText}>{ready.done} of {ready.total}</Text>
              </View>
              <View style={s.progress} accessible accessibilityRole="progressbar" accessibilityLabel="Safety readiness"
                aria-valuemin={0} aria-valuemax={ready.total} aria-valuenow={ready.done}
                accessibilityValue={{ min: 0, max: ready.total, now: ready.done }}>
                <View style={[s.fill, { width: `${ready.done * 100 / ready.total}%` }]} />
              </View>
              {ready.next ? <TouchableOpacity style={[s.inline, { minHeight: 52 }]} accessibilityRole="button"
                onPress={() => open(ready.next!.key)}>
                <Text style={[s.actionText, { flex: 1 }]}>Next · {ready.next.label}</Text>
                <ArrowRight color={c.green} size={18} />
              </TouchableOpacity> : <Text style={[s.actionText, { paddingVertical: 16 }]}>All five profile steps complete</Text>}
            </View>

            <View style={s.section}>
              <Text accessibilityRole="header" style={s.heading}>Personal details</Text>
              <View style={s.card}>
                {personal.map(({ label, value, icon: Icon }, index) => (
                  <TouchableOpacity key={label} style={[s.row, index > 0 && s.divider]} accessibilityRole="button"
                    accessibilityLabel={`Edit ${label}, ${value || 'not set'}`} onPress={() => open('personal')}>
                    <View style={s.tile}><Icon size={19} color={c.muted} /></View>
                    <View style={s.stack}><Text style={s.small}>{label}</Text><Text style={s.value}>{value || `Add ${label.toLowerCase()}`}</Text></View>
                    <Pencil size={17} color={c.muted} />
                  </TouchableOpacity>
                ))}
                <View style={[s.divider, s.body]}>
                  <Choice theme={theme} icon={Globe} label="Voice & app language" value={activeLanguageCode}
                    options={[['en', languages.en], ['hi', languages.hi], ['mr', languages.mr]] as const}
                    onSelect={state.setActiveLanguageCode} />
                </View>
              </View>
            </View>

            <View style={s.section}>
              <Text accessibilityRole="header" style={[s.heading, { color: c.red }]}>Emergency medical ID</Text>
              <TouchableOpacity style={[s.card, s.row, s.medical]} accessibilityRole="button"
                accessibilityHint="View and edit your full medical ID" onPress={() => open('medical')}>
                <View style={s.blood}><Text style={[s.small, { color: c.red }]}>Blood</Text>
                  <Text style={[s.title, { color: c.red }]}>{medical.bloodGroup || '—'}</Text>
                </View>
                <View style={s.stack}>
                  <Text style={[s.small, { color: c.red }]}>Known allergies</Text>
                  <View style={s.wrap}>
                    {medical.allergies.length ? medical.allergies.map((a, i) => <View key={i} style={[s.chip, { backgroundColor: c.card }]}>
                      <Text style={[s.small, { color: c.red, flexShrink: 1 }]}>{a}</Text>
                    </View>) : <Text style={s.label}>None listed</Text>}
                  </View>
                  <Text style={s.label}>Primary physician · {medical.primaryPhysician || 'Not set'}</Text>
                </View>
                <ChevronRight size={20} color={c.red} />
              </TouchableOpacity>
            </View>

            <View style={s.section}>
              <Text accessibilityRole="header" style={s.heading}>Emergency & family contacts</Text>
              <View style={s.card}>
                {emergencyContacts.map((item, index) => (
                  <View style={[s.inline, index > 0 && s.divider, { paddingRight: 12 }]} key={item.id}>
                    <TouchableOpacity style={[s.row, { flex: 1 }]} accessibilityRole="button"
                      accessibilityHint="View contact details or remove this contact" onPress={() => open('contact', item.id)}>
                      <View style={s.tile}><Text style={s.actionText}>{initials(item.name)}</Text></View>
                      <View style={s.stack}>
                        <View style={s.wrap}>
                          <Text style={[s.value, { flexShrink: 1 }]}>{item.name}</Text>
                          {item.isPrimary && <Text style={[s.small, { color: c.green }]}>Primary</Text>}
                        </View>
                        <Text style={s.label}>{item.relation} · {item.phone}</Text>
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity style={[s.icon, { backgroundColor: c.mint }]} accessibilityLabel={`Call ${item.name}`}
                      accessibilityRole="button" onPress={() => Linking.openURL(`tel:${cleanPhone(item.phone)}`).catch(() => feedback('Could not open the dialer.'))}>
                      <Phone size={21} color={c.green} />
                    </TouchableOpacity>
                  </View>
                ))}
                <TouchableOpacity style={[s.row, emergencyContacts.length > 0 && s.divider]} accessibilityRole="button" onPress={() => open('add')}>
                  <View style={[s.tile, { backgroundColor: c.mint }]}><Plus color={c.green} size={20} /></View>
                  <Text style={s.actionText}>Add family or emergency contact</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={s.section}>
              <Text accessibilityRole="header" style={s.heading}>Display & speech</Text>
              <View style={[s.card, s.body, { gap: 20 }]}>
                <Choice theme={theme} icon={Sun} label="Theme" value={appearance} onSelect={state.setAppearance}
                  options={[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']] as const} />
                <Choice theme={theme} icon={Type} label={fontScale === 'extraLarge' ? 'Text size · Extra large' : 'Text size'} value={fontScale} onSelect={state.setFontScale}
                  options={[['normal', 'Normal'], ['large', 'Large']] as const} />
                <Choice theme={theme} icon={Volume2} label={`Speech rate · ${speechRate}×`} value={speechRate} onSelect={state.setSpeechRate}
                  options={[[0.85, '0.85×'], [1, '1×'], [1.25, '1.25×']]} />
                <Choice theme={theme} icon={Contrast} label="Contrast" value={contrast ? 'high' : 'standard'}
                  options={[['standard', 'Standard'], ['high', 'High']]}
                  onSelect={value => state.setThemeMode(value === 'high' ? 'highContrastDark' : 'standard')} />
              </View>
            </View>

            <View style={s.section} onLayout={event => { sharingOffset.current = event.nativeEvent.layout.y; }}>
              <Text accessibilityRole="header" style={s.heading}>Location & WhatsApp safety</Text>
              <View style={[s.card, s.body]}>
                <View style={[s.inline, { minHeight: 52 }]}>
                  <MapPin size={21} color={c.green} />
                  <Text style={[s.value, { flex: 1 }]}>Share live location</Text>
                  <Switch accessibilityLabel="Share live location with paired companion" accessibilityRole="switch"
                    accessibilityState={{ checked: liveLocationSharing }} value={liveLocationSharing}
                    disabled={busy} onValueChange={() => share(false)} trackColor={{ true: '#217456', false: '#868680' }} />
                </View>
                <Text style={s.label}>{locationText} Updates run only while the app is in the foreground.</Text>
                {!paired && <TouchableOpacity style={s.button} accessibilityRole="button" onPress={() => {
                  if (!cleanPhone(userPhone)) open('personal');
                  else state.setIsFamilyQrModalOpen(true);
                }}><Text style={s.actionText}>{cleanPhone(userPhone) ? 'Pair a family companion' : 'Add your mobile number to pair'}</Text></TouchableOpacity>}
                <TouchableOpacity style={[s.button, s.primary]} accessibilityRole="button" disabled={busy}
                  accessibilityHint="Opens a draft with your current GPS location for your primary contact" onPress={() => share(true)}>
                  <Send color="white" size={18} />
                  <Text style={[s.actionText, { color: 'white' }]}>{busy ? 'Finding location…' : 'Share location on WhatsApp'}</Text>
                </TouchableOpacity>
                <Text style={s.small}>{emergencyContacts[0] ? `Review the check-in for ${emergencyContacts[0].name} before sending.` : 'Add a primary contact to send a check-in.'}</Text>
              </View>
            </View>

            <View style={s.section}>
              <Text accessibilityRole="header" style={s.heading}>Companion access</Text>
              <TouchableOpacity style={[s.card, s.row, s.primary]} accessibilityRole="button" onPress={() => state.setUserRole('family_member')}>
                <View style={[s.tile, { backgroundColor: '#FFFFFF20' }]}><Users size={21} color="white" /></View>
                <View style={s.stack}><Text style={[s.value, { color: 'white' }]}>Switch to family member mode</Text>
                  <Text style={[s.label, { color: contrast ? 'white' : '#CBE3D6' }]}>Open the caregiver dashboard and family alerts</Text></View>
                <ChevronRight size={18} color="white" />
              </TouchableOpacity>
            </View>
            <TouchableOpacity accessibilityRole="button" style={[s.card, s.button, s.danger]} onPress={() => open('signout')}>
              <LogOut size={18} color={c.red} /><Text style={[s.actionText, { color: c.red }]}>Sign out</Text>
            </TouchableOpacity>
            <Text style={[s.label, { textAlign: 'center' }]}>Triple-tap anywhere on the screen to trigger Emergency SOS.</Text>
            <JourneyFooter dark={dark} contrast={contrast} fontScale={fontScale} />
          </>}
        </ScrollView>
      </KeyboardAvoidingView>
      {!detail && !!notice && <TouchableOpacity accessibilityRole="button" accessibilityHint="Dismiss message"
        onPress={() => setNotice('')} style={{ padding: 10 }}><Text accessibilityLiveRegion="polite" style={s.feedback}>{notice}</Text></TouchableOpacity>}
    </SafeAreaView>
  );
}
