const { execFile, execFileSync } = require('child_process');
const runFile = require('node:util').promisify(execFile);
const fs = require('fs');
const path = require('path');
const ffmpegPath = require('ffmpeg-static');
const { getLanguageMeta } = require('../config/languages');

class WhisperService {
  constructor() {
    const macBin = path.join(__dirname, '../bin/main');
    const winBin = path.join(__dirname, '../bin/main.exe');
    this.binPath = process.env.WHISPER_BIN_PATH || (
      process.platform === 'win32'
        ? (fs.existsSync(winBin) ? winBin : macBin)
        : (fs.existsSync(macBin) ? macBin : winBin)
    );
  }

  getModelPath(preferSmall = false) {
    if (process.env.WHISPER_MODEL_PATH) {
      return process.env.WHISPER_MODEL_PATH;
    }

    const baseModel = path.join(__dirname, '../models/whisper/ggml-base.bin');
    const smallModel = path.join(__dirname, '../models/whisper/ggml-small.bin');
    const tinyModel = path.join(__dirname, '../models/whisper/ggml-tiny.bin');

    if (preferSmall && fs.existsSync(smallModel)) {
      return smallModel;
    }

    if (fs.existsSync(baseModel)) {
      return baseModel;
    }
    if (fs.existsSync(smallModel)) {
      return smallModel;
    }
    return tinyModel;
  }

  async probeBinary() {
    try {
      await runFile(this.binPath, ['-h'], { timeout: 2000, windowsHide: true });
      return { ready: true };
    } catch {
      return { ready: false, code: 'WHISPER_BINARY_UNAVAILABLE' };
    }
  }

  async readiness() {
    if (!fs.existsSync(this.binPath)) return { ready: false, code: 'WHISPER_BINARY_MISSING' };
    if (!fs.existsSync(this.getModelPath())) return { ready: false, code: 'WHISPER_MODEL_MISSING' };
    if (!ffmpegPath || !fs.existsSync(ffmpegPath)) return { ready: false, code: 'CONVERTER_MISSING' };
    // File existence alone cannot detect an OS execution policy or missing runtime libraries.
    if (this.probe?.path !== this.binPath || Date.now() >= this.probe.expiresAt) {
      this.probe = {
        path: this.binPath,
        expiresAt: Date.now() + 30000,
        result: this.probeBinary(),
      };
    }
    return this.probe.result;
  }

