import { Platform } from 'react-native';
import { isCriticalSpeechActive, stopSpeech } from '../utils/speechUtils';
import { collectFinalSpeechTranscript, waitForSpeechRecognitionEnd } from './voiceTranscription';

export interface VoiceRecordingResult {
  blob: Blob | null;
  uri: string | null;
  liveTranscript: string;
  speechDetected: boolean;
  durationMs: number;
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
  private recordingEpoch = 0;
  private finishing: Promise<VoiceRecordingResult> | null = null;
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
  private recordingStartedAt: number = 0;
  private speechDetected: boolean = false;
  private vadSamples: number[] = [];
  private vadStartedAt: number = 0;
  private noiseFloorDb: number = -55;
  private speechThresholdDb: number = -45;
  private lastSpeechAt: number = 0;
  private autoStopTimer: any = null;
  private autoStopInProgress: boolean = false;

  private resetVad(): void {
    this.vadSamples = [];
    this.vadStartedAt = 0;
    this.noiseFloorDb = -55;
    this.speechThresholdDb = -45;
    this.lastSpeechAt = 0;
    this.autoStopInProgress = false;
    if (this.autoStopTimer) clearTimeout(this.autoStopTimer);
    this.autoStopTimer = null;
  }

  private observeMetering(value: number | null, now: number): boolean {
    if (value === null || !Number.isFinite(value) || value <= -159 || value > 0) return false;
    if (!this.vadStartedAt) this.vadStartedAt = now;
    const elapsed = now - this.vadStartedAt;
    if (elapsed <= 500) {
      this.vadSamples.push(value);
      const sorted = [...this.vadSamples].sort((a, b) => a - b);
      this.noiseFloorDb = sorted[Math.floor((sorted.length - 1) * 0.5)] ?? -55;
      // Avoid calibrating above the user's voice if they begin speaking immediately.
      this.speechThresholdDb = Math.min(-30, this.noiseFloorDb + 10);
      if (elapsed >= 480) console.log(`[VOICE] VAD calibrated: noiseFloor=${this.noiseFloorDb.toFixed(1)}dB threshold=${this.speechThresholdDb.toFixed(1)}dB`);
      return false;
    }
    if (value > this.speechThresholdDb) {
      if (!this.speechDetected) console.log(`[VOICE] Speech detected: ${new Date(now).toISOString()} | metering=${value.toFixed(1)}dB noiseFloor=${this.noiseFloorDb.toFixed(1)}dB threshold=${this.speechThresholdDb.toFixed(1)}dB`);
      this.speechDetected = true;
      this.lastSpeechAt = now;
      return true;
    }
    return false;
  }

  private finalizeAutomatically(reason: 'silence' | 'max-length' | 'interrupted'): void {
    if (this.autoStopInProgress || !this.isRecording) return;
    this.autoStopInProgress = true;
    const callback = this.onAutoResultCallback;
    this.onAutoResultCallback = null;
    console.log(`[VOICE] Auto-stop reason=${reason} noiseFloor=${this.noiseFloorDb.toFixed(1)}dB threshold=${this.speechThresholdDb.toFixed(1)}dB speechDetected=${this.speechDetected} timeSinceLastSpeech=${this.lastSpeechAt ? Date.now() - this.lastSpeechAt : 'n/a'}ms`);
    void this.stopRecording(reason).then(result => {
      // An interrupted recording may contain only part of a command. Never submit it.
      callback?.(reason === 'interrupted'
        ? { blob: null, uri: null, liveTranscript: '', speechDetected: false, durationMs: result.durationMs }
        : result);
    }).catch((error) => {
      console.error('[VOICE] Auto-stop finalization error:', error);
      callback?.({ blob: null, uri: null, liveTranscript: '', speechDetected: false, durationMs: Date.now() - this.recordingStartedAt });
    });
  }

  private armMaxRecordingTimer(): void {
    if (this.onAutoResultCallback) {
      if (this.autoStopTimer) clearTimeout(this.autoStopTimer);
      this.autoStopTimer = setTimeout(() => this.finalizeAutomatically('max-length'), 20000);
    }
  }

