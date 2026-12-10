'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { checkAntiLink, createSpamGuard } = require('../src/core/moderation');

test('anti-link detects URL forms only when enabled', () => {
  assert.equal(checkAntiLink('visit https://example.com', { enabled: true }).blocked, true);
  assert.equal(checkAntiLink('www.example.com', { enabled: true }).blocked, true);
  assert.equal(checkAntiLink('ordinary message', { enabled: true }).blocked, false);
  assert.equal(checkAntiLink('https://example.com', { enabled: false }).blocked, false);
});

test('anti-link can exempt trusted admins', () => {
  assert.equal(checkAntiLink('https://example.com', { enabled: true, allowAdmins: true, isAdmin: true }).blocked, false);
  assert.equal(checkAntiLink('https://example.com', { enabled: true, allowAdmins: true, isAdmin: false }).blocked, true);
});

test('spam guard rate-limits senders independently', () => {
  let now = 1000;
  const guard = createSpamGuard({ windowMs: 5000, maxMessages: 2, now: () => now });
  assert.equal(guard.check('user-a').allowed, true);
  assert.equal(guard.check('user-a').allowed, true);
  assert.equal(guard.check('user-a').allowed, false);
  assert.equal(guard.check('user-b').allowed, true);
  now += 5001;
  assert.equal(guard.check('user-a').allowed, true);
});

test('spam guard bounds memory and rejects missing sender identity', () => {
  const guard = createSpamGuard({ maxEntries: 10 });
  assert.equal(guard.check('').allowed, false);
  for (let i = 0; i < 20; i++) guard.check('user-' + i);
  assert.ok(guard.size() <= 10);
});

test('spam guard detects repeated identical messages and normalizes case', () => {
  let now = 1000;
  const guard = createSpamGuard({ windowMs: 5000, maxMessages: 10, duplicateLimit: 3, now: () => now });
  assert.equal(guard.check('user-a', 'Hello there').allowed, true);
  now += 10;
  assert.equal(guard.check('user-a', 'HELLO THERE').allowed, true);
  now += 10;
  const repeated = guard.check('user-a', 'hello there');
  assert.equal(repeated.allowed, false);
  assert.equal(repeated.reason, 'duplicate-message');
});

test('spam guard accepts per-chat policy overrides', () => {
  let now = 1000;
  const guard = createSpamGuard({ windowMs: 30000, maxMessages: 10, now: () => now });
  assert.equal(guard.check('user-a', 'one', { maxMessages: 1 }).allowed, true);
  now += 1;
  assert.equal(guard.check('user-a', 'two', { maxMessages: 1 }).reason, 'rate-limit');
});
