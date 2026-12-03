'use strict';

const { createSettingsStore } = require('../storage/settings-store');
const path = require('node:path');

function validId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 160
    && !['__proto__', 'prototype', 'constructor'].includes(value);
}

function createGroupAdminActions(options = {}) {
  const settings = options.settingsStore || createSettingsStore({
    filePath: options.filePath || process.env.BOT_SETTINGS_PATH
      || path.join(process.cwd(), 'data', 'settings.json')
  });
  const adapter = options.adapter || null;

  async function updateList(groupId, key, userId, add) {
    if (!validId(groupId) || !validId(userId)) throw new TypeError('A valid group and member ID are required.');
    const config = await settings.getGroup(groupId);
    const current = Array.isArray(config[key]) ? config[key].filter(validId) : [];
    const next = add
      ? [...new Set([...current, userId])]
      : current.filter(id => id !== userId);
    await settings.setGroup(groupId, key, next);
    return next.includes(userId);
  }

  async function act(action, groupId, userId) {
    if (!validId(groupId) || !validId(userId)) return { ok: false, reason: 'invalid-target' };
    if (action === 'kick') {
      if (!adapter || typeof adapter.removeParticipant !== 'function') {
        return { ok: false, reason: 'whatsapp-not-connected' };
      }
      await adapter.removeParticipant(groupId, userId);
      return { ok: true, action };
    }
    if (action === 'ban') {
      await updateList(groupId, 'bannedUsers', userId, true);
      if (adapter && typeof adapter.removeParticipant === 'function') {
        await adapter.removeParticipant(groupId, userId);
      }
      return { ok: true, action, enforcement: 'join-check-required' };
    }
    if (action === 'unban') {
      await updateList(groupId, 'bannedUsers', userId, false);
      return { ok: true, action };
    }
    if (action === 'mute') {
      await updateList(groupId, 'mutedUsers', userId, true);
      return { ok: true, action, enforcement: 'bot-command-restriction' };
    }
    if (action === 'unmute') {
      await updateList(groupId, 'mutedUsers', userId, false);
      return { ok: true, action };
    }
    return { ok: false, reason: 'unsupported-action' };
  }

  return Object.freeze({
    act,
    isBanned: async (groupId, userId) => (await settings.getGroup(groupId)).bannedUsers?.includes(userId) === true,
    isMuted: async (groupId, userId) => (await settings.getGroup(groupId)).mutedUsers?.includes(userId) === true
  });
}

module.exports = { createGroupAdminActions, validId };
