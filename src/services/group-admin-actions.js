'use strict';

const { createSettingsStore } = require('../storage/settings-store');
const { normalizeJid } = require('../core/util');
const path = require('node:path');

function validId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 160
    && !['__proto__', 'prototype', 'constructor'].includes(value);
}

// Canonical JID for storage and comparison, falling back to the raw value
// for non-JID identifiers used in tests (e.g. 'user-1').
function canonicalId(value) {
  return (typeof value === 'string' && normalizeJid(value)) || value;
}

function createGroupAdminActions(options = {}) {
  const settings = options.settingsStore || createSettingsStore({
    filePath: options.filePath || process.env.BOT_SETTINGS_PATH
      || path.join(process.cwd(), 'data', 'settings.json')
  });
  const adapter = options.adapter || null;

  async function updateList(groupId, key, userId, add) {
    if (!validId(groupId) || !validId(userId)) throw new TypeError('A valid group and member ID are required.');
    const canonical = canonicalId(userId);
    const config = await settings.getGroup(groupId);
    const current = Array.isArray(config[key]) ? config[key].filter(validId) : [];
    const next = add
      ? [...new Set([...current, canonical])]
      : current.filter(id => canonicalId(id) !== canonical);
    await settings.setGroup(groupId, key, next);
    return next.includes(canonical);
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
      return { ok: true, action, enforcement: 'rejoin-removal' };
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

  async function handleParticipantUpdate(update = {}) {
    if (update.action !== 'add' || typeof update.id !== 'string'
      || !update.id.endsWith('@g.us') || !Array.isArray(update.participants)
      || !adapter || typeof adapter.removeParticipant !== 'function') {
      return { checked: 0, removed: 0, failed: [] };
    }
    // Read the ban list once per event instead of once per participant.
    const config = await settings.getGroup(update.id);
    const banned = Array.isArray(config.bannedUsers) ? config.bannedUsers.filter(validId) : [];
    const isBannedId = userId => {
      const canonical = canonicalId(userId);
      return banned.some(stored => canonicalId(stored) === canonical);
    };
    let removed = 0;
    const failed = [];
    for (const rawId of update.participants) {
      if (!validId(rawId) || !isBannedId(rawId)) continue;
      const userId = canonicalId(rawId);
      try {
        await adapter.removeParticipant(update.id, userId);
        removed += 1;
      } catch (error) {
        // One failed removal must not abort enforcement for the rest.
        failed.push({ userId, reason: error && error.message ? error.message : 'removal failed' });
      }
    }
    return { checked: update.participants.length, removed, failed };
  }

  async function isBanned(groupId, userId) {
    const canonical = canonicalId(userId);
    const list = (await settings.getGroup(groupId)).bannedUsers;
    return Array.isArray(list) && list.some(stored => canonicalId(stored) === canonical);
  }

  async function isMuted(groupId, userId) {
    const canonical = canonicalId(userId);
    const list = (await settings.getGroup(groupId)).mutedUsers;
    return Array.isArray(list) && list.some(stored => canonicalId(stored) === canonical);
  }

  return Object.freeze({ act, isBanned, isMuted, handleParticipantUpdate });
}

module.exports = { createGroupAdminActions, validId };