  async requestMicrophonePermission(epoch = this.recordingEpoch): Promise<boolean> {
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
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              channelCount: 1,
            }
          });
          if (epoch !== this.recordingEpoch || isCriticalSpeechActive()) {
            stream.getTracks().forEach(track => track.stop());
            return false;
          }
          this.activeStream = stream;
        }
        console.log('MIC PERMISSION: GRANTED (Web MediaDevices)');
        return true;
      } catch (e) {
        console.log('MIC PERMISSION: DENIED (Web MediaDevices)', e);
        return false;
      }
    }

    return false;
  }

  async startRecording(langCode: string = 'en', onAutoResult?: (result: VoiceRecordingResult) => void, preferBackend = false): Promise<boolean> {
    const epoch = ++this.recordingEpoch;
    if (this.finishing) await this.finishing.catch(() => {});
    if (epoch !== this.recordingEpoch || isCriticalSpeechActive()) return false;
    stopSpeech();

    const hasPerm = await this.requestMicrophonePermission(epoch);
    if (epoch !== this.recordingEpoch || isCriticalSpeechActive()) return false;
    if (!hasPerm) {
      console.warn('[VoiceRecordingService] Cannot start recording: Permission denied');
      return false;
    }

    this.activeLangCode = langCode;
    this.recordingStartedAt = Date.now();
    this.resetVad();
    this.speechDetected = false;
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
                  shouldRouteThroughEarpiece: false,
                });
                console.log('[VoiceRecordingService] Configured expo-audio setAudioModeAsync (allowsRecording: true)');
              }
            } catch (modeErr) {
              console.warn('[VoiceRecordingService] expo-audio setAudioModeAsync note:', modeErr);
            }

            if (epoch !== this.recordingEpoch || isCriticalSpeechActive()) return false;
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
            const meteredOptions = { ...options, ...options[Platform.OS], isMeteringEnabled: true };

            if (this.recording) {
              try { await this.recording.stop(); } catch (e) {}
              this.recording = null;
            }

            const recorder = new AudioRecorder(meteredOptions);
            if (typeof recorder.prepareToRecordAsync === 'function') {
              await recorder.prepareToRecordAsync(meteredOptions);
            }
            if (epoch !== this.recordingEpoch || isCriticalSpeechActive()) {
              try { await recorder.stop(); } catch {}
              recorder.release?.();
              return false;
            }
            recorder.record();
            this.recording = recorder;
            this.armMaxRecordingTimer();
            const startedAt = Date.now();
            this.mobileStatusInterval = setInterval(() => {
              if (!this.isRecording || !this.recording) return;
              try {
                const status = typeof this.recording.getStatus === 'function'
                  ? this.recording.getStatus()
                  : null;
                const now = Date.now();
                const metering = typeof status?.metering === 'number' ? status.metering : null;
                if (status?.mediaServicesDidReset || (status?.isRecording === false && now - startedAt > 500)) {
                  this.finalizeAutomatically('interrupted');
                  return;
                }
                if (this.observeMetering(metering, now)) return;
                if (this.speechDetected && this.lastSpeechAt && now - this.lastSpeechAt >= 1050) this.finalizeAutomatically('silence');
              } catch (error) {
                this.finalizeAutomatically('interrupted');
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

            const processMobileStatus = (status: any) => {
              if (!this.isRecording || !status) return;
              const now = Date.now();
              const metering = typeof status.metering === 'number' ? status.metering : null;
              if (!this.observeMetering(metering, now) && this.speechDetected && this.lastSpeechAt && now - this.lastSpeechAt >= 1050) this.finalizeAutomatically('silence');
            };

            const { recording } = await Audio.Recording.createAsync(
              customOptions,
              processMobileStatus,
              100
            );
            if (epoch !== this.recordingEpoch || isCriticalSpeechActive()) {
              await recording.stopAndUnloadAsync();
              return false;
            }
            this.recording = recording;
            this.armMaxRecordingTimer();

            if (this.mobileStatusInterval) clearInterval(this.mobileStatusInterval);
            this.mobileStatusInterval = setInterval(async () => {
              if (this.recording && typeof this.recording.getStatusAsync === 'function') {
                try {
                  const st = await this.recording.getStatusAsync();
                  processMobileStatus(st);
                } catch (e) {}
              }
            }, 120);

            return true;
          }
        } catch (err) {
          if (epoch !== this.recordingEpoch) return false;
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
        if (!this.activeStream?.active) return false;
        for (const track of this.activeStream.getAudioTracks()) {
          track.onended = () => {
            if (epoch === this.recordingEpoch) this.finalizeAutomatically('interrupted');
          };
        }
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass) {
          this.audioCtx = new AudioContextClass();
          this.audioSampleRate = this.audioCtx.sampleRate || 44100;
          if (this.audioCtx.state === 'suspended') {
            try { await this.audioCtx.resume(); } catch (e) {}
          }
          if (epoch !== this.recordingEpoch) return false;
          this.sourceNode = this.audioCtx.createMediaStreamSource(this.activeStream);
          this.scriptNode = this.audioCtx.createScriptProcessor(4096, 1, 1);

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

              const now = Date.now();
              const db = rms > 0 ? 20 * Math.log10(rms) : null;
              if (!this.observeMetering(db, now) && this.speechDetected && this.lastSpeechAt && now - this.lastSpeechAt >= 1050) this.finalizeAutomatically('silence');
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
      if (SpeechRecognition && !(preferBackend && this.scriptNode)) {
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

          const currentRecognition = this.speechRecognition;
          this.speechRecognition.onresult = (event: any) => {
            if (this.speechRecognition && this.speechRecognition !== currentRecognition) return;
            const transcript = collectFinalSpeechTranscript(event.results);
            if (transcript) {
              this.lastLiveTranscript = transcript;
              this.speechDetected = true;
            }
          };

          this.speechRecognition.start();
        } catch {
          this.speechRecognition = null;
          this.speechRecognitionEndPromise = null;
        }
      }
      if (!this.speechRecognition && !this.scriptNode && this.mediaRecorder?.state !== 'recording') {
        await this.stopRecording();
        return false;
      }
      this.armMaxRecordingTimer();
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

  async stopRecording(stopReason: 'silence' | 'max-length' | 'interrupted' | 'manual' = 'manual'): Promise<VoiceRecordingResult> {
    this.recordingEpoch++;
    if (!this.finishing) {
      this.finishing = this.finalizeRecording(stopReason).finally(() => { this.finishing = null; });
    }
    return this.finishing;
  }

  private async finalizeRecording(stopReason: string): Promise<VoiceRecordingResult> {
    const durationMs = this.recordingStartedAt ? Date.now() - this.recordingStartedAt : 0;
    console.log(`[VOICE] Recording stopped: reason=${stopReason} duration=${durationMs}ms speechDetected=${this.speechDetected} noiseFloor=${this.noiseFloorDb.toFixed(1)}dB threshold=${this.speechThresholdDb.toFixed(1)}dB timeSinceLastSpeech=${this.lastSpeechAt ? Date.now() - this.lastSpeechAt : 'n/a'}ms`);
    this.isRecording = false;
    this.onAutoResultCallback = null;
    if (this.autoStopTimer) clearTimeout(this.autoStopTimer);
    this.autoStopTimer = null;

    if (this.mobileStatusInterval) {
      clearInterval(this.mobileStatusInterval);
      this.mobileStatusInterval = null;
    }

    if (this.speechRecognition) {
      const recognition = this.speechRecognition;
      this.speechRecognition = null;
      try { recognition.stop(); } catch (e) {}
      await waitForSpeechRecognitionEnd(this.speechRecognitionEndPromise);
      recognition.onresult = null;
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
      } catch (err) {
        console.warn('[VoiceRecordingService] Mobile stop recording error:', err);
      } finally {
        this.recording.release?.();
        this.recording = null;
        await getExpoAudio()?.setAudioModeAsync?.({
          allowsRecording: false, playsInSilentMode: true, shouldRouteThroughEarpiece: false,
        }).catch(() => {});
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

    const bytes = blob?.size || 0;

    return {
      blob,
      uri: recordedUri,
      liveTranscript,
      speechDetected: this.speechDetected,
      durationMs,
    };
  }

  getRecordingStatus(): boolean {
    return this.isRecording;
  }
}

export const voiceRecordingService = new VoiceRecordingService();
