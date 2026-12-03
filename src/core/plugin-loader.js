'use strict';

function loadCommands(plugins) {
  if (!Array.isArray(plugins)) throw new TypeError('Plugins must be provided as an array.');
  const commands = Object.create(null);
  const registeredNames = new Set();

  for (const plugin of plugins) {
    if (!plugin || typeof plugin !== 'object' || Array.isArray(plugin)) throw new TypeError('Each plugin must be an object.');
    const { name, aliases = [], description, execute, enabled = true, permission = 'user', cooldownMs = 0 } = plugin;
    if (enabled === false) continue;
    if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(name)) throw new TypeError('Every enabled plugin needs a valid command name.');
    if (!Array.isArray(aliases) || aliases.some(alias => typeof alias !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/i.test(alias))) throw new TypeError('Plugin ' + name + ' has invalid aliases.');
    if (typeof description !== 'string' || !description.trim()) throw new TypeError('Plugin ' + name + ' needs a description.');
    if (typeof execute !== 'function') throw new TypeError('Plugin ' + name + ' needs an execute function.');
    if (!['user', 'admin', 'owner'].includes(permission)) throw new TypeError('Plugin ' + name + ' has an invalid permission level.');
    if (!Number.isFinite(cooldownMs) || cooldownMs < 0) throw new TypeError('Plugin ' + name + ' has an invalid cooldown.');
    const names = [name, ...aliases].map(value => value.toLowerCase());
    for (const commandName of names) if (registeredNames.has(commandName)) throw new Error('Duplicate command or alias: ' + commandName);
    for (const commandName of names) registeredNames.add(commandName);
    commands[name.toLowerCase()] = { aliases: aliases.map(alias => alias.toLowerCase()), description: description.trim(), permission, cooldownMs, execute };
  }
  return Object.freeze(commands);
}

module.exports = { loadCommands };
