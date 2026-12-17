import React, { useEffect, useRef, useState } from 'react';
import { Asset } from 'expo-asset';
import { WebView } from 'react-native-webview';
import { LocalLanguage, LocalState, localFailure, registerLocal } from '../../services/localOcr';
import type { OCRResult } from '../../types';

const assets = {
  en: require('../../../assets/offline-ocr/eng.html'),
  hi: require('../../../assets/offline-ocr/hin.html'),
  mr: require('../../../assets/offline-ocr/mar.html'),
};

type Props = { language: LocalLanguage; onState: (state: LocalState) => void };

export function PhoneReader({ language, onState }: Props) {
  const view = useRef<WebView<{}>>(null);
  const [uri, setUri] = useState<string>();
  const current = useRef<{ id: number; finish: (result: OCRResult) => void } | null>(null);
  const sequence = useRef(0);
  const unregister = useRef<(() => void) | undefined>(undefined);
  const startup = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function fail() {
    clearTimeout(startup.current);
    unregister.current?.();
    setUri(undefined);
    current.current?.finish(localFailure('Phone reader stopped. Switch it off and on to retry.'));
    onState('error');
  }

  useEffect(() => {
    let mounted = true;
    onState('loading');
    startup.current = setTimeout(fail, 45000);
    Asset.fromModule(assets[language]).downloadAsync().then(asset => {
      if (!mounted) return;
      if (asset.localUri?.startsWith('file://')) setUri(asset.localUri);
      else fail();
    }).catch(() => { if (mounted) fail(); });
    return () => {
      mounted = false;
      onState('loading');
      clearTimeout(startup.current);
      unregister.current?.();
      current.current?.finish({ ...localFailure('Reader closed'), cancelled: true });
    };
  }, [language, onState]);

  function receive(data: string) {
    try {
      const message = JSON.parse(data);
      if (message.ready) {
        clearTimeout(startup.current);
        unregister.current = registerLocal(language, (jpeg, deep, signal) => new Promise<OCRResult>(resolve => {
          if (current.current || signal?.aborted || !view.current) {
            resolve({ ...localFailure('Phone reader busy'), busy: true, cancelled: signal?.aborted });
            return;
          }
          const id = ++sequence.current;
          const timer = setTimeout(fail, 15000);
          current.current = { id, finish(result) {
            clearTimeout(timer);
            current.current = null;
            resolve(signal?.aborted ? { ...localFailure('Cancelled'), cancelled: true } : result);
          } };
          view.current.injectJavaScript('window.scan(' + id + ',' + JSON.stringify(jpeg) + ',' + deep + ');true;');
        }));
        onState('ready');
        return;
      }
      if (message.error && !message.id) return fail();
      const job = current.current;
      if (!job || job.id !== message.id) return;
      if (message.error || typeof message.text !== 'string') {
        job.finish(localFailure('Phone scan failed. Try again.'));
        return;
      }
      const text = message.text.trim();
      job.finish({
        success: true, text, lines: [], category: deepCategory(text),
        spokenSummary: text || 'No text detected.', inferenceTimeMs: message.ms,
        recognitionConfidence: message.confidence / 100,
      });
    } catch { fail(); }
  }

  if (!uri) return null;
  return (
    <WebView<{}> ref={view} source={{ uri }} originWhitelist={['file://*']}
      onShouldStartLoadWithRequest={request => request.url === uri}
      allowFileAccess allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
      domStorageEnabled={false} onError={fail} onRenderProcessGone={fail}
      onMessage={event => receive(event.nativeEvent.data)}
      containerStyle={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
      accessible={false} />
  );
}

function deepCategory(text: string) {
  return text.split('\n').length >= 3 ? 'document' : 'unknown';
}
