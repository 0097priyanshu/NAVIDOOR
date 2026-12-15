const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const { transcribe, synthesize } = require('./voiceHandlers');
const whisper = require('./whisperService');
const indic = require('./indicf5Service');

function response() {
  return {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; },
  };
}

test('STT reports missing binary and missing model separately', async t => {
  const exists = t.mock.method(fs, 'existsSync', () => false);
  assert.deepEqual(await whisper.readiness(), { ready: false, code: 'WHISPER_BINARY_MISSING' });
  exists.mock.mockImplementation(file => file === whisper.binPath);
  assert.deepEqual(await whisper.readiness(), { ready: false, code: 'WHISPER_MODEL_MISSING' });
});

test('an installed binary that cannot start is unavailable', async t => {
  const original = whisper.binPath;
  t.after(() => { whisper.binPath = original; whisper.probe = null; });
  // The fixtures have no executable. Simulate a successful file check and a failed launch.
  whisper.binPath = require('node:path').join(__dirname, 'missing-whisper-test-executable');
  t.mock.method(fs, 'existsSync', () => true);
  assert.deepEqual(await whisper.readiness(), { ready: false, code: 'WHISPER_BINARY_UNAVAILABLE' });
  // Windows application control can also throw synchronously from spawn.
  whisper.binPath = 'invalid\0path';
  assert.deepEqual(await whisper.readiness(), { ready: false, code: 'WHISPER_BINARY_UNAVAILABLE' });
});

test('STT endpoint distinguishes empty speech, unavailable components and processing failure', async t => {
  const cleanup = t.mock.method(fs.promises, 'rm', async () => {});
  const runner = t.mock.method(whisper, 'transcribeAudio', async () => ({ text: '' }));
  for (const [code, status] of [['NO_SPEECH', 422], ['WHISPER_MODEL_MISSING', 503],
    ['WHISPER_BINARY_MISSING', 503], ['WHISPER_BINARY_UNAVAILABLE', 503], ['STT_FAILED', 500]]) {
    if (code !== 'NO_SPEECH') runner.mock.mockImplementation(async () => { throw { code }; });
    const res = response();
    await transcribe({ file: { size: 120, path: 'mock.wav' }, body: { language: 'mr' } }, res);
    assert.equal(res.statusCode, status);
    assert.equal(res.body.code, code);
  }
  assert.equal(cleanup.mock.callCount(), 5);
});

test('successful STT returns text without paths or invented confidence', async t => {
  t.mock.method(fs.promises, 'rm', async () => {});
  t.mock.method(whisper, 'transcribeAudio', async () => ({ text: 'हो', language: 'mr', engine: 'whisper.cpp' }));
  const res = response();
  await transcribe({ file: { size: 100, path: 'mock.wav' }, body: { language: 'mr' } }, res);
  assert.deepEqual(res.body, { success: true, transcription: 'हो', language: 'mr', engine: 'whisper.cpp' });
});

test('a legacy online-only IndicF5 health response cannot serve a tone as speech', async t => {
  const old = process.env.INDICF5_SERVER_URL;
  t.after(() => {
    if (old === undefined) delete process.env.INDICF5_SERVER_URL;
    else process.env.INDICF5_SERVER_URL = old;
  });
  process.env.INDICF5_SERVER_URL = 'http://speech.test';
  const request = t.mock.method(global, 'fetch', async () => Response.json({ status: 'online' }));
  const res = response();
  await synthesize({ body: { text: 'Hello' } }, res);
  assert.equal(request.mock.callCount(), 1);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.fallback, 'device');
  delete process.env.INDICF5_SERVER_URL;
  assert.equal((await indic.checkStatus()).online, false);
});
