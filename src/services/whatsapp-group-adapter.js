'use strict';

const { normalizeJid } = require('../core/util');

function createWhatsAppGroupAdapter() {
  let socket = null;
  let metadataFetcher = null;

  function setSocket(nextSocket) {
    if (nextSocket !== null && (!nextSocket || typeof nextSocket.groupMetadata !== 'function'
      || typeof nextSocket.groupParticipantsUpdate !== 'function')) {
      throw new TypeError('A Baileys socket with group moderation methods is required.');
    }
    socket = nextSocket;
  }

  // The client may share its cached metadata fetcher so one command does
  // not fetch group metadata twice (role resolution + removal).
  function setMetadataFetcher(fetcher) {
    if (fetcher !== null && typeof fetcher !== 'function') {
      throw new TypeError('A metadata fetcher function is required.');
    }
    metadataFetcher = fetcher;
  }

  async function fetchMetadata(groupId) {
    if (typeof metadataFetcher === 'function') return metadataFetcher(groupId);
    return socket.groupMetadata(groupId);
  }

  async function removeParticipant(groupId, userId) {
    if (!socket) throw new Error('WhatsApp is not connected.');
    if (typeof groupId !== 'string' || !groupId.endsWith('@g.us')
      || typeof userId !== 'string' || !userId || userId.length > 160
      || userId.endsWith('@g.us')) {
      throw new TypeError('A valid group ID and member JID are required.');
    }
    // Compare canonical JIDs: Baileys reports the bot as
    // "number:device@s.whatsapp.net" while participants are plain, so a raw
    // equality check against socket.user.id could never match the bot.
    const botJid = socket.user?.id ? normalizeJid(socket.user.id) : null;
    const targetJid = normalizeJid(userId);
    if (botJid && targetJid === botJid) {
      throw new TypeError('A valid group ID and member JID are required.');
    }

    const metadata = await fetchMetadata(groupId);
    const participants = Array.isArray(metadata?.participants) ? metadata.participants : [];
    const bot = participants.find(item =>
      normalizeJid(item.id) === botJid || normalizeJid(item.jid) === botJid);
    if (!bot || !['admin', 'superadmin'].includes(bot.admin)) {
      throw new Error('The bot must be a group admin to remove members.');
    }
    const target = participants.find(item =>
      normalizeJid(item.id) === targetJid || normalizeJid(item.jid) === targetJid);
    if (!target) throw new Error('The mentioned member is not in this group.');
    if (['admin', 'superadmin'].includes(target.admin)) {
      throw new Error('The bot cannot remove another group admin or owner.');
    }

    // Remove by the JID exactly as the metadata reports it.
    const removalJid = target.id || target.jid || userId;
    const result = await socket.groupParticipantsUpdate(groupId, [removalJid], 'remove');
    if (Array.isArray(result) && result.some(item => item.status && item.status !== '200')) {
      throw new Error('WhatsApp did not confirm the participant removal.');
    }
    return result;
  }

  return Object.freeze({
    setSocket,
    setMetadataFetcher,
    clearSocket: () => { socket = null; metadataFetcher = null; },
    removeParticipant,
    isConnected: () => Boolean(socket)
  });
}

module.exports = { createWhatsAppGroupAdapter };
