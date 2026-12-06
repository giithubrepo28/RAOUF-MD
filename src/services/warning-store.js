'use strict';

const { createSettingsStore } = require('../storage/settings-store');

function validId(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 160
    && !['__proto__', 'prototype', 'constructor'].includes(value);
}

function createWarningStore(options = {}) {
  const settings = options.settingsStore || createSettingsStore({
    filePath: options.filePath || process.env.BOT_SETTINGS_PATH
      || require('node:path').join(process.cwd(), 'data', 'settings.json')
  });
  const maxWarnings = Number.isInteger(options.maxWarnings) ? Math.max(1, options.maxWarnings) : 50;
  const now = typeof options.now === 'function' ? options.now : () => new Date().toISOString();

  async function read(groupId) {
    if (!validId(groupId)) throw new TypeError('A valid group ID is required.');
    const group = await settings.getGroup(groupId);
    return group.warnings && typeof group.warnings === 'object' ? group.warnings : {};
  }

  async function add(groupId, userId, reason = '') {
    if (!validId(userId)) throw new TypeError('A valid target user ID is required.');
    if (typeof reason !== 'string' || reason.length > 240) throw new TypeError('Warning reason must be 240 characters or fewer.');
    const all = await read(groupId);
    const entries = Array.isArray(all[userId]) ? all[userId].slice(-maxWarnings + 1) : [];
    const warning = Object.freeze({ reason: reason.trim(), at: now() });
    const next = { ...all, [userId]: [...entries, warning] };
    await settings.setGroup(groupId, 'warnings', next);
    return next[userId].length;
  }

  async function list(groupId, userId) {
    if (!validId(userId)) throw new TypeError('A valid target user ID is required.');
    const all = await read(groupId);
    return Array.isArray(all[userId]) ? all[userId].slice() : [];
  }

  async function reset(groupId, userId) {
    const all = await read(groupId);
    if (userId === undefined) {
      await settings.setGroup(groupId, 'warnings', {});
      return true;
    }
    if (!validId(userId)) throw new TypeError('A valid target user ID is required.');
    const next = { ...all };
    delete next[userId];
    await settings.setGroup(groupId, 'warnings', next);
    return true;
  }

  return Object.freeze({ add, list, reset, maxWarnings });
}

module.exports = { createWarningStore, validId };
