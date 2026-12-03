'use strict';

const config = require('./src/config');
const commands = require('./src/commands');
const { createCommandHandler } = require('./src/core/command-handler');
const { createCooldownStore } = require('./src/core/cooldown');
const { createGroupAdminActions } = require('./src/services/group-admin-actions');
const groupAdminActions = createGroupAdminActions();
const cooldownStore = createCooldownStore({ durationMs: 1500 });

const handleCommand = createCommandHandler(commands, { prefix: config.prefix, cooldownStore, isMuted: async context => Boolean(context.isGroup && context.groupId && context.senderId && await groupAdminActions.isMuted(context.groupId, context.senderId)) });

async function main() {
  console.log('\n🤖 ' + config.name + ' v' + config.version);
  console.log('Core initialized successfully.');
  console.log('Mode: OFFLINE DEVELOPMENT (WhatsApp is not connected)');
  console.log('Prefix: ' + config.prefix);
  console.log('Available commands: ' + Object.keys(commands).map(name => config.prefix + name).join(', '));
  console.log('\nRun npm test to verify the command system.\n');
  const result = await handleCommand(config.prefix + 'ping');
  if (!result || !result.ok) throw new Error('Offline command smoke check failed.');
  console.log('Smoke check: ' + result.text);
}

if (require.main === module) {
  main().catch(error => {
    console.error('RAOUF-MD startup error:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { handleCommand };
