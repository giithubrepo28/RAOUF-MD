'use strict';

class UserError extends Error {
  constructor(message, code = 'USER_ERROR') {
    super(String(message || 'Something went wrong.'));
    this.name = 'UserError';
    this.code = typeof code === 'string' && /^[A-Z0-9_]{1,40}$/.test(code) ? code : 'USER_ERROR';
  }
}

function assertSafeKey(key) {
  if (typeof key !== 'string' || !key || key.length > 128 ||
      key === '__proto__' || key === 'prototype' || key === 'constructor') {
    throw new TypeError('Unsafe object key.');
  }
  return key;
}

function ownKey(object, key) {
  return object !== null && (typeof object === 'object' || typeof object === 'function') &&
    Object.prototype.hasOwnProperty.call(object, key);
}

function truncate(value, maxLength = 500) {
  const text = String(value ?? '');
  const limit = Number.isInteger(maxLength) ? Math.max(0, maxLength) : 500;
  if (text.length <= limit) return text;
  if (limit <= 1) return '…'.slice(0, limit);
  return text.slice(0, limit - 1) + '…';
}

function formatDuration(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return '0s';
  const totalSeconds = Math.floor(milliseconds / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts = [];
  if (days) parts.push(days + 'd');
  if (hours) parts.push(hours + 'h');
  if (minutes) parts.push(minutes + 'm');
  if (seconds || parts.length === 0) parts.push(seconds + 's');
  return parts.join(' ');
}

function jidToNumber(jid) {
  if (typeof jid !== 'string' || jid.length > 256) return null;
  // WhatsApp user JIDs (@s.whatsapp.net) and linked-identity JIDs (@lid).
  // A LID number is an identity, not a phone number.
  const match = /^([0-9]{5,20})(?::[0-9]+)?@(?:s\.whatsapp\.net|lid)$/i.exec(jid);
  return match ? match[1] : null;
}

// Canonical form of a WhatsApp JID: the ":device" suffix Baileys puts on
// socket.user.id is stripped, and the server part is lowercased, so the
// same account always compares equal. @lid JIDs are passed through
// unchanged (a LID is a different identity namespace, not a phone number).
function normalizeJid(jid) {
  if (typeof jid !== 'string' || !jid || jid.length > 256) return null;
  const at = jid.lastIndexOf('@');
  if (at <= 0) return null;
  const user = jid.slice(0, at).split(':')[0];
  const server = jid.slice(at + 1).toLowerCase();
  if (!user || !server) return null;
  return user + '@' + server;
}

module.exports = { assertSafeKey, ownKey, truncate, formatDuration, jidToNumber, normalizeJid, UserError };
