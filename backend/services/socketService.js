const { createHash } = require('node:crypto');
const aiAssistantService = require('./aiAssistantService');
const translationService = require('./translationService');
const databaseService = require('./databaseService');

function setupSocketIO(io, options = {}) {
  const { sosAlertService = null } = options;
  io.phoneSockets = {};
  io.socketPhones = {};

  io.on('connection', (socket) => {
    console.log(`[Socket.IO] New client connected: ${socket.id}`);

    socket.emit('server:ready', {
      message: 'NAVIDOOR Real-Time Socket.IO Server Connected',
      socketId: socket.id,
      timestamp: new Date().toISOString()
    });

    // Register socket with phone number and role
    socket.on('register', (data) => {
      const { phone, role, name, uid } = data || {};
      if (phone) {
        const cleanPhone = phone.replace(/[\s\-\(\)]/g, '');
        const previous = io.socketPhones[socket.id];
        if (previous && io.phoneSockets[previous] === socket.id) delete io.phoneSockets[previous];
        if (previous !== cleanPhone) socket.data.locationSubscription = null;
        io.phoneSockets[cleanPhone] = socket.id;
        io.socketPhones[socket.id] = cleanPhone;
        console.log(`[Socket.IO] Registered client ${role} (${cleanPhone}) on socket ${socket.id}`);

        databaseService.ensureUser({
          phone: cleanPhone,
          uid,
          name,
          role: role === 'family_member' ? 'FAMILY_MEMBER' : 'NAVIDOOR_USER',
        }).catch(() => {});
      }
    });

    // 1. Real-time dynamic AI Q&A via WebSockets
    socket.on('chat:query', async (data) => {
      try {
        const { query, language = 'en' } = data || {};
        if (!query) return;

        const { answer } = await aiAssistantService.processQuery(query, language, {}, socket.id);
        socket.emit('chat:response', {
          success: true,
          query,
          answer,
          language,
          timestamp: new Date().toISOString()
        });
      } catch (err) {
        socket.emit('chat:error', { error: 'Failed to process chat query' });
      }
    });

    // 2. Real-time Live Translation Event
    socket.on('translate:text', async (data) => {
      try {
        const { text, targetLanguage = 'en' } = data || {};
        if (!text) return;

        const translatedText = await translationService.translateText(text, targetLanguage);
        socket.emit('translate:result', {
          success: true,
          originalText: text,
          translatedText,
          targetLanguage
        });
      } catch (err) {
        socket.emit('translate:error', { error: 'Translation error' });
      }
    });

    // 3. Real-Time Emergency SOS Broadcast Channel (deduplicated through sosAlertService when wired)
    socket.on('emergency:sos', async (data) => {
      console.log(`[Socket.IO] EMERGENCY SOS ALERT from ${socket.id}:`, data);
      const phone = io.socketPhones[socket.id] || data?.phone || 'Unknown User';

      if (sosAlertService) {
        try {
          await sosAlertService.triggerSos({
            phone,
            uid: data?.uid,
            userName: data?.userName,
            latitude: typeof data?.latitude === 'number' ? data.latitude : undefined,
            longitude: typeof data?.longitude === 'number' ? data.longitude : undefined,
            accuracy: typeof data?.accuracy === 'number' ? data.accuracy : undefined,
            address: typeof data?.location === 'string' ? data.location : data?.address,
            triggerSource: data?.triggerSource || 'socket',
            context: data?.context,
            clientEventId: data?.clientEventId,
          });
        } catch (err) {
          console.warn('[Socket.IO emergency:sos] Dispatch error:', err.message);
        }
        return;
      }

      io.emit('emergency:broadcast', {
        alertType: 'SOS_TRIGGERED',
        socketId: socket.id,
        phone: phone,
        location: data?.location || 'Location unavailable',
        timestamp: new Date().toISOString()
      });

      // Async persistence to Neon Postgres (never blocks SOS broadcast)
      databaseService.logSosAlert({
        phone,
        latitude: typeof data?.latitude === 'number' ? data.latitude : undefined,
        longitude: typeof data?.longitude === 'number' ? data.longitude : undefined,
        address: typeof data?.location === 'string' ? data.location : data?.address,
        clientEventId: data?.clientEventId,
      }).catch(() => {});
    });

    // 4. Live Spatial Vision Alert Channel
    socket.on('spatial:alert', (data) => {
      socket.broadcast.emit('spatial:update', {
        senderId: socket.id,
        obstacle: data ? data.obstacle : 'Chair 1.2m',
        timestamp: new Date().toISOString()
      });
    });

    // 5. Family live tracking events
    // GPS is ephemeral. Send only to the approved companion viewing this connection.
    socket.on('family:watchLocation', (request) => {
      const { connectionId, locationKey } = request || {};
      socket.data.locationSubscription = typeof connectionId === 'string' &&
        typeof locationKey === 'string' && /^[a-f0-9]{64}$/.test(locationKey)
        ? { connectionId, keyHash: createHash('sha256').update(locationKey).digest('hex') }
        : null;
    });

    socket.on('family:locationUpdate', async (data, acknowledge) => {
      if (typeof acknowledge !== 'function') return;
      const { connectionId, latitude, longitude, timestamp } = data || {};
      const sender = io.socketPhones[socket.id];
      if (!sender || typeof connectionId !== 'string' ||
          !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
          Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || (!latitude && !longitude) ||
          !Number.isFinite(timestamp) || Math.abs(Date.now() - timestamp) > 30000) return acknowledge('unavailable');
      try {
        const grant = await databaseService.locationRecipient(connectionId, sender);
        if (!grant || io.socketPhones[socket.id] !== sender) return acknowledge('unpaired');
        const recipient = io.sockets.sockets.get(io.phoneSockets[grant.phone]);
        const subscription = recipient?.data.locationSubscription;
        if (!subscription || subscription.connectionId !== connectionId || subscription.keyHash !== grant.keyHash ||
            io.socketPhones[recipient.id] !== grant.phone) return acknowledge('waiting');
        recipient.emit('family:position', { connectionId, latitude, longitude, timestamp });
        acknowledge('sent');
      } catch {
        acknowledge('offline');
      }
    });

    socket.on('family:journeyUpdate', (data) => {
      const { userPhone, journey } = data || {};
      if (userPhone && journey) {
        io.emit(`family:journey:${userPhone}`, { journey, timestamp: Date.now() });
      }
    });

    socket.on('family:activityUpdate', (data) => {
      const { userPhone, activity } = data || {};
      if (userPhone && activity) {
        io.emit(`family:activity:${userPhone}`, { activity, timestamp: Date.now() });
      }
    });

    socket.on('family:medicineUpdate', (data) => {
      const { userPhone, medicines } = data || {};
      if (userPhone && medicines) {
        io.emit(`family:medicines:${userPhone}`, { medicines, timestamp: Date.now() });
      }
    });

    // 6. Real-time Family Companion QR Pairing & Connection Events
    socket.on('family:connectionRequest', (data) => {
      const phone = typeof data?.navidoorPhone === 'string' && data.navidoorPhone.replace(/[\s\-\(\)]/g, '');
      if (phone) io.sockets.sockets.get(io.phoneSockets[phone])?.emit('family:connectionRequest', data);
    });

    socket.on('family:connectionApproved', (data) => {
      console.log('[Socket.IO] Real-time family:connectionApproved received:', data);
      io.emit('family:connectionResponse', { approved: true, ...data });
      if (data?.connectionId || (data?.userPhone && data?.familyPhone)) {
        databaseService.updateConnectionStatus({
          connectionId: data.connectionId,
          userPhone: data.userPhone,
          familyPhone: data.familyPhone,
          status: 'connected',
        }).catch(() => {});
      }
    });

    socket.on('family:connectionRejected', (data) => {
      console.log('[Socket.IO] Real-time family:connectionRejected received:', data);
      io.emit('family:connectionResponse', { approved: false, ...data });
      if (data?.connectionId || (data?.userPhone && data?.familyPhone)) {
        databaseService.updateConnectionStatus({
          connectionId: data.connectionId,
          userPhone: data.userPhone,
          familyPhone: data.familyPhone,
          status: 'rejected',
        }).catch(() => {});
      }
    });

    socket.on('family:disconnected', (data) => {
      console.log('[Socket.IO] Real-time family:disconnected received:', data);
      io.emit('family:connectionRevoked', data);
      if (data?.connectionId || (data?.userPhone && data?.familyPhone)) {
        databaseService.updateConnectionStatus({
          connectionId: data.connectionId,
          userPhone: data.userPhone,
          familyPhone: data.familyPhone,
          status: 'rejected',
        }).catch(() => {});
      }
    });

    socket.on('disconnect', () => {
      const phone = io.socketPhones[socket.id];
      if (phone) {
        console.log(`[Socket.IO] Unregistered phone ${phone}`);
        if (io.phoneSockets[phone] === socket.id) delete io.phoneSockets[phone];
        delete io.socketPhones[socket.id];
      }
      console.log(`[Socket.IO] Client disconnected: ${socket.id}`);
    });
  });
}

module.exports = { setupSocketIO };
