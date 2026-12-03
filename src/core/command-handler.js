'use strict';

function parseCommand(input, prefix = '.') {
  if (typeof input !== 'string') return null;
  const text = input.trim();
  if (!text.startsWith(prefix)) return null;
  const withoutPrefix = text.slice(prefix.length).trim();
  if (!withoutPrefix) return null;
  const [name, ...args] = withoutPrefix.split(/\s+/);
  return { name: name.toLowerCase(), args };
}

function createCommandHandler(commands, options = {}) {
  const prefix = options.prefix || '.';
  return async function handle(input, context = {}) {
    const parsed = parseCommand(input, prefix);
    if (!parsed) return null;
    const command = commands[parsed.name];
    if (!command || typeof command.execute !== 'function') {
      return { ok: false, text: `Unknown command. Send ${prefix}menu to see available commands.` };
    }
    try {
      const text = await command.execute({ ...context, args: parsed.args });
      return { ok: true, text: String(text ?? '') };
    } catch (error) {
      return { ok: false, text: 'Command failed. Please try again.', error };
    }
  };
}

module.exports = { parseCommand, createCommandHandler };
