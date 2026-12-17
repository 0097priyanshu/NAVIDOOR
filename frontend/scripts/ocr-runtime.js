// Runs in an isolated WebView. The only output is a JSON message to React Native.
async function boot(code, model, wasm) {
  const send = message => window.ReactNativeWebView.postMessage(JSON.stringify(message));
  function bytes(data) {
    const raw = atob(data);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  try {
    const core = await TesseractCore({ wasmBinary: bytes(wasm), TesseractProgress() {} });
    core.FS.writeFile(code + '.traineddata', bytes(model));
    const api = new core.TessBaseAPI();
    core.FS.writeFile('/config', 'debug_file /dev/null');
    if (api.Init(null, code, 1, '/config') !== 0) throw Error('Model unavailable');
    core.FS.unlink(code + '.traineddata');
    window.scan = async (id, jpeg, deep) => {
      const start = performance.now();
      try {
        const image = new Image();
        image.src = 'data:image/jpeg;base64,' + jpeg;
        await image.decode();
        // Avoid a second JPEG encode when the camera already supplied a
        // bounded frame. Expo rotates the image before this bridge receives it.
        const scale = (deep ? 1600 : 1280) / Math.max(image.width, image.height);
        let input = jpeg;
        if (scale < 1) {
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
          input = canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
        }
        for (let attempt = 0; attempt < 2; attempt++) {
          core.FS.writeFile('/input', bytes(input));
          try {
            if (api.SetImageFile(1, 0) !== 0) throw Error('Invalid image');
            api.SetVariable('tessedit_pageseg_mode', deep ? '3' : '11');
            if (api.Recognize(null) !== 0) throw Error('Recognition failed');
            // A page average can hide a guessed number or a stray line.
            // Keep complete lines so dropping one word cannot change their meaning.
            const lines = [];
            let box;
            for (const row of api.GetTSVText(0).split('\n')) {
              const fields = row.split('\t');
              if (fields[0] === '4') {
                lines.push([]);
                box = fields.slice(6, 10).map(Number);
              }
              if (fields[0] === '5' && lines.length && fields[11]?.trim()) {
                lines[lines.length - 1].push({ word: fields[11].trim(), score: Number(fields[10]) });
              }
            }
            const accepted = [];
            let confidence = 100;
            for (const line of lines) {
              if (!line.length || !line.every(token => token.score >= 60)) continue;
              const text = line.map(token => token.word).join(' ');
              const letters = text.match(/[\p{L}\p{N}]/gu) || [];
              const mean = line.reduce((sum, token) => sum + token.score, 0) / line.length;
              if (!letters.length || mean < 78 || (letters.length === 1 && mean < 92)) continue;
              accepted.push(text);
              confidence = Math.min(confidence, ...line.map(token => token.score));
            }
            // Retry only one small, uncertain line. Use the original pixels
            // and avoid a second full-frame recognition pass.
            if (!attempt && !accepted.length && lines.length === 1 && box) {
              const [x, y, w, h] = box;
              if (h >= 5 && h <= 24 && w >= h * 2 && w <= 400) {
                const ratio = Math.max(1, 1 / scale);
                const left = Math.max(0, x - h);
                const top = Math.max(0, y - h);
                const width = Math.min(image.width / ratio, x + w + h) - left;
                const height = Math.min(image.height / ratio, y + 2 * h) - top;
                const canvas = document.createElement('canvas');
                const factor = Math.min(4, 40 / h);
                canvas.width = Math.round(width * factor);
                canvas.height = Math.round(height * factor);
                canvas.getContext('2d').drawImage(image, left * ratio, top * ratio,
                  width * ratio, height * ratio, 0, 0, canvas.width, canvas.height);
                input = canvas.toDataURL('image/jpeg', 0.97).split(',')[1];
                continue;
              }
            }
            send({ id, text: accepted.join('\n'), confidence: accepted.length ? confidence : 0,
              ms: Math.round(performance.now() - start) });
            break;
          } finally {
            api.Clear();
            core.FS.unlink('/input');
          }
        }
      } catch {
        send({ id, error: true });
      }
    };
    send({ ready: true });
  } catch {
    send({ error: true });
  }
}
