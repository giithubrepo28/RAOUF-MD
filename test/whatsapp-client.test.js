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
  const replies = [];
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
