import { Platform, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';

let hapticsEnabled = true;
let lastPulseAt = 0;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

function canPulseNow(minGapMs = 55): boolean {
  if (!hapticsEnabled) return false;
  const now = Date.now();
  if (now - lastPulseAt < minGapMs) return false;
  lastPulseAt = now;
  return true;
}

function vibrateNativeOrWeb(durationOrPattern: number | number[]): void {
  if (!hapticsEnabled) return;
  try {
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(durationOrPattern);
      }
      return;
    }
    Vibration.vibrate(durationOrPattern);
  } catch {
    // Vibration motor or permission unavailable
  }
}

export function triggerSelectionHaptic(): void {
  if (!canPulseNow(55)) return;
  vibrateNativeOrWeb(38);
  if (Platform.OS !== 'web') {
    try {
      void Haptics.selectionAsync();
    } catch {}
  }
}

export function triggerActionHaptic(): void {
  if (!canPulseNow(55)) return;
  vibrateNativeOrWeb(60);
  if (Platform.OS !== 'web') {
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
  }
}

export function triggerSuccessHaptic(): void {
  if (!canPulseNow(120)) return;
  vibrateNativeOrWeb([0, 70, 55, 110]);
  if (Platform.OS !== 'web') {
    try {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}
  }
}

export function triggerWarningHaptic(): void {
  if (!canPulseNow(120)) return;
  vibrateNativeOrWeb([0, 140, 80, 140]);
  if (Platform.OS !== 'web') {
    try {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } catch {}
  }
}

/**
 * Fires distinct directional tactile patterns so visually impaired users can
 * feel Left vs Right vs U-turn vs Straight without looking at the screen.
 */
export function triggerTurnHaptic(instruction: string): void {
  if (!canPulseNow(120)) return;
  const text = String(instruction || '').toLowerCase();
  try {
    if (/\bu-turn\b|उल्टा मुड़/i.test(text)) {
      if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      vibrateNativeOrWeb([0, 200, 90, 200]);
      return;
    }
    if (/\bleft\b|बाएं|बायें/i.test(text)) {
      if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      // 2 crisp pulses = Turn Left
      vibrateNativeOrWeb([0, 95, 85, 95]);
      return;
    }
    if (/\bright\b|दाएं|दाहिने/i.test(text)) {
      if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      // 3 quick pulses = Turn Right
      vibrateNativeOrWeb([0, 65, 65, 65, 65, 110]);
      return;
    }
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    vibrateNativeOrWeb(55);
  } catch {}
}

export function triggerArrivalHaptic(): void {
  if (!canPulseNow(150)) return;
  if (Platform.OS !== 'web') {
    try {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}
  }
  vibrateNativeOrWeb([0, 130, 80, 240]);
}

export function triggerRerouteHaptic(): void {
  if (!canPulseNow(150)) return;
  if (Platform.OS !== 'web') {
    try {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } catch {}
  }
  vibrateNativeOrWeb([0, 160, 90, 160]);
}

export function triggerTestVibrationPulse(): void {
  lastPulseAt = 0;
  vibrateNativeOrWeb([0, 80, 70, 120]);
  if (Platform.OS !== 'web') {
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch {}
  }
}

export function triggerMicHaptic(ready: boolean): void {
  if (!hapticsEnabled) return;
  vibrateNativeOrWeb(ready ? 45 : [0, 30, 40, 30]);
  if (Platform.OS === 'ios') {
    void Haptics.impactAsync(ready ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }
}
