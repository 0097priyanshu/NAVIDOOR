import { SupportedLanguageCode, VoiceBackendStatus, LanguageMeta } from '../types';
import Constants from 'expo-constants';
import { Platform, NativeModules } from 'react-native';

const VOICE_SESSION_ID = `navidoor_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
export const getVoiceSessionId = () => VOICE_SESSION_ID;

/**
 * Dynamically resolves the host PC IP address in real-time from the active Metro bundler session.
 * Works seamlessly across Home Wi-Fi, Mobile Hotspot, Office LAN, and USB tethering
 * with zero hardcoded IP addresses.
 */
const getDynamicHost = (): string | null => {
  // 1. Live React Native Script URL (exact IP the device used to fetch the bundle)
  const scriptURL = NativeModules.SourceCode?.scriptURL;
  if (scriptURL) {
    const match = scriptURL.match(/^https?:\/\/([^:/]+)/);
    if (match && match[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
      return match[1];
    }
  }

  // 2. Expo Metro hostUri / debuggerHost
  const hostUri = Constants.expoConfig?.hostUri || (Constants.manifest as any)?.debuggerHost || (Constants as any)?.manifest2?.extra?.expoClient?.hostUri;
  if (hostUri) {
    const rawHost = hostUri.split(':')[0];
    if (rawHost && rawHost !== 'localhost' && rawHost !== '127.0.0.1') {
      return rawHost;
    }
  }

  // 3. Expo Linking URI
  if (Constants.linkingUri) {
    const match = Constants.linkingUri.match(/^exp:\/\/([^:/]+)/);
    if (match && match[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
      return match[1];
    }
  }

  // 4. Web browser hostname
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hostname) {
    const webHost = window.location.hostname;
    if (webHost && webHost !== 'localhost' && webHost !== '127.0.0.1') {
      return webHost;
    }
  }

  return null;
};

const getCandidateBackendUrls = (): string[] => {
  const list: string[] = [];
  const dynamicHost = getDynamicHost();

  if (dynamicHost) {
    list.push(`http://${dynamicHost}:5001`);
  }

  // Android Emulator loopback
  if (Platform.OS === 'android') {
    list.push('http://10.0.2.2:5001');
  }

  // Localhost fallbacks for Web/Simulators
  list.push('http://localhost:5001');
  list.push('http://127.0.0.1:5001');

  return Array.from(new Set(list));
};

let activeBackendUrl = getCandidateBackendUrls()[0];
let lastVerifiedAt = 0;

export async function discoverBackendUrl(forceRefresh = false): Promise<string> {
  if (!forceRefresh && lastVerifiedAt > 0 && Date.now() - lastVerifiedAt < 30000) {
    return activeBackendUrl;
  }
  const candidates = getCandidateBackendUrls();
  for (const url of candidates) {
    try {
      const pingRes = await fetchWithTimeout(`${url}/api/ping`, {}, 1500);
      if (pingRes.ok) {
        activeBackendUrl = url;
        lastVerifiedAt = Date.now();
        return activeBackendUrl;
      }
      if (pingRes.status === 404) {
        const res = await fetchWithTimeout(`${url}/api/health`, {}, 2500);
        if (res.ok) {
          activeBackendUrl = url;
          lastVerifiedAt = Date.now();
          console.log('[VoiceAssistantBackend] Verified reachable Backend URL:', activeBackendUrl);
          return activeBackendUrl;
        }
      }
    } catch (e) {}
  }

  const defaultFallback = Platform.OS === 'web' 
    ? candidates[0] 
    : (candidates.find(u => !u.includes('localhost') && !u.includes('127.0.0.1')) || candidates[0]);
  
  activeBackendUrl = defaultFallback;
  console.log('[VoiceAssistantBackend] Backend URL selected:', activeBackendUrl);
  return activeBackendUrl;
}

discoverBackendUrl();

export const BACKEND_URL = activeBackendUrl;
export const getBackendUrl = () => activeBackendUrl;

// Hermes-compatible fetch helper with 60s timeout for LLM inference
const fetchWithTimeout = async (url: string, options: any = {}, timeoutMs = 60000): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timer);
    return res;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
};

