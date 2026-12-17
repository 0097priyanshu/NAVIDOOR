/**
 * NAVIDOOR Frontend OCR Vision Service
 * Communicates with backend /api/ocr endpoints for real-time text reading,
 * category detection, and speech synthesis.
 */

import { readLocal } from './localOcr';
import { discoverBackendUrl, getBackendUrl } from './voiceAssistantBackend';
import { SupportedLanguageCode, OCRResult } from '../types';

class OCRVisionService {
  private isProcessing: boolean = false;
  private activeController: AbortController | null = null;
  private activeAbortKind: 'external' | 'timeout' | null = null;

  public get isBusy(): boolean {
    return this.isProcessing;
  }

  public cancelActiveScan(): boolean {
    if (!this.isProcessing || !this.activeController) {
      return false;
    }
    this.activeAbortKind = 'external';
    this.activeController.abort();
    return true;
  }

  private async resolveBaseUrl(): Promise<string> {
    try {
      return await discoverBackendUrl();
    } catch {
      return getBackendUrl();
    }
  }

  // A different client or a timed-out request can still own the Python lock.
  // Poll lightweight status instead of repeatedly uploading the same image.
  async waitForAvailableEngine(): Promise<boolean> {
    try {
      const url = await this.resolveBaseUrl();
      const deadline = Date.now() + 15000;
      while (Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 400));
        const response = await fetch(url + '/api/ocr/health', {
          signal: AbortSignal.timeout(2500),
          headers: { 'Cache-Control': 'no-cache' },
        });
        if (!response.ok) return false;
        const status = await response.json();
        if (!status.online) return false;
        if (!status.busy && !this.isProcessing) return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  async analyzeFrame(
    imageBase64: string,
    language: SupportedLanguageCode = 'en',
    mode: 'glance' | 'deep' = 'glance',
    categoryHint?: string,
    generateAudio: boolean = false,
    externalSignal?: AbortSignal,
    fastGlance: boolean = false,
    onDevice = false
  ): Promise<OCRResult> {
    if (this.isProcessing) {
      return {
        success: false,
        busy: true,
        text: '',
        lines: [],
        category: 'unknown',
        spokenSummary: '',
        error: 'Scan already in progress'
      };
    }

    // Match the Python payload ceiling before uploading large native photos.
    if (imageBase64.length > 8 * 1024 * 1024) {
      return {
        success: false, text: '', lines: [], category: 'unknown',
        spokenSummary: 'This image is too large to read. Try a lower camera resolution.',
        error: 'OCR image exceeds the 8 MB base64 limit',
      };
    }

    this.isProcessing = true;
    const timeoutController = new AbortController();
    this.activeController = timeoutController;
    this.activeAbortKind = null;
    const timeoutMs = 30000;
    const timer = setTimeout(() => {
      this.activeAbortKind = 'timeout';
      timeoutController.abort();
    }, timeoutMs);

    const onExternalAbort = () => {
      this.activeAbortKind = 'external';
      timeoutController.abort();
    };
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timer);
        this.activeController = null;
        this.isProcessing = false;
        return {
          success: false,
          busy: true,
          cancelled: true,
          text: '',
          lines: [],
          category: 'unknown',
          spokenSummary: '',
          error: 'Aborted'
        };
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      if (onDevice) return await readLocal(language, imageBase64, mode === 'deep', timeoutController.signal);
      const backendUrl = await this.resolveBaseUrl();
      const response = await fetch(`${backendUrl}/api/ocr/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: imageBase64,
          language,
          mode,
          categoryHint: categoryHint || null,
          generateAudio,
          fastGlance
        }),
        signal: timeoutController.signal
      });

      if (response.status === 429) {
        const busyData = await response.json().catch(() => ({}));
        return {
          success: false,
          busy: true,
          text: '',
          lines: [],
          category: 'unknown',
          spokenSummary: '',
          error: busyData.error || 'OCR engine busy'
        };
      }

      if (response.status === 503) {
        const errData = await response.json().catch(() => ({}));
        return {
          success: false,
          starting: Boolean(errData.starting),
          text: '',
          lines: [],
          category: 'unknown',
          spokenSummary:
            errData.spokenSummary || 'OCR engine is starting up. Please wait a few seconds and try again.',
          error: errData.error || 'OCR backend unavailable (503)',
        };
      }

      if ([400, 413, 415].includes(response.status)) {
        return { success: false, text: '', lines: [], category: 'unknown',
          spokenSummary: 'Unable to process this image. Retake the photo.', error: 'Invalid scan image' };
      }
      if (!response.ok) {
        throw new Error(`OCR backend error: ${response.status}`);
      }

      const result: OCRResult = await response.json();
      return result;
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        if (this.activeAbortKind === 'timeout') {
          return {
            success: false,
            timedOut: true,
            text: '',
            lines: [],
            category: 'unknown',
            spokenSummary: 'Text reading timed out. Please try again.',
            error: 'OCR scan timed out',
          };
        }
        return {
          success: false,
          busy: true,
          cancelled: true,
          text: '',
          lines: [],
          category: 'unknown',
          spokenSummary: '',
          error: 'OCR scan cancelled'
        };
      }
      console.warn('[OCRVisionService] Frame analysis failed:', err.message);
      return {
        success: false,
        text: '',
        lines: [],
        category: 'unknown',
        spokenSummary: 'Unable to complete the scan. Check the connection to the reading service.',
        error: err.message
      };
    } finally {
      clearTimeout(timer);
      if (this.activeController === timeoutController) {
        this.activeController = null;
        this.activeAbortKind = null;
      }
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
      this.isProcessing = false;
    }
  }

  async glanceScan(
    imageBase64: string,
    language: SupportedLanguageCode = 'en'
  ): Promise<OCRResult> {
    return this.analyzeFrame(imageBase64, language, 'glance');
  }

  async deepScan(
    imageBase64: string,
    language: SupportedLanguageCode = 'en',
    categoryHint?: string
  ): Promise<OCRResult> {
    return this.analyzeFrame(imageBase64, language, 'deep', categoryHint, false);
  }

  async readAloud(
    text: string,
    language: SupportedLanguageCode = 'en'
  ): Promise<{ success: boolean; audioBase64?: string; audioUrl?: string }> {
    try {
      const backendUrl = await this.resolveBaseUrl();
      const response = await fetch(`${backendUrl}/api/ocr/read-aloud`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language }),
        signal: AbortSignal.timeout(20000)
      });

      if (!response.ok) throw new Error(`Read aloud error: ${response.status}`);
      return await response.json();
    } catch (err: any) {
      console.warn('[OCRVisionService] readAloud error:', err.message);
      return { success: false };
    }
  }
}

export const ocrVisionService = new OCRVisionService();
