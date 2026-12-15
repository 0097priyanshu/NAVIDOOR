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
