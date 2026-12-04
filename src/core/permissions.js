'use strict';

const { jidToNumber } = require('./util');

const OWNER_ROLES = new Set(['owner', 'superadmin']);
const ADMIN_ROLES = new Set(['owner', 'superadmin', 'admin']);

function hasPermission(context = {}, required = 'user') {
  const role = typeof context.role === 'string' ? context.role.toLowerCase() : 'user';
  if (required === 'user') return true;
  if (required === 'admin') return ADMIN_ROLES.has(role);
  if (required === 'owner') return OWNER_ROLES.has(role);
  return false;
}

// True when the sender's WhatsApp number is one of the configured owner
// numbers (BOT_OWNER_NUMBER). Only @s.whatsapp.net JIDs carry a phone
// number; other JID types can never match.
function isOwnerNumber(senderId, ownerNumbers) {
  if (!Array.isArray(ownerNumbers) || ownerNumbers.length === 0) return false;
  const number = jidToNumber(senderId);
  return number !== null && ownerNumbers.includes(number);
}

module.exports = { hasPermission, isOwnerNumber };
