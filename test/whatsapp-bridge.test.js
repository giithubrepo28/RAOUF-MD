'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createWhatsAppBridge, extractText, extractMentionedUserId } = require('../src/services/whatsapp-bridge');

function makeSocket() {
  const ev = new EventEmitter();
  const sent = [];
  return {
    ev,
    user: { id: 'bot@s.whatsapp.net' },
    sent,
    async sendMessage(...args) { sent.push(args); }
  };
}

test('extractText supports plain, extended, caption, and wrapped messages', () => {
  assert.equal(extractText({ message: { conversation: '.ping' } }), '.ping');
  assert.equal(extractText({ message: { extendedTextMessage: { text: '.menu' } } }), '.menu');
  assert.equal(extractText({ message: { imageMessage: { caption: '.ai hello' } } }), '.ai hello');
  assert.equal(extractText({ message: { ephemeralMessage: { message: { conversation: '.info' } } } }), '.info');
});

test('only one explicit mention is passed as trusted command target metadata', () => {
  assert.equal(extractMentionedUserId({ message: { extendedTextMessage: { contextInfo: { mentionedJid: ['user@s.whatsapp.net'] } } } }), 'user@s.whatsapp.net');
  assert.equal(extractMentionedUserId({ message: { extendedTextMessage: { contextInfo: { mentionedJid: ['a', 'b'] } } } }), null);
});

test('bridge routes private commands and quotes the incoming message', async () => {
  const socket = makeSocket();
  const calls = [];
  const bridge = createWhatsAppBridge({
    socket,
    prefix: '.',
    handleCommand: async (text, context) => {
      calls.push({ text, context });
      return { ok: true, text: 'Pong!' };
    }
  });
  assert.equal(bridge.start(), true);
  socket.ev.emit('messages.upsert', { type: 'notify', messages: [{
    key: { remoteJid: 'user@s.whatsapp.net', fromMe: false },
    message: { conversation: '.ping' }
  }] });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].context.senderId, 'user@s.whatsapp.net');
  assert.equal(calls[0].context.isGroup, false);
  assert.equal(socket.sent[0][0], 'user@s.whatsapp.net');
  assert.equal(socket.sent[0][1].text, 'Pong!');
  assert.ok(socket.sent[0][2].quoted);
  assert.equal(bridge.stop(), true);
});

test('bridge uses participant identity for group commands and resolves role', async () => {
  const socket = makeSocket();
  let captured;
  const bridge = createWhatsAppBridge({
    socket,
    handleCommand: async (_text, context) => { captured = context; return null; },
    resolveRole: async () => 'admin',
    resolveMentionedRole: async () => 'member'
  });
  bridge.start();
  await bridge.handleUpsert({ messages: [{
    key: { remoteJid: 'group@g.us', participant: 'member@s.whatsapp.net' },
    message: { extendedTextMessage: { text: '.kick @someone', contextInfo: { mentionedJid: ['target@s.whatsapp.net'] } } }
  }] });
  assert.equal(captured.senderId, 'member@s.whatsapp.net');
  assert.equal(captured.groupId, 'group@g.us');
  assert.equal(captured.isGroup, true);
  assert.equal(captured.role, 'admin');
  assert.equal(captured.mentionedUserId, 'target@s.whatsapp.net');
  assert.equal(captured.mentionedUserRole, 'member');
  assert.equal(captured.botId, 'bot@s.whatsapp.net');
});

test('bridge strips device suffixes from sender, mention, and bot JIDs', async () => {
  const socket = makeSocket();
  socket.user = { id: '923000000000:12@s.whatsapp.net' };
  let captured;
  const bridge = createWhatsAppBridge({
    socket,
    handleCommand: async (_text, context) => { captured = context; return null; }
  });
  bridge.start();
  await bridge.handleUpsert({ messages: [{
    key: { remoteJid: 'group@g.us', participant: '923001234567:3@s.whatsapp.net' },
    message: { extendedTextMessage: { text: '.kick @someone', contextInfo: { mentionedJid: ['923009998877:7@s.whatsapp.net'] } } }
  }] });
  assert.equal(captured.senderId, '923001234567@s.whatsapp.net');
  assert.equal(captured.mentionedUserId, '923009998877@s.whatsapp.net');
  assert.equal(captured.botId, '923000000000@s.whatsapp.net');
});

test('bridge ignores own, status, newsletter, and non-command messages', async () => {
  const socket = makeSocket();
  let count = 0;
  const bridge = createWhatsAppBridge({ socket, handleCommand: async () => { count += 1; return null; } });
  await bridge.handleUpsert({ messages: [
    { key: { remoteJid: 'me@s.whatsapp.net', fromMe: true }, message: { conversation: '.ping' } },
    { key: { remoteJid: 'status@broadcast' }, message: { conversation: '.ping' } },
    { key: { remoteJid: 'news@newsletter' }, message: { conversation: '.ping' } },
    { key: { remoteJid: 'user@s.whatsapp.net' }, message: { conversation: 'hello' } }
  ] });
  assert.equal(count, 0);
  assert.equal(socket.sent.length, 0);
});

test('bridge forwards QR and connection updates and can start/stop idempotently', () => {
  const socket = makeSocket();
  const qrValues = [];
  const updates = [];
  const bridge = createWhatsAppBridge({
    socket,
    handleCommand: async () => null,
    onQr: value => qrValues.push(value),
    onConnectionUpdate: value => updates.push(value)
  });
  assert.equal(bridge.start(), true);
  assert.equal(bridge.start(), false);
  socket.ev.emit('connection.update', { qr: 'qr-payload', connection: 'connecting' });
  assert.deepEqual(qrValues, ['qr-payload']);
  assert.equal(updates.length, 1);
  assert.equal(bridge.stop(), true);
  assert.equal(bridge.stop(), false);
});

test('bridge validates required dependencies', () => {
  assert.throws(() => createWhatsAppBridge({}), /socket/);
  assert.throws(() => createWhatsAppBridge({ socket: makeSocket() }), /command handler/);
});

test('bridge forwards group participant update events and unregisters on stop', async () => {
  const socket = makeSocket();
  const updates = [];
  const bridge = createWhatsAppBridge({
    socket,
    handleCommand: async () => null,
    onGroupParticipantsUpdate: update => updates.push(update)
  });
  bridge.start();
  const update = { id: 'group@g.us', action: 'add', participants: ['member@s.whatsapp.net'] };
  socket.ev.emit('group-participants.update', update);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(updates, [update]);
  bridge.stop();
  socket.ev.emit('group-participants.update', update);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(updates.length, 1);
});
