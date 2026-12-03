'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadCommands } = require('../src/core/plugin-loader');

const validPlugin = (overrides = {}) => ({ name: 'sample', aliases: ['s'], description: 'Sample command', execute: async () => 'ok', ...overrides });

test('plugin loader registers commands and aliases', () => {
  const commands = loadCommands([validPlugin()]);
  assert.equal(typeof commands.sample.execute, 'function');
  assert.deepEqual(commands.sample.aliases, ['s']);
});

test('plugin loader skips explicitly disabled plugins', () => {
  const commands = loadCommands([validPlugin({ enabled: false })]);
  assert.deepEqual(Object.keys(commands), []);
});

test('plugin loader rejects duplicate names and aliases', () => {
  assert.throws(() => loadCommands([validPlugin(), validPlugin({ name: 'other', aliases: ['S'] })]), /Duplicate command or alias/i);
});

test('plugin loader rejects invalid plugin definitions', () => {
  assert.throws(() => loadCommands([validPlugin({ execute: 'not a function' })]), /execute function/i);
  assert.throws(() => loadCommands([validPlugin({ aliases: 'bad' })]), /invalid aliases/i);
  assert.throws(() => loadCommands({}), /array/i);
});
