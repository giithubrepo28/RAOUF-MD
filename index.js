'use strict';

const config = require('./src/config');
const commands = require('./src/commands');
const { createCommandHandler } = require('./src/core/command-handler');

const handleCommand = createCommandHandler(commands, { prefix: config.prefix });

async function main() {
  console.log(`\n🤖 ${config.name} v${config.version}`);
  console.log('Core initialized successfully.');
  console.log('Mode: OFFLINE DEVELOPMENT (WhatsApp is not connected)');
  console.log(`Prefix: ${config.prefix}`);
  console.log('Available commands: menu, ping, info, runtime');
  console.log('\nRun npm test to verify the command system.\n');
  const result = await handleCommand('.ping');
  if (!result || !result.ok) throw new Error('Offline command smoke check failed.');
  console.log(`Smoke check: ${result.text}`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error('RAOUF-MD startup error:', error);
    process.exitCode = 1;
  });
}

module.exports = { handleCommand };
