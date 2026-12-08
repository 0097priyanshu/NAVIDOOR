/**
 * NAVIDOOR Continuous OCR Deduplication & Frame-Skip Utilities (Phase 2)
 * Keeps live continuous OCR low-latency and spam-free:
 * 1. Fast base64 frame signature check skips stationary/identical frames.
 * 2. Token-similarity + cooldown tracker avoids re-speaking the same sign repeatedly.
 */

export function computeFrameSignature(base64: string): string {
  if (!base64) return '';
  const len = base64.length;
  const sampleCount = 32;
  const step = Math.max(1, Math.floor(len / sampleCount));
  let sample = '';
  for (let i = 0; i < len && sample.length < sampleCount; i += step) {
    sample += base64[i];
  }
  return `${len}:${sample}`;
}

export function isFrameSignificantlyDifferent(
  prevSig: string | null,
  nextSig: string
): boolean {
  if (!prevSig || !nextSig) return true;
  const [prevLenStr, prevSample = ''] = prevSig.split(':');
  const [nextLenStr, nextSample = ''] = nextSig.split(':');
  const prevLen = Number(prevLenStr) || 1;
  const nextLen = Number(nextLenStr) || 1;

  // JPEG compressed size changes noticeably when camera moves or text enters view
  const lenRatioDiff = Math.abs(nextLen - prevLen) / Math.max(prevLen, 1);
  if (lenRatioDiff > 0.035) return true;

  const minLen = Math.min(prevSample.length, nextSample.length);
  if (minLen === 0) return true;

  let diffs = 0;
  for (let i = 0; i < minLen; i++) {
    if (prevSample[i] !== nextSample[i]) diffs++;
  }
  return diffs / minLen > 0.22;
}

export function normalizeOcrText(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function textSimilarity(a: string, b: string): number {
  const normA = normalizeOcrText(a);
  const normB = normalizeOcrText(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const tokensA = new Set(normA.split(' ').filter(Boolean));
  const tokensB = new Set(normB.split(' ').filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) intersection++;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export class OcrAnnouncementTracker {
  private lastNormalizedText: string = '';
  private lastAnnouncedAt: number = 0;
  private cooldownMs: number;

  constructor(cooldownMs: number = 9000) {
    this.cooldownMs = cooldownMs;
  }

  shouldAnnounce(rawText: string, spokenSummary: string, now: number = Date.now()): boolean {
    const candidate = normalizeOcrText(rawText || spokenSummary);
    if (candidate.length < 2) return false;

    if (this.lastNormalizedText) {
      const sim = textSimilarity(candidate, this.lastNormalizedText);
      const elapsed = now - this.lastAnnouncedAt;
      if (sim >= 0.78 && elapsed < this.cooldownMs) {
        return false;
      }
    }

    this.lastNormalizedText = candidate;
    this.lastAnnouncedAt = now;
    return true;
  }

  reset() {
    this.lastNormalizedText = '';
    this.lastAnnouncedAt = 0;
  }
}
