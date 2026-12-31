/**
 * NAVIDOOR Database Service (Neon Postgres via Prisma + Offline In-Memory Fallback)
 * Centralizes persistence for Users, Family Pairing, Medical ID, Medications,
 * OCR History, SOS Alerts, and Location Snapshots.
 */

const { createHash, randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { getPrismaClient } = require('../lib/prisma');
const { normalizePhone } = require('../lib/phoneUtils');
const {
  MedicationValidationError,
  VALID_LOG_STATUSES,
  buildScheduleForDate,
  getLocalDateKey,
  getLocalTimeKey,
  normalizeTimeString,
  validateMedicationPayload,
} = require('./medicationScheduleService');

const DEFAULT_USER_PHONE = '+919812345678';

// Lightweight in-memory fallback when Neon DB is offline or unconfigured
const memoryStore = {
  users: new Map(),
  medicalProfiles: new Map(),
  emergencyContacts: new Map(),
  telegramLinkTokens: new Map(),
  pairingTokens: new Map(),
  connections: [],
  medications: new Map(),
  ocrScans: [],
  sosAlerts: [],
  locations: [],
};

function formatEmergencyContact(c) {
  if (!c) return null;
  return {
    id: c.id,
    name: c.name,
    relation: c.relation,
    phone: c.phone,
    isPrimary: Boolean(c.isPrimary),
    telegramLinked: Boolean(c.telegramChatId),
    telegramUsername: c.telegramUsername || null,
    telegramFirstName: c.telegramFirstName || null,
    telegramLinkedAt: c.telegramLinkedAt ? new Date(c.telegramLinkedAt).toISOString() : null,
    telegramAlertsEnabled: c.telegramAlertsEnabled !== false,
    createdAt: c.createdAt ? new Date(c.createdAt).toISOString() : undefined,
  };
}

function getMemoryContacts(phoneKey) {
  return memoryStore.emergencyContacts.get(phoneKey) || [];
}

function sortEmergencyContacts(list) {
  return [...list].sort((a, b) => {
    if (Boolean(b.isPrimary) !== Boolean(a.isPrimary)) return b.isPrimary ? 1 : -1;
    const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return ta - tb;
  });
}

function statusToClient(status) {
  return (status || 'PENDING').toLowerCase();
}

function statusToDb(status) {
  const s = (status || 'pending').toUpperCase();
  if (['PENDING', 'CONNECTED', 'REJECTED'].includes(s)) return s;
  return 'PENDING';
}

function formatConnection(conn) {
  if (!conn) return null;
  const navUser = conn.assistedUser || {};
  const famUser = conn.caregiver || {};
  return {
    id: conn.id,
    pairingToken: conn.pairingToken || null,
    navidoorUid: navUser.uid || conn.assistedUserId,
    companionUid: famUser.uid || conn.caregiverId,
    navidoorName: navUser.name || 'NAVIDOOR User',
    navidoorPhone: navUser.phone || '',
    toUserPhone: navUser.phone || '',
    companionName: famUser.name || 'Caregiver',
    companionPhone: famUser.phone || '',
    fromFamilyPhone: famUser.phone || '',
    companionRelationship: conn.relationship || 'Family Companion',
    relationship: conn.relationship || 'Family Companion',
    status: statusToClient(conn.status),
    permissions: conn.permissions || {
      canViewLocation: true,
      canViewActivity: true,
      canReceiveSOSAlerts: true,
      canControlRemoteMic: false,
    },
    createdAt: conn.createdAt ? new Date(conn.createdAt).getTime() : Date.now(),
    updatedAt: conn.updatedAt ? new Date(conn.updatedAt).getTime() : Date.now(),
  };
}

class DatabaseService {
  get db() {
    return getPrismaClient();
  }

  async ensureUser({ phone, uid, name, email, role = 'NAVIDOOR_USER', languageCode, themeMode, fontScale, speechRate }) {
    const cleanPhone = normalizePhone(phone) || (uid ? `uid_${uid}` : normalizePhone(DEFAULT_USER_PHONE));
    const db = this.db;

    if (!db) {
      const existing = memoryStore.users.get(cleanPhone) || {
        id: `mem_${cleanPhone}`,
        uid: uid || null,
        phone: cleanPhone,
        name: name || 'NAVIDOOR User',
        email: email || null,
        role,
        languageCode: languageCode || 'en',
        themeMode: themeMode || 'standard',
        fontScale: fontScale || 'normal',
        speechRate: speechRate || 1.0,
      };
      Object.assign(existing, {
        ...(uid ? { uid } : {}),
        ...(name ? { name } : {}),
        ...(email ? { email } : {}),
        ...(languageCode ? { languageCode } : {}),
        ...(themeMode ? { themeMode } : {}),
        ...(fontScale ? { fontScale } : {}),
        ...(typeof speechRate === 'number' ? { speechRate } : {}),
      });
      memoryStore.users.set(cleanPhone, existing);
      return existing;
    }

    try {
      // Check by uid first if provided
      let existing = uid ? await db.user.findUnique({ where: { uid } }) : null;
      if (!existing && cleanPhone) {
        existing = await db.user.findUnique({ where: { phone: cleanPhone } });
      }

      if (existing) {
        return await db.user.update({
          where: { id: existing.id },
          data: {
            ...(uid && !existing.uid ? { uid } : {}),
            ...(name ? { name } : {}),
            ...(email ? { email } : {}),
            ...(languageCode ? { languageCode } : {}),
            ...(themeMode ? { themeMode } : {}),
            ...(fontScale ? { fontScale } : {}),
            ...(typeof speechRate === 'number' ? { speechRate } : {}),
          },
        });
      }

      return await db.user.create({
        data: {
          phone: cleanPhone,
          uid: uid || null,
          name: name || (role === 'FAMILY_MEMBER' ? 'Caregiver' : 'NAVIDOOR User'),
          email: email || null,
          role,
          languageCode: languageCode || 'en',
          themeMode: themeMode || 'standard',
          fontScale: fontScale || 'normal',
          speechRate: typeof speechRate === 'number' ? speechRate : 1.0,
        },
      });
    } catch (err) {
      console.warn('[DatabaseService.ensureUser] Fallback due to DB error:', err.message);
      return { id: `mem_${cleanPhone}`, phone: cleanPhone, uid, name: name || 'NAVIDOOR User', role };
    }
  }

  async getBootstrapData({ phone, uid }) {
    const cleanPhone = normalizePhone(phone);
    const db = this.db;
    if (!db || (!cleanPhone && !uid)) {
      return { source: 'offline-fallback', user: null, medications: [], emergencyContacts: [], ocrScans: [], pendingRequests: [] };
    }

    try {
      const user = await db.user.findFirst({
        where: uid ? { OR: [{ uid }, ...(cleanPhone ? [{ phone: cleanPhone }] : [])] } : { phone: cleanPhone },
        include: {
          medicalProfile: true,
          emergencyContacts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
          medications: {
            orderBy: { createdAt: 'desc' },
            include: { logs: { orderBy: { takenAt: 'desc' }, take: 50 } },
          },
          ocrScans: { orderBy: { createdAt: 'desc' }, take: 20 },
          assistedLinks: {
            where: { status: 'PENDING' },
            include: { caregiver: true, assistedUser: true },
          },
        },
      });

      if (!user) {
        return { source: 'neon', user: null, medications: [], emergencyContacts: [], ocrScans: [], pendingRequests: [] };
      }

      return {
        source: 'neon',
        user: {
          id: user.id,
          uid: user.uid,
          phone: user.phone,
          name: user.name,
          role: user.role,
          languageCode: user.languageCode,
          themeMode: user.themeMode,
          fontScale: user.fontScale,
          speechRate: user.speechRate,
        },
        medicalProfile: user.medicalProfile,
        emergencyContacts: (user.emergencyContacts || []).map(formatEmergencyContact),
        medications: user.medications,
        ocrScans: user.ocrScans,
        pendingRequests: (user.assistedLinks || []).map(formatConnection),
      };
    } catch (err) {
      console.warn('[DatabaseService.getBootstrapData] Error:', err.message);
      return { source: 'offline-fallback', error: err.message, user: null, medications: [], emergencyContacts: [], ocrScans: [], pendingRequests: [] };
    }
  }

  // -------------------- FAMILY AUTH & PAIRING --------------------

  async registerFamilyUser({ name, phone, email, password, relationship, uid }) {
    const cleanPhone = normalizePhone(phone) || '+919876543210';
    const passwordHash = password ? await bcrypt.hash(String(password), 10) : null;
    const db = this.db;

    if (!db) {
      return {
        id: `fam_${Date.now()}`,
        name: name || 'Priya Sharma',
        phone: cleanPhone,
        email: email || null,
        relationship: relationship || 'Family Companion',
      };
    }

    try {
      const existing = await db.user.findUnique({ where: { phone: cleanPhone } });
      const user = existing
        ? await db.user.update({
            where: { id: existing.id },
            data: {
              name: name || existing.name,
              email: email || existing.email,
              role: 'FAMILY_MEMBER',
              ...(uid ? { uid } : {}),
              ...(passwordHash ? { passwordHash } : {}),
            },
          })
        : await db.user.create({
            data: {
              phone: cleanPhone,
              uid: uid || null,
              name: name || 'Priya Sharma',
              email: email || null,
              passwordHash,
              role: 'FAMILY_MEMBER',
            },
          });

      return {
        id: user.id,
        uid: user.uid,
        name: user.name,
        phone: user.phone,
        email: user.email,
        relationship: relationship || 'Family Companion',
      };
    } catch (err) {
      console.warn('[DatabaseService.registerFamilyUser] Fallback:', err.message);
      return { id: `fam_${Date.now()}`, name: name || 'Priya Sharma', phone: cleanPhone, email, relationship: relationship || 'Family Companion' };
    }
  }

  async loginFamilyUser({ phone, password }) {
    const cleanPhone = normalizePhone(phone) || '+919876543210';
    const db = this.db;

    if (!db) {
      return { success: true, user: { id: `fam_${Date.now()}`, name: 'Priya Sharma', phone: cleanPhone, relationship: 'Caregiver' } };
    }

    try {
      let user = await db.user.findUnique({ where: { phone: cleanPhone } });
      if (!user) {
        user = await db.user.create({
          data: {
            phone: cleanPhone,
            name: 'Caregiver',
            role: 'FAMILY_MEMBER',
            passwordHash: password ? await bcrypt.hash(String(password), 10) : null,
          },
        });
      } else if (user.passwordHash && password) {
        const valid = await bcrypt.compare(String(password), user.passwordHash);
        if (!valid) {
          return { success: false, error: 'Invalid phone number or password.' };
        }
      }

      return {
        success: true,
        user: {
          id: user.id,
          uid: user.uid,
          name: user.name,
          phone: user.phone,
          email: user.email,
          relationship: 'Caregiver',
        },
      };
    } catch (err) {
      console.warn('[DatabaseService.loginFamilyUser] Fallback:', err.message);
      return { success: true, user: { id: `fam_${Date.now()}`, name: 'Priya Sharma', phone: cleanPhone, relationship: 'Caregiver' } };
    }
  }

  async registerPairingToken({ token, navidoorUid, navidoorName, navidoorPhone, expiresAt }) {
    const expDate = expiresAt ? new Date(expiresAt) : new Date(Date.now() + 5 * 60 * 1000);
    const db = this.db;
    const cleanPhone = normalizePhone(navidoorPhone);

    const fallbackRecord = {
      token,
      navidoorUid: navidoorUid || 'navidoor_default_user',
      navidoorName: navidoorName || 'NAVIDOOR User',
      navidoorPhone: cleanPhone,
      status: 'active',
      expiresAt: expDate.getTime(),
    };
    memoryStore.pairingTokens.set(token, fallbackRecord);

    if (!db) return fallbackRecord;

    try {
      await this.ensureUser({ phone: cleanPhone, uid: navidoorUid, name: navidoorName, role: 'NAVIDOOR_USER' });
      return await db.pairingToken.upsert({
        where: { token },
        update: { status: 'active', expiresAt: expDate, navidoorName: navidoorName || 'NAVIDOOR User', navidoorPhone: cleanPhone },
        create: {
          token,
          navidoorUid: navidoorUid || 'navidoor_default_user',
          navidoorName: navidoorName || 'NAVIDOOR User',
          navidoorPhone: cleanPhone,
          status: 'active',
          expiresAt: expDate,
        },
      });
    } catch (err) {
      console.warn('[DatabaseService.registerPairingToken] Fallback:', err.message);
      return fallbackRecord;
    }
  }

  async claimPairingToken({ token, companionUid, companionName, companionPhone, companionRelationship }) {
    const db = this.db;
    let tokenData = memoryStore.pairingTokens.get(token);

    if (db) {
      try {
        const dbToken = await db.pairingToken.findUnique({ where: { token } });
        if (dbToken) {
          tokenData = {
            token: dbToken.token,
            navidoorUid: dbToken.navidoorUid,
            navidoorName: dbToken.navidoorName,
            navidoorPhone: dbToken.navidoorPhone,
            status: dbToken.status,
            expiresAt: new Date(dbToken.expiresAt).getTime(),
          };
        }
      } catch (err) {
        console.warn('[DatabaseService.claimPairingToken] DB lookup note:', err.message);
      }
    }

    if (!tokenData && !token.startsWith('pair_')) {
      return { success: false, statusCode: 404, error: 'Invalid pairing token' };
    }

    if (tokenData) {
      if (tokenData.status !== 'active') {
        return { success: false, statusCode: 400, error: 'This pairing token has already been claimed or used.' };
      }
      if (tokenData.expiresAt < Date.now()) {
        if (db) {
          db.pairingToken.update({ where: { token }, data: { status: 'expired' } }).catch(() => {});
        }
        return { success: false, statusCode: 400, error: 'This pairing token has expired. Please ask the user to generate a new QR code.' };
      }
      if (companionUid && tokenData.navidoorUid === companionUid) {
        return { success: false, statusCode: 400, error: 'Cannot pair with your own device.' };
      }
      tokenData.status = 'claimed';
      if (db) {
        db.pairingToken.update({
          where: { token },
          data: { status: 'claimed', claimedBy: companionUid || null, claimedAt: new Date() },
        }).catch(() => {});
      }
    }

    const navidoorUid = tokenData?.navidoorUid || 'navidoor_default_user';
    const navidoorName = tokenData?.navidoorName || 'NAVIDOOR User';
    const navidoorPhone = tokenData?.navidoorPhone || DEFAULT_USER_PHONE;
    // Only the device claiming a registered QR token gets the location viewing key.
    // Keep just its digest on the connection. A new claim invalidates the old key.
    const locationKey = tokenData && tokenData.navidoorPhone && companionPhone
      ? randomBytes(32).toString('hex') : undefined;
    const defaultPerms = {
      ...(locationKey ? { locationKeyHash: createHash('sha256').update(locationKey).digest('hex') } : {}),
      canViewLocation: true,
      canViewActivity: true,
      canReceiveSOSAlerts: true,
      canControlRemoteMic: false,
    };

    if (!db) {
      const conn = {
        id: `conn_${navidoorUid}_${companionUid || Date.now()}`,
        pairingToken: token,
        navidoorUid,
        companionUid: companionUid || `fam_${Date.now()}`,
        navidoorName,
        navidoorPhone,
        companionName: companionName || 'Caregiver',
        companionPhone: normalizePhone(companionPhone),
        companionRelationship: companionRelationship || 'Family Companion',
        status: 'pending',
        permissions: defaultPerms,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      memoryStore.connections.push(conn);
      return { success: true, connection: conn, locationKey };
    }

    try {
      const assistedUser = await this.ensureUser({ phone: navidoorPhone, uid: navidoorUid, name: navidoorName, role: 'NAVIDOOR_USER' });
      const caregiver = await this.ensureUser({
        phone: companionPhone || `fam_${companionUid || Date.now()}`,
        uid: companionUid,
        name: companionName || 'Caregiver',
        role: 'FAMILY_MEMBER',
      });

      const conn = await db.caregiverConnection.upsert({
        where: { caregiverId_assistedUserId: { caregiverId: caregiver.id, assistedUserId: assistedUser.id } },
        update: {
          status: 'PENDING',
          pairingToken: token,
          relationship: companionRelationship || 'Family Companion',
          permissions: defaultPerms,
        },
        create: {
          caregiverId: caregiver.id,
          assistedUserId: assistedUser.id,
          relationship: companionRelationship || 'Family Companion',
          status: 'PENDING',
          pairingToken: token,
          permissions: defaultPerms,
        },
        include: { caregiver: true, assistedUser: true },
      });

      return { success: true, connection: formatConnection(conn), locationKey };
    } catch (err) {
      console.warn('[DatabaseService.claimPairingToken] DB error:', err.message);
      return { success: false, statusCode: 500, error: err.message };
    }
  }

  async updateConnectionStatus({ connectionId, userPhone, familyPhone, status }) {
    const dbStatus = statusToDb(status);
    const db = this.db;
    if (!db) {
      const conn = memoryStore.connections.find((c) => c.id === connectionId);
      if (conn) conn.status = statusToClient(dbStatus);
      return statusToClient(dbStatus);
    }

    try {
      if (connectionId) {
        const updated = await db.caregiverConnection.update({
          where: { id: connectionId },
          data: { status: dbStatus },
        });
        return statusToClient(updated.status);
      }

      const cleanUser = normalizePhone(userPhone);
      const cleanFamily = normalizePhone(familyPhone);
      if (cleanUser && cleanFamily) {
        const assisted = await db.user.findUnique({ where: { phone: cleanUser } });
        const caregiver = await db.user.findUnique({ where: { phone: cleanFamily } });
        if (assisted && caregiver) {
          const updated = await db.caregiverConnection.update({
            where: { caregiverId_assistedUserId: { caregiverId: caregiver.id, assistedUserId: assisted.id } },
            data: { status: dbStatus },
          });
          return statusToClient(updated.status);
        }
      }
    } catch (err) {
      console.warn('[DatabaseService.updateConnectionStatus] Fallback:', err.message);
    }
    return statusToClient(dbStatus);
  }

  async getPendingRequests({ phone, uid }) {
    const cleanPhone = normalizePhone(phone);
    const db = this.db;
    if (!db) {
      return memoryStore.connections.filter(
        (c) => c.status === 'pending' && (!cleanPhone || c.navidoorPhone === cleanPhone || c.navidoorUid === uid)
      );
    }

    try {
      const where = { status: 'PENDING' };
      if (cleanPhone || uid) {
        where.assistedUser = uid
          ? { OR: [{ uid }, ...(cleanPhone ? [{ phone: cleanPhone }] : [])] }
          : { phone: cleanPhone };
      }
      const rows = await db.caregiverConnection.findMany({
        where,
        include: { caregiver: true, assistedUser: true },
        orderBy: { createdAt: 'desc' },
      });
      return rows.map(formatConnection);
    } catch (err) {
      console.warn('[DatabaseService.getPendingRequests] Fallback:', err.message);
      return [];
    }
  }

  async getConnectionStatus({ phone }) {
    const cleanPhone = normalizePhone(phone);
    const db = this.db;
    if (!db) {
      const requests = memoryStore.connections.filter(
        (c) => c.companionPhone === cleanPhone || c.navidoorPhone === cleanPhone
      );
      const connectedUsers = requests
        .filter((c) => c.status === 'connected')
        .map((c) => (c.navidoorPhone === cleanPhone ? c.companionPhone : c.navidoorPhone));
      return { requests, connectedUsers };
    }

    try {
      const rows = await db.caregiverConnection.findMany({
        where: cleanPhone
          ? { OR: [{ caregiver: { phone: cleanPhone } }, { assistedUser: { phone: cleanPhone } }] }
          : {},
        include: { caregiver: true, assistedUser: true },
        orderBy: { updatedAt: 'desc' },
      });
      const requests = rows.map(formatConnection);
      const connectedUsers = requests
        .filter((c) => c.status === 'connected')
        .map((c) => (c.navidoorPhone === cleanPhone ? c.companionPhone : c.navidoorPhone))
        .filter(Boolean);
      return { requests, connectedUsers };
    } catch (err) {
      console.warn('[DatabaseService.getConnectionStatus] Fallback:', err.message);
      return { requests: [], connectedUsers: [] };
    }
  }

  async connectFamilyDirect({ familyPhone, familyName, relationship, userPhone, status = 'CONNECTED' }) {
    const cleanUser = normalizePhone(userPhone) || normalizePhone(DEFAULT_USER_PHONE);
    const cleanFamily = normalizePhone(familyPhone) || '+919876543210';
    const dbStatus = statusToDb(status);
    const db = this.db;
    if (!db) {
      return { status: statusToClient(dbStatus), connectedUserPhone: cleanUser };
    }

    try {
      const assistedUser = await this.ensureUser({ phone: cleanUser, role: 'NAVIDOOR_USER' });
      const caregiver = await this.ensureUser({ phone: cleanFamily, name: familyName || 'Caregiver', role: 'FAMILY_MEMBER' });

      await db.caregiverConnection.upsert({
        where: { caregiverId_assistedUserId: { caregiverId: caregiver.id, assistedUserId: assistedUser.id } },
        update: { status: dbStatus, relationship: relationship || 'Family' },
        create: {
          caregiverId: caregiver.id,
          assistedUserId: assistedUser.id,
          relationship: relationship || 'Family',
          status: dbStatus,
        },
      });
      return { status: statusToClient(dbStatus), connectedUserPhone: assistedUser.phone };
    } catch (err) {
      console.warn('[DatabaseService.connectFamilyDirect] Fallback:', err.message);
      return { status: statusToClient(dbStatus), connectedUserPhone: cleanUser };
    }
  }

  async getFamilyDashboard({ phone, userPhone }) {
    const targetPhone = normalizePhone(userPhone) || normalizePhone(phone) || normalizePhone(DEFAULT_USER_PHONE);
    const db = this.db;

    const fallback = {
      userName: 'Aarav Sharma',
      userPhone: targetPhone,
      location: { latitude: 28.6315, longitude: 77.2167, address: 'Connaught Place, Inner Circle, New Delhi' },
      activity: { status: 'Walking safely with AI voice assist', battery: '85%' },
      alerts: [],
      recentScans: [],
      medicines: [],
    };

    if (!db) return fallback;

    try {
      // If caregiver phone is passed, resolve connected assisted user first
      let user = await db.user.findUnique({ where: { phone: targetPhone } });
      if (user && user.role === 'FAMILY_MEMBER') {
        const link = await db.caregiverConnection.findFirst({
          where: { caregiverId: user.id, status: 'CONNECTED' },
          include: { assistedUser: true },
        });
        if (link?.assistedUser) user = link.assistedUser;
      }

      if (!user) return fallback;

      const [latestLoc, activeAlerts, recentScans, medicines] = await Promise.all([
        db.locationSnapshot.findFirst({ where: { userId: user.id }, orderBy: { recordedAt: 'desc' } }),
        db.sosAlert.findMany({ where: { userId: user.id }, orderBy: { triggeredAt: 'desc' }, take: 5 }),
        db.ocrScan.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 5 }),
        db.medication.findMany({ where: { userId: user.id }, orderBy: { updatedAt: 'desc' }, take: 10 }),
      ]);

      return {
        userName: user.name,
        userPhone: user.phone,
        location: latestLoc
          ? { latitude: latestLoc.latitude, longitude: latestLoc.longitude, address: latestLoc.address || 'Live GPS Location' }
          : fallback.location,
        activity: {
          status: recentScans[0] ? `Scanned ${recentScans[0].category}: ${recentScans[0].spokenSummary}` : 'Walking safely with AI voice assist',
          battery: latestLoc?.batteryPct || '85%',
        },
        alerts: activeAlerts,
        recentScans,
        medicines,
      };
    } catch (err) {
      console.warn('[DatabaseService.getFamilyDashboard] Fallback:', err.message);
      return fallback;
    }
  }

  // -------------------- MEDICAL ID & EMERGENCY CONTACTS --------------------

  async getMedicalProfile(phone) {
    const cleanPhone = normalizePhone(phone) || normalizePhone(DEFAULT_USER_PHONE);
    const db = this.db;
    if (db) {
      try {
        const user = await db.user.findUnique({
          where: { phone: cleanPhone },
          include: { medicalProfile: true },
        });
        return user?.medicalProfile || null;
      } catch (err) {
        console.warn('[DatabaseService.getMedicalProfile] Fallback:', err.message);
      }
    }
    return memoryStore.medicalProfiles.get(cleanPhone) || null;
  }

  async upsertMedicalProfile({ phone, uid, bloodGroup, allergies, chronicConditions, primaryPhysician, notes }) {
    const cleanPhone = normalizePhone(phone) || normalizePhone(DEFAULT_USER_PHONE);
    const db = this.db;
    if (db) {
      try {
        const user = await this.ensureUser({ phone: cleanPhone, uid, role: 'NAVIDOOR_USER' });
        return await db.medicalProfile.upsert({
          where: { userId: user.id },
          update: {
            ...(bloodGroup !== undefined ? { bloodGroup } : {}),
            ...(Array.isArray(allergies) ? { allergies } : {}),
            ...(Array.isArray(chronicConditions) ? { chronicConditions } : {}),
            ...(primaryPhysician !== undefined ? { primaryPhysician } : {}),
            ...(notes !== undefined ? { notes } : {}),
          },
          create: {
            userId: user.id,
            bloodGroup: bloodGroup || null,
            allergies: Array.isArray(allergies) ? allergies : [],
            chronicConditions: Array.isArray(chronicConditions) ? chronicConditions : [],
            primaryPhysician: primaryPhysician || null,
            notes: notes || null,
          },
        });
      } catch (err) {
        console.warn('[DatabaseService.upsertMedicalProfile] Fallback:', err.message);
      }
    }

    const existing = memoryStore.medicalProfiles.get(cleanPhone) || {};
    const merged = {
      bloodGroup: bloodGroup !== undefined ? bloodGroup : existing.bloodGroup || null,
      allergies: Array.isArray(allergies) ? allergies : existing.allergies || [],
      chronicConditions: Array.isArray(chronicConditions) ? chronicConditions : existing.chronicConditions || [],
      primaryPhysician: primaryPhysician !== undefined ? primaryPhysician : existing.primaryPhysician || null,
      notes: notes !== undefined ? notes : existing.notes || null,
      updatedAt: new Date().toISOString(),
    };
    memoryStore.medicalProfiles.set(cleanPhone, merged);
    return merged;
  }

  async listEmergencyContacts(phone) {
    const cleanPhone = normalizePhone(phone) || normalizePhone(DEFAULT_USER_PHONE);
    const db = this.db;
    if (db) {
      try {
        const user = await db.user.findUnique({
          where: { phone: cleanPhone },
          include: { emergencyContacts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] } },
        });
        if (user) {
          return (user.emergencyContacts || []).map(formatEmergencyContact);
        }
      } catch (err) {
        console.warn('[DatabaseService.listEmergencyContacts] Fallback:', err.message);
      }
    }
    return sortEmergencyContacts(getMemoryContacts(cleanPhone)).map(formatEmergencyContact);
  }

  async addEmergencyContact({ phone, uid, name, relation, contactPhone, clientId, isPrimary = false }) {
    const cleanPhone = normalizePhone(phone) || normalizePhone(DEFAULT_USER_PHONE);
    const normalizedContactPhone = normalizePhone(contactPhone) || contactPhone;
    const stableId = /^ec-\d+-[a-z0-9]+$/i.test(clientId || '') ? clientId : undefined;
    const db = this.db;
    if (db) {
      try {
        const user = await this.ensureUser({ phone: cleanPhone, uid, role: 'NAVIDOOR_USER' });
        if (isPrimary) {
          await db.emergencyContact.updateMany({
            where: { userId: user.id },
            data: { isPrimary: false },
          }).catch(() => {});
        }
        const created = await db.emergencyContact.create({
          data: {
            userId: user.id,
            name,
            // Keep the same ID for an offline add followed by a queued removal.
            ...(stableId ? { id: stableId } : {}),
            relation: relation || 'Family',
            phone: normalizedContactPhone,
            isPrimary: Boolean(isPrimary),
            telegramAlertsEnabled: true,
          },
        });
        return formatEmergencyContact(created);
      } catch (err) {
        console.warn('[DatabaseService.addEmergencyContact] Fallback:', err.message);
      }
    }

    const list = [...getMemoryContacts(cleanPhone)];
    const existingIdx = stableId ? list.findIndex((c) => c.id === stableId) : -1;
    if (isPrimary) {
      for (const c of list) c.isPrimary = false;
    }
    const record = {
      id: stableId || `ec-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      userPhone: cleanPhone,
      name,
      relation: relation || 'Family',
      phone: normalizedContactPhone,
      isPrimary: Boolean(isPrimary || list.length === 0),
      telegramChatId: null,
      telegramUsername: null,
      telegramFirstName: null,
      telegramLinkedAt: null,
      telegramAlertsEnabled: true,
      createdAt: new Date().toISOString(),
    };
    if (existingIdx >= 0) list[existingIdx] = { ...list[existingIdx], ...record };
    else list.push(record);
    memoryStore.emergencyContacts.set(cleanPhone, list);
    return formatEmergencyContact(record);
  }

  async updateEmergencyContact(id, patch = {}) {
    if (!id) return null;
    const {
      name,
      relation,
      contactPhone,
      phone,
      isPrimary,
      telegramAlertsEnabled,
      unlinkTelegram,
    } = patch;
    const normalizedContactPhone = contactPhone !== undefined
      ? (normalizePhone(contactPhone) || contactPhone)
      : (phone !== undefined ? (normalizePhone(phone) || phone) : undefined);

    const db = this.db;
    if (db) {
      try {
        const existing = await db.emergencyContact.findUnique({ where: { id } });
        if (existing) {
          if (isPrimary === true) {
            await db.emergencyContact.updateMany({
              where: { userId: existing.userId, id: { not: id } },
              data: { isPrimary: false },
            });
          }
          const updated = await db.emergencyContact.update({
            where: { id },
            data: {
              ...(typeof name === 'string' && name.trim() ? { name: name.trim() } : {}),
              ...(typeof relation === 'string' && relation.trim() ? { relation: relation.trim() } : {}),
              ...(normalizedContactPhone !== undefined ? { phone: normalizedContactPhone } : {}),
              ...(typeof isPrimary === 'boolean' ? { isPrimary } : {}),
              ...(typeof telegramAlertsEnabled === 'boolean' ? { telegramAlertsEnabled } : {}),
              ...(unlinkTelegram ? {
                telegramChatId: null,
                telegramUsername: null,
                telegramFirstName: null,
                telegramLinkedAt: null,
              } : {}),
            },
          });
          return formatEmergencyContact(updated);
        }
      } catch (err) {
        console.warn('[DatabaseService.updateEmergencyContact] Fallback:', err.message);
      }
    }

    for (const [phoneKey, list] of memoryStore.emergencyContacts.entries()) {
      const idx = list.findIndex((c) => c.id === id);
      if (idx >= 0) {
        if (isPrimary === true) {
          for (const item of list) item.isPrimary = false;
        }
        const current = list[idx];
        const updated = {
          ...current,
          ...(typeof name === 'string' && name.trim() ? { name: name.trim() } : {}),
          ...(typeof relation === 'string' && relation.trim() ? { relation: relation.trim() } : {}),
          ...(normalizedContactPhone !== undefined ? { phone: normalizedContactPhone } : {}),
          ...(typeof isPrimary === 'boolean' ? { isPrimary } : {}),
          ...(typeof telegramAlertsEnabled === 'boolean' ? { telegramAlertsEnabled } : {}),
          ...(unlinkTelegram ? {
            telegramChatId: null,
            telegramUsername: null,
            telegramFirstName: null,
            telegramLinkedAt: null,
          } : {}),
        };
        list[idx] = updated;
        memoryStore.emergencyContacts.set(phoneKey, list);
        return formatEmergencyContact(updated);
      }
    }
    return null;
  }

  async deleteEmergencyContact(id) {
    const db = this.db;
    if (db) {
      await db.emergencyContact.delete({ where: { id } }).catch(() => {});
    }
    for (const [phoneKey, list] of memoryStore.emergencyContacts.entries()) {
      const next = list.filter((c) => c.id !== id);
      if (next.length !== list.length) {
        if (next.length > 0 && !next.some((c) => c.isPrimary)) {
          next[0].isPrimary = true;
        }
        memoryStore.emergencyContacts.set(phoneKey, next);
        break;
      }
    }
    return { deleted: true };
  }

  // -------------------- TELEGRAM SECURE LINKING --------------------

  async createTelegramLinkToken({
    userPhone,
    userUid,
    userName,
    contactId,
    contactName,
    contactPhone,
    contactRelation,
    tokenHash,
    expiresAt,
  }) {
    if (!tokenHash || (!contactId && !contactPhone)) throw new Error('tokenHash and contactId are required');
    const cleanPhone = normalizePhone(userPhone) || normalizePhone(DEFAULT_USER_PHONE);
    const cleanContactPhone = normalizePhone(contactPhone);
    const expDate = expiresAt instanceof Date ? expiresAt : new Date(expiresAt || Date.now() + 10 * 60 * 1000);
    const db = this.db;

    if (db) {
      try {
        const user = await this.ensureUser({ phone: cleanPhone, uid: userUid, name: userName, role: 'NAVIDOOR_USER' });
        let contact = contactId
          ? await db.emergencyContact.findFirst({ where: { id: contactId, userId: user.id } })
          : null;
        if (!contact && cleanContactPhone) {
          const allContacts = await db.emergencyContact.findMany({ where: { userId: user.id } });
          const targetDigits = cleanContactPhone.replace(/\D/g, '').slice(-10);
          contact = allContacts.find((c) => {
            const d = String(c.phone || '').replace(/\D/g, '').slice(-10);
            return d && targetDigits && d === targetDigits;
          }) || null;
          if (!contact) {
            contact = await db.emergencyContact.create({
              data: {
                userId: user.id,
                name: contactName || 'Emergency Contact',
                relation: contactRelation || 'Family',
                phone: cleanContactPhone,
                isPrimary: allContacts.length === 0,
              },
            });
          }
        }
        if (!contact) {
          return { found: false };
        }
        const resolvedContactId = contact.id;
        await db.telegramLinkToken.updateMany({
          where: { contactId: resolvedContactId, status: 'active' },
          data: { status: 'revoked' },
        });
        const record = await db.telegramLinkToken.create({
          data: {
            tokenHash,
            userId: user.id,
            contactId: resolvedContactId,
            contactName: contactName || contact.name || 'Emergency Contact',
            status: 'active',
            expiresAt: expDate,
          },
        });
        return { found: true, tokenRecord: record, contact: formatEmergencyContact(contact), userName: user.name };
      } catch (err) {
        console.warn('[DatabaseService.createTelegramLinkToken] Fallback:', err.message);
      }
    }

    const memContacts = getMemoryContacts(cleanPhone);
    let memContact = contactId ? memContacts.find((c) => c.id === contactId) : null;
    if (!memContact && cleanContactPhone) {
      const targetDigits = cleanContactPhone.replace(/\D/g, '').slice(-10);
      memContact = memContacts.find((c) => {
        const d = String(c.phone || '').replace(/\D/g, '').slice(-10);
        return d && targetDigits && d === targetDigits;
      }) || null;
      if (!memContact) {
        memContact = {
          id: contactId || `ec_${Date.now()}`,
          name: contactName || 'Emergency Contact',
          relation: contactRelation || 'Family',
          phone: cleanContactPhone,
          isPrimary: memContacts.length === 0,
        };
        memContacts.push(memContact);
      }
    }
    if (!memContact) {
      return { found: false };
    }
    const resolvedMemId = memContact.id;
    for (const entry of memoryStore.telegramLinkTokens.values()) {
      if (entry.contactId === resolvedMemId && entry.status === 'active') {
        entry.status = 'revoked';
      }
    }
    const memUser = memoryStore.users.get(cleanPhone);
    const record = {
      id: `tg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      tokenHash,
      userPhone: cleanPhone,
      userId: memUser?.id || `mem_${cleanPhone}`,
      userName: userName || memUser?.name || 'NAVIDOOR User',
      contactId: resolvedMemId,
      contactName: contactName || memContact.name || 'Emergency Contact',
      status: 'active',
      expiresAt: expDate.toISOString(),
      createdAt: new Date().toISOString(),
      usedAt: null,
    };
    memoryStore.telegramLinkTokens.set(tokenHash, record);
    return { found: true, tokenRecord: record, contact: formatEmergencyContact(memContact), userName: record.userName };
  }

  async consumeTelegramLinkToken({ tokenHash, chatId, username, firstName }) {
    if (!tokenHash || chatId === undefined || chatId === null) {
      return { success: false, reason: 'invalid' };
    }
    const chatIdStr = String(chatId);
    const now = new Date();
    const db = this.db;

    if (db) {
      try {
        const tokenRow = await db.telegramLinkToken.findUnique({ where: { tokenHash } });
        if (tokenRow) {
          if (tokenRow.status !== 'active') {
            return { success: false, reason: tokenRow.status === 'revoked' ? 'invalid' : 'used' };
          }
          if (new Date(tokenRow.expiresAt).getTime() <= now.getTime()) {
            await db.telegramLinkToken.update({ where: { id: tokenRow.id }, data: { status: 'expired' } }).catch(() => {});
            return { success: false, reason: 'expired' };
          }
          const contact = await db.emergencyContact.findUnique({
            where: { id: tokenRow.contactId },
            include: { user: true },
          });
          if (!contact) {
            return { success: false, reason: 'contact_missing' };
          }
          const claimed = await db.telegramLinkToken.updateMany({
            where: { id: tokenRow.id, status: 'active' },
            data: { status: 'used', usedAt: now },
          });
          if (claimed.count === 0) {
            return { success: false, reason: 'used' };
          }
          const updatedContact = await db.emergencyContact.update({
            where: { id: contact.id },
            data: {
              telegramChatId: chatIdStr,
              telegramUsername: username || null,
              telegramFirstName: firstName || null,
              telegramLinkedAt: now,
              telegramAlertsEnabled: true,
            },
          });
          return {
            success: true,
            contact: formatEmergencyContact(updatedContact),
            userName: contact.user?.name || 'NAVIDOOR User',
            userPhone: contact.user?.phone || '',
          };
        }
      } catch (err) {
        console.warn('[DatabaseService.consumeTelegramLinkToken] Fallback:', err.message);
      }
    }

    const memToken = memoryStore.telegramLinkTokens.get(tokenHash);
    if (!memToken) return { success: false, reason: 'invalid' };
    if (memToken.status !== 'active') {
      return { success: false, reason: memToken.status === 'revoked' ? 'invalid' : 'used' };
    }
    if (new Date(memToken.expiresAt).getTime() <= now.getTime()) {
      memToken.status = 'expired';
      return { success: false, reason: 'expired' };
    }
    const list = getMemoryContacts(memToken.userPhone);
    const contact = list.find((c) => c.id === memToken.contactId);
    if (!contact) return { success: false, reason: 'contact_missing' };

    memToken.status = 'used';
    memToken.usedAt = now.toISOString();
    contact.telegramChatId = chatIdStr;
    contact.telegramUsername = username || null;
    contact.telegramFirstName = firstName || null;
    contact.telegramLinkedAt = now.toISOString();
    contact.telegramAlertsEnabled = true;

    return {
      success: true,
      contact: formatEmergencyContact(contact),
      userName: memToken.userName || 'NAVIDOOR User',
      userPhone: memToken.userPhone,
    };
  }

  async unlinkTelegramByChatId(chatId) {
    if (chatId === undefined || chatId === null) return { unlinkedCount: 0, users: [] };
    const chatIdStr = String(chatId);
    const db = this.db;
    if (db) {
      try {
        const matches = await db.emergencyContact.findMany({
          where: { telegramChatId: chatIdStr },
          include: { user: true },
        });
        if (matches.length > 0) {
          await db.emergencyContact.updateMany({
            where: { telegramChatId: chatIdStr },
            data: {
              telegramChatId: null,
              telegramUsername: null,
              telegramFirstName: null,
              telegramLinkedAt: null,
            },
          });
          return {
            unlinkedCount: matches.length,
            users: [...new Set(matches.map((m) => m.user?.name || 'NAVIDOOR User'))],
          };
        }
      } catch (err) {
        console.warn('[DatabaseService.unlinkTelegramByChatId] Fallback:', err.message);
      }
    }

    let unlinkedCount = 0;
    const users = new Set();
    for (const [phoneKey, list] of memoryStore.emergencyContacts.entries()) {
      for (const c of list) {
        if (String(c.telegramChatId) === chatIdStr) {
          c.telegramChatId = null;
          c.telegramUsername = null;
          c.telegramFirstName = null;
          c.telegramLinkedAt = null;
          unlinkedCount++;
          users.add(memoryStore.users.get(phoneKey)?.name || 'NAVIDOOR User');
        }
      }
    }
    return { unlinkedCount, users: [...users] };
  }

  async getLinkedContactsByChatId(chatId) {
    if (chatId === undefined || chatId === null) return [];
    const chatIdStr = String(chatId);
    const db = this.db;
    if (db) {
      try {
        const matches = await db.emergencyContact.findMany({
          where: { telegramChatId: chatIdStr },
          include: { user: true },
        });
        return matches.map((m) => ({
          contactName: m.name,
          userName: m.user?.name || 'NAVIDOOR User',
          alertsEnabled: m.telegramAlertsEnabled !== false,
        }));
      } catch (err) {
        console.warn('[DatabaseService.getLinkedContactsByChatId] Fallback:', err.message);
      }
    }

    const out = [];
    for (const [phoneKey, list] of memoryStore.emergencyContacts.entries()) {
      for (const c of list) {
        if (String(c.telegramChatId) === chatIdStr) {
          out.push({
            contactName: c.name,
            userName: memoryStore.users.get(phoneKey)?.name || 'NAVIDOOR User',
            alertsEnabled: c.telegramAlertsEnabled !== false,
          });
        }
      }
    }
    return out;
  }

  /**
   * SERVER-SIDE ONLY: Returns user profile, medical ID, and contacts INCLUDING telegramChatId.
   * Never return this object directly in HTTP responses.
   */
  async getUserSafetyProfile({ phone, uid }) {
    const cleanPhone = normalizePhone(phone) || normalizePhone(DEFAULT_USER_PHONE);
    const db = this.db;
    if (db) {
      try {
        const user = await db.user.findFirst({
          where: uid ? { OR: [{ uid }, ...(cleanPhone ? [{ phone: cleanPhone }] : [])] } : { phone: cleanPhone },
          include: {
            medicalProfile: true,
            emergencyContacts: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
          },
        });
        if (user) {
          return {
            user: { id: user.id, uid: user.uid, name: user.name, phone: user.phone, languageCode: user.languageCode },
            medicalProfile: user.medicalProfile || null,
            contacts: user.emergencyContacts || [],
          };
        }
      } catch (err) {
        console.warn('[DatabaseService.getUserSafetyProfile] Fallback:', err.message);
      }
    }

    const memUser = memoryStore.users.get(cleanPhone) || {
      id: `mem_${cleanPhone}`,
      uid: uid || null,
      name: 'NAVIDOOR User',
      phone: cleanPhone,
      languageCode: 'en',
    };
    return {
      user: memUser,
      medicalProfile: memoryStore.medicalProfiles.get(cleanPhone) || null,
      contacts: sortEmergencyContacts(getMemoryContacts(cleanPhone)),
    };
  }

  // -------------------- MEDICATIONS & ADHERENCE --------------------

  async listMedications(phone) {
    const cleanPhone = normalizePhone(phone) || normalizePhone(DEFAULT_USER_PHONE);
    const db = this.db;
    if (db) {
      try {
        const user = await db.user.findUnique({
          where: { phone: cleanPhone },
          include: {
            medications: {
              orderBy: { createdAt: 'desc' },
              include: { logs: { orderBy: { takenAt: 'desc' }, take: 50 } },
            },
          },
        });
        return user?.medications || [];
      } catch (err) {
        console.warn('[DatabaseService.listMedications] Fallback:', err.message);
      }
    }
    return memoryStore.medications.get(cleanPhone) || [];
  }

  async addMedication(payload = {}) {
    const { phone, uid, id } = payload;
    const cleanPhone = normalizePhone(phone) || normalizePhone(DEFAULT_USER_PHONE);
    const data = validateMedicationPayload(payload, { isUpdate: false });
    const clientMedId = typeof id === 'string' && /^med[-_][a-zA-Z0-9_-]{4,64}$/.test(id.trim())
      ? id.trim()
      : null;
    const db = this.db;

    if (db) {
      try {
        const user = await this.ensureUser({ phone, uid, role: 'NAVIDOOR_USER' });
        return await db.medication.create({
          data: {
            ...(clientMedId ? { id: clientMedId } : {}),
            userId: user.id,
            ...data,
          },
          include: { logs: true },
        });
      } catch (err) {
        console.warn('[DatabaseService.addMedication] Fallback:', err.message);
      }
    }

    const med = {
      id: clientMedId || `med_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: `mem_${cleanPhone}`,
      ...data,
      logs: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const existingList = memoryStore.medications.get(cleanPhone) || [];
    memoryStore.medications.set(cleanPhone, [med, ...existingList]);
    return med;
  }

  async updateMedication(id, payload = {}) {
    if (!id) throw new MedicationValidationError('Medication id is required.');
    const validated = validateMedicationPayload(payload, { isUpdate: true });
    const db = this.db;

    if (db) {
      try {
        const existing = await db.medication.findUnique({ where: { id } });
        if (existing) {
          return await db.medication.update({
            where: { id },
            data: {
              ...validated,
              aiMetadata: validated.aiMetadata ?? existing.aiMetadata ?? undefined,
            },
            include: { logs: { orderBy: { takenAt: 'desc' }, take: 50 } },
          });
        }
      } catch (err) {
        console.warn('[DatabaseService.updateMedication] Fallback:', err.message);
      }
    }

    for (const [phoneKey, list] of memoryStore.medications.entries()) {
      const idx = list.findIndex((m) => m.id === id);
      if (idx >= 0) {
        const updated = {
          ...list[idx],
          ...validated,
          updatedAt: new Date().toISOString(),
        };
        list[idx] = updated;
        memoryStore.medications.set(phoneKey, list);
        return updated;
      }
    }
    return null;
  }

  async confirmMedicationTaken({
    medicationId,
    status = 'TAKEN',
    scheduledDate,
    scheduledTime,
    snoozeMinutes = 15,
    note = null,
  }) {
    const normalizedStatus = String(status || 'TAKEN').toUpperCase();
    if (!VALID_LOG_STATUSES.has(normalizedStatus)) {
      throw new MedicationValidationError('Status must be TAKEN, SKIPPED, MISSED, or SNOOZED.');
    }

    const targetDate = scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)
      ? scheduledDate
      : getLocalDateKey();
    const targetTime = (scheduledTime && normalizeTimeString(scheduledTime)) || getLocalTimeKey();
    const snoozedUntil = normalizedStatus === 'SNOOZED'
      ? new Date(Date.now() + Math.max(5, Math.min(180, Number(snoozeMinutes) || 15)) * 60000).toISOString()
      : null;

    const db = this.db;
    if (db) {
      try {
        const med = await db.medication.findUnique({ where: { id: medicationId } });
        if (med) {
          const existingLog = await db.medicationLog.findFirst({
            where: {
              medicationId,
              scheduledDate: targetDate,
              scheduledTime: targetTime,
            },
            orderBy: { takenAt: 'desc' },
          });

          const alreadyTaken = existingLog?.status === 'TAKEN';
          const nextCount = normalizedStatus === 'TAKEN' && !alreadyTaken
            ? Math.max(0, med.remainingPills - 1)
            : med.remainingPills;

          const logMutation = existingLog
            ? db.medicationLog.update({
                where: { id: existingLog.id },
                data: {
                  status: normalizedStatus,
                  snoozedUntil,
                  note,
                  takenAt: new Date(),
                },
              })
            : db.medicationLog.create({
                data: {
                  medicationId,
                  status: normalizedStatus,
                  scheduledDate: targetDate,
                  scheduledTime: targetTime,
                  snoozedUntil,
                  note,
                },
              });

          const [updatedMed, log] = await db.$transaction([
            db.medication.update({
              where: { id: medicationId },
              data: { remainingPills: nextCount },
              include: { logs: { orderBy: { takenAt: 'desc' }, take: 50 } },
            }),
            logMutation,
          ]);

          return { medication: updatedMed, log };
        }
      } catch (err) {
        console.warn('[DatabaseService.confirmMedicationTaken] Fallback:', err.message);
      }
    }

    for (const [phoneKey, list] of memoryStore.medications.entries()) {
      const idx = list.findIndex((m) => m.id === medicationId);
      if (idx >= 0) {
        const med = list[idx];
        const logs = Array.isArray(med.logs) ? [...med.logs] : [];
        const existingLogIdx = logs.findIndex(
          (l) => l.scheduledDate === targetDate && l.scheduledTime === targetTime,
        );
        const alreadyTaken = existingLogIdx >= 0 && logs[existingLogIdx].status === 'TAKEN';
        const logEntry = {
          id: existingLogIdx >= 0 ? logs[existingLogIdx].id : `log_${Date.now()}`,
          medicationId,
          status: normalizedStatus,
          scheduledDate: targetDate,
          scheduledTime: targetTime,
          snoozedUntil,
          note,
          takenAt: new Date().toISOString(),
        };
        if (existingLogIdx >= 0) logs[existingLogIdx] = logEntry;
        else logs.unshift(logEntry);

        const nextCount = normalizedStatus === 'TAKEN' && !alreadyTaken
          ? Math.max(0, (med.remainingPills ?? 0) - 1)
          : (med.remainingPills ?? 0);
        const updatedMed = { ...med, remainingPills: nextCount, logs };
        list[idx] = updatedMed;
        memoryStore.medications.set(phoneKey, list);
        return { medication: updatedMed, log: logEntry };
      }
    }
    return null;
  }

  async syncMissedDoses({ phone, dateKey = getLocalDateKey() }) {
    const meds = await this.listMedications(phone);
    const todaySlots = buildScheduleForDate(meds, dateKey, new Date());
    const createdOrUpdated = [];
    for (const slot of todaySlots) {
      if (slot.status !== 'MISSED') continue;
      const med = meds.find((m) => m.id === slot.medicationId);
      const hasLoggedMissed = (med?.logs || []).some(
        (l) => l.scheduledDate === slot.scheduledDate && l.scheduledTime === slot.scheduledTime && l.status === 'MISSED',
      );
      if (hasLoggedMissed) continue;
      const res = await this.confirmMedicationTaken({
        medicationId: slot.medicationId,
        status: 'MISSED',
        scheduledDate: slot.scheduledDate,
        scheduledTime: slot.scheduledTime,
      });
      if (res?.log) createdOrUpdated.push(res.log);
    }
    return { syncedCount: createdOrUpdated.length, logs: createdOrUpdated };
  }

  async deleteMedication(id) {
    const db = this.db;
    if (db) {
      await db.medication.delete({ where: { id } }).catch(() => {});
    }
    for (const [phoneKey, list] of memoryStore.medications.entries()) {
      const next = list.filter((m) => m.id !== id);
      if (next.length !== list.length) {
        memoryStore.medications.set(phoneKey, next);
        break;
      }
    }
    return { deleted: true };
  }

  // -------------------- OCR SCAN HISTORY (MODULE 5) --------------------

  async logOcrScan({ phone, uid, category, rawText, structuredData, spokenSummary, language = 'en' }) {
    if (!rawText && !spokenSummary) return null;
    const db = this.db;
    if (!db) {
      const row = {
        id: `ocr_${Date.now()}`,
        category: category || 'unknown',
        rawText: rawText || '',
        structuredData: structuredData || null,
        spokenSummary: spokenSummary || '',
        language,
        createdAt: new Date().toISOString(),
      };
      memoryStore.ocrScans.unshift(row);
      if (memoryStore.ocrScans.length > 50) memoryStore.ocrScans.pop();
      return row;
    }

    try {
      const user = await this.ensureUser({ phone, uid, role: 'NAVIDOOR_USER' });
      return await db.ocrScan.create({
        data: {
          userId: user.id,
          category: category || 'unknown',
          rawText: rawText || '',
          structuredData: structuredData ?? undefined,
          spokenSummary: spokenSummary || '',
          language,
        },
      });
    } catch (err) {
      console.warn('[DatabaseService.logOcrScan] Non-blocking DB error:', err.message);
      return null;
    }
  }

  async getOcrHistory({ phone, limit = 25 }) {
    const db = this.db;
    if (!db) return memoryStore.ocrScans.slice(0, limit);

    try {
      const cleanPhone = normalizePhone(phone) || normalizePhone(DEFAULT_USER_PHONE);
      const user = await db.user.findUnique({ where: { phone: cleanPhone } });
      if (!user) return [];
      return await db.ocrScan.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: limit,
      });
    } catch (err) {
      console.warn('[DatabaseService.getOcrHistory] Fallback:', err.message);
      return [];
    }
  }

  // -------------------- SOS & LOCATION TRACKING --------------------

  async findSosAlertByClientEventId(clientEventId) {
    if (!clientEventId) return null;
    const db = this.db;
    if (db) {
      try {
        const found = await db.sosAlert.findUnique({ where: { clientEventId } });
        if (found) return found;
      } catch (err) {
        console.warn('[DatabaseService.findSosAlertByClientEventId] Fallback:', err.message);
      }
    }
    return memoryStore.sosAlerts.find((a) => a.clientEventId === clientEventId) || null;
  }

  async findRecentActiveSos({ phone, uid, windowMs = 30000 }) {
    const cleanPhone = normalizePhone(phone) || normalizePhone(DEFAULT_USER_PHONE);
    const cutoff = Date.now() - Math.max(0, Number(windowMs) || 30000);
    const db = this.db;
    if (db) {
      try {
        const user = await db.user.findFirst({
          where: uid ? { OR: [{ uid }, ...(cleanPhone ? [{ phone: cleanPhone }] : [])] } : { phone: cleanPhone },
        });
        if (user) {
          const found = await db.sosAlert.findFirst({
            where: {
              userId: user.id,
              status: 'ACTIVE',
              triggeredAt: { gte: new Date(cutoff) },
            },
            orderBy: { triggeredAt: 'desc' },
          });
          if (found) return found;
        }
      } catch (err) {
        console.warn('[DatabaseService.findRecentActiveSos] Fallback:', err.message);
      }
    }
    return memoryStore.sosAlerts.find((a) =>
      a.status === 'ACTIVE' &&
      (a.phone === cleanPhone || (uid && a.uid === uid)) &&
      new Date(a.triggeredAt).getTime() >= cutoff
    ) || null;
  }

  async getSosAlertById(id) {
    if (!id) return null;
    const db = this.db;
    if (db) {
      try {
        const found = await db.sosAlert.findUnique({ where: { id } });
        if (found) return found;
      } catch (err) {
        console.warn('[DatabaseService.getSosAlertById] Fallback:', err.message);
      }
    }
    return memoryStore.sosAlerts.find((a) => a.id === id) || null;
  }

  async logSosAlert({ phone, uid, latitude, longitude, address, triggerSource, context, clientEventId, deliveryLog }) {
    const cleanPhone = normalizePhone(phone) || normalizePhone(DEFAULT_USER_PHONE);
    const db = this.db;
    if (db) {
      try {
        const user = await this.ensureUser({ phone: cleanPhone, uid, role: 'NAVIDOOR_USER' });
        const created = await db.sosAlert.create({
          data: {
            userId: user.id,
            latitude: typeof latitude === 'number' ? latitude : null,
            longitude: typeof longitude === 'number' ? longitude : null,
            address: address || null,
            triggerSource: triggerSource || null,
            context: context || null,
            clientEventId: clientEventId || null,
            deliveryLog: deliveryLog ?? undefined,
            status: 'ACTIVE',
          },
        });
        return created;
      } catch (err) {
        console.warn('[DatabaseService.logSosAlert] Fallback:', err.message);
      }
    }
    const alert = {
      id: `sos_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      phone: cleanPhone,
      uid: uid || null,
      latitude: typeof latitude === 'number' ? latitude : null,
      longitude: typeof longitude === 'number' ? longitude : null,
      address: address || null,
      triggerSource: triggerSource || null,
      context: context || null,
      clientEventId: clientEventId || null,
      deliveryLog: deliveryLog || null,
      status: 'ACTIVE',
      triggeredAt: new Date().toISOString(),
      resolvedAt: null,
      resolvedReason: null,
    };
    memoryStore.sosAlerts.unshift(alert);
    if (memoryStore.sosAlerts.length > 50) memoryStore.sosAlerts.pop();
    return alert;
  }

  async updateSosAlertDelivery(id, deliveryLog) {
    if (!id) return null;
    const db = this.db;
    if (db) {
      try {
        return await db.sosAlert.update({
          where: { id },
          data: { deliveryLog },
        });
      } catch (err) {
        console.warn('[DatabaseService.updateSosAlertDelivery] Fallback:', err.message);
      }
    }
    const alert = memoryStore.sosAlerts.find((a) => a.id === id);
    if (alert) {
      alert.deliveryLog = deliveryLog;
      return alert;
    }
    return null;
  }

  async resolveSosAlert(id, reason = 'resolved') {
    const db = this.db;
    const now = new Date();
    if (db) {
      try {
        return await db.sosAlert.update({
          where: { id },
          data: { status: 'RESOLVED', resolvedAt: now, resolvedReason: reason || 'resolved' },
        });
      } catch (err) {
        console.warn('[DatabaseService.resolveSosAlert] Fallback:', err.message);
      }
    }
    const alert = memoryStore.sosAlerts.find((a) => a.id === id);
    if (alert) {
      alert.status = 'RESOLVED';
      alert.resolvedAt = now.toISOString();
      alert.resolvedReason = reason || 'resolved';
      return alert;
    }
    return { id, status: 'RESOLVED', resolvedAt: now.toISOString(), resolvedReason: reason || 'resolved' };
  }

  async locationRecipient(connectionId, sender) {
    if (!connectionId || !sender) return null;
    const db = this.db;
    const row = db ? await db.caregiverConnection.findUnique({
      where: { id: connectionId },
      include: { caregiver: true, assistedUser: true },
    }) : null;
    // UI defaults must never grant access to a live location.
    if (row && row.permissions?.canViewLocation !== true) return null;
    const connection = row ? formatConnection(row) :
      !db ? memoryStore.connections.find(c => c.id === connectionId) : null;
    if (connection?.status !== 'connected' || connection.permissions?.canViewLocation !== true ||
        normalizePhone(connection.navidoorPhone) !== sender) return null;
    const phone = normalizePhone(connection.companionPhone);
    const keyHash = connection.permissions.locationKeyHash;
    return phone && keyHash ? { phone, keyHash } : null;
  }

  async logLocationSnapshot({ phone, uid, latitude, longitude, address, speed, batteryPct }) {
    if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
    const db = this.db;
    if (!db) {
      const snap = { id: `loc_${Date.now()}`, latitude, longitude, address, speed, batteryPct, recordedAt: new Date().toISOString() };
      memoryStore.locations.unshift(snap);
      return snap;
    }
    try {
      const user = await this.ensureUser({ phone, uid, role: 'NAVIDOOR_USER' });
      return await db.locationSnapshot.create({
        data: {
          userId: user.id,
          latitude,
          longitude,
          address: address || null,
          speed: typeof speed === 'number' ? speed : null,
          batteryPct: batteryPct || null,
        },
      });
    } catch (err) {
      console.warn('[DatabaseService.logLocationSnapshot] Non-blocking DB error:', err.message);
      return null;
    }
  }
}

module.exports = new DatabaseService();
