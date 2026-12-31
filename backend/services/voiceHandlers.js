const fs = require('node:fs');
const run = require('node:util').promisify(require('node:child_process').execFile);
const ffmpeg = require('ffmpeg-static');
const whisperService = require('./whisperService');
const indicf5Service = require('./indicf5Service');

const locale = language => String(language || 'en').split('-')[0].toLowerCase() + '-IN';

async function sarvam(endpoint, body, timeout) {
  const key = process.env.SARVAM_API_KEY?.trim().replace(/[,;.]+$/, '');
  if (!key) return null;
  const json = !(body instanceof FormData);
  const response = await fetch('https://api.sarvam.ai/' + endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeout),
    headers: { 'api-subscription-key': key, ...(json && { 'Content-Type': 'application/json' }) },
    body: json ? JSON.stringify(body) : body,
  });
  return response.ok ? response.json() : null;
}

async function synthesizeSpeech(text, language) {
  const data = await sarvam('text-to-speech', {
    text, target_language_code: locale(language), model: 'bulbul:v4-flash',
    speaker: 'ishita_enhi_companion', pace: 1, speech_sample_rate: 24000,
  }, 4500).catch(() => null);
  const audio = data?.audios?.[0];
  if (audio) return { audioBuffer: Buffer.from(audio, 'base64'), contentType: 'audio/wav', engine: 'sarvam-ishita' };
  return indicf5Service.synthesizeSpeech(text, language);
}

async function speechAudio(file) {
  if (file.mimetype === 'audio/wav') return fs.promises.readFile(file.path);
  // Expo records M4A. Normalize compressed uploads before sending them to Sarvam.
  const { stdout } = await run(ffmpeg, [
    '-nostdin', '-loglevel', 'error', '-protocol_whitelist', 'file,pipe',
    '-i', file.path, '-vn', '-ar', '16000', '-ac', '1', '-f', 'wav', 'pipe:1',
  ], { encoding: 'buffer', timeout: 10000, maxBuffer: 8 * 1024 * 1024 });
  return stdout;
}

async function recognize(file, language) {
  if (process.env.SARVAM_API_KEY?.trim()) {
    const form = new FormData();
    const bytes = await speechAudio(file).catch(() => null);
    if (!bytes) return whisperService.transcribeAudio(file.path, language);
    form.append('file', new Blob([bytes], { type: 'audio/wav' }), 'speech.wav');
    form.append('model', 'saaras:v4');
    form.append('mode', 'transcribe');
    form.append('language_code', locale(language));
    const data = await sarvam('speech-to-text', form, 12000).catch(() => null);
    if (typeof data?.transcript === 'string') {
      return { text: data.transcript, language: data.language_code || language, engine: 'saaras:v4' };
    }
  }
  return whisperService.transcribeAudio(file.path, language);
}

async function transcribe(req, res) {
  const file = req.file;
  try {
    if (!file?.size) return res.status(400).json({ success: false, code: 'AUDIO_REQUIRED' });
    const result = await recognize(file, req.body.language);
    if (!result.text?.trim()) {
      return res.status(422).json({ success: false, code: 'NO_SPEECH', error: 'No speech recognized.' });
    }
    res.json({ success: true, transcription: result.text, language: result.language, engine: result.engine });
  } catch (error) {
    const unavailable = ['WHISPER_BINARY_MISSING', 'WHISPER_BINARY_UNAVAILABLE',
      'WHISPER_MODEL_MISSING', 'CONVERTER_MISSING'].includes(error.code);
    res.status(unavailable ? 503 : 500).json({ success: false, code: unavailable ? error.code : 'STT_FAILED' });
  } finally {
    if (file?.path) await fs.promises.rm(file.path, { force: true }).catch(() => {});
  }
}

async function synthesize(req, res) {
  try {
    const { text, language = 'en' } = req.body;
    if (!text) {
      return res.status(400).json({ success: false, error: 'Text parameter is required.' });
    }

    const result = await synthesizeSpeech(text, language);
    if (!result || !result.audioBuffer) {
      return res.status(503).json({ success: false, code: 'TTS_UNAVAILABLE', fallback: 'device' });
    }

    if (req.body.format === 'base64') {
      return res.json({ audio: result.audioBuffer.toString('base64') });
    }
    res.set({
      'Content-Type': result.contentType || 'audio/wav',
      'Content-Length': result.audioBuffer.length,
      'X-Voice-Engine': result.engine || 'indicf5-ai4bharat'
    });

    res.send(result.audioBuffer);
  } catch {
    res.status(503).json({ success: false, code: 'TTS_UNAVAILABLE', fallback: 'device' });
  }
}

module.exports = { transcribe, synthesize, synthesizeSpeech };
