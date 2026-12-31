const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const http = require('http');
const crypto = require('crypto');
const { Server } = require('socket.io');

const { SUPPORTED_LANGUAGES } = require('./config/languages');
const whisperService = require('./services/whisperService');
const { transcribe, synthesize, synthesizeSpeech } = require('./services/voiceHandlers');
const indicf5Service = require('./services/indicf5Service');
const translationService = require('./services/translationService');
const aiAssistantService = require('./services/aiAssistantService');
const yoloClientService = require('./services/yoloClientService');
const ocrClientService = require('./services/ocrClientService');
const ocrSemanticService = require('./services/ocrSemanticService');
const databaseService = require('./services/databaseService');
const {
  MedicationValidationError,
  buildScheduleForDate,
  computeAdherenceStats,
  getLocalDateKey,
} = require('./services/medicationScheduleService');
const { checkDatabaseHealth } = require('./lib/prisma');
const { setupSocketIO } = require('./services/socketService');
const { telegramService } = require('./services/telegramService');
const { createSosAlertService } = require('./services/sosAlertService');
const { createPlaceSearchHandler, placeSearchService } = require('./services/placeSearchService');
const { createNearbyFacilitiesHandler, nearbyFacilitiesService } = require('./services/nearbyFacilitiesService');
const { createRouteHandler, createRoutesHandler, routeService } = require('./services/routeService');

const app = express();
const PORT = process.env.PORT || 5001;
const latestVisionBySession = new Map();
const VISION_SNAPSHOT_MAX_AGE_MS = 3000;

const snapshotAgeMs = (snapshot) => {
  const capturedAt = Number(snapshot?.capturedAt);
  if (!Number.isFinite(capturedAt)) return Infinity;
  const age = Date.now() - capturedAt;
  return age >= 0 ? age : Infinity;
};

// Setup temp directory for real microphone recording files
const tempDir = path.join(__dirname, 'temp');
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

// Multer storage saving to temp/real_microphone_recording.<ext>
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, tempDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.m4a';
    cb(null, `real_microphone_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`);
  }
});
const upload = multer({ storage });

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Setup HTTP + Socket.IO Server
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const sosAlertService = createSosAlertService({
  databaseService,
  telegramService,
  io,
});
setupSocketIO(io, { sosAlertService });

// 1. Health & fast ping check endpoints
app.get('/api/ping', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/health', async (req, res) => {
  const [whisper, indicf5Status, yoloStatus, ocrStatus, dbStatus] = await Promise.all([
    whisperService.readiness(),
    indicf5Service.checkStatus(),
    yoloClientService.checkHealth(),
    ocrClientService.checkHealth(),
    checkDatabaseHealth(),
  ]);
  res.json({
    status: 'online',
    system: 'NAVIDOOR Backend Engine',
    whisper,
    whisperEngine: whisper.ready ? 'whisper.cpp-native' : 'unavailable',
    indicf5Engine: indicf5Status.engine,
    indicf5Online: indicf5Status.online,
    indicf5Device: indicf5Status.device || null,
    yoloOnline: yoloStatus.online,
    yoloEngine: yoloStatus.engine || 'offline',
    ocrOnline: ocrStatus.online,
    ocrEngine: ocrStatus.engine || 'offline',
    databaseOnline: dbStatus.online,
    databaseConfigured: dbStatus.configured,
    databaseProvider: dbStatus.provider,
    telegramConfigured: telegramService.isConfigured(),
  });
});

app.get('/api/places/search', createPlaceSearchHandler(placeSearchService));
app.get('/api/places/nearby', createNearbyFacilitiesHandler(nearbyFacilitiesService));
app.post('/api/navigation/route', createRouteHandler(routeService));
app.post('/api/navigation/routes', createRoutesHandler(routeService));

// 1.1 Vision AI & YOLO Detection endpoints (Supports both /api/vision and /api/yolo paths)
app.get('/api/yolo/health', async (req, res) => {
  const status = await yoloClientService.checkHealth();
  res.json(status);
});

