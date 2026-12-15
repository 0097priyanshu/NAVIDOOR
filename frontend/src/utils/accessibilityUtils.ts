import { AccessibilityInfo, Platform } from 'react-native';

let lastAnnouncementText = '';
let lastAnnouncementAt = 0;

/**
 * Announces navigation updates, nearby matches, and status changes to Android TalkBack,
 * iOS VoiceOver, and web ARIA live regions while deduping identical rapid repeats.
 */
export function announceForScreenReader(message: string): void {
  const trimmed = String(message || '').replace(/\bNAVIDOOR\b/g, 'Navidoor').trim();
  if (!trimmed) return;

  const now = Date.now();
  if (trimmed === lastAnnouncementText && now - lastAnnouncementAt < 2500) {
    return;
  }
  lastAnnouncementText = trimmed;
  lastAnnouncementAt = now;

  try {
    AccessibilityInfo.announceForAccessibility(trimmed);
  } catch {
    // Ignore when AccessibilityInfo is unavailable in headless/test runtimes
  }

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    try {
      let liveEl = document.getElementById('navidoor-sr-live');
      if (!liveEl) {
        liveEl = document.createElement('div');
        liveEl.id = 'navidoor-sr-live';
        liveEl.setAttribute('aria-live', 'polite');
        liveEl.setAttribute('aria-atomic', 'true');
        Object.assign(liveEl.style, {
          position: 'absolute',
          width: '1px',
          height: '1px',
          overflow: 'hidden',
          clip: 'rect(0, 0, 0, 0)',
          whiteSpace: 'nowrap',
        });
        document.body?.appendChild(liveEl);
      }
      liveEl.textContent = '';
      setTimeout(() => {
        if (liveEl) liveEl.textContent = trimmed;
      }, 30);
    } catch {}
  }
}

export function subscribeScreenReaderStatus(onChange: (enabled: boolean) => void): () => void {
  let active = true;
  try {
    void AccessibilityInfo.isScreenReaderEnabled()
      .then((enabled) => {
        if (active) onChange(Boolean(enabled));
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', (enabled) => {
      if (active) onChange(Boolean(enabled));
    });
    return () => {
      active = false;
      sub.remove();
    };
  } catch {
    return () => {
      active = false;
    };
  }
}
