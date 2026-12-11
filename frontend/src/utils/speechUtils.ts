import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import { SupportedLanguageCode } from '../types';

let currentUtterance: SpeechSynthesisUtterance | null = null;
let currentAudioElement: HTMLAudioElement | null = null;
type SpeechCompletionHandler = (event: 'done' | 'error' | 'stopped') => void;
let speechCompletionHandler: SpeechCompletionHandler | null = null;

export const setSpeechCompletionHandler = (handler: SpeechCompletionHandler | null) => {
  speechCompletionHandler = handler;
};

/** Unlocks Web Speech API inside a user gesture handler for mobile Chrome / iOS Safari. */
export const unlockWebSpeech = () => {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      const prime = new SpeechSynthesisUtterance('');
      prime.volume = 0;
      window.speechSynthesis.speak(prime);
    } catch {}
  }
};

const LANG_CODE_MAP: Record<SupportedLanguageCode, string> = {
  en: 'en-US',
  hi: 'hi-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  pa: 'pa-IN',
  bn: 'bn-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
};

/** Ensures brand & acronym formatting is pronounced smoothly by mobile/web TTS engines. */
export function normalizeSpeechText(text: string): string {
  return String(text || '').replace(/\bNAVIDOOR\b/g, 'Navidoor');
}

export const speakAnnouncement = async (
  text: string, 
  options: { rate?: number; pitch?: number; interrupt?: boolean; languageCode?: SupportedLanguageCode } = {}
) => {
  const spokenText = normalizeSpeechText(text);
  const { rate = 1.0, pitch = 1.0, interrupt = true, languageCode = 'en' } = options;
  const targetLang = LANG_CODE_MAP[languageCode] || 'en-US';

  // Normalize speech rate for iOS AVSpeechSynthesizer (0.5 is normal speed on iOS)
  const effectiveRate = Platform.OS === 'ios' ? rate * 0.5 : rate;

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (interrupt && window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
      }

      currentUtterance = new SpeechSynthesisUtterance(spokenText);
      currentUtterance.rate = rate;
      currentUtterance.pitch = pitch;
      currentUtterance.lang = targetLang;

      const voices = window.speechSynthesis.getVoices();
      if (voices && voices.length > 0) {
        const prefix = targetLang.split('-')[0].toLowerCase();
        const match = voices.find(v => v.lang.toLowerCase().startsWith(prefix) || v.lang.toLowerCase().includes(prefix));
        if (match) {
          currentUtterance.voice = match;
        }

      }
      currentUtterance.onend = () => speechCompletionHandler?.('done');
      currentUtterance.onerror = () => speechCompletionHandler?.('error');

      window.speechSynthesis.speak(currentUtterance);
    }
  } else {
    // Mobile Native (iOS & Android)
    if (interrupt) {
      Speech.stop();
    }
    
    // Ensure iOS plays in silent mode without being muted by iOS physical silent switch
    try {
      const { setAudioModeAsync } = require('expo-audio');
      if (setAudioModeAsync) {
        await setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: false,
          shouldRouteThroughEarpiece: false,
        });
      }
    } catch (err) {}

    try {
      const voices = await Speech.getAvailableVoicesAsync();
      const prefix = targetLang.split('-')[0].toLowerCase();
      const match = voices.find(v => v.language.toLowerCase().startsWith(prefix) || v.language.toLowerCase().includes(prefix));

      Speech.speak(spokenText, {
        rate: effectiveRate,
        pitch,
        language: targetLang,
        voice: match ? match.identifier : undefined,
        onDone: () => speechCompletionHandler?.('done'),
        onError: () => speechCompletionHandler?.('error'),
        onStopped: () => speechCompletionHandler?.('stopped'),
      });
    } catch (e) {
      Speech.speak(spokenText, {
        rate: effectiveRate,
        pitch,
        language: targetLang,
        onDone: () => speechCompletionHandler?.('done'),
        onError: () => speechCompletionHandler?.('error'),
        onStopped: () => speechCompletionHandler?.('stopped'),
      });
    }
  }
};

export const stopSpeech = () => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } else {
    Speech.stop();
  }
};

// Plays synthetic web audio spatial chimes for distance & hazard alerts
export const playObstacleBeep = (frequency: number = 880, durationMs: number = 180) => {
  if (typeof window !== 'undefined' && (window.AudioContext || (window as any).webkitAudioContext)) {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.value = frequency;

      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + durationMs / 1000);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + durationMs / 1000);
    } catch (e) {
      // Audio context fallback silent
    }
  }
};
