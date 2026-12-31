import type { EmergencyContact, MedicalProfileInfo, ThemeMode } from '../types';

export type AppearanceChoice = 'light' | 'dark' | 'auto';
export type SafetyFix = { lat: number; lon: number; timestamp: number };
export type SharingStatus = 'off' | 'waiting' | 'sent' | 'offline' | 'permission' | 'unavailable' | 'unpaired';
export const isContrast = (theme: ThemeMode) => theme === 'highContrastDark' || theme === 'highContrastAmber';

export function initials(value: string) {
  const words = value.trim().split(/\s+/);
  return [words[0], ...(words.length > 1 ? [words[words.length - 1]] : [])]
    .map(word => word.match(/^.\p{M}*/u)?.[0] || '').join('').toLocaleUpperCase();
}

export function cleanPhone(raw: string) {
  const phone = raw.replace(/[\s()\-]/g, '');
  return /^\+?[1-9]\d{9,14}$/.test(phone) ? phone : '';
}

export function contactNumber(raw: string) {
  const phone = cleanPhone(raw);
  if (!phone) return '';
  return phone.length === 10 ? '91' + phone : phone.replace(/^\+/, '');
}

export function primaryFirst(contacts: EmergencyContact[]) {
  const primary = contacts.find(c => c.isPrimary) ?? contacts[0];
  return contacts.length ? [primary, ...contacts.filter(c => c !== primary)]
    .map(c => ({ ...c, isPrimary: c === primary })) : [];
}

export function safetyReadiness(profile: {
  userName: string; userPhone: string; medicalProfile: MedicalProfileInfo;
  emergencyContacts: EmergencyContact[]; liveLocationSharing: boolean;
}) {
  const contacts = new Set(profile.emergencyContacts.map(c => contactNumber(c.phone)).filter(Boolean));
  const steps = [
    { key: 'personal', label: 'Complete your name and mobile number', done: !!profile.userName.trim() && !!cleanPhone(profile.userPhone) },
    { key: 'medical', label: 'Complete your medical ID', done: !!profile.medicalProfile.bloodGroup.trim() && !/^unknown$/i.test(profile.medicalProfile.bloodGroup) },
    { key: 'add', label: 'Add a primary emergency contact', done: contacts.size > 0 },
    { key: 'sharing', label: 'Review live location sharing', done: profile.liveLocationSharing },
    { key: 'add', label: 'Add a backup contact', done: contacts.size > 1 },
  ] as const;
  return { total: steps.length, done: steps.filter(step => step.done).length, next: steps.find(step => !step.done) };
}

export function isFreshFix(fix: SafetyFix | null, now = Date.now()): fix is SafetyFix {
  return !!fix && Number.isFinite(fix.lat) && Number.isFinite(fix.lon) && Number.isFinite(fix.timestamp) &&
    Math.abs(fix.lat) <= 90 && Math.abs(fix.lon) <= 180 &&
    (fix.lat !== 0 || fix.lon !== 0) && now >= fix.timestamp && now - fix.timestamp <= 30000;
}

export function whatsappUrl(name: string, contact: EmergencyContact, fix: SafetyFix) {
  const number = contactNumber(contact.phone);
  if (!number || !isFreshFix(fix)) return null;
  const message = [
    name.trim() ? `Location check-in from ${name.trim()}` : 'Location check-in',
    new Date(fix.timestamp).toLocaleString(),
    `https://maps.google.com/?q=${fix.lat},${fix.lon}`,
  ].join('\n');
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function emergencyWhatsappUrl({
  userName,
  userPhone,
  contact,
  fix,
  address,
  context,
  triggerSource,
  medicalProfile,
  timestamp,
}: {
  userName: string;
  userPhone?: string;
  contact: EmergencyContact;
  fix?: SafetyFix | null;
  address?: string | null;
  context?: string;
  triggerSource?: string;
  medicalProfile?: MedicalProfileInfo | null;
  timestamp?: string;
}) {
  const number = contactNumber(contact.phone);
  if (!number) return null;

  const hasValidCoords = !!fix && Number.isFinite(fix.lat) && Number.isFinite(fix.lon) &&
    Math.abs(fix.lat) <= 90 && Math.abs(fix.lon) <= 180 && (fix.lat !== 0 || fix.lon !== 0);

  const lines = [
    'EMERGENCY SOS ALERT - NAVIDOOR',
    `User: ${userName.trim() || 'NAVIDOOR User'}`,
    ...(userPhone?.trim() ? [`Phone: ${userPhone.trim()}`] : []),
    ...(triggerSource ? [`Trigger: ${triggerSource.replace(/_/g, ' ')}`] : []),
    ...(context?.trim() ? [`Context: ${context.trim()}`] : []),
  ];

  if (medicalProfile?.bloodGroup?.trim()) {
    lines.push(`Blood Group: ${medicalProfile.bloodGroup.trim()}`);
  }
  if (medicalProfile?.allergies?.length) {
    lines.push(`Allergies: ${medicalProfile.allergies.join(', ')}`);
  }

  if (hasValidCoords && fix) {
    lines.push(`GPS: ${fix.lat.toFixed(6)}, ${fix.lon.toFixed(6)}`);
    if (address?.trim()) lines.push(`Area: ${address.trim()}`);
    lines.push(`Google Maps: https://maps.google.com/?q=${fix.lat},${fix.lon}`);
  } else {
    lines.push('GPS: Location unavailable at trigger time');
  }

  lines.push(`Time: ${timestamp ? new Date(timestamp).toLocaleString() : new Date().toLocaleString()}`);
  lines.push('Please contact me or emergency services immediately.');

  return `https://wa.me/${number}?text=${encodeURIComponent(lines.join('\n'))}`;
}
