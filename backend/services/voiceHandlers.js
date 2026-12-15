const fs = require('node:fs');
const whisperService = require('./whisperService');
const indicf5Service = require('./indicf5Service');

async function transcribe(req, res) {
  const file = req.file;
  try {
    if (!file?.size) return res.status(400).json({ success: false, code: 'AUDIO_REQUIRED' });
    const result = await whisperService.transcribeAudio(file.path, req.body.language);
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

    const result = await indicf5Service.synthesizeSpeech(text, language);
    if (!result || !result.audioBuffer) {
      return res.status(503).json({ success: false, code: 'TTS_UNAVAILABLE', fallback: 'device' });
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

module.exports = { transcribe, synthesize };
