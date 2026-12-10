'use strict';

const { createCommunityStore } = require('../services/community-store');

let communityStore;
function getStore() {
  if (!communityStore) communityStore = createCommunityStore();
  return communityStore;
}

module.exports = [
  {
    name: 'afk',
    description: 'Set your AFK status in this chat',
    cooldownMs: 1500,
    async execute(context) {
      if (!context.chatId || !context.senderId) return 'AFK status needs a chat and sender context.';
      const reason = context.args.join(' ').trim().slice(0, 160);
      await getStore().setAfk(context.chatId, context.senderId, reason || 'No reason provided');
      return 'You are now marked AFK.' + (reason ? '\\nReason: ' + reason : '');
    }
  },
  {
    name: 'back',
    aliases: ['unafk'],
    description: 'Clear your AFK status',
    cooldownMs: 1000,
    async execute(context) {
      if (!context.chatId || !context.senderId) return 'AFK status needs a chat and sender context.';
      const existed = await getStore().clearAfk(context.chatId, context.senderId);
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
      return '👥 GROUP INFO\\nName: ' + String(group.subject || 'Unknown').slice(0, 100)
        + '\\nMembers: ' + members.length
        + '\\nAdmins: ' + admins.length
        + (group.desc ? '\\nDescription: ' + String(group.desc).slice(0, 300) : '');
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
      return '🛡️ GROUP STAFF\\n' + admins.map((member, index) =>
        (index + 1) + '. ' + String(member.id || member.jid || 'Unknown').replace(/@s\\.whatsapp\\.net$/, '')
      ).join('\\n');
    }
  },
  {
    name: 'report',
    aliases: ['bugreport'],
    description: 'Save a report for the bot owner',
    cooldownMs: 30000,
    async execute(context) {
      const message = context.args.join(' ').trim();
      if (!message) return 'Usage: .report <problem or suggestion>';
      if (message.length > 500) return 'Report is too long. Maximum 500 characters.';
      if (!context.chatId || !context.senderId) return 'Report needs a chat and sender context.';
      const report = await getStore().addReport({
        chatId: context.chatId,
        senderId: context.senderId,
        message
      });
      return 'Your report #' + report.id + ' has been saved. The owner can review it with .reports.';
    }
  },
  {
    name: 'reports',
    aliases: ['reportlist'],
    description: 'View saved user reports',
    permission: 'owner',
    cooldownMs: 5000,
    async execute() {
      const reports = await getStore().listReports();
      if (!reports.length) return 'There are no saved reports.';
      return '📨 SAVED REPORTS\\n' + reports.slice(-20).map(item =>
        '#' + item.id + ' | ' + item.createdAt + '\\nFrom: ' + item.senderId
        + '\\n' + item.message
      ).join('\\n\\n');
    }
  }
];
