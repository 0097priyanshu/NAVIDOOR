import { useEffect } from 'react';
import { AppState, DeviceEventEmitter, Platform } from 'react-native';
import { addSpeechCompletionListener, isCriticalSpeechActive } from '../utils/speechUtils';
import { useNavidoorStore } from '../store/useNavidoorStore';
import { continuousVisionManager } from '../services/continuousVisionManager';

const state = useNavidoorStore.getState;
export function canConverse(s: ReturnType<typeof state>) {
  return s.userRole === 'navidoor_user' && !s.isFirstTimeUser && !s.isProfileOpen &&
    !s.isSosModalOpen && !s.isCallConfirmOpen && !s.isFamilyCompanionOpen &&
    !s.isFamilyQrModalOpen && !s.isFamilyScannerModalOpen && !s.isDesignSystemOpen;
}

// One app-wide subscription also handles one-shot navigation questions.
export function connectVoiceLoop() {
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const foreground = () => AppState.currentState == null || AppState.currentState === 'active';

  function schedule(delay: number, once = false) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const s = state();
      if (disposed || !foreground() || !canConverse(s) || (!once && !s.isVoiceLoopActive) ||
          s.voiceState !== 'idle' || isCriticalSpeechActive() || continuousVisionManager.isSpeakingQueuedGuidance()) return;
      void s.startVoiceListening().catch(() => state().setVoiceLoopActive(false));
    }, delay);
  }

  // Expo Go cannot install MainActivity overrides. iOS and web use the visible Talk control.
  const hardware = Platform.OS === 'android' ?
    DeviceEventEmitter.addListener('NavidoorVolumePress', () => {
      const s = state();
      if (foreground() && canConverse(s) && !s.isVoiceLoopActive && !isCriticalSpeechActive() &&
          (s.voiceState === 'idle' || s.voiceState === 'speaking')) s.setVoiceLoopActive(true);
    }) : undefined;

  function deactivate() {
    clearTimeout(timer);
    if (state().isVoiceLoopActive) state().setVoiceLoopActive(false);
  }
  const app = AppState.addEventListener('change', status => {
    if (status === 'background' || (status === 'inactive' && state().microphoneReady)) deactivate();
    else if (status === 'active' && state().isVoiceLoopActive && state().voiceState === 'idle') schedule(250);
  });

  const unsubscribe = useNavidoorStore.subscribe((s, previous) => {
    if (s.isVoiceLoopActive && !canConverse(s)) return deactivate();
    if (s.isVoiceLoopActive !== previous.isVoiceLoopActive) {
      clearTimeout(timer);
      if (s.isVoiceLoopActive) schedule(0);
    }
    if (s.voiceState === previous.voiceState || s.voiceState !== 'idle') return;
    continuousVisionManager.flushQueuedGuidance();
    if (s.isVoiceLoopActive) schedule(350);
  });

  const removeCompletion = addSpeechCompletionListener(event => {
    const s = state();
    if (event === 'stopped') {
      continuousVisionManager.clearNavigationPrompts();
      if (s.voiceState === 'speaking') s.stopVoice();
      return;
    }
    if (continuousVisionManager.isSpeakingQueuedGuidance() ||
        (s.voiceState !== 'speaking' && !(s.voiceState === 'idle' && s.listenOnceAfterSpeech))) return;
    const once = s.consumeListenOnceAfterSpeech();
    s.setVoiceState('idle');
    if (once) schedule(0, true);
  });
  if (state().isVoiceLoopActive) schedule(0);
  return () => {
    disposed = true;
    hardware?.remove();
    app?.remove();
    unsubscribe();
    removeCompletion();
    deactivate();
  };
}

export function useContinuousVoiceLoop() {
  useEffect(connectVoiceLoop, []);
}