export const SUPPORTED_LANGUAGES_META: LanguageMeta[] = [
  { code: 'en', name: 'English', nativeName: 'English (US)', flag: '🇬🇧', whisperLang: 'en' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिंदी', flag: '🇮🇳', whisperLang: 'hi' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', flag: '🇮🇳', whisperLang: 'mr' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', flag: '🇮🇳', whisperLang: 'gu' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', flag: '🇮🇳', whisperLang: 'pa' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', flag: '🇮🇳', whisperLang: 'bn' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', flag: '🇮🇳', whisperLang: 'ta' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', flag: '🇮🇳', whisperLang: 'te' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', flag: '🇮🇳', whisperLang: 'kn' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', flag: '🇮🇳', whisperLang: 'ml' }
];

export async function checkVoiceBackendStatus(): Promise<VoiceBackendStatus> {
  try {
    const baseUrl = await discoverBackendUrl();
    const res = await fetchWithTimeout(`${baseUrl}/api/health`, {}, 3000);
    if (!res.ok) throw new Error('Backend healthcheck failed');
    const data = await res.json();
    return {
      online: true,
      whisperEngine: data.whisperEngine && data.whisperEngine.includes('native') ? 'whisper.cpp' : 'simulated',
      activeLanguage: 'en',
      supportedLanguages: SUPPORTED_LANGUAGES_META.map((l) => l.code)
    };
  } catch (err) {
    return {
      online: false,
      whisperEngine: 'simulated',
      activeLanguage: 'en',
      supportedLanguages: SUPPORTED_LANGUAGES_META.map((l) => l.code)
    };
  }
}

export async function requestTranslation(text: string, targetLanguage: SupportedLanguageCode): Promise<string> {
  try {
    const baseUrl = await discoverBackendUrl();
    const res = await fetchWithTimeout(`${baseUrl}/api/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, targetLanguage })
    }, 5000);
    if (!res.ok) return text;
    const data = await res.json();
    return data.translatedText || text;
  } catch (err) {
    return text;
  }
}

export async function queryAIAssistant(query: string, language: SupportedLanguageCode = 'en', context = {}): Promise<{ answer: string; intent?: any }> {
  try {
    const baseUrl = await discoverBackendUrl();
    console.log(`[AI] Sending query to ${baseUrl}/api/chat: "${query}"`);
    
    const res = await fetchWithTimeout(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, language, context, sessionId: VOICE_SESSION_ID })
    }, 60000);
    
    if (!res.ok) {
      const errorText = await res.text();
      console.error('[AI] /api/chat failed:', res.status, errorText);
      throw new Error(`AI backend returned HTTP ${res.status}: ${errorText}`);
    }

    const data = await res.json();
    if (!data.answer || !data.answer.trim()) {
      throw new Error('AI backend returned an empty answer');
    }

    console.log('[AI] Received real LLM answer:', data.answer);
    return {
      answer: data.answer.trim(),
      intent: data.intent || null
    };
  } catch (err: any) {
    console.error('[AI Assistant Query Error]:', err.message || err);
    throw err;
  }
}

export const requestAIChat = queryAIAssistant;

const uploadFormDataXHR = (url: string, formData: FormData, timeoutMs = 20000): Promise<any> => {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = timeoutMs;
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch (e) {
          resolve({ transcription: xhr.responseText });
        }
      } else {
        const error: any = new Error(`Server returned HTTP ${xhr.status}: ${xhr.responseText}`);
        error.status = xhr.status;
        error.responseBody = xhr.responseText;
        reject(error);
      }
    };
    xhr.onerror = () => reject(new Error('Network error uploading audio file'));
    xhr.ontimeout = () => reject(new Error('Audio upload request timed out'));
    xhr.send(formData as any);
  });
};

export async function requestWhisperSTT(audioBlob: Blob | null, languageCode: SupportedLanguageCode = 'en', sourceUri: string = 'device_mic'): Promise<string | null> {
  try {
    const baseUrl = await discoverBackendUrl();
    const formData = new FormData();
    formData.append('language', languageCode);
    formData.append('sourceUri', sourceUri);

    if (Platform.OS !== 'web' && sourceUri && sourceUri !== 'device_mic' && sourceUri !== 'mic_recording') {
      const filename = sourceUri.split('/').pop() || 'real_microphone_recording.m4a';
      const ext = filename.includes('.') ? filename.split('.').pop() : 'm4a';
      const mimeType = ext === 'wav' ? 'audio/wav' : (ext === 'mp4' || ext === 'm4a') ? 'audio/m4a' : 'audio/3gpp';

      console.log(`[VoiceAssistantBackend] Native Mobile Upload (${ext}): ${sourceUri}`);
      formData.append('audio', {
        uri: sourceUri,
        name: `real_microphone_recording.${ext}`,
        type: mimeType
      } as any);
    } else if (audioBlob) {
      console.log(`[VoiceAssistantBackend] Web Audio Blob Upload (${audioBlob.size} bytes)`);
      formData.append('audio', audioBlob, 'real_microphone_recording.wav');
    } else {
      console.warn('[VoiceAssistantBackend] No audio blob or URI available to upload.');
      return null;
    }

    console.log(`[VOICE][STT] Request: POST ${baseUrl}/api/stt language=${languageCode} source=${sourceUri} bytes=${audioBlob?.size || 'native-uri'}`);

    // Whisper may take longer than 20s on a CPU, especially on its first run.
    const data = await uploadFormDataXHR(`${baseUrl}/api/stt`, formData, 90000);
    console.log(`[VOICE][STT] Response: success=${Boolean(data.success)} transcript="${data.transcription || ''}"`);
    return data.transcription || null;
  } catch (err) {
    if ((err as any)?.status === 422) {
      console.warn(`[VOICE][STT] HTTP 422 response body: ${(err as any).responseBody}`);
    } else {
      console.error('[VOICE][STT] Request failed:', err, (err as any)?.responseBody || '');
    }
    return null;
  }
}

// AI4Bharat IndicF5 Neural TTS: calls backend /api/tts and returns raw audio ArrayBuffer
export async function requestIndicF5TTS(text: string, languageCode: SupportedLanguageCode = 'en'): Promise<ArrayBuffer | null> {
  try {
    const baseUrl = await discoverBackendUrl();
    const res = await fetchWithTimeout(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language: languageCode })
    }, 15000);
    
    if (!res.ok) {
      console.warn('[VoiceAssistantBackend] /api/tts response status:', res.status);
      return null;
    }
    const audioBuffer = await res.arrayBuffer();
    console.log(`[VoiceAssistantBackend] IndicF5 TTS audio received: ${audioBuffer.byteLength} bytes`);
    return audioBuffer;
  } catch (err) {
    console.warn('[VoiceAssistantBackend] requestIndicF5TTS error:', err);
    return null;
  }
}

