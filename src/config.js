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

function readOwnerNumbers() {
  const raw = process.env.BOT_OWNER_NUMBER;
  if (raw === undefined || raw.trim() === '') return Object.freeze([]);
  const numbers = raw.split(',').map(value => value.trim()).filter(Boolean);
  if (numbers.length > 10) throw new Error('BOT_OWNER_NUMBER allows at most 10 numbers');
  for (const number of numbers) {
    if (!/^[0-9]{5,20}$/.test(number)) {
      throw new Error('BOT_OWNER_NUMBER must be comma-separated phone numbers (digits only)');
    }
  }
  return Object.freeze(numbers);
}

const config = Object.freeze({
  name: readText('BOT_NAME', 'RAOUF-MD', 40),
  prefix,
  ownerName: readText('BOT_OWNER_NAME', 'Bot Owner', 80),
  ownerNumbers: readOwnerNumbers(),
  version
});

module.exports = config;
