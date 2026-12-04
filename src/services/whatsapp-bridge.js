'use strict';

function unwrapMessage(message = {}) {
  let content = message.message || {};
  for (let depth = 0; depth < 5; depth += 1) {
    const wrapper = content.ephemeralMessage || content.viewOnceMessage
      || content.viewOnceMessageV2 || content.documentWithCaptionMessage;
    if (!wrapper || !wrapper.message) break;
    content = wrapper.message;
  }
  return content;
}

function extractText(message) {
  const content = unwrapMessage(message);
  return content.conversation
    || content.extendedTextMessage?.text
    || content.imageMessage?.caption
    || content.videoMessage?.caption
    || content.documentMessage?.caption
    || content.buttonsResponseMessage?.selectedDisplayText
    || content.listResponseMessage?.title
    || content.templateButtonReplyMessage?.selectedDisplayText
    || '';
}

function extractMentionedUserId(message) {
  const mentions = unwrapMessage(message).extendedTextMessage?.contextInfo?.mentionedJid;
  return Array.isArray(mentions) && mentions.length === 1 && typeof mentions[0] === 'string'
    ? mentions[0] : null;
}

// Returns the image message when the message itself is an image or replies
// to one; null otherwise. Only the presence is checked here — downloading
// the bytes is the adapter's job (resolveMedia).
function extractImageMessage(message = {}) {
  const content = unwrapMessage(message);
  if (content.imageMessage) return content.imageMessage;
  const quoted = content.extendedTextMessage?.contextInfo?.quotedMessage;
  if (quoted) {
    const quotedContent = unwrapMessage({ message: quoted });
    if (quotedContent.imageMessage) return quotedContent.imageMessage;
  }
  return null;
}

function createWhatsAppBridge(options = {}) {
  const socket = options.socket;
  const handleCommand = options.handleCommand;
  if (!socket || typeof socket.sendMessage !== 'function') {
    throw new TypeError('A WhatsApp socket with sendMessage() is required.');
  }
  if (typeof handleCommand !== 'function') {
    throw new TypeError('A command handler function is required.');
  }
  const events = socket.ev || socket.events;
  if (!events || typeof events.on !== 'function' || typeof events.off !== 'function') {
    throw new TypeError('The WhatsApp socket must expose an event emitter.');
  }
  const resolveRole = typeof options.resolveRole === 'function' ? options.resolveRole : async () => 'user';
  const resolveMentionedRole = typeof options.resolveMentionedRole === 'function'
    ? options.resolveMentionedRole : async () => 'user';
  const resolveMedia = typeof options.resolveMedia === 'function' ? options.resolveMedia : async () => null;
  const reminderService = options.reminderService || null;
  const onQr = typeof options.onQr === 'function' ? options.onQr : () => {};
  const onConnectionUpdate = typeof options.onConnectionUpdate === 'function'
    ? options.onConnectionUpdate : () => {};
  const onGroupParticipantsUpdate = typeof options.onGroupParticipantsUpdate === 'function'
    ? options.onGroupParticipantsUpdate : () => {};
  const onError = typeof options.onError === 'function' ? options.onError : () => {};
  let started = false;

  async function handleUpsert(update = {}) {
    if (update.type && update.type !== 'notify' && update.type !== 'append') return;
    const messages = Array.isArray(update.messages) ? update.messages : [];
    for (const message of messages) {
      try {
        const key = message?.key || {};
        const chatId = key.remoteJid;
        if (!chatId || key.fromMe || chatId === 'status@broadcast'
          || chatId.endsWith('@newsletter')) continue;
        const text = extractText(message).trim();
        if (!text || !text.startsWith(options.prefix || '.')) continue;

        const isGroup = chatId.endsWith('@g.us');
        const senderId = isGroup ? (key.participant || message.participant) : chatId;
        if (!senderId) continue;
        const role = await resolveRole({ chatId, senderId, isGroup, message });
        const mentionedUserId = extractMentionedUserId(message);
        const mentionedUserRole = mentionedUserId
          ? await resolveMentionedRole({ chatId, mentionedUserId, isGroup, message }) : 'user';
        let mediaBuffer = null;
        if (extractImageMessage(message)) {
          try {
            const downloaded = await resolveMedia({ message });
            if (Buffer.isBuffer(downloaded) && downloaded.length > 0) mediaBuffer = downloaded;
          } catch (error) {
            try { onError(error); } catch { /* Media download failure must not block the command. */ }
          }
        }
        const context = {
          chatId,
          senderId,
          isGroup,
          groupId: isGroup ? chatId : null,
          role: typeof role === 'string' ? role : 'user',
          botId: socket.user?.id || null,
          mentionedUserId,
          mentionedUserRole: typeof mentionedUserRole === 'string' ? mentionedUserRole : 'user',
          mediaBuffer,
          message
        };
        const result = await handleCommand(text, context);
        if (result && Buffer.isBuffer(result.sticker)) {
          await socket.sendMessage(chatId, { sticker: result.sticker }, { quoted: message });
        } else if (result && Buffer.isBuffer(result.image)) {
          const caption = typeof result.text === 'string' && result.text.trim() ? result.text : undefined;
          await socket.sendMessage(chatId, { image: result.image, caption }, { quoted: message });
        } else if (result && typeof result.text === 'string' && result.text.trim()) {
          await socket.sendMessage(chatId, { text: result.text }, { quoted: message });
        }
      } catch (error) {
        try { onError(error); } catch { /* Error reporting must not interrupt message processing. */ }
      }
    }
  }

  function handleGroupParticipantsUpdate(update = {}) {
    try {
      Promise.resolve(onGroupParticipantsUpdate(update)).catch(error => {
        try { onError(error); } catch { /* Event processing must remain isolated. */ }
      });
    } catch (error) {
      try { onError(error); } catch { /* Event processing must remain isolated. */ }
    }
  }

  function handleConnectionUpdate(update = {}) {
    if (typeof update.qr === 'string' && update.qr) {
      try { onQr(update.qr); } catch (error) { try { onError(error); } catch {} }
    }
    try { onConnectionUpdate(update); } catch (error) { try { onError(error); } catch {} }
  }

  function start() {
    if (started) return false;
    events.on('messages.upsert', handleUpsert);
    events.on('connection.update', handleConnectionUpdate);
    events.on('group-participants.update', handleGroupParticipantsUpdate);
    if (reminderService && typeof reminderService.setDeliver === 'function') {
      reminderService.setDeliver(async reminder => {
        await socket.sendMessage(reminder.chatId, { text: '⏰ Reminder: ' + reminder.text });
      });
    }
    started = true;
    return true;
  }

  function stop() {
    if (!started) return false;
    events.off('messages.upsert', handleUpsert);
    events.off('connection.update', handleConnectionUpdate);
    events.off('group-participants.update', handleGroupParticipantsUpdate);
    if (reminderService && typeof reminderService.setDeliver === 'function') {
      reminderService.setDeliver(null);
    }
    started = false;
    return true;
  }

  return Object.freeze({ start, stop, handleUpsert, handleConnectionUpdate, handleGroupParticipantsUpdate });
}

module.exports = { createWhatsAppBridge, extractText, extractMentionedUserId, extractImageMessage };
