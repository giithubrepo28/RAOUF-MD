'use strict';

function createWhatsAppGroupAdapter() {
  let socket = null;

  function setSocket(nextSocket) {
    if (nextSocket !== null && (!nextSocket || typeof nextSocket.groupMetadata !== 'function'
      || typeof nextSocket.groupParticipantsUpdate !== 'function')) {
      throw new TypeError('A Baileys socket with group moderation methods is required.');
    }
    socket = nextSocket;
  }

  async function removeParticipant(groupId, userId) {
    if (!socket) throw new Error('WhatsApp is not connected.');
    if (typeof groupId !== 'string' || !groupId.endsWith('@g.us')
      || typeof userId !== 'string' || !userId || userId.length > 160
      || userId.endsWith('@g.us') || userId === socket.user?.id) {
      throw new TypeError('A valid group ID and member JID are required.');
    }

    const metadata = await socket.groupMetadata(groupId);
    const participants = Array.isArray(metadata?.participants) ? metadata.participants : [];
    const botId = socket.user?.id;
    const bot = participants.find(item => item.id === botId || item.jid === botId);
    if (!bot || !['admin', 'superadmin'].includes(bot.admin)) {
      throw new Error('The bot must be a group admin to remove members.');
    }
    const target = participants.find(item => item.id === userId || item.jid === userId);
    if (!target) throw new Error('The mentioned member is not in this group.');
    if (['admin', 'superadmin'].includes(target.admin)) {
      throw new Error('The bot cannot remove another group admin or owner.');
    }

    const result = await socket.groupParticipantsUpdate(groupId, [userId], 'remove');
    if (Array.isArray(result) && result.some(item => item.status && item.status !== '200')) {
      throw new Error('WhatsApp did not confirm the participant removal.');
    }
    return result;
  }

  return Object.freeze({
    setSocket,
    clearSocket: () => { socket = null; },
    removeParticipant,
    isConnected: () => Boolean(socket)
  });
}

module.exports = { createWhatsAppGroupAdapter };