  convertTo16kMonoWav(inputPath, outputPath) {
    execFileSync(ffmpegPath, ['-y', '-i', inputPath, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', outputPath],
      { stdio: 'ignore', timeout: 10000 });
    return outputPath;
  }

  // Detect suspicious script / Russian / Arabic / Cyrillic gibberish hallucinations
  isSuspiciousScript(text, targetLang = 'mr') {
    if (!text || typeof text !== 'string') return false;
    const clean = text.trim();
    if (clean.length === 0) return false;

    // Detect Cyrillic (Russian) script
    if (/[\u0400-\u04FF]/.test(clean)) return true;

    // Detect Arabic script
    if (/[\u0600-\u06FF]/.test(clean)) return true;

    // Detect CJK / Chinese / Japanese / Korean script
    if (/[\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/.test(clean)) return true;

    // Detect repeating diacritic non-word artifacts (e.g. ṅṅṅṅṅṅ lō)
    if (/^[ṅñāīūēō\s]{3,}/i.test(clean)) return true;

    return false;
  }

  getCodeSwitchPrompt(langCode = 'mr') {
    switch (langCode) {
      case 'mr':
        return 'Marathi and English code-switching. माझा phone कुठे आहे? Camera चालू करून सांग. आज meeting किती वाजता आहे? मला app मध्ये login करता येत नाही.';
      case 'hi':
        return 'Hindi and English code-switching. मेरा phone कहाँ है? Camera चालू करो. आज meeting कितने बजे है? मुझे app में login करना है.';
      case 'en':
        return 'English speech. Where is my phone? Can you hear my voice? Turn on the camera.';
      case 'gu':
        return 'Gujarati and English code-switching. મારો phone ક્યાં છે? Camera ચાલુ કરો.';
      case 'pa':
        return 'Punjabi and English code-switching. ਮੇਰਾ phone ਕਿੱਥੇ ਹੈ? Camera ਚਾਲੂ ਕਰੋ.';
      default:
        return 'Multilingual speech and English code-switching.';
    }
  }

  executeWhisperPass(wavPath, modelPath, langArg, promptText) {
    return new Promise((resolve, reject) => {
      const args = ['-m', modelPath, '-l', langArg, '-t', '8', '-nt'];
      if (promptText) args.push('--prompt', promptText);
      args.push('-f', wavPath);
      const startTime = Date.now();
      execFile(this.binPath, args, { encoding: 'utf-8', timeout: 30000 }, (error, stdout) => {
        const durationMs = Date.now() - startTime;
        if (error) {
          reject(error);
          return;
        }
        const rawOutput = stdout || '';
        const cleanedText = rawOutput
          .split('\n')
          .map(line => line.trim())
          .filter(line => line.length > 0 && !line.startsWith('whisper_') && !line.startsWith('system_info') && !line.startsWith('main:'))
          .join(' ')
          .replace(/\[\d{2}:\d{2}:\d{2}\.\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}\.\d{3}\]/g, '')
          .replace(/\[(BLANK_AUDIO|SILENCE|MUSIC|NOISE|TRAFFIC|HORN|CROWD|CHATTER|LAUGHTER|COUGH)\]/gi, '')
          .replace(/\((blank audio|silence|music|noise|traffic|horn|crowd|chatter|laughter|cough)\)/gi, '')
          .trim();

        resolve({
          text: cleanedText,
          durationMs
        });
      });
    });
  }

  async transcribeAudio(audioFilePath, languageCode = 'en') {
    const pipelineStartTime = Date.now();

    const validLanguageCode = typeof languageCode === 'string' && /^[a-z]{2}$/i.test(languageCode)
      ? languageCode.toLowerCase() : '';
    const langMeta = validLanguageCode ? getLanguageMeta(validLanguageCode) : getLanguageMeta('en');
    const whisperLang = (langMeta && langMeta.whisperLang) ? langMeta.whisperLang : 'en';

    const status = await this.readiness();
    if (!status.ready) throw Object.assign(new Error('Speech recognition unavailable'), { code: status.code });
    if (!audioFilePath || !fs.existsSync(audioFilePath)) throw new Error('Missing audio');

    // Keep conversion artifacts isolated per request so simultaneous phone
    // turns cannot overwrite one another's input while Whisper is reading it.
    const recordingId = path.parse(audioFilePath).name;
    const real16kWavPath = path.join(__dirname, '../temp', `${recordingId}_16k.wav`);
    try {
      const wav16kPath = this.convertTo16kMonoWav(audioFilePath, real16kWavPath);
      const activeModel = this.getModelPath();
      const modelName = path.basename(activeModel);
      const codeSwitchPrompt = this.getCodeSwitchPrompt(whisperLang);

      // Pass 1: Run Whisper with code-switching prompt
      const passResult = await this.executeWhisperPass(wav16kPath, activeModel, whisperLang, codeSwitchPrompt);
      let cleanedText = passResult.text;

      if (this.isSuspiciousScript(cleanedText, whisperLang)) {
        const retry = await this.executeWhisperPass(wav16kPath, activeModel, whisperLang, '');
        cleanedText = this.isSuspiciousScript(retry.text, whisperLang) ? '' : retry.text;
      }

      const totalDuration = Date.now() - pipelineStartTime;
      return {
        text: cleanedText,
        language: validLanguageCode || 'en',
        inferenceTimeMs: passResult.durationMs,
        totalPipelineDurationMs: totalDuration,
        engine: `whisper.cpp-${modelName}`,
      };
    } finally {
      await fs.promises.rm(real16kWavPath, { force: true });
    }
  }
}

module.exports = new WhisperService();
