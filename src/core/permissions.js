'use strict';

const OWNER_ROLES = new Set(['owner', 'superadmin']);
const ADMIN_ROLES = new Set(['owner', 'superadmin', 'admin']);

function hasPermission(context = {}, required = 'user') {
  const role = typeof context.role === 'string' ? context.role.toLowerCase() : 'user';
  if (required === 'user') return true;
  if (required === 'admin') return ADMIN_ROLES.has(role);
  if (required === 'owner') return OWNER_ROLES.has(role);
  return false;
}

module.exports = { hasPermission };
