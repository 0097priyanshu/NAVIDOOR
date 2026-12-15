import assert from 'node:assert/strict';
import test from 'node:test';
import { voiceSearchService } from './voiceSearchService';
import { voiceCommandProcessor } from './voiceCommandProcessor';
import { collectFinalSpeechTranscript, resolveRecordingTranscript, waitForSpeechRecognitionEnd } from './voiceTranscription';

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

test('native onboarding audio is transcribed and a final web transcript avoids upload', async () => {
  const native = { uri: 'setup.m4a', blob: null, liveTranscript: '', speechDetected: true, durationMs: 900 };
  let calls = 0;
  const transcribe = async (_blob: Blob | null, language: string, uri: string) => {
    calls++;
    assert.equal(language, 'mr');
    assert.equal(uri, 'setup.m4a');
    return ' मराठी ';
  };
  assert.equal(await resolveRecordingTranscript(native, 'mr', transcribe), 'मराठी');
  assert.equal(await resolveRecordingTranscript({ ...native, liveTranscript: 'हिंदी' }, 'hi', transcribe), 'हिंदी');
  assert.equal(calls, 1);
});

test('search works on saved medicines in all three languages with no backend', () => {
  const medicine = {
    id: 'a', name: 'Zeta', dosage: 'sample', instructions: '', remainingPills: 1,
    nextScheduledTime: '', prescribedFor: 'sample',
  };
  for (const phrase of ['search for Zeta', 'find medicine Zeta', 'Zeta दवा खोजो', 'खोजो Zeta', 'Zeta औषध शोधा', 'शोधा Zeta']) {
    const command = voiceCommandProcessor.parseCommand(phrase);
    assert.equal(command.action, 'voiceSearch', phrase);
    assert.equal(voiceSearchService.search(command.searchQuery!, [medicine])[0]?.title, 'Zeta', phrase);
  }
  assert.deepEqual(voiceSearchService.search('', [medicine]), []);
  assert.equal(voiceCommandProcessor.parseCommand('find').searchQuery, '');
});

test('local torch and speech-rate commands take precedence over modal dismissal', () => {
  for (const phrase of ['turn off the flashlight', 'टॉर्च बंद करो', 'दिवा बंद करा']) {
    const command = voiceCommandProcessor.parseCommand(phrase);
    assert.equal(command.action, 'setTorch', phrase);
    assert.equal(command.boolValue, false);
  }
  for (const phrase of ['speak slower', 'धीरे बोलो', 'हळू बोला']) {
    assert.equal(voiceCommandProcessor.parseCommand(phrase).action, 'updateSpeechRate');
  }
});
