import React, { useEffect, useRef, useState } from 'react';
import { Linking, Text, TextInput, TouchableOpacity, View, type TextInputProps } from 'react-native';
import { Mic, Phone, Trash2 } from 'lucide-react-native';
import { useNavidoorStore } from '../../store/useNavidoorStore';
import { cleanPhone, contactNumber } from '../../services/profile';
import { voiceRecordingService, type VoiceRecordingResult } from '../../services/voiceRecordingService';
import { requestWhisperSTT } from '../../services/voiceAssistantBackend';
import { resolveRecordingTranscript } from '../../services/voiceTranscription';
import { recordingFailure, voiceMessages } from '../../utils/translations';
import type { ProfileTheme } from './profileStyles';

export type Detail = 'personal' | 'medical' | 'add' | 'contact' | 'signout' | 'sharing' | 'sos';
export const detailTitles: Record<Detail, string> = {
  personal: 'Personal details', medical: 'Emergency medical ID', add: 'Add contact',
  contact: 'Contact details', signout: 'Sign out', sharing: 'Live location', sos: 'Emergency SOS',
};

function Field({ theme, label, ...props }: TextInputProps & { theme: ProfileTheme; label: string }) {
  const { c, styles: s } = theme;
  return (
    <View style={s.section}>
      <Text style={s.small}>{label}</Text>
      <TextInput accessibilityLabel={label} style={s.field} placeholderTextColor={c.muted}
        maxLength={100} selectionColor={c.green} {...props} />
    </View>
  );
}

const asList = (value: string) => value.split(',').map(item => item.trim()).filter(Boolean);

