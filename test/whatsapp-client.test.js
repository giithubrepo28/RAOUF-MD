'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createWhatsAppClient } = require('../src/services/whatsapp-client');

function mockBaileys() {
  const ev = new EventEmitter();
  const socket = {
    ev,
    user: { id: 'bot@s.whatsapp.net' },
    async sendMessage() {},
    end() { this.ended = true; },
    async groupMetadata() { return { participants: [] }; }
  };
  let saved = 0;
  return {
    socket,
    getSaved: () => saved,
    module: {
      default: () => socket,
      DisconnectReason: { loggedOut: 401 },
      async useMultiFileAuthState() {
        return { state: { creds: {} }, async saveCreds() { saved += 1; } };
      }
    }
  };
}

test('client validates the command handler', () => {
  assert.throws(() => createWhatsAppClient({}), /handleCommand/);
});

test('client starts a socket, bridges messages, and persists credential updates', async () => {
  const mock = mockBaileys();
  const qrOutput = [];
  const statuses = [];
  const client = createWhatsAppClient({
    handleCommand: async () => ({ ok: true, text: 'RAOUF-MD online' }),
    loadBaileys: async () => mock.module,
    loadQr: () => ({ generate: value => qrOutput.push(value) }),
    onStatus: value => statuses.push(value.status)
  });
  assert.equal(await client.start(), true);
  assert.equal(client.getStatus().running, true);
  mock.socket.ev.emit('creds.update');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(mock.getSaved(), 1);
  mock.socket.ev.emit('connection.update', { qr: 'test-qr' });
  assert.ok(qrOutput.includes('test-qr'));
  mock.socket.ev.emit('messages.upsert', {
    type: 'notify',
    messages: [{
      key: { remoteJid: 'person@s.whatsapp.net', fromMe: false },
      message: { conversation: '.ping' }
    }]
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(statuses.includes('connecting'));
  assert.ok(statuses.includes('qr-ready'));
  assert.equal(await client.stop(), true);
  assert.equal(mock.socket.ended, true);
  assert.equal(client.getStatus().running, false);
});

test('client does not start twice and stop is idempotent', async () => {
  const mock = mockBaileys();
  const client = createWhatsAppClient({
    handleCommand: async () => null,
    loadBaileys: async () => mock.module
  });
  assert.equal(await client.start(), true);
  assert.equal(await client.start(), false);
  assert.equal(await client.stop(), true);
  assert.equal(await client.stop(), false);
});

test('client stays alive after a first connection failure and retries', async () => {
  const mock = mockBaileys();
  const callbacks = [];
  const statuses = [];
  let attempts = 0;
  const client = createWhatsAppClient({
    handleCommand: async () => null,
    loadBaileys: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('network down');
      return mock.module;
    },
    setTimeout: fn => { callbacks.push(fn); return callbacks.length; },
    clearTimeout: () => {},
    onStatus: value => statuses.push(value),
    onError: () => {}
  });
  assert.equal(await client.start(), true);
  assert.equal(client.getStatus().running, true);
  assert.equal(attempts, 1);
  assert.ok(statuses.some(item => item.status === 'connection-error'));
  assert.equal(callbacks.length, 1);
  callbacks[0]();
  const deadline = Date.now() + 2000;
  while (!client.getStatus().connected && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.equal(attempts, 2);
  assert.equal(client.getStatus().connected, true);
  assert.ok(statuses.some(item => item.status === 'connecting'));
  assert.equal(await client.stop(), true);
});

test('client caches group metadata across role resolutions', async () => {
  const mock = mockBaileys();
  let metadataCalls = 0;
  mock.socket.groupMetadata = async () => {
    metadataCalls += 1;
    return { participants: [
      { id: 'admin@s.whatsapp.net', admin: 'admin' },
      { id: 'member@s.whatsapp.net', admin: null }
    ] };
  };
  const roles = [];
  const client = createWhatsAppClient({
    handleCommand: async (_text, context) => { roles.push(context.role); return null; },
    loadBaileys: async () => mock.module,
    loadQr: () => ({ generate: () => {} })
  });
  await client.start();
  const groupMessage = sender => ({
    key: { remoteJid: 'group@g.us', participant: sender },
    message: { conversation: '.ping' }
  });
  mock.socket.ev.emit('messages.upsert', { type: 'notify', messages: [groupMessage('admin@s.whatsapp.net')] });
  await new Promise(resolve => setImmediate(resolve));
  mock.socket.ev.emit('messages.upsert', { type: 'notify', messages: [groupMessage('member@s.whatsapp.net')] });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(roles, ['admin', 'user']);
  assert.equal(metadataCalls, 1);
  await client.stop();
});

test('client never puts the QR string into status payloads', async () => {
  const mock = mockBaileys();
  const statuses = [];
  const client = createWhatsAppClient({
    handleCommand: async () => null,
    loadBaileys: async () => mock.module,
    loadQr: () => { throw new Error('qr render failed'); },
    onStatus: value => statuses.push(value),
    onError: () => {}
  });
  await client.start();
  mock.socket.ev.emit('connection.update', { qr: 'secret-qr-value', connection: 'connecting' });
  assert.ok(statuses.some(item => item.status === 'qr-ready'));
  assert.ok(statuses.some(item => item.qrAvailable === true));
  assert.ok(!statuses.some(item => JSON.stringify(item).includes('secret-qr-value')));
  await client.stop();
});

test('client drops cached group metadata when participants change', async () => {
  const mock = mockBaileys();
  let metadataCalls = 0;
  mock.socket.groupMetadata = async () => {
    metadataCalls += 1;
    return { participants: [
      { id: 'admin@s.whatsapp.net', admin: 'admin' },
      { id: 'member@s.whatsapp.net', admin: null }
    ] };
  };
  const roles = [];
  const client = createWhatsAppClient({
    handleCommand: async (_text, context) => { roles.push(context.role); return null; },
    loadBaileys: async () => mock.module,
    loadQr: () => ({ generate: () => {} })
  });
  await client.start();
  const groupMessage = sender => ({
    key: { remoteJid: 'group@g.us', participant: sender },
    message: { conversation: '.ping' }
  });
  mock.socket.ev.emit('messages.upsert', { type: 'notify', messages: [groupMessage('admin@s.whatsapp.net')] });
  await new Promise(resolve => setImmediate(resolve));
  mock.socket.ev.emit('messages.upsert', { type: 'notify', messages: [groupMessage('member@s.whatsapp.net')] });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(roles, ['admin', 'user']);
  assert.equal(metadataCalls, 1);
  mock.socket.ev.emit('group-participants.update', { id: 'group@g.us', action: 'add', participants: ['new@s.whatsapp.net'] });
  await new Promise(resolve => setImmediate(resolve));
  mock.socket.ev.emit('messages.upsert', { type: 'notify', messages: [groupMessage('admin@s.whatsapp.net')] });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(metadataCalls, 2);
  await client.stop();
});
