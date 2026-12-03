'use strict';

function parseCommand(input, prefix = '.') {
  if (typeof input !== 'string' || typeof prefix !== 'string' || !prefix) return null;
  const text = input.trim();
  if (!text.startsWith(prefix)) return null;
  const withoutPrefix = text.slice(prefix.length).trim();
  if (!withoutPrefix) return null;
  const [name, ...args] = withoutPrefix.split(/\s+/);
  return { name: name.toLowerCase(), args };
}

function findCommand(commands, requestedName) {
  if (Object.prototype.hasOwnProperty.call(commands, requestedName)) {
    return commands[requestedName];
  }

  return Object.values(commands).find((command) =>
    Array.isArray(command.aliases) && command.aliases.includes(requestedName)
  );
}

function createCommandHandler(commands, options = {}) {
  const prefix = options.prefix || '.';

  return async function handle(input, context = {}) {
    const parsed = parseCommand(input, prefix);
    if (!parsed) return null;

    const command = findCommand(commands, parsed.name);
    if (!command || typeof command.execute !== 'function') {
      return {
        ok: false,
        text: `Unknown command. Send ${prefix}menu to see available commands.`
      };
    }

    try {
      const output = await command.execute({
        ...context,
        args: parsed.args,
        commandName: parsed.name
      });
      return { ok: true, text: String(output ?? '') };
    } catch (error) {
      if (typeof options.onError === 'function') options.onError(error, parsed);
      return { ok: false, text: 'Command failed. Please try again.' };
    }
  };
}

module.exports = { parseCommand, createCommandHandler };
