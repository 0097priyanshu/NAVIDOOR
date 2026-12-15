import type { VoiceRecordingResult } from './voiceRecordingService';
import type { SupportedLanguageCode } from '../types';

export async function resolveRecordingTranscript(
  recording: VoiceRecordingResult,
  language: SupportedLanguageCode,
  transcribe: (blob: Blob | null, language: SupportedLanguageCode, uri: string) => Promise<string | null>,
): Promise<string> {
  const live = recording.liveTranscript?.trim();
  if (live) return live;
  if (!recording.blob && !recording.uri) return '';
  const text = await transcribe(recording.blob, language, recording.uri || 'device_mic');
  return text?.trim() || '';
}

export interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0?: { transcript?: string };
}

export async function waitForSpeechRecognitionEnd(
  endPromise: Promise<void> | null,
  timeoutMs = 750,
): Promise<void> {
  if (!endPromise) return;

  let timeout: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    endPromise,
    new Promise<void>((resolve) => {
      timeout = setTimeout(resolve, timeoutMs);
    }),
  ]);
  if (timeout) clearTimeout(timeout);
}

export function collectFinalSpeechTranscript(
  results: ArrayLike<SpeechRecognitionResultLike>,
): string {
  const finalized: string[] = [];
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index];
    const transcript = result?.[0]?.transcript?.trim();
    if (result?.isFinal && transcript) finalized.push(transcript);
  }
  return finalized.join(' ').trim();
}
