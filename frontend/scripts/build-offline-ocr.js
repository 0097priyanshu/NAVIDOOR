const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');

// Build standalone, network-denied HTML assets for Android Expo Go. Metro
// fingerprints the files so a model update invalidates Expo's asset cache.
function buildOfflineOcr() {
  const dir = path.join(__dirname, '../assets/offline-ocr');
  fs.mkdirSync(dir, { recursive: true });
  const core = fs.readFileSync(require.resolve('tesseract.js-core/tesseract-core-lstm.js'), 'utf8');
  const wasm = fs.readFileSync(require.resolve('tesseract.js-core/tesseract-core-lstm.wasm')).toString('base64');
  const runtime = fs.readFileSync(path.join(__dirname, 'ocr-runtime.js'), 'utf8');
  for (const code of ['eng', 'hin', 'mar']) {
    const model = require.resolve('@tesseract.js-data/' + code + '/4.0.0_best_int/' + code + '.traineddata.gz');
    const data = gunzipSync(fs.readFileSync(model)).toString('base64');
    const file = path.join(dir, code + '.html');
    const html = [
      '<!doctype html><meta charset="utf-8">',
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'wasm-unsafe-eval\'; img-src data:">',
      '<script>', core, runtime, 'boot("' + code + '","' + data + '","' + wasm + '");', '</script>',
    ].join('\n');
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== html) fs.writeFileSync(file, html);
  }
  return dir;
}
module.exports = buildOfflineOcr;
if (require.main === module) buildOfflineOcr();
