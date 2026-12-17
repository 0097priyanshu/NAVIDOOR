const { io } = require('socket.io-client');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const base = 'http://127.0.0.1:5001';
const socket = io(base, { transports: ['websocket'], reconnection: false, timeout: 5000 });
const broadcasts = [];
socket.on('ocr_reading_event', event => broadcasts.push(event));
(async () => {
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
  const image = execFileSync('python', ['-B', '-c', "import runpy;print(runpy.run_path('ocr/tests/smoke_live.py')['frame']('EXIT 204')['image'])"],
    { cwd: require('node:path').join(__dirname,'..'), encoding: 'utf8' }).trim();
  const response = await fetch(base + '/api/ocr/analyze', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image, mode: 'glance', fastGlance: false, generateAudio: false }),
    signal: AbortSignal.timeout(45000),
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.match((await response.json()).text, /EXIT 204/i);
  await new Promise(resolve => setTimeout(resolve, 500));
  assert.equal(broadcasts.length, 0);
  console.log('Manual OCR reply received only by the caller');
})().catch(error => {console.error(error); process.exitCode = 1;}).finally(() => socket.disconnect());
