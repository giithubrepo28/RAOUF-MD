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

function extractImageMessage(message = {}) {
  const content = unwrapMessage(message);
  if (content.imageMessage || content.stickerMessage) return content.imageMessage || content.stickerMessage;
  const quoted = content.extendedTextMessage?.contextInfo?.quotedMessage;
  if (quoted) {
    const quotedContent = unwrapMessage({ message: quoted });
    if (quotedContent.imageMessage || quotedContent.stickerMessage) {
      return quotedContent.imageMessage || quotedContent.stickerMessage;
    }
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
  const resolveGroupMetadata = typeof options.resolveGroupMetadata === 'function' ? options.resolveGroupMetadata : async () => null;
  const reminderService = options.reminderService || null;
  const groupModeration = options.groupModeration || null;
  const communityStore = options.communityStore || null;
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

        const isGroup = chatId.endsWith('@g.us');
        const senderId = isGroup ? (key.participant || message.participant) : chatId;
        if (!senderId) continue;
        const text = extractText(message).trim();
        const role = await resolveRole({ chatId, senderId, isGroup, message });

        // Mentioning an AFK member returns their saved status, without exposing
        // private data beyond the reason they chose to publish in this chat.
        if (isGroup && communityStore && typeof communityStore.getAfk === 'function') {
          const mentioned = unwrapMessage(message).extendedTextMessage?.contextInfo?.mentionedJid;
          if (Array.isArray(mentioned) && mentioned.length) {
            const replies = [];
            for (const mentionedId of [...new Set(mentioned)].slice(0, 5)) {
              if (typeof mentionedId !== 'string' || !mentionedId) continue;
              const afk = await communityStore.getAfk(chatId, mentionedId);
              if (afk) replies.push({ id: mentionedId, reason: String(afk.reason || 'No reason provided').slice(0, 160) });
            }
            if (replies.length) {
              const text = replies.map(item => '💤 @' + item.id.split('@')[0] + ' is AFK. Reason: ' + item.reason).join('\\n');
              try {
                await socket.sendMessage(chatId, {
                  text,
                  mentions: replies.map(item => item.id)
                }, { quoted: message });
              } catch (error) {
                try { onError(error); } catch { /* Keep message processing isolated. */ }
              }
            }
          }
        }

        // Moderation runs on every incoming group message, not only commands.
        // A failed delete is reported but does not crash message processing.
        if (isGroup && groupModeration && typeof groupModeration.evaluate === 'function') {
          const moderation = await groupModeration.evaluate(text, {
            chatId, senderId, isGroup, groupId: chatId,
            role: typeof role === 'string' ? role : 'user'
          });
          if (moderation?.blocked) {
            if (key.id) {
              try {
                await socket.sendMessage(chatId, { delete: key });
              } catch (error) {
                try { onError(error); } catch { /* Keep processing isolated. */ }
              }
            }
            try {
              await socket.sendMessage(chatId, {
                text: moderation.reason === 'link-detected'
                  ? '⚠️ Link detected. This group does not allow links. Warning: ' + moderation.warningCount
                  : '⚠️ Please slow down. Anti-spam warning: ' + moderation.warningCount
              });
            } catch (error) {
              try { onError(error); } catch { /* Keep processing isolated. */ }
            }
            continue;
          }
        }

        const prefix = options.prefix || '.';
        if (!text || !text.startsWith(prefix)) continue;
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
        const groupMetadata = isGroup ? await resolveGroupMetadata({ chatId, senderId, message }) : null;
        const context = {
          chatId,
          groupMetadata,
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
      Promise.resolve(onGroupParticipantsUpdate(update, socket)).catch(error => {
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
