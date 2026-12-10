'use strict';

const { createSettingsStore } = require('../storage/settings-store');
const path = require('node:path');
let settingsStore;
function getStore() {
  if (!settingsStore) settingsStore = createSettingsStore({
    filePath: process.env.BOT_SETTINGS_PATH || path.join(process.cwd(), 'data', 'settings.json')
  });
  return settingsStore;
}
function normalizeWord(value) {
  return String(value || '').normalize('NFKC').trim().toLocaleLowerCase();
}
module.exports = {
  name: 'badword',
  aliases: ['badwords'],
  description: 'Manage this group\'s custom blocked-word list',
  permission: 'admin',
  cooldownMs: 1000,
  async execute(context) {
    if (!context.isGroup || !context.groupId) return 'This command can only be used inside a group.';
    const [action, ...rest] = context.args || [];
    const config = await getStore().getGroup(context.groupId);
    const words = Array.isArray(config.badwords) ? config.badwords : [];
    const word = normalizeWord(rest.join(' '));
    if (!action || action.toLowerCase() === 'list') {
      return words.length ? 'Blocked words: ' + words.join(', ') : 'No custom blocked words are configured.';
    }
    if (!['add', 'remove', 'delete'].includes(action.toLowerCase())) return 'Usage: .badword add|remove|list <word>';
    if (!word || word.length > 40 || /[\s\u0000-\u001f]/u.test(word)) return 'Word must be 1-40 characters with no spaces.';
    if (action.toLowerCase() === 'add') {
      if (words.includes(word)) return 'That word is already blocked.';
      if (words.length >= 100) return 'This group has reached the 100-word limit.';
      await getStore().setGroup(context.groupId, 'badwords', [...words, word]);
      return 'Added to this group\'s blocked-word list.';
    }
    if (!words.includes(word)) return 'That word is not in the blocked list.';
    await getStore().setGroup(context.groupId, 'badwords', words.filter(item => item !== word));
    return 'Removed from this group\'s blocked-word list.';
  }
};
