import assert from 'node:assert/strict';
import test from 'node:test';
import { collectFinalSpeechTranscript, waitForSpeechRecognitionEnd } from './voiceTranscription';

test('voice recognition uses finalized words and ignores interim output', () => {
  const results = [
    { isFinal: true, 0: { transcript: 'Turn left' } },
    { isFinal: false, 0: { transcript: 'at the next' } },
    { isFinal: true, 0: { transcript: 'at the next street' } },
  ];

  assert.equal(collectFinalSpeechTranscript(results), 'Turn left at the next street');
});

test('voice recognition returns empty text when the browser only emitted an interim result', () => {
  assert.equal(collectFinalSpeechTranscript([
    { isFinal: false, 0: { transcript: 'hello there' } },
  ]), '');
});

test('voice recording waits for the recognizer final event before reading its transcript', async () => {
  let endRecognition!: () => void;
  const endPromise = new Promise<void>((resolve) => {
    endRecognition = resolve;
  });
  let ended = false;
  const waiting = waitForSpeechRecognitionEnd(endPromise, 100);
  void waiting.then(() => {
    ended = true;
  });

  await Promise.resolve();
  assert.equal(ended, false);

  endRecognition();
  await waiting;
  assert.equal(ended, true);
});

test('voice recording does not hang when the browser omits the recognition end event', async () => {
  await waitForSpeechRecognitionEnd(new Promise<void>(() => {}), 5);
});
