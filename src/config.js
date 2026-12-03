'use strict';

const { version } = require('../package.json');

const config = Object.freeze({
  name: process.env.BOT_NAME || 'RAOUF-MD',
  prefix: process.env.BOT_PREFIX || '.',
  ownerName: process.env.BOT_OWNER_NAME || 'Bot Owner',
  version
});

module.exports = config;
