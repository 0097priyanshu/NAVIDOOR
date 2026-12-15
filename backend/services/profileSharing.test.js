const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, createHash } = require('node:crypto');
const db = require('./databaseService');
const { setupSocketIO } = require('./socketService');

function socketHarness() {
  let connect;
  const io = {
    sockets: { sockets: new Map() },
    on: (_, callback) => { connect = callback; },
    emit: () => assert.fail('A location must never be broadcast'),
  };
  setupSocketIO(io);
  function client(id) {
    const handlers = {};
    const messages = [];
    const socket = {
      id, data: {}, on: (event, handler) => { handlers[event] = handler; },
      emit: (event, data) => { if (event === 'family:position') messages.push(data); },
    };
    io.sockets.sockets.set(id, socket);
    connect(socket);
    return { handlers, messages };
  }
  return client;
}

test('only a watching approved companion receives fresh coordinates', async t => {
  t.mock.method(db, 'ensureUser', async () => ({}));
  const locationKey = randomBytes(32).toString('hex');
  const grant = { phone: 'companion', keyHash: createHash('sha256').update(locationKey).digest('hex') };
  t.mock.method(db, 'locationRecipient', async (id, sender) =>
    id === 'pair' && sender === 'owner' ? grant : null);
  const client = socketHarness();
  const owner = client('a');
  const companion = client('b');
  const other = client('c');
  owner.handlers.register({ phone: 'owner' });
  companion.handlers.register({ phone: 'companion' });
  other.handlers.register({ phone: 'other' });
  const position = { connectionId: 'pair', latitude: 18.54, longitude: 73.83, timestamp: Date.now() };
  const push = data => new Promise(resolve => owner.handlers['family:locationUpdate'](data, resolve));
  other.handlers['family:watchLocation']({ connectionId: 'pair', locationKey });
  assert.equal(await push(position), 'waiting');
  companion.handlers['family:watchLocation']({ connectionId: 'pair', locationKey: randomBytes(32).toString('hex') });
  assert.equal(await push(position), 'waiting');
  companion.handlers['family:watchLocation']({ connectionId: 'pair', locationKey });
  assert.equal(await push({ ...position, timestamp: 0 }), 'unavailable');
  assert.equal(await push({ ...position, connectionId: 'wrong' }), 'unpaired');
  assert.equal(await push(position), 'sent');
  assert.deepEqual(companion.messages, [position]);
  assert.deepEqual(other.messages, []);
  companion.handlers['family:watchLocation'](null);
  assert.equal(await push(position), 'waiting');
});

test('location permission, connected status and sender identity are all required', async t => {
  const link = {
    id: 'pair', status: 'CONNECTED', caregiver: { phone: 'companion' },
    assistedUser: { phone: 'owner' }, permissions: { canViewLocation: true, locationKeyHash: 'digest' },
  };
  t.mock.getter(db, 'db', () => ({ caregiverConnection: { findUnique: async () => link } }));
  assert.equal(await db.locationRecipient('pair', 'other'), null);
  assert.deepEqual(await db.locationRecipient('pair', 'owner'), { phone: 'companion', keyHash: 'digest' });
  link.permissions.canViewLocation = false;
  assert.equal(await db.locationRecipient('pair', 'owner'), null);
  link.permissions = null;
  assert.equal(await db.locationRecipient('pair', 'owner'), null);
  link.permissions = { canViewLocation: true, locationKeyHash: 'digest' };
  link.status = 'REJECTED';
  assert.equal(await db.locationRecipient('pair', 'owner'), null);
});

test('an offline contact keeps its ID when saved so removal addresses the correct row', async t => {
  t.mock.method(db, 'ensureUser', async () => ({ id: 'owner' }));
  t.mock.getter(db, 'db', () => ({ emergencyContact: { create: async ({ data }) => data } }));
  const record = await db.addEmergencyContact({ name: 'Test', contactPhone: '9000000001', clientId: 'ec-123-test' });
  assert.equal(record.id, 'ec-123-test');
});

test('claiming a QR grants a private viewer key only usable after approval', async t => {
  t.mock.getter(db, 'db', () => null);
  const token = 'pair_test_private_location';
  await db.registerPairingToken({ token, navidoorPhone: 'owner', navidoorUid: 'test-user' });
  const { connection, locationKey } = await db.claimPairingToken({ token, companionPhone: 'viewer' });
  assert.ok(locationKey && !JSON.stringify(connection).includes(locationKey));
  assert.equal(await db.locationRecipient(connection.id, 'owner'), null);
  await db.updateConnectionStatus({ connectionId: connection.id, status: 'connected' });
  assert.deepEqual(await db.locationRecipient(connection.id, 'owner'), {
    phone: 'viewer', keyHash: createHash('sha256').update(locationKey).digest('hex'),
  });
  await db.updateConnectionStatus({ connectionId: connection.id, status: 'disconnected' });
  assert.equal(await db.locationRecipient(connection.id, 'owner'), null);
});
