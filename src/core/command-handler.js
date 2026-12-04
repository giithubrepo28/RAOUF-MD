'use strict';

const { hasPermission } = require('./permissions');

function parseCommand(input, prefix = '.') {
  if (typeof input !== 'string' || typeof prefix !== 'string' || !prefix.trim()) return null;
  if (input.length > 4096) return null;
  const text = input.trim();
  if (!text.startsWith(prefix)) return null;
  const withoutPrefix = text.slice(prefix.length).trim();
  if (!withoutPrefix) return null;
  const [name, ...args] = withoutPrefix.split(/\s+/);
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(name)) return null;
  return { name: name.toLowerCase(), args };
}

function findCommand(commands, requestedName) {
  if (Object.prototype.hasOwnProperty.call(commands, requestedName)) return commands[requestedName];
  return Object.values(commands).find(command => Array.isArray(command.aliases) && command.aliases.includes(requestedName));
}

function createCommandHandler(commands, options = {}) {
  const prefix = options.prefix || '.';
  if (!commands || typeof commands !== 'object') throw new TypeError('A command registry is required.');
  return async function handle(input, context = {}) {
    const parsed = parseCommand(input, prefix);
    if (!parsed) return null;
    const command = findCommand(commands, parsed.name);
    if (!command || typeof command.execute !== 'function') return { ok: false, text: 'Unknown command. Send ' + prefix + 'menu to see available commands.' };

    if (typeof options.isMuted === 'function' && !hasPermission(context, 'admin')) {
      try {
        if (await options.isMuted(context)) return { ok: false, text: 'You are muted from using bot commands in this group.' };
      } catch {
        return { ok: false, text: 'Moderation status could not be verified. Please try again.' };
      }
    }

    const requiredRole = command.permission || 'user';
    if (!hasPermission(context, requiredRole)) return { ok: false, text: 'You do not have permission to use this command.' };

    if (options.cooldownStore && context.senderId && command.cooldownMs > 0) {
      const cooldown = options.cooldownStore.check(String(context.senderId) + ':' + parsed.name, command.cooldownMs);
      if (!cooldown.allowed) return { ok: false, text: 'Please wait ' + Math.ceil(cooldown.remainingMs / 1000) + 's before using this command again.' };
    }

    try {
      const output = await command.execute({ ...context, commands, args: parsed.args, commandName: parsed.name });
      // Commands may return media alongside text (stickers, images). The
      // bridge sends those; plain strings keep the original behaviour.
      if (output && typeof output === 'object'
        && (Buffer.isBuffer(output.sticker) || Buffer.isBuffer(output.image))) {
        const result = { ok: true, text: String(output.text ?? '') };
        if (Buffer.isBuffer(output.sticker)) result.sticker = output.sticker;
        if (Buffer.isBuffer(output.image)) result.image = output.image;
        return result;
      }
      return { ok: true, text: String(output ?? '') };
    } catch (error) {
      if (typeof options.onError === 'function') {
        try { options.onError(error, parsed); } catch { /* Logging must not break command handling. */ }
      }
      return { ok: false, text: 'Command failed. Please try again.' };
    }
  };
}

module.exports = { parseCommand, createCommandHandler };
