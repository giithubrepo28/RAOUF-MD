'use strict';

const { formatDuration } = require('../core/util');

const USAGE = 'Usage: .remind 10m <text> — time as 10s, 5m, 2h, or 1d (max 24h). '
  + '.remind list shows your reminders, .remind cancel <number> removes one.';

function parseDelay(raw) {
  if (typeof raw !== 'string') return null;
  const match = /^([0-9]{1,5})([smhd])$/.exec(raw.trim());
  if (!match) return null;
  const value = Number(match[1]);
  const multipliers = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };
  return value * multipliers[match[2]];
}

function listText(reminders) {
  if (reminders.length === 0) return 'You have no pending reminders.';
  const now = Date.now();
  const lines = reminders.map(item => {
    const remaining = Math.max(0, item.dueAt - now);
    return '#' + item.id + ' — in ' + formatDuration(remaining) + ': ' + item.text;
  });
  return 'Your reminders:\n' + lines.join('\n');
}

module.exports = [
  {
    name: 'remind',
    aliases: ['reminders'],
    description: 'Set a reminder (.remind 10m <text>) or list them',
    permission: 'user',
    cooldownMs: 1000,
    async execute(context) {
      const service = context.reminderService;
      if (!service || typeof service.schedule !== 'function') {
        return 'Reminders are not set up yet. Please try again later.';
      }
      if (!context.chatId || !context.senderId) {
        return 'Reminders need a chat context. Please use this command in a chat.';
      }
      if (context.commandName === 'reminders' || context.args?.[0] === 'list') {
        return listText(service.list(context.chatId, context.senderId));
      }
      if (context.args?.[0] === 'cancel') {
        const id = Number(context.args[1]);
        if (!Number.isInteger(id)) return 'Usage: .remind cancel <number> — see .remind list for numbers.';
        return service.cancel(context.chatId, context.senderId, id)
          ? 'Reminder #' + id + ' cancelled.'
          : 'No reminder #' + id + ' found.';
      }
      const delayMs = parseDelay(context.args?.[0]);
      const text = (context.args || []).slice(1).join(' ');
      if (delayMs === null || !text.trim()) return USAGE;
      const result = service.schedule({
        chatId: context.chatId,
        senderId: context.senderId,
        text,
        delayMs
      });
      if (!result.ok) {
        if (result.reason === 'too-far') return 'Reminders are limited to 24 hours ahead.';
        if (result.reason === 'too-many') return 'You already have 5 reminders in this chat. Cancel one first with .remind cancel <number>.';
        if (result.reason === 'invalid-text') return 'Reminder text is too long (max 500 characters).';
        return USAGE;
      }
      return '⏰ Reminder #' + result.id + ' set for ' + formatDuration(delayMs) + ' from now: ' + text.trim();
    }
  }
];