app.post(['/api/vision/detect', '/api/yolo/detect'], async (req, res) => {
  try {
    const { image, language = 'en' } = req.body;
    if (!image) {
      return res.status(400).json({ success: false, error: 'Image base64 payload is required.' });
    }
    const result = await yoloClientService.detectFrame(image, language);
    if (result?.success && req.body.sessionId) {
      latestVisionBySession.set(String(req.body.sessionId), { ...result, capturedAt: Date.now() });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/vision/snapshot', (req, res) => {
  const { sessionId, snapshot } = req.body || {};
  if (typeof sessionId !== 'string' || !sessionId || !snapshot || !Array.isArray(snapshot.objects)) {
    console.warn('[VISION CACHE] Rejected invalid snapshot payload');
    return res.status(400).json({ success: false, error: 'sessionId and snapshot.objects are required.' });
  }
  latestVisionBySession.set(sessionId, snapshot);
  const now = Date.now();
  for (const [id, cached] of latestVisionBySession.entries()) {
    if (snapshotAgeMs(cached) > VISION_SNAPSHOT_MAX_AGE_MS) latestVisionBySession.delete(id);
  }
  if (latestVisionBySession.size > 100) latestVisionBySession.delete(latestVisionBySession.keys().next().value);
  console.log(`[VISION CACHE] Updated session=${sessionId} objects=${snapshot.objects.length} ageMs=${now - Number(snapshot.capturedAt || now)}`);
  res.json({ success: true });
});

app.post(['/api/vision/detect-bus', '/api/yolo/bus'], async (req, res) => {
  try {
    const { image, language = 'en' } = req.body;
    if (!image) {
      return res.status(400).json({ success: false, error: 'Image base64 payload is required.' });
    }
    const result = await yoloClientService.detectBus(image, language);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/vision/detect-medicine', async (req, res) => {
  try {
    const { image, language = 'en' } = req.body;
    if (!image) {
      return res.status(400).json({ success: false, error: 'Image base64 payload is required.' });
    }
    const result = await yoloClientService.detectMedicine(image, language);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 1.2 OCR Reading Assistant endpoints (Module 5)
app.get('/api/ocr/health', async (req, res) => {
  const status = await ocrClientService.checkHealth();
  res.json(status);
});

const desiredServices = { yolo: false, ocr: false };
const serviceStopTimers = { yolo: null, ocr: null };

app.post('/api/services/mode', async (req, res) => {
  const { yolo = false, ocr = false, mode = 'unknown' } = req.body || {};
  desiredServices.yolo = Boolean(yolo);
  desiredServices.ocr = Boolean(ocr);

  if (serviceStopTimers.yolo) { clearTimeout(serviceStopTimers.yolo); serviceStopTimers.yolo = null; }
  if (serviceStopTimers.ocr) { clearTimeout(serviceStopTimers.ocr); serviceStopTimers.ocr = null; }

  console.log(`[ServiceLifecycle] mode="${mode}" -> yolo=${desiredServices.yolo}, ocr=${desiredServices.ocr}`);

  if (desiredServices.yolo) {
    yoloClientService.ensureServerRunning(500);
  } else {
    serviceStopTimers.yolo = setTimeout(() => {
      if (!desiredServices.yolo) yoloClientService.stopServer();
    }, 1500);
  }

  if (desiredServices.ocr) {
    ocrClientService.ensureServerRunning(500);
  } else {
    // Keep OCR warm for 20s across brief modal previews before freeing RAM
    serviceStopTimers.ocr = setTimeout(() => {
      if (!desiredServices.ocr) ocrClientService.stopServer();
    }, 20000);
  }

  res.json({ success: true, desired: { ...desiredServices } });
});

app.post('/api/ocr/analyze', async (req, res) => {
  try {
    const {
      image,
      language = 'en',
      mode = 'glance',
      categoryHint = null,
      generateAudio = false,
      fastGlance = false,
      userPhone = null,
      uid = null,
    } = req.body;
    if (!image) {
      return res.status(400).json({ success: false, error: 'Image base64 payload is required.' });
    }

    const ready = await ocrClientService.ensureServerRunning(fastGlance ? 1500 : 25000);
    if (!ready) {
      return res.status(503).json({
        success: false,
        starting: Boolean(ocrClientService.spawnedProcess),
        error: 'OCR service not ready',
        spokenSummary: ocrClientService.spawnedProcess
          ? 'OCR engine is starting. Please try again shortly.'
          : 'Text reading service is unavailable. Check the OCR server.',
      });
    }

    // Step 1: Run OCR through Python microservice (Port 5004)
    const rawOcr = await ocrClientService.readFrame(image, mode, categoryHint, language);

    if (rawOcr?.busy) {
      return res.status(429).json({
        success: false,
        busy: true,
        error: rawOcr.error || 'OCR engine busy processing previous frame.',
      });
    }

    if (!rawOcr?.success && rawOcr?.error !== 'image_blurry') {
      const statusCode = rawOcr?.error && String(rawOcr.error).includes('503') ? 503 : 502;
      return res.status(statusCode).json({
        success: false,
        error: rawOcr?.error || 'OCR service failed.',
        spokenSummary: rawOcr?.spoken_summary || 'Unable to scan text right now. Please try again.',
      });
    }

    // Step 2: Semantic LLM entity extraction & accessible announcement formulation
    const semanticResult = await ocrSemanticService.processSemanticResult(rawOcr, language, {
      skipLlm: Boolean(fastGlance),
    });

    // Optional read-aloud audio uses the same voice as the assistant.
    let audioUrl = null;
    let audioBase64 = null;
    if (generateAudio && semanticResult.spokenSummary) {
      try {
        const ttsResult = await synthesizeSpeech(semanticResult.spokenSummary, language);
        if (ttsResult?.audioBuffer) {
          audioBase64 = ttsResult.audioBuffer.toString('base64');
        }
      } catch (ttsErr) {
        console.warn('[OCR TTS Error]:', ttsErr.message);
      }
    }

    // Broadcast reading event to family companion / caregiver portal in real time
    if (!fastGlance) {
      io.emit('ocr_reading_event', {
        category: semanticResult.category,
        spokenSummary: semanticResult.spokenSummary,
        text: semanticResult.rawText,
        timestamp: Date.now()
      });
    }

    // Non-blocking async persistence to Neon Postgres (manual/deep scans only, never continuous ticks)
    if (semanticResult.rawText && !fastGlance) {
      databaseService.logOcrScan({
        phone: userPhone,
        uid,
        category: semanticResult.category,
        rawText: semanticResult.rawText,
        structuredData: semanticResult.structuredData,
        spokenSummary: semanticResult.spokenSummary,
        language,
      }).catch(() => {});
    }

    res.json({
      success: true,
      text: semanticResult.rawText,
      lines: semanticResult.lines,
      category: semanticResult.category,
      structuredData: semanticResult.structuredData,
      spokenSummary: semanticResult.spokenSummary,
      quality: semanticResult.quality,
      languageInfo: rawOcr?.language_info || null,
      inferenceTimeMs: semanticResult.inferenceTimeMs,
      audioBase64,
      audioUrl
    });
  } catch (err) {
    console.error('[API /api/ocr/analyze Error]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/ocr/glance', async (req, res) => {
  try {
    const { image, language = 'en', categoryHint = null } = req.body;
    if (!image) {
      return res.status(400).json({ success: false, error: 'Image base64 payload is required.' });
    }
    if (!await ocrClientService.ensureServerRunning(25000)) {
      return res.status(503).json({ success: false, error: 'OCR service not ready' });
    }
    const rawOcr = await ocrClientService.glanceScan(image, categoryHint, language);
    if (rawOcr?.busy) {
      return res.status(429).json({
        success: false,
        busy: true,
        error: rawOcr.error || 'OCR engine busy processing previous frame.',
      });
    }
    if (!rawOcr?.success) {
      return res.status(502).json({ success: false, error: rawOcr?.error || 'OCR failed' });
    }
    const result = await ocrSemanticService.processSemanticResult(rawOcr, language, { skipLlm: true });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/ocr/read-aloud', async (req, res) => {
  try {
    const { text, language = 'en' } = req.body;
    if (!text) {
      return res.status(400).json({ success: false, error: 'Text is required for read-aloud.' });
    }
    const ttsResult = await synthesizeSpeech(text, language);
    if (!ttsResult) return res.status(503).json({ success: false, code: 'TTS_UNAVAILABLE', fallback: 'device' });
    res.json({ success: true, text, language, audioBase64: ttsResult.audioBuffer.toString('base64') });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Language metadata endpoint
app.get('/api/languages', (req, res) => {
  res.json({ success: true, languages: SUPPORTED_LANGUAGES });
});

// 3. Translation Endpoint
app.post('/api/translate', async (req, res) => {
  try {
    const { text, targetLanguage } = req.body;
    if (!text) {
      return res.status(400).json({ success: false, error: 'Text is required.' });
    }
    const translatedText = await translationService.translateText(text, targetLanguage);
    res.json({ success: true, originalText: text, translatedText, targetLanguage });
  } catch (err) {
    console.error('[API /api/translate Error]:', err);
    res.status(500).json({ success: false, error: 'Translation failed.' });
  }
});

// 4. Voice assistant chat
app.post('/api/navigation/plan', async (req, res) => {
  const { query, language } = req.body || {};
  if (typeof query !== 'string' || !query.trim() || query.length > 500) {
    return res.status(400).json({ error: 'INVALID_QUERY' });
  }
  const plan = await aiAssistantService.planNavigation(query, ['hi', 'mr'].includes(language) ? language : 'en');
  if (!plan) return res.status(503).json({ error: 'PLAN_UNAVAILABLE' });
  res.json(plan);
});

app.post('/api/navigation/itinerary', async (req, res) => {
  const steps = req.body?.steps;
  if (!Array.isArray(steps) || !steps.length || steps.length > 100 ||
      !steps.every(s => Number.isFinite(s?.meters) && s.meters >= 0)) {
    return res.status(400).json({ error: 'INVALID_STEPS' });
  }
  const indices = await aiAssistantService.itinerarySteps(steps.map((step, index) => ({
    index, meters: Math.round(step.meters), stop: step.stop === true,
    landmark: step.landmark === true, turn: step.turn === true,
  })));
  if (!indices) return res.status(503).json({ error: 'ITINERARY_UNAVAILABLE' });
  res.json({ indices });
});

app.post('/api/chat', async (req, res) => {
  try {
    const { query, language = 'en', context: requestContext = {}, sessionId: requestedSessionId } = req.body;
    const sessionId = typeof requestedSessionId === 'string' ? requestedSessionId.trim().slice(0, 128) : '';
    if (typeof query !== 'string' || !query.trim()) {
      return res.status(400).json({ success: false, error: 'Query parameter is required.' });
    }

    const attachedSnapshot = requestContext?.visionSnapshot;
    const cachedSnapshot = sessionId ? latestVisionBySession.get(sessionId) : null;
    const attachedAgeMs = snapshotAgeMs(attachedSnapshot);
    const cachedAgeMs = snapshotAgeMs(cachedSnapshot);
    const attachedFresh = attachedAgeMs <= VISION_SNAPSHOT_MAX_AGE_MS;
    const cachedFresh = cachedAgeMs <= VISION_SNAPSHOT_MAX_AGE_MS;
    const visionSnapshot = attachedFresh && (!cachedFresh || attachedAgeMs <= cachedAgeMs)
      ? attachedSnapshot : (cachedFresh ? cachedSnapshot : null);
    if (sessionId && visionSnapshot) latestVisionBySession.set(sessionId, visionSnapshot);
    const context = { ...requestContext, visionSnapshot };

    // Keep camera lookup tied to the device while isolating each new conversation.
    const historyId = sessionId && context.voiceConversation && Number.isSafeInteger(context.conversationNumber)
      ? sessionId + ':' + context.conversationNumber : sessionId;
    const result = await aiAssistantService.processQuery(query, language, context, historyId);
    const answer = typeof result === 'string' ? result : (result.answer || '');
    const intent = typeof result === 'object' ? result.intent : null;

    if (!answer) {
      return res.status(500).json({ success: false, error: 'Local AI LLM returned empty answer.' });
    }

    res.json({ success: true, answer, intent, language, model: result.model, source: result.source });
  } catch {
    res.status(503).json({ success: false, code: 'ASSISTANT_UNAVAILABLE' });
  }
});

app.post('/api/stt', upload.single('audio'), transcribe);
app.post('/api/tts', synthesize);

// 7. Family Companion & User Management Endpoints (Neon Postgres via Prisma + Offline Fallback)
app.post('/api/family/register-token', async (req, res) => {
  try {
    const { token, navidoorUid, navidoorName, navidoorPhone, expiresAt } = req.body;
    if (!token) {
      return res.status(400).json({ success: false, error: 'Token is required' });
    }
    await databaseService.registerPairingToken({ token, navidoorUid, navidoorName, navidoorPhone, expiresAt });
    console.log(`[Backend /api/family/register-token] Registered token ${token} (expires in 5 min)`);
    res.json({ success: true, token });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Securely validate and claim pairing token
app.post('/api/family/claim-token', async (req, res) => {
  try {
    const { token, companionUid, companionName, companionPhone, companionRelationship } = req.body;
    if (!token) {
      return res.status(400).json({ success: false, error: 'Token is required' });
    }
    const result = await databaseService.claimPairingToken({
      token,
      companionUid,
      companionName,
      companionPhone,
      companionRelationship,
    });
    if (!result.success) {
      return res.status(result.statusCode || 400).json({ success: false, error: result.error });
    }
    res.json({ success: true, connection: result.connection, locationKey: result.locationKey });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update connection status (approve / reject / disconnect)
app.post('/api/family/update-connection', async (req, res) => {
  try {
    const { connectionId, status } = req.body;
    const updatedStatus = await databaseService.updateConnectionStatus({ connectionId, status });
    res.json({ success: true, status: updatedStatus });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Notify request
app.post('/api/family/notify-request', async (req, res) => {
  try {
    const connection = req.body;
    if (connection && connection.navidoorPhone && connection.companionPhone) {
      await databaseService.connectFamilyDirect({
        userPhone: connection.navidoorPhone,
        familyPhone: connection.companionPhone,
        familyName: connection.companionName,
        relationship: connection.companionRelationship,
        status: connection.status || 'pending',
      });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/user/pending-requests', async (req, res) => {
  try {
    const { phone, uid } = req.query;
    const requests = await databaseService.getPendingRequests({ phone, uid });
    res.json({ success: true, requests });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/user/approve-connection', async (req, res) => {
  try {
    const { userPhone, familyPhone, action, approved, connectionId } = req.body;
    const isApproved = approved !== undefined ? approved : action === 'accept';
    const newStatus = isApproved ? 'connected' : 'rejected';
    const status = await databaseService.updateConnectionStatus({
      connectionId,
      userPhone,
      familyPhone,
      status: newStatus,
    });
    res.json({ success: true, status });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.all(['/api/family/connection-status', '/api/family/connection-status/get'], async (req, res) => {
  try {
    const phone = req.query.phone || (req.body && req.body.familyPhone);
    const { requests, connectedUsers } = await databaseService.getConnectionStatus({ phone });
    res.json({ success: true, requests, connectedUsers });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/family/connect', async (req, res) => {
  try {
    const { familyPhone, familyName, relationship, userPhone } = req.body;
    const result = await databaseService.connectFamilyDirect({
      familyPhone,
      familyName,
      relationship,
      userPhone,
    });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/family/login', async (req, res) => {
  try {
    const { phone, password } = req.body;
    const result = await databaseService.loginFamilyUser({ phone, password });
    if (!result.success) {
      return res.status(401).json({ success: false, error: result.error });
    }
    res.json({
      success: true,
      user: result.user,
      member: result.user,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post(['/api/family/register', '/api/family/signup'], async (req, res) => {
  try {
    const { name, phone, relationship, email, password, uid } = req.body;
    const familyMember = await databaseService.registerFamilyUser({
      name,
      phone,
      relationship,
      email,
      password,
      uid,
    });
    res.json({
      success: true,
      user: familyMember,
      member: familyMember,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get(['/api/family/dashboard', '/api/family/dashboard-data'], async (req, res) => {
  try {
    const { phone, userPhone } = req.query;
    const data = await databaseService.getFamilyDashboard({ phone, userPhone });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 8. Hybrid Mobile Sync, Medical ID, Medications, History & SOS Persistence Endpoints
app.get('/api/user/bootstrap', async (req, res) => {
  try {
    const { phone, uid } = req.query;
    const data = await databaseService.getBootstrapData({ phone, uid });
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/user/profile', async (req, res) => {
  try {
    const user = await databaseService.ensureUser(req.body || {});
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/medical-profile', async (req, res) => {
  try {
    const profile = await databaseService.getMedicalProfile(req.query.phone);
    res.json({ success: true, profile });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/medical-profile', async (req, res) => {
  try {
    const profile = await databaseService.upsertMedicalProfile(req.body || {});
    res.json({ success: true, profile });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/emergency-contacts', async (req, res) => {
  try {
    const contacts = await databaseService.listEmergencyContacts(req.query.phone);
    res.json({ success: true, contacts });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/emergency-contacts', async (req, res) => {
  try {
    const contact = await databaseService.addEmergencyContact(req.body || {});
    res.json({ success: true, contact });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/emergency-contacts/:id', async (req, res) => {
  try {
    const contact = await databaseService.updateEmergencyContact(req.params.id, req.body || {});
    if (!contact) return res.status(404).json({ success: false, error: 'Emergency contact not found.' });
    res.json({ success: true, contact });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/emergency-contacts/:id', async (req, res) => {
  try {
    const result = await databaseService.deleteEmergencyContact(req.params.id);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 8.1 Telegram Bot Safety Integration Endpoints (token stays strictly server-side)
app.get('/api/telegram/status', (_req, res) => {
  res.json({ success: true, ...telegramService.getPublicStatus() });
});

app.post('/api/telegram/link-token', async (req, res) => {
  try {
    const { phone, uid, userName, contactId, contactName, contactPhone, contactRelation } = req.body || {};
    if (!contactId && !contactPhone) {
      return res.status(400).json({ success: false, error: 'contactId is required.' });
    }
    if (!telegramService.isConfigured()) {
      return res.status(503).json({
        success: false,
        configured: false,
        code: 'TELEGRAM_NOT_CONFIGURED',
        error: 'Telegram Bot is not configured on the backend yet. Set TELEGRAM_BOT_TOKEN in backend/.env.',
      });
    }
    const botUsername = await telegramService.resolveBotUsername();
    if (!botUsername) {
      return res.status(503).json({
        success: false,
        configured: true,
        code: 'BOT_USERNAME_UNAVAILABLE',
        error: 'Could not determine Telegram bot username. Check TELEGRAM_BOT_USERNAME or bot token.',
      });
    }

    const { rawToken, tokenHash } = telegramService.generateLinkToken();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const created = await databaseService.createTelegramLinkToken({
      userPhone: phone,
      userUid: uid,
      userName,
      contactId,
      contactName,
      contactPhone,
      contactRelation,
      tokenHash,
      expiresAt,
    });
    if (!created.found) {
      return res.status(404).json({ success: false, error: 'Save this emergency contact before linking Telegram.' });
    }

    const deepLink = telegramService.buildDeepLink(botUsername, rawToken);
    res.json({
      success: true,
      configured: true,
      botUsername,
      contactId: created.contact?.id || contactId,
      deepLink,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/telegram/webhook', async (req, res) => {
  try {
    const secretHeader = req.get('x-telegram-bot-api-secret-token');
    if (!telegramService.verifyWebhookSecret(secretHeader)) {
      return res.status(401).json({ ok: false, error: 'Invalid webhook secret.' });
    }
    const result = await telegramService.handleIncomingUpdate(req.body, { databaseService });
    res.json({ ok: true, ...result });
  } catch (err) {
    console.warn('[API /api/telegram/webhook Error]:', err.message);
    res.status(200).json({ ok: true });
  }
});

app.post('/api/telegram/test-alert', async (req, res) => {
  try {
    const result = await sosAlertService.sendTestAlert(req.body || {});
    if (!result.success) {
      const status = result.code === 'RATE_LIMITED' ? 429 : result.code === 'TELEGRAM_NOT_CONFIGURED' ? 503 : 400;
      return res.status(status).json(result);
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/medicines', async (req, res) => {
  try {
    const medicines = await databaseService.listMedications(req.query.phone);
    const dateKey = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : getLocalDateKey();
    const schedule = buildScheduleForDate(medicines, dateKey, new Date());
    const adherence = computeAdherenceStats(medicines, new Date());
    res.json({ success: true, medicines, schedule, adherence });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/medicines', async (req, res) => {
  try {
    const medicine = await databaseService.addMedication(req.body || {});
    res.json({ success: true, medicine });
  } catch (err) {
    const status = err instanceof MedicationValidationError ? err.status : 500;
    res.status(status).json({ success: false, error: err.message, code: err.code || 'MEDICATION_CREATE_FAILED' });
  }
});

app.put('/api/medicines/:id', async (req, res) => {
  try {
    const medicine = await databaseService.updateMedication(req.params.id, req.body || {});
    if (!medicine) return res.status(404).json({ success: false, error: 'Medication not found' });
    res.json({ success: true, medicine });
  } catch (err) {
    const status = err instanceof MedicationValidationError ? err.status : 500;
    res.status(status).json({ success: false, error: err.message, code: err.code || 'MEDICATION_UPDATE_FAILED' });
  }
});

const handleDoseAction = async (req, res) => {
  try {
    const result = await databaseService.confirmMedicationTaken({
      medicationId: req.params.id,
      status: req.body?.status || 'TAKEN',
      scheduledDate: req.body?.scheduledDate,
      scheduledTime: req.body?.scheduledTime,
      snoozeMinutes: req.body?.snoozeMinutes,
      note: req.body?.note,
    });
    if (!result) return res.status(404).json({ success: false, error: 'Medication not found' });
    res.json({ success: true, ...result });
  } catch (err) {
    const status = err instanceof MedicationValidationError ? err.status : 500;
    res.status(status).json({ success: false, error: err.message, code: err.code || 'DOSE_ACTION_FAILED' });
  }
};

app.post('/api/medicines/:id/confirm', handleDoseAction);
app.post('/api/medicines/:id/dose', handleDoseAction);

app.post('/api/medicines/sync-missed', async (req, res) => {
  try {
    const result = await databaseService.syncMissedDoses({
      phone: req.body?.phone,
      dateKey: req.body?.dateKey,
    });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/medicines/:id', async (req, res) => {
  try {
    const result = await databaseService.deleteMedication(req.params.id);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/history', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit, 10) || 25;
    const scans = await databaseService.getOcrHistory({ phone: req.query.phone, limit });
    res.json({ success: true, scans });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/medicines/reminder-alert', async (req, res) => {
  try {
    const result = await sosAlertService.sendMedicineReminderAlert(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/sos', async (req, res) => {
  try {
    const result = await sosAlertService.triggerSos(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/sos/:id/location', async (req, res) => {
  try {
    const result = await sosAlertService.updateSosLocation(req.params.id, req.body || {});
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/sos/:id/resolve', async (req, res) => {
  try {
    const result = await sosAlertService.resolveSos(req.params.id, req.body || {});
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/location', async (req, res) => {
  try {
    const snapshot = await databaseService.logLocationSnapshot(req.body || {});
    res.json({ success: true, snapshot });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[NAVIDOOR Node.js + Express.js + Socket.IO Backend] Server running on http://0.0.0.0:${PORT} (LAN accessible)`);
  telegramService.startPollingIfEnabled({ databaseService });
});

const shutdownVisionServices = () => {
  telegramService.stopPolling();
  yoloClientService.stopServer();
  ocrClientService.stopServer();
  process.exit(0);
};
process.on('SIGINT', shutdownVisionServices);
process.on('SIGTERM', shutdownVisionServices);
