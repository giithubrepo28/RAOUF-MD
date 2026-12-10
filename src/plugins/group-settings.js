'use strict';

const { createSettingsStore } = require('../storage/settings-store');

let settingsStore;

function getStore() {
  if (!settingsStore) {
    settingsStore = createSettingsStore({
      filePath: process.env.BOT_SETTINGS_PATH || require('node:path').join(process.cwd(), 'data', 'settings.json')
    });
  }
  return settingsStore;
}

module.exports = {
  name: 'groupsettings',
  aliases: ['gsettings'],
  description: 'View or update group moderation settings',
  permission: 'admin',
  cooldownMs: 1500,
  async execute(context) {
    if (!context.isGroup || !context.groupId) return 'This command can only be used inside a group.';
    const [setting, rawValue] = context.args;
    if (!setting) {
      const current = await getStore().getGroup(context.groupId);
      return 'Group settings\\nAnti-link: ' + (current.antilink ? 'ON' : 'OFF')
        + '\\nAnti-spam: ' + (current.antispam ? 'ON' : 'OFF')
        + '\\nAnti-caps: ' + (current.anticaps ? 'ON' : 'OFF')
        + '\\nSpam limit: ' + (current.spamMaxMessages || 5) + ' messages / ' + (current.spamWindowSeconds || 10) + ' sec'
        + '\\nDuplicate limit: ' + (current.spamDuplicateLimit || 3) + ' repeats'
        + '\\nWelcome: ' + (current.welcome ? 'ON' : 'OFF')
        + '\\nGoodbye: ' + (current.goodbye ? 'ON' : 'OFF')
        + '\\nUsage: .groupsettings antilink on|off'
        + '\\nSpam tuning: .groupsettings spamlimit 5 | spamwindow 10 | spamduplicates 3';
    }
    const key = setting.toLowerCase();
    if (['antilink', 'antispam', 'anticaps', 'welcome', 'goodbye'].includes(key)) {
      if (!['on', 'off'].includes(String(rawValue || '').toLowerCase())) return 'Use on or off. Example: .groupsettings ' + key + ' on';
      await getStore().setGroup(context.groupId, key, rawValue.toLowerCase() === 'on');
      return key + ' is now ' + rawValue.toUpperCase() + ' for this group.';
    }
    const numericSettings = {
      spamlimit: { field: 'spamMaxMessages', min: 2, max: 20, unit: 'messages' },
      spamwindow: { field: 'spamWindowSeconds', min: 3, max: 60, unit: 'seconds' },
      spamduplicates: { field: 'spamDuplicateLimit', min: 2, max: 10, unit: 'repeats' }
    };
    const numeric = numericSettings[key];
    if (!numeric) return 'Supported settings: antilink, antispam, anticaps, welcome, goodbye, spamlimit, spamwindow, spamduplicates.';
    const value = Number(rawValue);
    if (!Number.isInteger(value) || value < numeric.min || value > numeric.max) {
      return 'Set ' + key + ' between ' + numeric.min + ' and ' + numeric.max + '.';
    }
    await getStore().setGroup(context.groupId, numeric.field, value);
    return key + ' is now ' + value + ' ' + numeric.unit + ' for this group.';
  }
};
