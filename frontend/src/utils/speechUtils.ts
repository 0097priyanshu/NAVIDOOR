import * as Speech from 'expo-speech';
import { createAudioPlayer } from 'expo-audio';
import { requestVoiceAudio } from '../services/voiceAssistantBackend';
import { Platform } from 'react-native';
import { SupportedLanguageCode } from '../types';

let currentUtterance: SpeechSynthesisUtterance | null = null;
export type SpeechCompletionEvent = 'done' | 'error' | 'stopped';
type SpeechCompletionHandler = (event: SpeechCompletionEvent, speechId: number) => void;
const speechCompletionHandlers = new Set<SpeechCompletionHandler>();
let nextSpeechId = 0;
let activeSpeechId = 0;
let criticalSpeechId = 0;
export const isCriticalSpeechActive = () => activeSpeechId !== 0 && activeSpeechId === criticalSpeechId;
export const getActiveSpeechId = () => activeSpeechId;

export const setSpeechCompletionHandler = (handler: SpeechCompletionHandler | null) => {
	speechCompletionHandlers.clear();
	if (handler) speechCompletionHandlers.add(handler);
};

export const addSpeechCompletionListener = (handler: SpeechCompletionHandler) => {
	speechCompletionHandlers.add(handler);
	return () => speechCompletionHandlers.delete(handler);
};

const notifySpeechCompletion = (speechId: number, event: SpeechCompletionEvent) => {
	if (speechId !== activeSpeechId) return;
	activeSpeechId = 0;
	console.log(`[VOICE] TTS ${event === 'done' ? 'onDone' : event === 'stopped' ? 'onStopped' : 'onError'}`);
	for (const handler of speechCompletionHandlers) {
		try { handler(event, speechId); } catch (error) { console.error('[VOICE] TTS completion listener failed:', error); }
	}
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

let cancelPlayback: (() => void) | undefined;

async function playVoice(audio: string, id: number, rate: number) {
  let uri = 'data:audio/wav;base64,' + audio;
  let cleanup = () => {};
  if (Platform.OS !== 'web') {
    const fs = await import('expo-file-system/legacy');
    uri = fs.cacheDirectory + 'voice-' + id + '.wav';
    cleanup = () => { void fs.deleteAsync(uri, { idempotent: true }).catch(() => {}); };
    await fs.writeAsStringAsync(uri, audio, { encoding: fs.EncodingType.Base64 });
  }
  if (id !== activeSpeechId) { cleanup(); return false; }
  return new Promise<boolean>((resolve) => {
    let player: ReturnType<typeof createAudioPlayer> | undefined;
    const release = () => {
      clearTimeout(timer);
      if (cancelPlayback === release) cancelPlayback = undefined;
      player?.remove();
      cleanup();
      resolve(false);
    };
    // Audio focus loss can prevent didJustFinish. Never leave the voice loop stuck.
    let playing = false;
    let timer = setTimeout(release, 2000);
    cancelPlayback = release;
    try {
      player = createAudioPlayer(uri);
      player.addListener('playbackStatusUpdate', status => {
        if (cancelPlayback !== release) return;
        if (!playing && (status.playing || status.didJustFinish)) {
          playing = true;
          clearTimeout(timer);
          timer = setTimeout(() => {
            release();
            notifySpeechCompletion(id, 'error');
          }, (Math.max(5, status.duration || 45) / Math.max(rate, 0.25) + 5) * 1000);
          resolve(true);
        }
        if (status.didJustFinish) {
          release();
          notifySpeechCompletion(id, 'done');
        }
      });
      player.setPlaybackRate(rate);
      player.play();
    } catch { release(); }
  });
}

export const speakAnnouncement = async (
  text: string, 
  options: { rate?: number; pitch?: number; interrupt?: boolean; critical?: boolean; languageCode?: SupportedLanguageCode; audioBase64?: string } = {}
) => {
  if (isCriticalSpeechActive() && !options.critical) return;
  const spokenText = normalizeSpeechText(text);
  const speechId = ++nextSpeechId;
  activeSpeechId = speechId;
  if (options.critical) criticalSpeechId = speechId;
  const { rate = 1.0, pitch = 1.0, interrupt = true, languageCode = 'en' } = options;
  const targetLang = LANG_CODE_MAP[languageCode] || 'en-US';
  cancelPlayback?.();
  // SOS and critical hazards must never wait for a network round trip.
  if (!options.critical && (options.audioBase64 || typeof requestVoiceAudio === "function")) {
    if (interrupt) {
      if (Platform.OS === 'web') window.speechSynthesis?.cancel();
      else Speech.stop();
    }
    try {
      const audio = options.audioBase64 || await requestVoiceAudio(spokenText, languageCode);
      if (audio && await playVoice(audio, speechId, rate)) return speechId;
    } catch {
      // Device speech remains available offline or if the player cannot start.
    }
    if (speechId !== activeSpeechId) return speechId;
  }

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
      currentUtterance.onend = () => notifySpeechCompletion(speechId, 'done');
      currentUtterance.onerror = () => notifySpeechCompletion(speechId, 'error');

      try {
        window.speechSynthesis.speak(currentUtterance);
      } catch (error) {
        notifySpeechCompletion(speechId, 'error');
      }
      return speechId;
    } else {
      notifySpeechCompletion(speechId, 'error');
      return speechId;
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

      if (speechId !== activeSpeechId) return speechId;
      Speech.speak(spokenText, {
        rate: effectiveRate,
        pitch,
        language: targetLang,
        voice: match ? match.identifier : undefined,
        onDone: () => notifySpeechCompletion(speechId, 'done'),
        onError: () => notifySpeechCompletion(speechId, 'error'),
        onStopped: () => notifySpeechCompletion(speechId, 'stopped'),
      });
      return speechId;
    } catch (e) {
      if (speechId !== activeSpeechId) return speechId;
      try {
        Speech.speak(spokenText, {
          rate: effectiveRate,
          pitch,
          language: targetLang,
          onDone: () => notifySpeechCompletion(speechId, 'done'),
          onError: () => notifySpeechCompletion(speechId, 'error'),
          onStopped: () => notifySpeechCompletion(speechId, 'stopped'),
        });
        return speechId;
      } catch (error) {
        notifySpeechCompletion(speechId, 'error');
        return speechId;
      }
    }
  }
};

export const stopSpeech = (force = false) => {
  if (!force && isCriticalSpeechActive()) return;
  activeSpeechId = 0;
  cancelPlayback?.();
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } else {
    Speech.stop();
  }
};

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
