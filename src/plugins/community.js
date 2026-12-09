'use strict';

const afkUsers = new Map();
const reports = new Map();
const MAX_REPORTS = 100;

function key(chatId, senderId) {
  return String(chatId) + ':' + String(senderId);
}

module.exports = [
  {
    name: 'afk',
    aliases: [],
    description: 'Set your AFK status in this chat',
    cooldownMs: 1500,
    async execute(context) {
      const reason = context.args.join(' ').trim().slice(0, 160);
      afkUsers.set(key(context.chatId, context.senderId), {
        reason: reason || 'No reason provided',
        since: Date.now()
      });
      return 'You are now marked AFK.' + (reason ? '\nReason: ' + reason : '');
    }
  },
  {
    name: 'back',
    aliases: ['unafk'],
    description: 'Clear your AFK status',
    cooldownMs: 1000,
    async execute(context) {
      const existed = afkUsers.delete(key(context.chatId, context.senderId));
      return existed ? 'Welcome back! Your AFK status has been cleared.' : 'You were not marked AFK.';
    }
  },
  {
    name: 'groupinfo',
    aliases: ['ginfo'],
    description: 'Show basic information about the current group',
    cooldownMs: 2000,
    async execute(context) {
      if (!context.isGroup || !context.groupId) return 'This command can only be used inside a group.';
      const group = context.groupMetadata;
      if (!group) return 'Group information is temporarily unavailable.';
      const members = Array.isArray(group.participants) ? group.participants : [];
      const admins = members.filter(member => member.admin);
      return '👥 GROUP INFO\nName: ' + String(group.subject || 'Unknown').slice(0, 100)
        + '\nMembers: ' + members.length
        + '\nAdmins: ' + admins.length
        + (group.desc ? '\nDescription: ' + String(group.desc).slice(0, 300) : '');
    }
  },
  {
    name: 'staff',
    aliases: ['admins'],
    description: 'List group administrators',
    cooldownMs: 2000,
    async execute(context) {
      if (!context.isGroup || !context.groupId) return 'This command can only be used inside a group.';
      const members = Array.isArray(context.groupMetadata?.participants)
        ? context.groupMetadata.participants : null;
      if (!members) return 'Group staff information is temporarily unavailable.';
      const admins = members.filter(member => member.admin);
      if (!admins.length) return 'No group administrators were found.';
      return '🛡️ GROUP STAFF\n' + admins.map((member, index) =>
        (index + 1) + '. ' + String(member.id || member.jid || 'Unknown')
          .replace(/@s\.whatsapp\.net$/, '')
      ).join('\n');
    }
  },
  {
    name: 'report',
    aliases: ['bugreport'],
    description: 'Send a report to the bot owner (stored locally)',
    cooldownMs: 30000,
    async execute(context) {
      const message = context.args.join(' ').trim();
      if (!message) return 'Usage: .report <problem or suggestion>';
      if (message.length > 500) return 'Report is too long. Maximum 500 characters.';
      if (reports.size >= MAX_REPORTS) reports.delete(reports.keys().next().value);
      const id = (reports.size ? Math.max(...reports.keys()) : 0) + 1;
      reports.set(id, {
        id,
        chatId: String(context.chatId),
        senderId: String(context.senderId),
        message,
        createdAt: new Date().toISOString()
      });
      return 'Your report #' + id + ' has been saved locally. Note: reports are not yet forwarded to the owner and may be lost when the bot restarts.';
    }
  }
];

module.exports._state = { afkUsers, reports };
