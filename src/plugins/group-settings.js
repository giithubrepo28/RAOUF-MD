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
      return 'Group settings\nAnti-link: ' + (current.antilink ? 'ON' : 'OFF')
        + '\nAnti-spam: ' + (current.antispam ? 'ON' : 'OFF')
        + '\nAnti-caps: ' + (current.anticaps ? 'ON' : 'OFF')
        + '\nWelcome: ' + (current.welcome ? 'ON' : 'OFF')
        + '\nGoodbye: ' + (current.goodbye ? 'ON' : 'OFF')
        + '\nUsage: .groupsettings antilink on|off';
    }
    const key = setting.toLowerCase();
    if (!['antilink', 'antispam', 'anticaps', 'welcome', 'goodbye'].includes(key)) return 'Supported settings: antilink, antispam, anticaps, welcome, goodbye.';
    if (!['on', 'off'].includes(String(rawValue || '').toLowerCase())) return 'Use on or off. Example: .groupsettings ' + key + ' on';
    await getStore().setGroup(context.groupId, key, rawValue.toLowerCase() === 'on');
    return key + ' is now ' + rawValue.toUpperCase() + ' for this group.';
  }
};
