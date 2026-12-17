const assert = require('node:assert/strict');
const ts = require('typescript');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function load(name, deps = {}) {
  const source = readFileSync(join(__dirname, '../src/services', name + '.ts'), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const result = {};
  new Function('exports', 'require', js)(result, id => deps[id]);
  return result;
}

const { LiveReading, OcrAnnouncementTracker, normalizeOcrText } = load('ocrDeduplication');
const { splitIntoReadableChunks } = load('ocrReaderHelper');
const phone = new LiveReading();
assert.equal(phone.observe('GATE 208', '', 0.81, 0, true), 'hold');
assert.equal(phone.observe('GATE 204', '', 0.81, 1, true), 'hold');
assert.equal(phone.observe('GATE 204', '', 0.81, 2, true), 'show');
const reading = new LiveReading();
assert.equal(reading.observe('First', 'First second', 0.9, 0), 'hold');
assert.equal(reading.observe('First', 'First second', 0.9, 1), 'show');
assert.equal(reading.observe('Exit', 'First', 0.4, 2), 'hold');
assert.equal(reading.observe('Lobby', 'First', 0.9, 3), 'show');
assert.equal(reading.observe('Lobby', 'Lobby', 0.9, 4), 'same');
for (const t of [5, 6]) assert.equal(reading.observe('', '', 0, t), 'hold');
assert.equal(reading.observe('', '', 0, 7), 'guide');
assert.equal(reading.observe('', '', 0, 8), 'hold');
const tracker = new OcrAnnouncementTracker();
const gate = 'Please board your train at the main station platform number ';
assert.ok(tracker.shouldAnnounce(gate + 2, '', 0));
assert.ok(!tracker.shouldAnnounce(gate + 2, '', 30000));
assert.ok(tracker.shouldAnnounce(gate + 3, '', 30001));
assert.notEqual(normalizeOcrText('का'), normalizeOcrText('कि'));
assert.deepEqual(splitIntoReadableChunks('Please take the next train\nto reach the city center.'), ['Please take the next train to reach the city center.']);
assert.deepEqual(splitIntoReadableChunks('NORTH EXIT\nGATE 204'), ['NORTH EXIT', 'GATE 204']);
console.log('Reading stability, navigation and announcement checks passed');
module.exports = load;

const { ScanPacing } = load('ocrPacing');
const pacing = new ScanPacing();
assert.equal(pacing.next(true, 180, 'text'), 170);
assert.ok(pacing.next(false, 180, 'text') >= 650);
assert.ok(pacing.next(true, 180, 'quiet') > 170);
for (let i = 0; i < 10; i++) pacing.next(false, 250, 'error');
assert.equal(pacing.next(false, 250, 'error'), 6000);
assert.ok(pacing.next(true, 180, 'text') < 500);
assert.equal(pacing.snapshot().consecutiveErrors, 0);
assert.ok(pacing.next(true, 4500, 'text') >= 150);
console.log('Adaptive scan timing and recovery checks passed');

async function checkOffline() {
  const local = load('localOcr');
  let requests = 0;
  const { ocrVisionService } = load('ocrVisionService', {
    './localOcr': local,
    './voiceAssistantBackend': {
      discoverBackendUrl: () => { requests++; throw Error('Network disabled'); },
      getBackendUrl: () => { throw Error('Network disabled'); },
    },
  });
  const scan = () => ocrVisionService.analyzeFrame('abc', 'en', 'glance', undefined, false, undefined, true, true);
  assert.equal((await scan()).success, false);
  let finish;
  const off = local.registerLocal('en', () => new Promise(resolve => { finish = resolve; }));
  const pending = scan();
  assert.ok((await scan()).busy);
  finish({ success: true, text: 'Local scan' });
  assert.equal((await pending).text, 'Local scan');
  off();
  assert.equal((await scan()).success, false);
  assert.equal(requests, 0);
  assert.equal(ocrVisionService.isBusy, false);
  console.log('Offline isolation, concurrent scan and release checks passed');
}
checkOffline().catch(err => { console.error(err); process.exitCode = 1; });
