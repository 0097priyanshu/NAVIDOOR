const assert = require('node:assert/strict');
const test = require('node:test');
const aiAssistantService = require('./aiAssistantService');

test('answers common English how-are-you greetings without an Ollama request', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => {
    throw new Error('Greeting should not require an Ollama request');
  };

  try {
    for (const query of [
      'hey how are you',
      'Hey, how are you?',
      'how are you',
      'hello how are you doing today',
    ]) {
      const result = await aiAssistantService.processQuery(query, 'en');
      assert.equal(result.answer, "I'm doing well and ready to help. What can I do for you?");
      assert.equal(result.intent.action, 'generalGreeting');
      assert.equal(result.source, 'ui_command');
    }
  } finally {
    global.fetch = originalFetch;
  }
});

test('English and Hindi navigation commands are left to the local navigation parser', () => {
  for (const phrase of ['navigation mode', 'navigate mode', 'दिशा मोड']) {
    assert.notEqual(aiAssistantService.extractNaturalIntent(phrase)?.targetMode, 'navigate');
  }
});

test('Gemini uses the configured model, locale, per-session history and server-side authentication', async t => {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  t.after(() => {
    if (key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = key;
    if (model === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = model;
  });
  process.env.GEMINI_API_KEY = 'test-only';
  process.env.GEMINI_MODEL = 'test-model';
  const calls = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    return Response.json({ candidates: [{ content: { parts: [{ text: 'उत्तर' }] } }] });
  });
  for (const [language, id] of [['mr', 'a'], ['mr', 'a'], ['hi', 'b']]) {
    const result = await aiAssistantService.processQuery('Why is the sky blue?', language, {}, id);
    assert.equal(result.source, 'gemini');
    assert.equal(result.intent, null);
    assert.equal(result.answer, 'उत्तर');
    assert.equal(JSON.stringify(result).includes('test-only'), false);
  }
  assert.match(calls[0].url, /models\/test-model:generateContent$/);
  assert.equal(calls[0].options.headers['x-goog-api-key'], 'test-only');
  assert.ok(calls[0].options.signal instanceof AbortSignal);
  assert.match(calls[0].body.systemInstruction.parts[0].text, /Marathi/);
  assert.deepEqual(calls[1].body.contents.map(c => c.role), ['user', 'model', 'user']);
  assert.match(calls[2].body.systemInstruction.parts[0].text, /Hindi/);
  assert.equal(calls[2].body.contents.length, 1);
});

test('Gemini timeout yields to Ollama without forwarding credentials', async t => {
  const prior = process.env.GEMINI_API_KEY;
  t.after(() => {
    if (prior === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prior;
  });
  process.env.GEMINI_API_KEY = 'test-only';
  const calls = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    calls.push({ url, options });
    if (calls.length === 1) throw new DOMException('aborted', 'TimeoutError');
    return Response.json({ message: { content: 'A short answer.' } });
  });
  const result = await aiAssistantService.processQuery('Explain rainbows', 'en');
  assert.equal(result.source, 'ollama');
  assert.equal(calls.length, 2);
  assert.equal(JSON.stringify(calls[1]).includes('test-only'), false);
});

test('missing key and unavailable local model give localized feedback without sharing anonymous history', async t => {
  const prior = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  t.after(() => { if (prior !== undefined) process.env.GEMINI_API_KEY = prior; });
  const calls = [];
  t.mock.method(global, 'fetch', async url => {
    calls.push(url);
    return new Response('', { status: 503 });
  });
  for (const [language, pattern] of [['hi', /सहायक/], ['mr', /सहाय्यक/], ['en', /unavailable/]]) {
    const result = await aiAssistantService.processQuery('Explain the moon', language);
    assert.equal(result.source, 'unavailable');
    assert.match(result.answer, pattern);
  }
  assert.equal(calls.length, 3);
  assert.ok(calls.every(url => url.endsWith('/api/chat')));
});

test('stale camera questions in all three languages never infer that the path is clear', async t => {
  const fetch = t.mock.method(global, 'fetch', async () => { throw new Error('unexpected request'); });
  for (const [lang, query] of [['mr', 'समोर काय आहे'], ['hi', 'सामने क्या है'], ['en', 'What is ahead?']]) {
    const result = await aiAssistantService.processQuery(query, lang, { visionSnapshot: { capturedAt: 1 } });
    assert.equal(result.source, 'camera_unavailable');
  }
  assert.equal(fetch.mock.callCount(), 0);
});
