const assert = require('node:assert/strict');
const load = require('./test-ocr-policy');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(condition) {
  const end = Date.now() + 3500;
  while (!condition()) {
    if (Date.now() >= end) throw Error('Live OCR did not advance');
    await delay(20);
  }
}

const { execFileSync } = require('node:child_process');
const loadEngine = require('./test-offline-ocr');
const fixtures = JSON.parse(execFileSync('python', ['-B', '-c', `
import sys,io,base64,json
sys.path.insert(0, 'ocr/tests')
from distant_signs import sign
from PIL import Image
images = {}
for size,label in [(24,'GATE 204'),(16,'NORTH EXIT'),(24,'GATE 205'),(24,'STOP')]:
    image = Image.open(io.BytesIO(base64.b64decode(sign(size,label,True))))
    image.thumbnail((1280,1280))
    output = io.BytesIO()
    image.save(output,'JPEG',quality=86)
    images[label] = base64.b64encode(output.getvalue()).decode()
small = Image.open(io.BytesIO(base64.b64decode(sign(14, 'GATE 204', True))))
small.thumbnail((1280,1280))
output = io.BytesIO()
small.save(output,'JPEG',quality=86)
images['small'] = base64.b64encode(output.getvalue()).decode()
print(json.dumps(images))
`], { cwd: require('node:path').join(__dirname, '../..'), maxBuffer: 2000000 }));
const spoken = [];
let frame = 'GATE 204';
let captures = 0;
let scans = 0;
let active = 0;
const state = {
  userRole: 'navidoor_user', activeMode: 'read', isDetectionActive: false, liveReadEnabled: true,
  activeReadText: '', voiceState: 'speaking', phoneOcr: true, phoneState: 'ready',
  activeLanguageCode: 'en', speak: text => spoken.push(text),
  clearOcrResults() { state.activeReadText = ''; },
};
const local = load('localOcr');
const { ocrVisionService } = load('ocrVisionService', { './localOcr': local });
const deleted = [];
const manager = load('continuousVisionManager', {
  'react-native': { Platform: { OS: 'android' }, AppState: { addEventListener() {} } },
  'expo-file-system/legacy': { deleteAsync: async uri => deleted.push(uri) },
  'expo-image-manipulator': {
    SaveFormat: { JPEG: 'jpeg' },
    async manipulateAsync(uri, actions) {
      assert.equal(uri, 'full');
      assert.deepEqual(actions, [{ crop: { originX: 300, originY: 400, width: 600, height: 800 } },
        { resize: { height: 1280 } }]);
      return { uri: 'crop', base64: 'zoomed' };
    },
  },
  'expo-haptics': { impactAsync: async () => {}, ImpactFeedbackStyle: { Light: 1 } },
  './ocrVisionService': { ocrVisionService },
  './ocrDeduplication': load('ocrDeduplication'),
  './ocrPacing': load('ocrPacing'),
  './ocrReaderHelper': load('ocrReaderHelper'),
  './yoloVisionService': { yoloVisionService: { setContinuousActive() {} } },
  '../utils/speechUtils': { addSpeechCompletionListener() {}, isCriticalSpeechActive: () => false },
  '../store/useNavidoorStore': { useNavidoorStore: {
    getState: () => state, setState: patch => Object.assign(state, patch),
  } },
}).continuousVisionManager;

manager.setCameraRef({ async takePictureAsync(options) {
  captures++;
  if (!options.base64) return { uri: 'full', width: 1200, height: 1600 };
  return { base64: fixtures[frame] }; } });
let engine;
const unregister = local.registerLocal('en', async jpeg => {
  assert.equal(++active, 1);
  scans++;
  await engine.browser.scan(scans, jpeg, false);
  const { text, confidence, ms } = engine.messages.shift();
  console.log('Live OCR', text, confidence, ms + ' ms');
  assert.ok(text);
  active--;
  return { success: true, text, lines: [], recognitionConfidence: confidence / 100 };
});
(async () => {
  engine = await loadEngine('eng');
  // Simulate the WebView canvas with Pillow, using the runtime's crop coordinates.
  const originalCanvas = engine.browser.document.createElement;
  let retried = false;
  engine.browser.Image = class { width = 1280; height = 720; decode() {} };
  engine.browser.document.createElement = () => ({
    getContext() { return { drawImage: (_, ...args) => { this.rect = args; } }; },
    toDataURL() {
      retried = true;
      return 'data:image/jpeg;base64,' + execFileSync('python', ['-B', '-c', `
import base64,sys,io
from PIL import Image
im=Image.open(io.BytesIO(base64.b64decode(sys.stdin.read())))
x,y,w,h,_,_,dw,dh=map(int,sys.argv[1:])
buf=io.BytesIO()
im.crop((x,y,x+w,y+h)).resize((dw,dh),Image.Resampling.BILINEAR).save(buf,'JPEG',quality=97)
print(base64.b64encode(buf.getvalue()).decode())
`, ...this.rect.map(String)], { input: fixtures.small, encoding: 'utf8' }).trim();
    },
  });
  await engine.browser.scan(0, fixtures.small, false);
  const recovered = engine.messages.shift();
  console.log('Small sign retry', retried, recovered);
  assert.equal(recovered.text, 'GATE 204');
  assert.ok(retried);
  // If the second pass is just as ambiguous, never publish the guessed number.
  engine.browser.document.createElement = () => ({
    getContext: () => ({ drawImage() {} }),
    toDataURL: () => 'data:image/jpeg;base64,' + fixtures.small,
  });
  await engine.browser.scan(-1, fixtures.small, false);
  assert.equal(engine.messages.shift().text, '');
  engine.browser.document.createElement = originalCanvas;
  manager.setReadZoom(true);
  const zoom = await manager.captureFrameBase64();
  assert.equal(zoom.base64, 'zoomed');
  await zoom.cleanup();
  assert.deepEqual(deleted, ['full', 'crop']);
  manager.setReadZoom(false);
  manager.start();
  await waitFor(() => state.activeReadText === frame);
  assert.equal(spoken.length, 0);
  state.voiceState = 'idle';
  await waitFor(() => spoken.length === 1);
  await waitFor(() => scans >= 2);
  assert.deepEqual(spoken, ['GATE 204']);
  state.voiceState = 'speaking';
  frame = 'NORTH EXIT';
  await waitFor(() => state.activeReadText === frame);
  frame = 'GATE 205';
  await waitFor(() => state.activeReadText === frame);
  state.voiceState = 'idle';
  await waitFor(() => spoken.length === 2);
  assert.deepEqual(spoken, ['GATE 204', 'GATE 205']);
  state.isDocumentReaderOpen = true;
  const frozen = captures;
  await delay(800);
  assert.equal(captures, frozen);
  state.isDocumentReaderOpen = false;
  state.voiceState = 'speaking';
  frame = 'STOP';
  await waitFor(() => state.activeReadText === frame);
  manager.stop();
  state.voiceState = 'idle';
  await delay(200);
  assert.equal(spoken.length, 2);
  console.log('Live capture, speech handoff, sign changes, pause and cleanup passed without Glance');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  manager.stop();
  unregister();
});
