'use strict';

const config = require('./src/config');
const commands = require('./src/commands');
const { createCommandHandler } = require('./src/core/command-handler');
const { createCooldownStore } = require('./src/core/cooldown');
const { createGroupAdminActions } = require('./src/services/group-admin-actions');
const { createWhatsAppClient } = require('./src/services/whatsapp-client');
const { createWhatsAppGroupAdapter } = require('./src/services/whatsapp-group-adapter');
const { createLogger } = require('./src/core/logger');
const { createDefaultMediaProviderRegistry } = require('./src/services/media-providers');

const logger = createLogger({ level: process.env.LOG_LEVEL || 'info' });
const mediaProviderRegistry = createDefaultMediaProviderRegistry();
const whatsappGroupAdapter = createWhatsAppGroupAdapter();
const groupAdminActions = createGroupAdminActions({ adapter: whatsappGroupAdapter });
const cooldownStore = createCooldownStore({ durationMs: 1500 });

const baseHandleCommand = createCommandHandler(commands, {
  prefix: config.prefix,
  cooldownStore,
  isMuted: async context => Boolean(
    context.isGroup && context.groupId && context.senderId
      && await groupAdminActions.isMuted(context.groupId, context.senderId)
  )
});

// The media registry is attached here so every command path (live bridge
// and offline smoke check) sees the same configured providers.
const handleCommand = (input, context = {}) =>
  baseHandleCommand(input, { ...context, mediaProviderRegistry });

async function main() {
  console.log('\n🤖 ' + config.name + ' v' + config.version);
  console.log('Prefix: ' + config.prefix);

  if (process.env.BOT_WHATSAPP_ENABLED !== 'true') {
    console.log('Mode: OFFLINE DEVELOPMENT (WhatsApp is disabled)');
    console.log('Available commands: ' + Object.keys(commands).map(name => config.prefix + name).join(', '));
    const result = await handleCommand(config.prefix + 'ping');
    if (!result || !result.ok) throw new Error('Offline command smoke check failed.');
    console.log('Smoke check: ' + result.text);
    console.log('\nSet BOT_WHATSAPP_ENABLED=true to start the WhatsApp connection.\n');
    return;
  }

  const client = createWhatsAppClient({
    handleCommand,
    prefix: config.prefix,
    moderationAdapter: whatsappGroupAdapter,
    onGroupParticipantsUpdate: update => groupAdminActions.handleParticipantUpdate(update),
    ownerJid: process.env.BOT_OWNER_JID || undefined,
    authDir: process.env.BOT_WHATSAPP_AUTH_DIR || undefined,
    onStatus: event => {
      if (event.status === 'qr-ready') console.log('Scan the QR code above with WhatsApp > Linked devices.');
      else if (event.status === 'connected') console.log('WhatsApp connected successfully.');
      else if (event.status === 'logged-out') console.error('WhatsApp session logged out. Restart and scan a new QR code.');
      else if (event.status === 'disconnected') console.warn('WhatsApp disconnected. Reconnection will be attempted.');
      else if (event.status === 'connecting') console.log('Connecting to WhatsApp...');
      else if (event.status === 'stopped') console.log('WhatsApp client stopped.');
    },
    onError: error => logger.error('WhatsApp client error', {
      name: error && error.name ? error.name : 'Error'
    })
  });

  await client.start();
  const shutdown = async signal => {
    console.log('\nReceived ' + signal + '. Closing WhatsApp connection...');
    await client.stop();
  };
  process.once('SIGINT', () => shutdown('SIGINT').finally(() => { process.exitCode = 0; }));
  process.once('SIGTERM', () => shutdown('SIGTERM').finally(() => { process.exitCode = 0; }));
}

if (require.main === module) {
  main().catch(error => {
    logger.error('RAOUF-MD startup failed', { name: error && error.name ? error.name : 'Error' });
    process.exitCode = 1;
  });
}

module.exports = { handleCommand, main };
