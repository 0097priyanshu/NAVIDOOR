// Device speech is the default. Only an explicitly configured, ready speech server may supply WAVs.
class IndicF5Service {
  async checkStatus() {
    const offline = { online: false, engine: 'unavailable', supportedLanguages: [] };
    const url = process.env.INDICF5_SERVER_URL;
    if (!url) return offline;
    try {
      const response = await fetch(new URL('/health', url), { signal: AbortSignal.timeout(2000) });
      if (!response.ok) return offline;
      const status = await response.json();
      if (status.ready !== true) return offline;
      return { online: true, engine: status.engine || 'indicf5', device: status.device,
        supportedLanguages: status.supportedLanguages || [] };
    } catch {
      return offline;
    }
  }

  async synthesizeSpeech(text, language = 'en') {
    if (!text) return null;
    const status = await this.checkStatus();
    if (!status.online || !status.supportedLanguages.includes(language)) return null;
    try {
      const response = await fetch(new URL('/synthesize', process.env.INDICF5_SERVER_URL), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/wav')) return null;
      const audioBuffer = Buffer.from(await response.arrayBuffer());
      if (audioBuffer.length <= 44 || audioBuffer.toString('ascii', 0, 4) !== 'RIFF' ||
          audioBuffer.toString('ascii', 8, 12) !== 'WAVE') return null;
      return { audioBuffer, contentType: 'audio/wav', engine: status.engine };
    } catch {
      return null;
    }
  }
}

module.exports = new IndicF5Service();
