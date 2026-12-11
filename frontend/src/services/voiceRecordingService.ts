import { Platform } from 'react-native';
import { stopSpeech } from '../utils/speechUtils';
import { collectFinalSpeechTranscript, waitForSpeechRecognitionEnd } from './voiceTranscription';

export interface VoiceRecordingResult {
  blob: Blob | null;
  uri: string | null;
  liveTranscript: string;
}

const LANG_BCP47_MAP: Record<string, string> = {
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

export function getExpoAudio(): any {
  if (Platform.OS === 'web') return null;

  // 1. Try modern expo-audio first (Expo SDK 57+)
  try {
    const expoAudio = require('expo-audio');
    let AudioModule: any = null;
    try {
      AudioModule = require('expo-audio/build/AudioModule').default;
    } catch (e) {}

    const Recorder = (AudioModule && AudioModule.AudioRecorder) || expoAudio.AudioRecorder || (expoAudio.default && expoAudio.default.AudioRecorder);
    if (expoAudio && (expoAudio.requestRecordingPermissionsAsync || Recorder)) {
      return {
        isExpoAudio: true,
        getPermissionsAsync: expoAudio.getRecordingPermissionsAsync,
        requestPermissionsAsync: expoAudio.requestRecordingPermissionsAsync,
        setAudioModeAsync: expoAudio.setAudioModeAsync,
        AudioRecorder: Recorder,
        RecordingPresets: expoAudio.RecordingPresets,
        expoAudio,
      };
    }
  } catch (e) {}

  return null;
}

export class VoiceRecordingService {
  private recording: any = null;
  private isRecording: boolean = false;
  private speechRecognition: any = null;
  private speechRecognitionEndPromise: Promise<void> | null = null;
  private lastLiveTranscript: string = '';
  private onAutoResultCallback: ((result: VoiceRecordingResult) => void) | null = null;
  private mobileStatusInterval: any = null;

  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private activeStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private pcmSamples: Float32Array[] = [];
  private audioSampleRate: number = 44100;

  private activeLangCode: string = 'en';

  async requestMicrophonePermission(): Promise<boolean> {
    console.log('[VoiceRecordingService]: Requesting microphone permission...');

    // 1. Native Mobile (iOS & Android)
    if (Platform.OS !== 'web') {
      const Audio = getExpoAudio();
      if (Audio) {
        try {
          const { status, granted } = await Audio.getPermissionsAsync();
          console.log('[VoiceRecordingService] Current Mobile Mic Status:', status);
          if (granted) {
            console.log('MIC PERMISSION: GRANTED');
            return true;
          }
          console.log('[VoiceRecordingService] Triggering native mobile microphone permission dialog...');
          const response = await Audio.requestPermissionsAsync();
          console.log(`MIC PERMISSION: ${response.granted ? 'GRANTED' : 'DENIED'} (Status: ${response.status})`);
          return response.granted;
        } catch (err) {
          console.warn('[VoiceRecordingService] Mobile Audio permission request error:', err);
          return false;
        }
      }
    }

    // 2. Web Browser (HTML5 MediaDevices)
    if (Platform.OS === 'web' && typeof window !== 'undefined' && navigator && navigator.mediaDevices) {
      try {
        if (!this.activeStream || !this.activeStream.active) {
          this.activeStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              channelCount: 1,
            }
          });
        }
        console.log('MIC PERMISSION: GRANTED (Web MediaDevices)');
        return true;
      } catch (e) {
        console.log('MIC PERMISSION: DENIED (Web MediaDevices)', e);
        return false;
      }
    }

    return true;
  }

  async startRecording(langCode: string = 'en', onAutoResult?: (result: VoiceRecordingResult) => void): Promise<boolean> {
    stopSpeech();

    const hasPerm = await this.requestMicrophonePermission();
    if (!hasPerm) {
      console.warn('[VoiceRecordingService] Cannot start recording: Permission denied');
      return false;
    }

    this.activeLangCode = langCode;
    this.lastLiveTranscript = '';
    this.isRecording = true;
    this.audioChunks = [];
    this.pcmSamples = [];
    this.onAutoResultCallback = onAutoResult || null;

    console.log(`[VOICE] Recording started: ${new Date().toISOString()}`);

    // 1. NATIVE MOBILE RECORDING (iOS & Android via expo-audio or expo-av)
    if (Platform.OS !== 'web') {
      const Audio = getExpoAudio();
      if (Audio) {
        try {
          if (Audio.isExpoAudio) {
            const { AudioRecorder, RecordingPresets, expoAudio, setAudioModeAsync } = Audio;

            // Configure audio mode for iOS recording permission on Expo SDK 57 (expo-audio)
            try {
              const setMode = setAudioModeAsync || (expoAudio && expoAudio.setAudioModeAsync);
              if (typeof setMode === 'function') {
                await setMode({
                  allowsRecording: true,
                  playsInSilentMode: true,
                  shouldPlayInBackground: false,
                  shouldRouteThroughEarpiece: true,
                });
                console.log('[VoiceRecordingService] Configured expo-audio setAudioModeAsync (allowsRecording: true)');
              }
            } catch (modeErr) {
              console.warn('[VoiceRecordingService] expo-audio setAudioModeAsync note:', modeErr);
            }

            if (!AudioRecorder) {
              throw new Error('AudioRecorder constructor unavailable on expo-audio module');
            }

            const presets = RecordingPresets || (expoAudio && expoAudio.RecordingPresets) || {};
            const options = presets.HIGH_QUALITY || {
              extension: '.m4a',
              sampleRate: 44100,
              numberOfChannels: 2,
              bitRate: 128000,
              android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
            };
            const meteredOptions = { ...options, isMeteringEnabled: true };

            if (this.recording) {
              try { await this.recording.stop(); } catch (e) {}
              this.recording = null;
            }

            const recorder = new AudioRecorder(meteredOptions);
            if (typeof recorder.prepareToRecordAsync === 'function') {
              await recorder.prepareToRecordAsync();
            }
            recorder.record();
            this.recording = recorder;
            let hasSpoken = false;
            let lastSpeechAt = Date.now();
            const recordingStartedAt = Date.now();
            let lastMeteringLogAt = 0;
            this.mobileStatusInterval = setInterval(() => {
              if (!this.isRecording || !this.recording) return;
              try {
                const status = typeof this.recording.getStatus === 'function'
                  ? this.recording.getStatus()
                  : null;
                const now = Date.now();
                const metering = typeof status?.metering === 'number' ? status.metering : null;
                if (now - lastMeteringLogAt >= 2000) {
                  console.log(`[VoiceRecordingService] Recorder status: recording=${Boolean(status?.isRecording)} metering=${metering ?? 'unavailable'} uri=${this.recording.uri || 'pending'}`);
                  lastMeteringLogAt = now;
                }
                // Android handset input often peaks below -45 dBFS; use a
                // lower threshold so ordinary conversational speech is seen.
                if (metering !== null && metering > -55) {
                  if (!hasSpoken) console.log(`[VOICE] Mobile speech detected (dB: ${metering.toFixed(1)})`);
                  hasSpoken = true;
                  lastSpeechAt = now;
                } else if ((hasSpoken && now - lastSpeechAt >= 1800) || (!hasSpoken && now - recordingStartedAt >= 10000)) {
                  const callback = this.onAutoResultCallback;
                  this.onAutoResultCallback = null;
                  if (this.mobileStatusInterval) clearInterval(this.mobileStatusInterval);
                  this.mobileStatusInterval = null;
                  if (callback) {
                    console.log(`[VOICE] Finalizing mobile recording (${hasSpoken ? 'silence after speech' : '10s no-speech fallback'})`);
                    void this.stopRecording().then(callback).catch((error) => {
                      console.error('[VoiceRecordingService] Failed to finalize recording:', error);
                      callback({ blob: null, uri: null, liveTranscript: this.lastLiveTranscript });
                    });
                  }
                }
              } catch (error) {
                // Some platform builds do not expose metering; retain manual stop in that case.
              }
            }, 120);
            console.log('[VoiceRecordingService] Mobile expo-audio recording active');
            return true;
          } else if (Audio.Recording) {
            if (typeof Audio.setAudioModeAsync === 'function') {
              await Audio.setAudioModeAsync({
                allowsRecordingIOS: true,
                playsInSilentModeIOS: true,
                staysActiveInBackground: false,
                shouldDuckAndroid: true,
                playThroughEarpieceAndroid: true,
              });
            }

            if (this.recording) {
              try { await this.recording.stopAndUnloadAsync(); } catch (e) {}
              this.recording = null;
            }

            const customOptions = {
              ...Audio.RecordingOptionsPresets.HIGH_QUALITY,
              isMeteringEnabled: true,
              android: {
                ...Audio.RecordingOptionsPresets.HIGH_QUALITY?.android,
                meteringEnabled: true,
              },
              ios: {
                ...Audio.RecordingOptionsPresets.HIGH_QUALITY?.ios,
                meteringEnabled: true,
              },
            };

            let hasSpokenMobile = false;
            let lastSpeechTimeMobile = Date.now();
            const recordingStartTimeMobile = Date.now();

            const processMobileStatus = (status: any) => {
              if (!this.isRecording || !status) return;

              const metering = typeof status.metering === 'number' ? status.metering : -160;
              const currentDuration = Date.now() - recordingStartTimeMobile;

              // Metering ranges from -160 (silence) to 0 (max dB).
              if (metering > -45) {
                if (!hasSpokenMobile) {
                  hasSpokenMobile = true;
                  console.log(`[VOICE] Mobile speech detected (dB: ${metering.toFixed(1)}): ${new Date().toISOString()}`);
                }
                lastSpeechTimeMobile = Date.now();
              } else if (hasSpokenMobile && currentDuration > 2000 && Date.now() - lastSpeechTimeMobile > 1800) {
                // 1.8s of silence after speech -> auto stop & process
                console.log(`[VOICE] Mobile silence detected after speech (${currentDuration}ms total), auto-stopping...`);
                hasSpokenMobile = false;
                if (this.mobileStatusInterval) {
                  clearInterval(this.mobileStatusInterval);
                  this.mobileStatusInterval = null;
                }
                if (this.onAutoResultCallback) {
                  const cb = this.onAutoResultCallback;
                  this.onAutoResultCallback = null;
                  this.stopRecording().then((res) => {
                    cb(res);
                  });
                }
              } else if (!hasSpokenMobile && currentDuration > 10000) {
                // 10.0s total safety timeout with no speech on Mobile -> auto stop
                console.log(`[VOICE FAILURE] reason=recording duration timeout (no speech detected after ${currentDuration}ms)`);
                if (this.mobileStatusInterval) {
                  clearInterval(this.mobileStatusInterval);
                  this.mobileStatusInterval = null;
                }
                if (this.onAutoResultCallback) {
                  const cb = this.onAutoResultCallback;
                  this.onAutoResultCallback = null;
                  this.stopRecording().then((res) => {
                    cb(res);
                  });
                }
              }
            };

            const { recording } = await Audio.Recording.createAsync(
              customOptions,
              processMobileStatus,
              100
            );
            this.recording = recording;

            if (this.mobileStatusInterval) clearInterval(this.mobileStatusInterval);
            this.mobileStatusInterval = setInterval(async () => {
              if (this.recording && typeof this.recording.getStatusAsync === 'function') {
                try {
                  const st = await this.recording.getStatusAsync();
                  processMobileStatus(st);
                } catch (e) {}
              }
            }, 120);

            console.log('[VoiceRecordingService] Mobile Audio recording active with VAD metering:', this.recording.getURI());
            return true;
          }
        } catch (err) {
          console.error('[VoiceRecordingService] Mobile Audio start error:', err);
          this.isRecording = false;
          return false;
        }
      } else {
        console.warn('[VoiceRecordingService] Mobile Audio module is NOT available on this native device');
        this.isRecording = false;
        return false;
      }
    }

    // 2. WEB BROWSER RECORDING (HTML5 MediaRecorder & PCM WAV Generator with VAD)
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        if (!this.activeStream || !this.activeStream.active) {
          this.activeStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              channelCount: 1,
            }
          });
        }

        let hasSpoken = false;
        let lastSpeechTime = Date.now();

        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass) {
          this.audioCtx = new AudioContextClass();
          this.audioSampleRate = this.audioCtx.sampleRate || 44100;
          if (this.audioCtx.state === 'suspended') {
            try { await this.audioCtx.resume(); } catch (e) {}
          }
          this.sourceNode = this.audioCtx.createMediaStreamSource(this.activeStream);
          this.scriptNode = this.audioCtx.createScriptProcessor(4096, 1, 1);

          const webRecStart = Date.now();
          this.scriptNode.onaudioprocess = (e) => {
            if (this.isRecording) {
              const input = e.inputBuffer.getChannelData(0);
              this.pcmSamples.push(new Float32Array(input));

              // Compute RMS volume for Voice Activity Detection (VAD)
              let sum = 0;
              for (let i = 0; i < input.length; i++) {
                sum += input[i] * input[i];
              }
              const rms = Math.sqrt(sum / input.length);

              const webRecDuration = Date.now() - webRecStart;
              if (rms > 0.010) {
                if (!hasSpoken) {
                  hasSpoken = true;
                  console.log(`[VOICE] Speech detected: ${new Date().toISOString()}`);
                }
                lastSpeechTime = Date.now();
              } else if (hasSpoken && webRecDuration > 2000 && Date.now() - lastSpeechTime > 1800) {
                // 1.8s of silence detected after speech -> auto finalize
                hasSpoken = false;
                console.log(`[VOICE] Silence detected after speech (${webRecDuration}ms total), auto-stopping...`);
                if (this.onAutoResultCallback) {
                  const cb = this.onAutoResultCallback;
                  this.onAutoResultCallback = null;
                  this.stopRecording().then((res) => {
                    cb(res);
                  });
                }
              }
            }
          };

          this.sourceNode.connect(this.scriptNode);
          this.scriptNode.connect(this.audioCtx.destination);
          console.log(`[VoiceRecordingService] Web AudioContext PCM VAD listener active (${this.audioSampleRate}Hz)`);
        }

        this.mediaRecorder = new MediaRecorder(this.activeStream);
        this.mediaRecorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            this.audioChunks.push(event.data);
          }
        };
        this.mediaRecorder.start(100);
        console.log('[VoiceRecordingService] Web MediaRecorder started.');
      } catch (err) {
        console.warn('[VoiceRecordingService] Web MediaRecorder error:', err);
      }

      // Web SpeechRecognition for instant live transcript
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        try {
          if (this.speechRecognition) {
            try { this.speechRecognition.abort(); } catch (e) {}
          }
          this.speechRecognition = new SpeechRecognition();
          this.speechRecognitionEndPromise = new Promise<void>((resolve) => {
            this.speechRecognition.onend = resolve;
          });
          this.speechRecognition.continuous = false;
          this.speechRecognition.interimResults = true;
          this.speechRecognition.lang = LANG_BCP47_MAP[langCode] || 'en-US';

          this.speechRecognition.onresult = (event: any) => {
            const transcript = collectFinalSpeechTranscript(event.results);
            if (transcript) {
              this.lastLiveTranscript = transcript;
              console.log(`[VOICE] Speech detected: ${new Date().toISOString()} | "${this.lastLiveTranscript}"`);
            }
          };

          this.speechRecognition.start();
        } catch (e) {}
      }
    }
    return true;
  }

  private buildWavFromPcm(samples: Float32Array[], inputSampleRate: number = 44100, targetSampleRate: number = 16000): Blob {
    let totalInputSamples = 0;
    for (const chunk of samples) {
      totalInputSamples += chunk.length;
    }
    if (totalInputSamples === 0) {
      return new Blob([], { type: 'audio/wav' });
    }

    const merged = new Float32Array(totalInputSamples);
    let offset = 0;
    for (const chunk of samples) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    let outputSamples: Float32Array;
    if (inputSampleRate !== targetSampleRate && inputSampleRate > 0) {
      const ratio = inputSampleRate / targetSampleRate;
      const newLength = Math.round(totalInputSamples / ratio);
      outputSamples = new Float32Array(newLength);
      for (let i = 0; i < newLength; i++) {
        const srcIdx = i * ratio;
        const index = Math.floor(srcIdx);
        const decimal = srcIdx - index;
        const current = merged[index] || 0;
        const next = merged[index + 1] !== undefined ? merged[index + 1] : current;
        outputSamples[i] = current + decimal * (next - current);
      }
    } else {
      outputSamples = merged;
    }

    const numSamples = outputSamples.length;
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);

    this.writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    this.writeString(view, 8, 'WAVE');

    this.writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, targetSampleRate, true);
    view.setUint32(28, targetSampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);

    this.writeString(view, 36, 'data');
    view.setUint32(40, numSamples * 2, true);

    let pcmOffset = 44;
    for (let i = 0; i < numSamples; i++) {
      const s = Math.max(-1, Math.min(1, outputSamples[i]));
      view.setInt16(pcmOffset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      pcmOffset += 2;
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }

  private writeString(view: DataView, offset: number, string: string) {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  }

  async stopRecording(): Promise<VoiceRecordingResult> {
    console.log(`[VOICE] Recording stopped: ${new Date().toISOString()}`);
    this.isRecording = false;
    this.onAutoResultCallback = null;

    if (this.mobileStatusInterval) {
      clearInterval(this.mobileStatusInterval);
      this.mobileStatusInterval = null;
    }

    if (this.speechRecognition) {
      const recognition = this.speechRecognition;
      this.speechRecognition = null;
      try { recognition.stop(); } catch (e) {}
      await waitForSpeechRecognitionEnd(this.speechRecognitionEndPromise);
      this.speechRecognitionEndPromise = null;
    }
    const liveTranscript = this.lastLiveTranscript;
    this.lastLiveTranscript = '';

    let blob: Blob | null = null;
    let recordedUri: string | null = null;

    // 1. NATIVE MOBILE CLEANUP (iOS & Android)
    if (Platform.OS !== 'web' && this.recording) {
      try {
        if (typeof this.recording.stop === 'function') {
          await this.recording.stop();
          recordedUri = this.recording.uri || null;
        } else if (typeof this.recording.stopAndUnloadAsync === 'function') {
          recordedUri = this.recording.getURI ? this.recording.getURI() : null;
          await this.recording.stopAndUnloadAsync();
          if (!recordedUri && this.recording.getURI) {
            recordedUri = this.recording.getURI();
          }
        }
        if (recordedUri) {
          console.log(`SOURCE AUDIO URI: ${recordedUri}`);
        }
      } catch (err) {
        console.warn('[VoiceRecordingService] Mobile stop recording error:', err);
      } finally {
        this.recording = null;
      }
    }

    // 2. WEB BROWSER CLEANUP (HTML5)
    if (Platform.OS === 'web') {
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        try {
          await new Promise<void>((resolve) => {
            if (!this.mediaRecorder) return resolve();
            this.mediaRecorder.onstop = () => resolve();
            this.mediaRecorder.stop();
            setTimeout(resolve, 300);
          });
        } catch (e) {}
      }

      if (this.pcmSamples && this.pcmSamples.length > 0) {
        blob = this.buildWavFromPcm(this.pcmSamples, this.audioSampleRate, 16000);
        console.log(`[VoiceRecordingService] Built PCM WAV Blob (${blob ? blob.size : 0} bytes) from ${this.pcmSamples.length} chunks.`);
        this.pcmSamples = [];
      }

      if ((!blob || blob.size <= 44) && this.audioChunks && this.audioChunks.length > 0) {
        const mimeType = this.mediaRecorder?.mimeType || 'audio/webm';
        blob = new Blob(this.audioChunks, { type: mimeType });
        console.log(`[VoiceRecordingService] Built MediaRecorder Blob (${blob.size} bytes, ${mimeType}).`);
        this.audioChunks = [];
      }

      if (this.sourceNode) {
        try { this.sourceNode.disconnect(); } catch (e) {}
        this.sourceNode = null;
      }
      if (this.scriptNode) {
        try { this.scriptNode.disconnect(); } catch (e) {}
        this.scriptNode = null;
      }
      if (this.audioCtx) {
        try { this.audioCtx.close(); } catch (e) {}
        this.audioCtx = null;
      }
    }

    if (this.activeStream) {
      try { this.activeStream.getTracks().forEach((t) => t.stop()); } catch (e) {}
      this.activeStream = null;
    }

    return { blob, uri: recordedUri, liveTranscript };
  }

  getRecordingStatus(): boolean {
    return this.isRecording;
  }
}

export const voiceRecordingService = new VoiceRecordingService();
