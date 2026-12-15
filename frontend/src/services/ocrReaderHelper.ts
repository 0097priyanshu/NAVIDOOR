import { FontScale, OCRLine } from '../types';

// Expo applies JPEG quality on native. The web canvas also limits capture width.
export const OCR_CAPTURE = {
  glance: { quality: 0.65, maxWidth: 1280 },
  deep: { quality: 0.8, maxWidth: 1920 },
} as const;

/**
 * Splits scanned OCR text into clean, ordered sentences/chunks suitable for
 * step-by-step screen reader and voice navigation.
 * Supports Latin punctuation (. ! ?), Indic danda (। ॥), and line breaks.
 */
export function splitIntoReadableChunks(rawText: string, _lines?: OCRLine[]): string[] {
  const cleaned = (rawText || '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const rawLines = cleaned
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const line of rawLines) {
    // Split long multi-sentence paragraphs on sentence boundaries while keeping abbreviations intact enough
    const parts = line
      .split(/(?<=[.!?।॥])\s+/)
      .map((part) => part.trim())
      .filter(Boolean);

    for (const part of parts) {
      const previous = chunks[chunks.length - 1];
      // A lowercase continuation of unpunctuated prose is a soft line break.
      // Preserve independent labels, numbers and headings as separate steps.
      if (part === parts[0] && previous && /[a-z,]$/.test(previous) &&
          /^[a-z]/.test(part) && previous.includes(' ')) {
        chunks[chunks.length - 1] = previous + ' ' + part;
      } else {
        chunks.push(part);
      }
    }
  }

  return chunks;
}

export function getAccessibleFontMultiplier(scale: FontScale): number {
  switch (scale) {
    case 'extraLarge':
      return 1.32;
    case 'large':
      return 1.16;
    case 'normal':
    default:
      return 1.0;
  }
}
