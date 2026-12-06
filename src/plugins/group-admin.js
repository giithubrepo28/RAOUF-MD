'use strict';

const { createGroupAdminActions } = require('../services/group-admin-actions');

const actions = createGroupAdminActions();

function target(context) {
  return context.mentionedUserId || null;
}

function validate(context) {
  if (!context.isGroup || !context.groupId) return 'This command can only be used inside a group.';
  const userId = target(context);
  if (!userId) return 'Mention exactly one group member.';
  if (userId === context.senderId) return 'You cannot apply this action to yourself.';
  if (userId === context.botId) return 'You cannot apply this action to the bot.';
  if (['admin', 'owner', 'superadmin'].includes(String(context.mentionedUserRole || '').toLowerCase())) {
    return 'For safety, this command cannot target another group admin or owner.';
  }
  return null;
}

function command(name, description) {
  return {
    name,
    aliases: [],
    description,
    permission: 'admin',
    cooldownMs: 2500,
    async execute(context) {
      const problem = validate(context);
      if (problem) return problem;
      const result = await actions.act(name, context.groupId, target(context));
      if (!result.ok && result.reason === 'whatsapp-not-connected') {
        return 'WhatsApp adapter is not connected yet. No group action was performed.';
      }
      if (!result.ok) return 'Action could not be completed: ' + result.reason + '.';
      if (name === 'ban') return 'Member added to the bot-managed ban list. If WhatsApp is connected and the bot is a group admin, removal is attempted now. Automatic blocking if the member rejoins is not enabled yet.';
      if (name === 'mute') return 'Member added to the bot-managed mute list. They can no longer use bot commands in this group until unmuted.';
      if (name === 'unban') return 'Member removed from the bot-managed ban list.';
      if (name === 'unmute') return 'Member removed from the bot-managed mute list.';
      return 'Member removal request completed by the WhatsApp adapter.';
    }
  };
}

module.exports = [
  command('kick', 'Remove a mentioned member (requires WhatsApp adapter)'),
  command('ban', 'Add a mentioned member to the bot-managed ban list'),
  command('unban', 'Remove a mentioned member from the bot-managed ban list'),
  command('mute', 'Add a mentioned member to the bot-managed mute list'),
  command('unmute', 'Remove a mentioned member from the bot-managed mute list')
];
