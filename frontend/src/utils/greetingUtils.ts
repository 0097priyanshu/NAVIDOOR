import type { SupportedLanguageCode } from '../types';

export type DayPeriod = 'morning' | 'afternoon' | 'evening';

export function getDayPeriod(date: Date = new Date()): DayPeriod {
  const hour = date.getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

export function getTimeGreeting(date: Date = new Date()): string {
  const period = getDayPeriod(date);
  if (period === 'morning') return 'Good morning';
  if (period === 'afternoon') return 'Good afternoon';
  return 'Good evening';
}

export function buildPersonalizedGreeting(
  userName?: string,
  langCode: SupportedLanguageCode = 'en',
  date: Date = new Date(),
  includeWelcome = true,
): string {
  const period = getDayPeriod(date);
  const cleanName = String(userName || '').trim();
  const firstName = cleanName ? cleanName.split(/\s+/)[0] : '';

  if (langCode === 'hi') {
    const hiPrefix =
      period === 'morning' ? 'सुप्रभात' : period === 'afternoon' ? 'शुभ दोपहर' : 'शुभ संध्या';
    const base = firstName ? `${hiPrefix}, ${firstName}।` : `${hiPrefix}।`;
    return includeWelcome ? `${base} नवीडोर में आपका स्वागत है।` : base;
  }

  if (langCode === 'mr') {
    const mrPrefix =
      period === 'morning' ? 'शुभ सकाळ' : period === 'afternoon' ? 'शुभ दुपार' : 'शुभ संध्याकाळ';
    const base = firstName ? `${mrPrefix}, ${firstName}.` : `${mrPrefix}.`;
    return includeWelcome ? `${base} नवीडोअर मध्ये आपले स्वागत आहे.` : base;
  }

  const enPrefix = getTimeGreeting(date);
  const base = firstName ? `${enPrefix}, ${firstName}.` : `${enPrefix}.`;
  return includeWelcome ? `${base} Welcome to Navidoor.` : base;
}
