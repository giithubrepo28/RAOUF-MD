'use strict';

const { version } = require('../package.json');

function readText(name, fallback, maxLength) {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') return fallback;
  const normalized = value.trim();
  if (normalized.length > maxLength) throw new Error(`${name} exceeds ${maxLength} characters`);
  return normalized;
}

const prefix = readText('BOT_PREFIX', '.', 4);
if (/\s/.test(prefix)) throw new Error('BOT_PREFIX cannot contain whitespace');

const config = Object.freeze({
  name: readText('BOT_NAME', 'RAOUF-MD', 40),
  prefix,
  ownerName: readText('BOT_OWNER_NAME', 'Bot Owner', 80),
  version
});

module.exports = config;
