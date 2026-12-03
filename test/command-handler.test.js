'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const commands = require('../src/commands');
const { parseCommand, createCommandHandler } = require('../src/core/command-handler');

test('parseCommand reads command and arguments', () => {
  assert.deepEqual(parseCommand('.ping hello world'), { name: 'ping', args: ['hello', 'world'] });
});

test('parseCommand ignores ordinary messages', () => {
  assert.equal(parseCommand('hello there'), null);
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
