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

test('bridge sends sticker and image results as media, not text', async () => {
  const socket = makeSocket();
  const bridge = createWhatsAppBridge({
    socket,
    handleCommand: async text => {
      if (text === '.sticker') return { ok: true, text: 'Sticker ready.', sticker: Buffer.from('webp') };
      return { ok: true, text: 'Image ready.', image: Buffer.from('png') };
    }
  });
  bridge.start();
  await bridge.handleUpsert({ messages: [
    { key: { remoteJid: 'user@s.whatsapp.net' }, message: { conversation: '.sticker' } },
    { key: { remoteJid: 'user@s.whatsapp.net' }, message: { conversation: '.toimg' } }
  ] });
  assert.equal(socket.sent.length, 2);
  assert.ok(Buffer.isBuffer(socket.sent[0][1].sticker));
  assert.equal(socket.sent[0][1].sticker.toString(), 'webp');
  assert.equal(socket.sent[0][1].text, undefined);
  assert.ok(Buffer.isBuffer(socket.sent[1][1].image));
  assert.equal(socket.sent[1][1].caption, 'Image ready.');
  bridge.stop();
});

test('bridge downloads quoted and direct images into mediaBuffer only', async () => {
  const socket = makeSocket();
  const downloads = [];
  const seen = [];
  const bridge = createWhatsAppBridge({
    socket,
    handleCommand: async (_text, context) => { seen.push(context.mediaBuffer); return null; },
    resolveMedia: async ({ message }) => {
      downloads.push(message);
      return Buffer.from('image-bytes');
    }
  });
  bridge.start();
  await bridge.handleUpsert({ messages: [
    {
      key: { remoteJid: 'user@s.whatsapp.net' },
      message: { extendedTextMessage: { text: '.sticker', contextInfo: { quotedMessage: { imageMessage: { mimetype: 'image/jpeg' } } } } }
    },
    {
      key: { remoteJid: 'user@s.whatsapp.net' },
      message: { imageMessage: { caption: '.sticker', mimetype: 'image/png' } }
    },
    { key: { remoteJid: 'user@s.whatsapp.net' }, message: { conversation: '.ping' } }
  ] });
  assert.equal(downloads.length, 2);
  assert.equal(seen.length, 3);
  assert.ok(Buffer.isBuffer(seen[0]));
  assert.ok(Buffer.isBuffer(seen[1]));
  assert.equal(seen[2], null);
  bridge.stop();
});

test('bridge wires reminder delivery on start and clears it on stop', async () => {
  const socket = makeSocket();
  let deliver = 'unset';
  const reminderService = {
    setDeliver(fn) { deliver = fn; }
  };
  const bridge = createWhatsAppBridge({
    socket,
    handleCommand: async () => null,
    reminderService
  });
  assert.equal(bridge.start(), true);
  assert.equal(typeof deliver, 'function');
  await deliver({ chatId: 'user@s.whatsapp.net', text: 'call mom' });
  assert.equal(socket.sent.length, 1);
  assert.equal(socket.sent[0][0], 'user@s.whatsapp.net');
  assert.equal(socket.sent[0][1].text, '⏰ Reminder: call mom');
  assert.equal(bridge.stop(), true);
  assert.equal(deliver, null);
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


test('bridge applies group moderation to ordinary messages and deletes blocked links', async () => {
  const socket = makeSocket();
  const evaluated = [];
  let commands = 0;
  const bridge = createWhatsAppBridge({
    socket,
    handleCommand: async () => { commands += 1; return null; },
    resolveRole: async () => 'user',
    groupModeration: {
      async evaluate(text, context) {
        evaluated.push({ text, context });
        return text.includes('https://')
          ? { blocked: true, reason: 'link-detected', warningCount: 1 }
          : { blocked: false };
      }
    }
  });
  await bridge.handleUpsert({ type: 'notify', messages: [{
    key: { remoteJid: 'group@g.us', participant: 'member@s.whatsapp.net', id: 'MSG1' },
    message: { conversation: 'https://example.com' }
  }, {
    key: { remoteJid: 'group@g.us', participant: 'member@s.whatsapp.net', id: 'MSG2' },
    message: { conversation: 'hello everyone' }
  }] });
  assert.equal(evaluated.length, 2);
  assert.equal(commands, 0);
  assert.deepEqual(socket.sent[0][1], { delete: {
    remoteJid: 'group@g.us', participant: 'member@s.whatsapp.net', id: 'MSG1'
  } });
  assert.match(socket.sent[1][1].text, /Link detected/);
  bridge.stop();
});

test('extractImageMessage also recognizes sticker messages for .toimg replies', () => {
  const { extractImageMessage } = require('../src/services/whatsapp-bridge');
  const direct = { message: { stickerMessage: { mimetype: 'image/webp' } } };
  const quoted = { message: { extendedTextMessage: {
    text: '.toimg',
    contextInfo: { quotedMessage: { stickerMessage: { mimetype: 'image/webp' } } }
  } } };
  assert.equal(extractImageMessage(direct).mimetype, 'image/webp');
  assert.equal(extractImageMessage(quoted).mimetype, 'image/webp');
});

test('bridge replies when a group member mentions an AFK user', async () => {
  const socket = makeSocket();
  const lookups = [];
  const bridge = createWhatsAppBridge({
    socket,
    handleCommand: async () => null,
    communityStore: {
      async getAfk(chatId, senderId) {
        lookups.push({ chatId, senderId });
        return senderId === 'away@s.whatsapp.net' ? { reason: 'studying' } : null;
      }
    }
  });
  await bridge.handleUpsert({ type: 'notify', messages: [{
    key: { remoteJid: 'group@g.us', participant: 'member@s.whatsapp.net', id: 'M1' },
    message: { extendedTextMessage: {
      text: 'Where are you?',
      contextInfo: { mentionedJid: ['away@s.whatsapp.net', 'other@s.whatsapp.net'] }
    } }
  }] });
  assert.equal(lookups.length, 2);
  assert.match(socket.sent[0][1].text, /studying/);
  assert.deepEqual(socket.sent[0][1].mentions, ['away@s.whatsapp.net']);
  bridge.stop();
});

test('bridge does not look up AFK users in private chats', async () => {
  const socket = makeSocket();
  let lookups = 0;
  const bridge = createWhatsAppBridge({
    socket,
    handleCommand: async () => null,
    communityStore: { async getAfk() { lookups += 1; return null; } }
  });
  await bridge.handleUpsert({ type: 'notify', messages: [{
    key: { remoteJid: 'user@s.whatsapp.net', id: 'M2' },
    message: { conversation: 'Hello' }
  }] });
  assert.equal(lookups, 0);
  bridge.stop();
});
