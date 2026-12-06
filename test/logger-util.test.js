'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createLogger, safeSerialize } = require('../src/core/logger');
const { assertSafeKey, ownKey, truncate, formatDuration, jidToNumber, normalizeJid, UserError } = require('../src/core/util');

test('logger redacts secrets and sensitive property names', () => {
  const calls = [];
  const logger = createLogger({ sink: { log: (...args) => calls.push(args), warn: (...args) => calls.push(args), error: (...args) => calls.push(args) }, secrets: ['private-token'] });
  logger.info({ token: 'abc', message: 'private-token leaked?' });
  assert.match(JSON.stringify(calls), /REDACTED/);
  assert.doesNotMatch(JSON.stringify(calls), /private-token/);
});

test('logger safely serializes circular structures and errors', () => {
  const value = {}; value.self = value;
  assert.equal(safeSerialize(value).self, '[Circular]');
  assert.equal(safeSerialize(new Error('bad')).message, 'bad');
});

test('logger tolerates missing sink methods', () => {
  assert.doesNotThrow(() => createLogger({ sink: {} }).error('test'));
});

test('utility helpers validate keys and inspect own properties', () => {
  assert.equal(assertSafeKey('valid'), 'valid');
  assert.throws(() => assertSafeKey('__proto__'));
  assert.equal(ownKey({ x: 1 }, 'x'), true);
  assert.equal(ownKey({}, 'toString'), false);
});

test('truncate handles invalid and tiny limits', () => {
  assert.equal(truncate('abcdef', 4), 'abc…');
  assert.equal(truncate('abc', 0), '');
  assert.equal(truncate('abc', NaN), 'abc');
});

test('formatDuration handles invalid and long durations', () => {
  assert.equal(formatDuration(NaN), '0s');
  assert.equal(formatDuration(90061000), '1d 1h 1m 1s');
});

test('jidToNumber accepts WhatsApp user JIDs only', () => {
  assert.equal(jidToNumber('923001234567@s.whatsapp.net'), '923001234567');
  assert.equal(jidToNumber('123456789012345@lid'), '123456789012345');
  assert.equal(jidToNumber('123@g.us'), null);
  assert.equal(jidToNumber('bad@s.whatsapp.net'), null);
});

test('normalizeJid strips the device suffix and accepts LID JIDs', () => {
  assert.equal(normalizeJid('923001234567:12@s.whatsapp.net'), '923001234567@s.whatsapp.net');
  assert.equal(normalizeJid('923001234567@s.whatsapp.net'), '923001234567@s.whatsapp.net');
  assert.equal(normalizeJid('123456789012345@lid'), '123456789012345@lid');
  assert.equal(normalizeJid('923001234567:3@S.WhatsApp.Net'), '923001234567@s.whatsapp.net');
  assert.equal(normalizeJid('not-a-jid'), null);
  assert.equal(normalizeJid(null), null);
});

test('UserError exposes a stable safe error code', () => {
  assert.equal(new UserError('Invalid input', 'BAD_INPUT').code, 'BAD_INPUT');
  assert.equal(new UserError('Oops', 'not safe!').code, 'USER_ERROR');
});
