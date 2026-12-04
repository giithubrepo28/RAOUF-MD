'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const commands = require('../src/commands');
const { parseCommand, createCommandHandler } = require('../src/core/command-handler');

test('parseCommand reads command and arguments', () => {
  assert.deepEqual(parseCommand('.ping hello world'), { name: 'ping', args: ['hello', 'world'] });
});

test('parseCommand ignores ordinary messages and empty commands', () => {
  assert.equal(parseCommand('hello there'), null);
  assert.equal(parseCommand('.   '), null);
});

test('handler executes ping command', async () => {
  const result = await createCommandHandler(commands)('.ping');
  assert.equal(result.ok, true);
  assert.match(result.text, /responding/i);
});

test('handler returns a helpful message for unknown commands', async () => {
  const result = await createCommandHandler(commands)('.not-a-command');
  assert.equal(result.ok, false);
  assert.match(result.text, /Unknown command/i);
});

test('handler respects a custom prefix', async () => {
  const handle = createCommandHandler(commands, { prefix: '!' });
  assert.equal(await handle('.ping'), null);
  assert.equal((await handle('!ping')).ok, true);
});

test('menu command supports help alias', async () => {
  const handle = createCommandHandler(commands);
  const result = await handle('.help');
  assert.equal(result.ok, true);
  assert.match(result.text, /\.owner/);
});

test('runtime command supports uptime alias', async () => {
  const result = await createCommandHandler(commands)('.uptime');
  assert.equal(result.ok, true);
  assert.match(result.text, /Core runtime/);
});

test('owner command does not invent contact details', async () => {
  const result = await createCommandHandler(commands)('.owner');
  assert.equal(result.ok, true);
  assert.match(result.text, /not been configured/i);
});

test('command errors are handled without leaking error details', async () => {
  const handle = createCommandHandler({ broken: { execute: async () => { throw new Error('private detail'); } } });
  const result = await handle('.broken');
  assert.equal(result.ok, false);
  assert.doesNotMatch(result.text, /private detail/);
});

test('parseCommand rejects malformed names and oversized input', () => {
  assert.equal(parseCommand('.bad/name'), null);
  assert.equal(parseCommand('.' + 'x'.repeat(5000)), null);
});

test('logging callback failures do not break safe error handling', async () => {
  const handle = createCommandHandler({ broken: { execute: async () => { throw new Error('private detail'); } } }, { onError: () => { throw new Error('logger failed'); } });
  const result = await handle('.broken');
  assert.equal(result.ok, false);
  assert.equal(result.text, 'Command failed. Please try again.');
});

test('handler enforces command role permissions', async () => {
  const restricted = { secret: { permission: 'admin', execute: async () => 'secret' } };
  const handle = createCommandHandler(restricted);
  assert.equal((await handle('.secret', { role: 'user' })).ok, false);
  assert.equal((await handle('.secret', { role: 'admin' })).text, 'secret');
});

test('handler enforces configured per-sender cooldowns', async () => {
  const { createCooldownStore } = require('../src/core/cooldown');
  const store = createCooldownStore({ durationMs: 1000 });
  const limited = { slow: { cooldownMs: 1000, execute: async () => 'done' } };
  const handle = createCommandHandler(limited, { cooldownStore: store });
  assert.equal((await handle('.slow', { senderId: 'user-1' })).ok, true);
  const second = await handle('.slow', { senderId: 'user-1' });
  assert.equal(second.ok, false);
  assert.match(second.text, /wait/i);
  assert.equal((await handle('.slow', { senderId: 'user-2' })).ok, true);
});


test('calculator command supports arithmetic and alias', async () => {
  const handle = createCommandHandler(commands);
  assert.equal((await handle('.calc (2 + 3) * 4')).text, '🧮 Result: 20');
  assert.equal((await handle('.calculate 10 / 2')).text, '🧮 Result: 5');
});

test('calculator command rejects unsafe expressions', async () => {
  const handle = createCommandHandler(commands);
  const result = await handle('.calc process.exit()');
  assert.equal(result.ok, true);
  assert.match(result.text, /Invalid expression/i);
  assert.doesNotMatch(result.text, /private|stack/i);
});
