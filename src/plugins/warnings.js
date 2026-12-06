'use strict';

const { createWarningStore } = require('../services/warning-store');

let warningStore;
let warningStorePath;

function getStore() {
  // Resolve the settings path on every call: if BOT_SETTINGS_PATH changes
  // after the first call, a cached store would keep writing to the old file.
  const filePath = process.env.BOT_SETTINGS_PATH
    || require('node:path').join(process.cwd(), 'data', 'settings.json');
  if (!warningStore || warningStorePath !== filePath) {
    warningStore = createWarningStore({ filePath });
    warningStorePath = filePath;
  }
  return warningStore;
}

function targetFromContext(context) {
  return context.mentionedUserId || null;
}

module.exports = [
  {
    name: 'warn',
    aliases: [],
    description: 'Add a warning to a mentioned group member',
    permission: 'admin',
    cooldownMs: 2000,
    async execute(context) {
      if (!context.isGroup || !context.groupId) return 'This command can only be used inside a group.';
      const targetId = targetFromContext(context);
      if (!targetId) return 'Mention a group member to warn them.';
      if (targetId === context.senderId) return 'You cannot warn yourself.';
      // The mention itself arrives as the first arg (e.g. "@923001234567");
      // keep it out of the stored reason.
      const reasonArgs = context.args[0] && context.args[0].startsWith('@') ? context.args.slice(1) : context.args;
      const reason = reasonArgs.join(' ').slice(0, 240);
      const count = await getStore().add(context.groupId, targetId, reason);
      return 'Warning added. Total warnings: ' + count + '/' + getStore().maxWarnings + '.';
    }
  },
  {
    name: 'warnings',
    aliases: ['warns'],
    description: 'View warnings for a mentioned member or yourself',
    permission: 'admin',
    cooldownMs: 1500,
    async execute(context) {
      if (!context.isGroup || !context.groupId) return 'This command can only be used inside a group.';
      const targetId = targetFromContext(context) || context.senderId;
      if (!targetId) return 'A member identity is required.';
      const entries = await getStore().list(context.groupId, targetId);
      if (!entries.length) return 'This member has no warnings.';
      return 'Warnings (' + entries.length + '):\n' + entries.map((item, index) =>
        (index + 1) + '. ' + (item.reason || 'No reason provided') + ' — ' + item.at
      ).join('\n');
    }
  },
  {
    name: 'resetwarn',
    aliases: [],
    description: 'Clear warnings for a mentioned member',
    permission: 'admin',
    cooldownMs: 2000,
    async execute(context) {
      if (!context.isGroup || !context.groupId) return 'This command can only be used inside a group.';
      const targetId = targetFromContext(context);
      if (!targetId) return 'Mention a group member whose warnings should be cleared.';
      await getStore().reset(context.groupId, targetId);
      return 'Warnings cleared for the mentioned member.';
    }
  }
];
