import { useEffect, useRef } from 'react';
import { addSpeechCompletionListener } from '../utils/speechUtils';
import { useNavidoorStore } from '../store/useNavidoorStore';
import { continuousVisionManager } from '../services/continuousVisionManager';

export type ContinuousVoiceState = 'IDLE' | 'LISTENING' | 'PROCESSING' | 'SPEAKING';

/** Hands-free listening/reply loop, enabled by default for the NAVIDOOR user screen. */
export function useContinuousVoiceLoop(enabled: boolean): ContinuousVoiceState {
  const stateRef = useRef<ContinuousVoiceState>('IDLE');
  const enabledRef = useRef(enabled);
  const startInFlightRef = useRef(false);

  enabledRef.current = enabled;

  useEffect(() => {
    let disposed = false;
    let restartTimer: ReturnType<typeof setTimeout> | null = null;
    let previousVoiceState = useNavidoorStore.getState().voiceState;

    const scheduleListening = (delayMs: number) => {
      if (restartTimer) clearTimeout(restartTimer);
      console.log(`[VOICE LOOP] Restart listening scheduled in ${delayMs}ms`);
      restartTimer = setTimeout(() => {
        restartTimer = null;
        void startListening();
      }, delayMs);
    };

    const startListening = async (oneShot = false) => {
      if (disposed || (!enabledRef.current && !oneShot) || startInFlightRef.current) return;
      const store = useNavidoorStore.getState();
      if (store.voiceState !== 'idle' || store.isFirstTimeUser || store.userRole !== 'navidoor_user') return;

      startInFlightRef.current = true;
      console.log('[VOICE LOOP] Restarting listening');
      try {
        await store.startVoiceListening();
      } catch (error) {
        console.error('[VOICE LOOP] Microphone start failed:', error);
        useNavidoorStore.setState({ voiceState: 'idle' });
      } finally {
        startInFlightRef.current = false;
        if (enabledRef.current && useNavidoorStore.getState().voiceState === 'idle') {
          scheduleListening(1500);
        }
      }
    };

    const removeCompletionListener = addSpeechCompletionListener((event) => {
      console.log(`[VOICE LOOP] TTS completion: ${event}`);
      if (disposed) return;

      const store = useNavidoorStore.getState();
      if (event === 'stopped') {
        continuousVisionManager.clearNavigationPrompts();
        if (store.voiceState === 'speaking') store.stopVoice();
        stateRef.current = 'IDLE';
        return;
      }

      // The priority queue can finish and release the speaker before this listener runs.
      if (store.voiceState !== 'speaking' && !(store.voiceState === 'idle' && store.listenOnceAfterSpeech)) {
        stateRef.current = 'IDLE';
        return;
      }

      // If queued vision/navigation guidance is actively speaking, wait for its completion event.
      if (continuousVisionManager.isSpeakingQueuedGuidance()) {
        return;
      }

      const listenOnce = store.consumeListenOnceAfterSpeech();
      if (!enabledRef.current && !listenOnce) {
        store.setVoiceState('idle');
        stateRef.current = 'IDLE';
        return;
      }

      if (event === 'error') {
        console.warn('[ContinuousVoiceLoop] TTS ended with an error; restarting listening.');
      }
      store.setVoiceState('idle');
      if (listenOnce) {
        stateRef.current = 'LISTENING';
        void startListening(true);
      } else {
        scheduleListening(400);
      }
    });

    const unsubscribe = useNavidoorStore.subscribe((store) => {
      if (store.voiceState !== previousVoiceState) {
        console.log(`[VOICE LOOP] ${previousVoiceState} -> ${store.voiceState}`);
        previousVoiceState = store.voiceState;
      }
      if (store.voiceState === 'listening') stateRef.current = 'LISTENING';
      else if (store.voiceState === 'thinking') stateRef.current = 'PROCESSING';
      else if (store.voiceState === 'speaking') stateRef.current = 'SPEAKING';
      else {
        stateRef.current = 'IDLE';
        continuousVisionManager.flushQueuedGuidance();
        if (enabledRef.current) {
          scheduleListening(600);
        }
      }
    });

    if (enabledRef.current) scheduleListening(0);

    return () => {
      disposed = true;
      removeCompletionListener();
      unsubscribe();
      if (restartTimer) clearTimeout(restartTimer);
      restartTimer = null;
      stateRef.current = 'IDLE';
    };
  }, []);

  useEffect(() => {
    if (enabled) {
      if (useNavidoorStore.getState().voiceState === 'idle') {
        // The state subscription above restarts after this change.
        useNavidoorStore.setState({ voiceState: 'idle' });
      }
      return;
    }

    stateRef.current = 'IDLE';
    const store = useNavidoorStore.getState();
    continuousVisionManager.clearNavigationPrompts();
    const cleanup = store.voiceState === 'listening'
      ? store.stopVoiceListening()
      : Promise.resolve();
    store.stopVoice();
    void cleanup;
  }, [enabled]);

  return stateRef.current;
}
