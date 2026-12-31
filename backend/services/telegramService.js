/**
 * NAVIDOOR Telegram Bot Service (Server-Side Only)
 *
 * Uses the free Telegram Bot HTTP API directly via built-in fetch.
 * - Credentials (TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET) stay strictly server-side.
 * - Supports secure one-time deep-link onboarding via /start <token> (stored as SHA-256 hash).
 * - Supports both webhook delivery (with secret-token verification) and local long-polling.
 * - Supports sendMessage, sendLocation (live_period), editMessageLiveLocation, stopMessageLiveLocation.
 */

const crypto = require('node:crypto');

const TELEGRAM_API_BASE = 'https://api.telegram.org';
const MAX_PROCESSED_UPDATES = 250;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hashLinkToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

function generateLinkToken() {
  // 18 random bytes -> 24 URL-safe chars ([A-Za-z0-9_-]), well inside Telegram's 64-char /start limit
  const rawToken = crypto.randomBytes(18).toString('base64url');
  return { rawToken, tokenHash: hashLinkToken(rawToken) };
}

function buildDeepLink(botUsername, rawToken) {
  const cleanUser = String(botUsername || '').trim().replace(/^@/, '');
  if (!cleanUser || !rawToken) return null;
  return `https://t.me/${encodeURIComponent(cleanUser)}?start=${encodeURIComponent(rawToken)}`;
}

