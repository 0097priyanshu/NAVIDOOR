const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const dir = require('./build-offline-ocr')();
const english = execFileSync('python', ['-B', '-c', "import runpy;print(runpy.run_path('ocr/tests/smoke_live.py')['frame']('EXIT 204')['image'])"],
  { cwd: join(__dirname, '../..'), encoding: 'utf8' }).trim();

async function loadEngine(language) {
  const html = readFileSync(join(dir, language + '.html'), 'utf8');
  const sample = language === 'eng' ? null : JSON.parse(execFileSync('python', ['-B', '-c',
    "import sys,io,base64,json;sys.path.insert(0,'ocr/tests');import accuracy_ocr as a;_,text,size,ink,paper,lang=list(a.cases())[" + (language === 'hin' ? 4 : 5) + "];b=io.BytesIO();a.render(text,size,ink,paper,lang).save(b,'JPEG',quality=94);print(json.dumps([text,base64.b64encode(b.getvalue()).decode()]))"
  ], { cwd: join(__dirname, '../..'), encoding: 'utf8' }));
  const fixture = sample ? sample[1] : english;
  const messages = [];
  // Stub only browser JPEG decoding. Run the actual embedded WASM and model.
  const browser = {
    atob, performance, console, setTimeout, clearTimeout, TextDecoder, TextEncoder,
    ReactNativeWebView: { postMessage: data => messages.push(JSON.parse(data)) },
    Image: class { width = 640; height = 240; decode() {} },
    document: { currentScript: null, createElement: () => ({
      getContext: () => ({ drawImage() {} }), toDataURL: () => 'data:image/jpeg;base64,' + fixture,
    }) },
  };
  browser.window = browser;
  browser.self = browser;
  await vm.runInNewContext(html.split('<script>')[1].split('</script>')[0], browser);
  assert.deepEqual(messages.shift(), { ready: true });
  return { browser, messages, fixture, sample };
}
module.exports = loadEngine;

async function check(language) {
  const { browser, messages, fixture, sample } = await loadEngine(language);
  const repeats = process.argv.includes('--repeat') ? 12 : 1;
  for (let n = 0; n < repeats * 2; n++) {
    const deep = Boolean(n % 2);
    await browser.scan(1, fixture, deep);
    const result = messages.shift();
    assert.ok(!result.error && result.id === 1);
    if (language === 'eng') assert.match(result.text, /EXIT\s+204/);
    if (sample) assert.equal(result.text, sample[0]);
    if (n >= repeats * 2 - 2) console.log(language, deep ? 'deep' : 'glance', result.ms, 'ms', result.confidence);
  }
}
if (require.main === module) (async () => { for (const language of ['eng', 'hin', 'mar']) await check(language); })()
  .catch(error => { console.error(error.message, error.stack?.slice(-400)); process.exitCode = 1; });
