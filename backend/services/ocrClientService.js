/**
 * NAVIDOOR Backend -> OCR Reading Assistant Service Client
 * Connects Express/Socket.IO backend to Python OCR microservice on port 5004.
 *
 * By default, expects `npm run ocr` to run in its own terminal (matching YOLO on port 5003)
 * to avoid port collisions and hidden PyTorch RAM spikes. Set AUTO_SPAWN_OCR=true to
 * let the Node backend spawn and manage the Python process automatically.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const OCR_SERVICE_URL = process.env.OCR_SERVICE_URL || 'http://127.0.0.1:5004';
const AUTO_SPAWN_OCR = process.env.AUTO_SPAWN_OCR === 'true';

function resolvePythonBinary() {
  const override = process.env.OCR_PYTHON_BIN || process.env.PYTHON_BIN;
  if (override && fs.existsSync(override)) {
    return override;
  }

  const isWin = process.platform === 'win32';
  const relBin = isWin ? path.join('Scripts', 'python.exe') : path.join('bin', 'python');
  const projectRoot = path.join(__dirname, '../..');

  const candidates = [
    path.join(projectRoot, '.venv', relBin),
    path.join(projectRoot, 'venv', relBin),
    path.join(projectRoot, 'ocr', '.venv', relBin),
    path.join(projectRoot, 'yolo', '.venv', relBin),
    path.join(os.homedir(), 'venv', relBin),
    path.join(os.homedir(), '.venv', relBin),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return isWin ? 'python' : 'python3';
}

class OCRClientService {
  constructor() {
    this.baseUrl = OCR_SERVICE_URL;
    this.isOnline = false;
    this.spawnedProcess = null;
    this.startingPromise = null;
    this.cleanupRegistered = false;

    if (AUTO_SPAWN_OCR) {
      this.ensureServerRunning(500).catch(() => {});
    }
  }

  registerCleanupHooks() {
    if (this.cleanupRegistered) return;
    this.cleanupRegistered = true;

    const cleanup = () => this.stopServer();
    process.once('exit', cleanup);
    process.once('SIGINT', cleanup);
    process.once('SIGTERM', cleanup);
  }

  async ensureServerRunning(waitReadyMs = 20000) {
    const status = await this.checkHealth();
    if (status.online) return true;
    if (!AUTO_SPAWN_OCR || status.draining) return false;
    if (this.startingPromise) return this.startingPromise;

    this.startingPromise = (async () => {
      if (!this.spawnedProcess || this.spawnedProcess.killed) {
        const ocrDir = path.join(__dirname, '../../ocr');
        const pyScript = path.join(ocrDir, 'ocr_server.py');
        if (!fs.existsSync(pyScript)) return false;

        const pythonBin = resolvePythonBinary();
        console.log(`[OCRClientService]: Starting Python OCR microservice on port 5004 using ${pythonBin}...`);
        try {
          this.spawnedProcess = spawn(pythonBin, [pyScript], {
            cwd: ocrDir,
            stdio: ['ignore', 'pipe', 'pipe'],
            detached: false,
            env: {
              ...process.env,
              OMP_NUM_THREADS: process.env.OMP_NUM_THREADS || '2',
              MKL_NUM_THREADS: process.env.MKL_NUM_THREADS || '2',
            },
          });
          this.registerCleanupHooks();

          this.spawnedProcess.stdout?.on('data', (chunk) => {
            const msg = chunk.toString().trim();
            if (msg) console.log(`[OCR] ${msg}`);
          });
          this.spawnedProcess.stderr?.on('data', (chunk) => {
            const msg = chunk.toString().trim();
            if (msg) console.warn(`[OCR] ${msg}`);
          });
          const child = this.spawnedProcess;
          child.on('exit', () => {
            if (child !== this.spawnedProcess) return;
            this.spawnedProcess = null;
            this.isOnline = false;
          });
          child.on('error', (err) => {
            if (child !== this.spawnedProcess) return;
            console.warn('[OCRClientService] Python spawn notice:', err.message);
            this.spawnedProcess = null;
          });
        } catch (e) {
          console.warn('[OCRClientService] Auto-spawn error:', e.message);
          return false;
        }
      }

      const deadline = Date.now() + waitReadyMs;
      while (Date.now() < deadline) {
        const s = await this.checkHealth();
        if (s.online) return true;
        await new Promise((r) => setTimeout(r, 400));
      }
      return false;
    })();

    try {
      return await this.startingPromise;
    } finally {
      this.startingPromise = null;
    }
  }

  stopServer() {
    const child = this.spawnedProcess;
    if (!child) return;
    this.spawnedProcess = null;
    this.isOnline = false;
    console.log(`[OCRClientService] Stopping idle OCR service (pid=${child.pid}) to free RAM/CPU.`);
    try {
      if (process.platform === 'win32' && child.pid) {
        spawn('taskkill', ['/pid', String(child.pid), '/f', '/t'], { stdio: 'ignore' });
      } else {
        child.kill('SIGTERM');
      }
    } catch (e) {
      console.warn('[OCRClientService] Stop notice:', e.message);
    }
  }

  async checkHealth() {
    try {
      const response = await fetch(`${this.baseUrl}/health`, {
        signal: AbortSignal.timeout(3000),
      });
      const data = await response.json();
      const draining = data.status === 'draining';
      this.isOnline = response.ok && data.ready === true && !draining;
      return {
        ...data, online: this.isOnline, draining,
        error: this.isOnline ? undefined : draining ? 'OCR service draining' : 'OCR service not ready',
      };
    } catch (e) {
      this.isOnline = false;
    }
    return { online: false, error: 'OCR service offline' };
  }

  async _postOcr(endpoint, payload, timeoutMs, fallbackSummary) {
    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.status === 429) {
        const busyBody = await response.json().catch(() => ({}));
        return {
          success: false,
          busy: true,
          error: busyBody.error || 'OCR engine busy',
          text: '',
          lines: [],
          spoken_summary: '',
        };
      }

      if ([400, 413, 415].includes(response.status)) {
        return { success: false, status: response.status, error: 'Invalid or oversized OCR image' };
      }
      if (response.status === 503) {
        this.isOnline = false;
        throw new Error('OCR service HTTP 503');
      }

      if (!response.ok) {
        throw new Error(`OCR service HTTP ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.warn(`[OCRClientService] ${endpoint} failed:`, error.message);
      return {
        success: false,
        error: error.message,
        text: '',
        lines: [],
        category: payload.category_hint || 'unknown',
        spoken_summary: fallbackSummary,
      };
    }
  }

  async readFrame(imageBase64, mode = 'glance', categoryHint = null, language = 'en') {
    return this._postOcr(
      '/ocr/read',
      { image: imageBase64, mode, category_hint: categoryHint, language },
      25000,
      'Unable to scan text right now. Please try again.'
    );
  }

  async glanceScan(imageBase64, categoryHint = null, language = 'en') {
    return this._postOcr(
      '/ocr/glance',
      { image: imageBase64, category_hint: categoryHint, language },
      10000,
      'No text detected.'
    );
  }

  async deepScan(imageBase64, categoryHint = null, language = 'en') {
    return this.readFrame(imageBase64, 'deep', categoryHint, language);
  }
}

module.exports = new OCRClientService();