function safeEqualSecret(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function createTelegramService(options = {}) {
  const getEnv = options.getEnv || (() => process.env);
  const fetchImpl = options.fetchImpl || globalThis.fetch;

  let cachedBotUsername = null;
  let pollingActive = false;
  let pollingAbortController = null;
  let pollingOffset = 0;
  let pollingTimer = null;
  const processedUpdateIds = new Set();

  function getConfig() {
    const env = getEnv();
    const token = (env.TELEGRAM_BOT_TOKEN || '').trim();
    const botUsername = (env.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@/, '');
    const webhookSecret = (env.TELEGRAM_WEBHOOK_SECRET || '').trim();
    const pollingEnabled = String(env.TELEGRAM_POLLING_ENABLED || 'true').toLowerCase() !== 'false';
    const isTest = env.NODE_ENV === 'test';
    return { token, botUsername, webhookSecret, pollingEnabled, isTest };
  }

  function isConfigured() {
    return Boolean(getConfig().token);
  }

  function getPublicStatus() {
    const { token, botUsername, webhookSecret, pollingEnabled } = getConfig();
    const configured = Boolean(token);
    return {
      configured,
      botUsername: botUsername || cachedBotUsername || null,
      mode: !configured
        ? 'disabled'
        : pollingActive
          ? 'polling'
          : webhookSecret
            ? 'webhook'
            : pollingEnabled
              ? 'polling_idle'
              : 'webhook',
      pollingActive,
      webhookSecretConfigured: Boolean(webhookSecret),
    };
  }

  function verifyWebhookSecret(headerValue) {
    const { webhookSecret } = getConfig();
    if (!webhookSecret) return true;
    return safeEqualSecret(String(headerValue || ''), webhookSecret);
  }

  async function callApi(method, payload = {}, { timeoutMs = 10000 } = {}) {
    const { token } = getConfig();
    if (!token) {
      return { ok: false, errorCode: 'NOT_CONFIGURED', description: 'Telegram bot token is not configured on the server.' };
    }
    if (typeof fetchImpl !== 'function') {
      return { ok: false, errorCode: 'NO_FETCH', description: 'HTTP client unavailable.' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(`${TELEGRAM_API_BASE}/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.ok) {
        return {
          ok: false,
          status: response.status,
          errorCode: json?.error_code || response.status,
          description: json?.description || `Telegram API error (${response.status})`,
        };
      }
      return { ok: true, result: json.result };
    } catch (err) {
      return {
        ok: false,
        errorCode: err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR',
        description: err?.name === 'AbortError' ? 'Telegram API request timed out.' : 'Unable to reach Telegram API.',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function resolveBotUsername() {
    const { botUsername, token } = getConfig();
    if (botUsername) {
      cachedBotUsername = botUsername;
      return botUsername;
    }
    if (cachedBotUsername) return cachedBotUsername;
    if (!token) return null;

    const me = await callApi('getMe', {}, { timeoutMs: 6000 });
    if (me.ok && me.result?.username) {
      cachedBotUsername = me.result.username;
      return cachedBotUsername;
    }
    return null;
  }

  async function sendMessage(chatId, text, extra = {}) {
    if (!chatId || !text) {
      return { ok: false, errorCode: 'INVALID_PARAMS', description: 'chatId and text are required.' };
    }
    return callApi('sendMessage', {
      chat_id: String(chatId),
      text: String(text),
      parse_mode: 'HTML',
      disable_web_page_preview: false,
      ...extra,
    });
  }

  async function sendLocation(chatId, { latitude, longitude, livePeriodSeconds, horizontalAccuracy } = {}) {
    if (!chatId || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return { ok: false, errorCode: 'INVALID_PARAMS', description: 'chatId and valid coordinates are required.' };
    }
    const payload = {
      chat_id: String(chatId),
      latitude,
      longitude,
    };
    if (Number.isFinite(livePeriodSeconds) && livePeriodSeconds >= 60 && livePeriodSeconds <= 86400) {
      payload.live_period = Math.round(livePeriodSeconds);
    }
    if (Number.isFinite(horizontalAccuracy) && horizontalAccuracy >= 0) {
      payload.horizontal_accuracy = Math.min(1500, Math.round(horizontalAccuracy));
    }
    return callApi('sendLocation', payload);
  }

  async function editMessageLiveLocation(chatId, messageId, { latitude, longitude, horizontalAccuracy } = {}) {
    if (!chatId || !messageId || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return { ok: false, errorCode: 'INVALID_PARAMS', description: 'chatId, messageId and valid coordinates are required.' };
    }
    const payload = {
      chat_id: String(chatId),
      message_id: Number(messageId),
      latitude,
      longitude,
    };
    if (Number.isFinite(horizontalAccuracy) && horizontalAccuracy >= 0) {
      payload.horizontal_accuracy = Math.min(1500, Math.round(horizontalAccuracy));
    }
    return callApi('editMessageLiveLocation', payload);
  }

  async function stopMessageLiveLocation(chatId, messageId) {
    if (!chatId || !messageId) {
      return { ok: false, errorCode: 'INVALID_PARAMS', description: 'chatId and messageId are required.' };
    }
    return callApi('stopMessageLiveLocation', {
      chat_id: String(chatId),
      message_id: Number(messageId),
    });
  }

  async function handleIncomingUpdate(update, { databaseService }) {
    if (!update || typeof update !== 'object') return { handled: false, reason: 'invalid_update' };

    if (update.update_id !== undefined) {
      const uidKey = String(update.update_id);
      if (processedUpdateIds.has(uidKey)) {
        return { handled: true, deduplicated: true };
      }
      processedUpdateIds.add(uidKey);
      if (processedUpdateIds.size > MAX_PROCESSED_UPDATES) {
        const oldest = processedUpdateIds.values().next().value;
        processedUpdateIds.delete(oldest);
      }
    }

    const msg = update.message || update.edited_message;
    const chatId = msg?.chat?.id;
    const rawText = typeof msg?.text === 'string' ? msg.text.trim() : '';
    if (!chatId || !rawText) return { handled: false, reason: 'no_text_message' };

    const username = msg.from?.username || null;
    const firstName = msg.from?.first_name || msg.chat?.first_name || null;

    // 1. Secure one-time linking: /start <rawToken>
    const startMatch = rawText.match(/^\/start(?:@\w+)?(?:\s+([A-Za-z0-9_-]{8,64}))?$/);
    if (startMatch) {
      const rawToken = startMatch[1];
      if (!rawToken) {
        await sendMessage(
          chatId,
          '<b>NAVIDOOR Safety Bot</b>\n\nTo receive emergency SOS alerts, ask the NAVIDOOR user to add you in <i>Settings → Emergency Contacts</i> and tap <b>Link Telegram</b>, then open the secure link they share with you.\n\nCommands:\n/status — Check linked contacts\n/stop — Unlink & stop alerts'
        );
        return { handled: true, command: 'start_help' };
      }

      const result = await databaseService.consumeTelegramLinkToken({
        tokenHash: hashLinkToken(rawToken),
        chatId,
        username,
        firstName,
      });

      if (!result.success) {
        const reasonMessage = result.reason === 'expired'
          ? 'This linking link has <b>expired</b>. Please ask the NAVIDOOR user to generate a new link in Settings.'
          : result.reason === 'used'
            ? 'This linking link has <b>already been used</b>. Each link works only once for your security.'
            : 'This linking link is <b>invalid or revoked</b>. Please request a fresh link from the NAVIDOOR user.';
        await sendMessage(chatId, `<b>NAVIDOOR Safety Link Failed</b>\n\n${reasonMessage}`);
        return { handled: true, command: 'start_failed', reason: result.reason };
      }

      const userLabel = escapeHtml(result.userName || 'your NAVIDOOR contact');
      const contactLabel = escapeHtml(result.contact?.name || firstName || 'Emergency Contact');
      await sendMessage(
        chatId,
        `<b>Connected to NAVIDOOR Safety Alerts</b>\n\n` +
        `Hello ${contactLabel}, this chat is now securely linked as an emergency contact for <b>${userLabel}</b>.\n\n` +
        `You will automatically receive:\n` +
        `• Emergency SOS alerts with GPS & Google Maps link\n` +
        `• Live location updates during active SOS\n` +
        `• Medicine reminder alerts (when enabled)\n\n` +
        `Send /status anytime to check your link or /stop to unlink.`
      );
      return { handled: true, command: 'linked', contactId: result.contact?.id };
    }

    // 2. Opt-out / unlink from Telegram side
    if (/^\/(stop|unlink)(?:@\w+)?$/i.test(rawText)) {
      const res = await databaseService.unlinkTelegramByChatId(chatId);
      if (res.unlinkedCount > 0) {
        const names = res.users.map(escapeHtml).join(', ');
        await sendMessage(
          chatId,
          `<b>Unlinked from NAVIDOOR</b>\n\nYou have been removed from emergency Telegram alerts for: <b>${names}</b>.\nYou can re-link anytime using a new link from Settings.`
        );
      } else {
        await sendMessage(chatId, 'This Telegram chat is not currently linked to any NAVIDOOR emergency contact.');
      }
      return { handled: true, command: 'unlinked', unlinkedCount: res.unlinkedCount };
    }

    // 3. Status check
    if (/^\/status(?:@\w+)?$/i.test(rawText)) {
      const links = await databaseService.getLinkedContactsByChatId(chatId);
      if (!links.length) {
        await sendMessage(chatId, 'This chat is not currently linked to any NAVIDOOR user.');
      } else {
        const lines = links.map(
          (l) => `• <b>${escapeHtml(l.userName)}</b> (as ${escapeHtml(l.contactName)}) — ${l.alertsEnabled ? 'Alerts ON' : 'Alerts PAUSED'}`
        );
        await sendMessage(chatId, `<b>NAVIDOOR Linked Alerts</b>\n\n${lines.join('\n')}\n\nSend /stop to unlink.`);
      }
      return { handled: true, command: 'status', count: links.length };
    }

    // 4. Help
    if (/^\/help(?:@\w+)?$/i.test(rawText)) {
      await sendMessage(
        chatId,
        '<b>NAVIDOOR Safety Bot Help</b>\n\n/status — View active emergency links\n/stop — Unlink this chat from alerts\n\nTo add a new link, open NAVIDOOR → Settings → Emergency Contacts → Link Telegram.'
      );
      return { handled: true, command: 'help' };
    }

    return { handled: false, reason: 'unrecognized_command' };
  }

  async function pollOnce(databaseService) {
    if (!pollingActive || !isConfigured()) return;
    pollingAbortController = new AbortController();
    const { token } = getConfig();
    if (!token) return;

    try {
      const response = await fetchImpl(
        `${TELEGRAM_API_BASE}/bot${token}/getUpdates?offset=${pollingOffset}&timeout=20`,
        { signal: pollingAbortController.signal }
      );
      const json = await response.json().catch(() => null);
      if (response.status === 409) {
        console.warn('[TelegramService] Webhook is already set (HTTP 409); stopping long-polling.');
        stopPolling();
        return;
      }
      if (json?.ok && Array.isArray(json.result)) {
        for (const update of json.result) {
          pollingOffset = Math.max(pollingOffset, Number(update.update_id) + 1);
          await handleIncomingUpdate(update, { databaseService }).catch((err) => {
            console.warn('[TelegramService] Failed processing update:', err.message);
          });
        }
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        console.warn('[TelegramService] Polling retry after error:', err.message);
      }
    } finally {
      if (pollingActive) {
        pollingTimer = setTimeout(() => { void pollOnce(databaseService); }, 1500);
        if (typeof pollingTimer.unref === 'function') pollingTimer.unref();
      }
    }
  }

  function startPollingIfEnabled({ databaseService }) {
    const { token, pollingEnabled, isTest } = getConfig();
    if (!token || !pollingEnabled || isTest || pollingActive) return false;
    pollingActive = true;
    console.log('[TelegramService] Starting Telegram Bot long-polling for /start links...');
    void pollOnce(databaseService);
    return true;
  }

  function stopPolling() {
    pollingActive = false;
    if (pollingTimer) {
      clearTimeout(pollingTimer);
      pollingTimer = null;
    }
    if (pollingAbortController) {
      pollingAbortController.abort();
      pollingAbortController = null;
    }
  }

  return {
    isConfigured,
    getPublicStatus,
    verifyWebhookSecret,
    generateLinkToken,
    hashLinkToken,
    buildDeepLink,
    resolveBotUsername,
    callApi,
    sendMessage,
    sendLocation,
    editMessageLiveLocation,
    stopMessageLiveLocation,
    handleIncomingUpdate,
    startPollingIfEnabled,
    stopPolling,
  };
}

const telegramService = createTelegramService();

module.exports = {
  createTelegramService,
  telegramService,
  escapeHtml,
  hashLinkToken,
  generateLinkToken,
  buildDeepLink,
};
