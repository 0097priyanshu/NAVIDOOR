import type { OCRResult } from '../types';

export const localLanguages = ['en', 'hi', 'mr'] as const;
export type LocalLanguage = typeof localLanguages[number];
export type LocalState = 'loading' | 'ready' | 'error';

export function supportsLocal(language: string): language is LocalLanguage {
  return localLanguages.some(code => code === language);
}

type Scan = (jpeg: string, deep: boolean, signal?: AbortSignal) => Promise<OCRResult>;
let session: { language: string; scan: Scan } | undefined;

export function registerLocal(language: string, scan: Scan) {
  session = { language, scan };
  return () => { if (session?.scan === scan) session = undefined; };
}

export function localFailure(message: string): OCRResult {
  return { success: false, text: '', lines: [], category: 'unknown', spokenSummary: message, error: message };
}

export function readLocal(language: string, jpeg: string, deep: boolean, signal?: AbortSignal) {
  if (session?.language !== language) return localFailure('Phone reader unavailable. Check the language and model status.');
  return session.scan(jpeg, deep, signal);
}
