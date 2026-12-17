// Exercise the app's server-mode client with real HTTP and synthetic JPEGs.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const ts = require('typescript');

const url = process.env.OCR_TEST_BACKEND;
assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
const source = readFileSync(join(__dirname, '../src/services/ocrVisionService.ts'), 'utf8');
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const client = {};
new Function('exports', 'require', js)(client, id => {
  if (id === './voiceAssistantBackend') return { discoverBackendUrl: async () => url };
  if (id === './localOcr') return { readLocal: () => assert.fail('Unexpected offline fallback') };
  throw new Error('Unknown client dependency ' + id);
});

async function run() {
  const { sign, blank } = JSON.parse(readFileSync(0, 'utf8'));
  const service = client.ocrVisionService;
  const scan = (image, mode) => service.analyzeFrame(image, 'en', mode, undefined, false, undefined, true);
  for (const mode of ['glance', 'deep']) {
    const pending = scan(sign, mode);
    assert.equal((await scan(blank, mode)).busy, true);
    const result = await pending;
    assert.equal(result.success, true);
    assert.equal(result.text.toUpperCase(), 'EXIT 204');
    assert.ok(result.lines.length && result.spokenSummary);
    assert.equal(service.isBusy, false);
    const empty = await scan(blank, mode);
    assert.ok(empty.success && !empty.text.trim());
  }
  assert.equal((await scan('***', 'glance')).error, 'Invalid scan image');
  console.log('Frontend server OCR passed for glance, deep, overlap, blank and invalid input');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