export function ProfileDetails({ theme, detail, contactId, back, done }: {
  theme: ProfileTheme;
  detail: Detail;
  contactId?: string;
  back: () => void;
  done: (message: string) => void;
}) {
  const { styles: s, c } = theme;
  const state = useNavidoorStore();
  const { medicalProfile: medical, activeLanguageCode: language, emergencyContacts, isSosModalOpen } = state;
  const [name, setName] = useState(detail === 'personal' ? state.userName : '');
  const [phone, setPhone] = useState(detail === 'personal' ? state.userPhone : '');
  const [relation, setRelation] = useState('');
  const [blood, setBlood] = useState(medical.bloodGroup);
  const [allergies, setAllergies] = useState(medical.allergies.join(', '));
  const [physician, setPhysician] = useState(medical.primaryPhysician || '');
  const [conditions, setConditions] = useState(medical.chronicConditions.join(', '));
  const [notes, setNotes] = useState(medical.notes || '');
  const [error, setError] = useState('');
  const [remove, setRemove] = useState(false);
  const [mic, setMic] = useState<'idle' | 'listening' | 'thinking'>('idle');
  const generation = useRef(0);
  const listening = useRef(false);
  const contact = emergencyContacts.find(item => item.id === contactId);

  useEffect(() => {
    if (isSosModalOpen) setMic('idle');
    return () => {
      generation.current++;
      if (listening.current) void voiceRecordingService.stopRecording().catch(() => {});
      listening.current = false;
    };
  }, [isSosModalOpen]);

  // Dictation is a draft. Only the Save button can change this profile.
  const dictate = async () => {
    const id = ++generation.current;
    setError('');
    const submit = async (recording: VoiceRecordingResult) => {
      if (id !== generation.current) return;
      listening.current = false;
      setMic('thinking');
      try {
        const text = await resolveRecordingTranscript(recording, language, requestWhisperSTT);
        if (id !== generation.current) return;
        if (text) setName(text.replace(/^(my name is|i am|मेरा नाम|माझे नाव)\s+/i, '').trim());
        else setError(voiceMessages(language).empty);
      } catch (e) {
        if (id === generation.current) setError(recordingFailure(language, e));
      } finally {
        if (id === generation.current) setMic('idle');
      }
    };
    if (listening.current) {
      listening.current = false;
      setMic('thinking');
      try {
        await submit(await voiceRecordingService.stopRecording());
      } catch (e) {
        if (id === generation.current) { setMic('idle'); setError(recordingFailure(language, e)); }
      }
      return;
    }
    state.stopVoice();
    listening.current = true;
    setMic('listening');
    const started = await voiceRecordingService.startRecording(language, result => void submit(result)).catch(() => false);
    if (!started && id === generation.current) {
      listening.current = false;
      setMic('idle');
      setError(voiceMessages(language).mic);
    }
  };

  const save = () => {
    if (detail === 'medical') {
      state.updateMedicalProfile({
        bloodGroup: blood.trim(), allergies: asList(allergies), primaryPhysician: physician.trim(),
        chronicConditions: asList(conditions), notes: notes.trim(),
      });
      return done('Medical ID saved');
    }
    if (!name.trim()) return setError('Enter a name.');
    const number = cleanPhone(phone);
    if (!number && (phone.trim() || detail === 'add' || state.userPhone)) return setError('Enter a valid mobile number including the country code for international numbers.');
    if (detail === 'personal') {
      state.savePersonalDetails(name, number);
      return done('Personal details saved');
    }
    if (emergencyContacts.some(item => contactNumber(item.phone) === contactNumber(number))) {
      return setError('This phone number is already in your contacts.');
    }
    state.addEmergencyContact({ name: name.trim(), relation: relation.trim() || 'Family', phone: number });
    done('Emergency contact added');
  };

  return (
    <View style={[s.card, s.body]}>
      {(detail === 'personal' || detail === 'add') && <>
        <Field theme={theme} label="Full name" value={name} autoCapitalize="words" maxLength={70}
          editable={mic === 'idle'} onChangeText={setName} autoComplete={detail === 'personal' ? 'name' : 'off'} />
        {detail === 'personal' && (
          <TouchableOpacity style={s.button} accessibilityRole="button" onPress={dictate} disabled={mic === 'thinking'}>
            <Mic size={18} color={c.green} />
            <Text style={s.actionText}>{mic === 'idle' ? 'Dictate name' : mic === 'listening' ? 'Finish recording' : 'Transcribing…'}</Text>
          </TouchableOpacity>
        )}
        {detail === 'add' && <Field theme={theme} label="Relationship" value={relation} onChangeText={setRelation} />}
        <Field theme={theme} label="Mobile number" value={phone} keyboardType="phone-pad" maxLength={24}
          onChangeText={setPhone} autoComplete={detail === 'personal' ? 'tel' : 'off'} />
        {detail === 'personal' && !!state.userPhone && cleanPhone(phone) !== cleanPhone(state.userPhone) &&
          <Text style={s.label}>Changing your number stops family sharing. Pair again with your new number.</Text>}
      </>}
      {detail === 'medical' && <>
        <Text style={s.label}>Enter only details you know. Separate multiple entries with commas.</Text>
        <Field theme={theme} label="Blood group" value={blood} autoCapitalize="characters" maxLength={30} onChangeText={setBlood} />
        <Field theme={theme} label="Known allergies" value={allergies} onChangeText={setAllergies} multiline maxLength={400} />
        <Field theme={theme} label="Primary physician" value={physician} autoCapitalize="words" onChangeText={setPhysician} />
        <Field theme={theme} label="Chronic conditions" value={conditions} onChangeText={setConditions} multiline maxLength={400} />
        <Field theme={theme} label="Medical notes" value={notes} onChangeText={setNotes} multiline maxLength={600} />
      </>}
      {detail === 'contact' && contact && <>
        <Text style={s.title}>{contact.name}</Text>
        <Text selectable style={s.label}>{contact.relation} · {contact.phone}</Text>
        <Text style={[s.small, { color: contact.telegramLinked ? c.green : c.muted }]}>
          {contact.telegramLinked
            ? `Telegram Linked${contact.telegramUsername ? ` (@${contact.telegramUsername})` : ''}`
            : 'Telegram not linked · Link in Settings → Emergency Contacts'}
        </Text>
        {remove ? <>
          <Text style={s.value}>Remove this contact from your Safety ID?</Text>
          <TouchableOpacity style={[s.button, s.danger]} accessibilityRole="button" onPress={() => {
            state.deleteEmergencyContact(contact.id);
            done('Contact removed');
          }}><Text style={[s.actionText, { color: c.red }]}>Yes, remove contact</Text></TouchableOpacity>
        </> : <>
          <TouchableOpacity style={s.button} accessibilityRole="button" onPress={() =>
            Linking.openURL(`tel:${cleanPhone(contact.phone)}`).catch(() => setError('Could not open the dialer.'))}>
            <Phone size={18} color={c.green} /><Text style={s.actionText}>Call {contact.name}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.button, s.danger]} accessibilityRole="button" onPress={() => setRemove(true)}>
            <Trash2 size={18} color={c.red} /><Text style={[s.actionText, { color: c.red }]}>Remove contact</Text>
          </TouchableOpacity>
        </>}
      </>}
      {detail === 'signout' && <>
        <Text style={s.title}>Sign out of NAVIDOOR?</Text>
        <Text style={s.label}>This ends navigation and live sharing, clears your profile on this device and returns to role selection. Unsynced local details may be lost.</Text>
        <TouchableOpacity accessibilityRole="button" style={[s.button, s.danger]} onPress={state.signOut}>
          <Text style={[s.actionText, { color: c.red }]}>Yes, sign out</Text>
        </TouchableOpacity>
      </>}
      {detail === 'sos' && <>
        <Text style={s.title}>Trigger an emergency alert?</Text>
        <Text style={s.label}>You can also triple-tap anywhere to trigger SOS immediately. Delivery depends on connectivity.</Text>
        <TouchableOpacity accessibilityRole="button" style={[s.button, s.danger]} onPress={() => {
          back();
          state.triggerSosAlert({ source: 'profile_button' });
        }}><Text style={[s.actionText, { color: c.red }]}>Trigger emergency SOS</Text></TouchableOpacity>
      </>}
      {!!error && <Text accessibilityRole="alert" style={[s.label, { color: c.red }]}>{error}</Text>}
      {['personal', 'medical', 'add'].includes(detail) &&
        <TouchableOpacity style={[s.button, s.primary, mic !== 'idle' && { opacity: 0.5 }]}
          disabled={mic !== 'idle'} accessibilityRole="button" onPress={save}>
          <Text style={[s.actionText, { color: '#FFFFFF' }]}>{detail === 'add' ? 'Save contact' : 'Save changes'}</Text>
        </TouchableOpacity>}
      <TouchableOpacity style={s.button} accessibilityRole="button" onPress={back}>
        <Text style={s.actionText}>{detail === 'contact' && !remove ? 'Done' : 'Cancel'}</Text>
      </TouchableOpacity>
    </View>
  );
}
