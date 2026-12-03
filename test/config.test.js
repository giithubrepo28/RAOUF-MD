'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

test('runtime config uses package version and safe defaults', () => {
  const config = require('../src/config');
  const pkg = require('../package.json');
  assert.equal(config.name, 'RAOUF-MD');
  assert.equal(config.prefix, '.');
  assert.equal(config.version, pkg.version);
  assert.equal(Object.isFrozen(config), true);
});

test('config rejects whitespace command prefixes', () => {
  const { spawnSync } = require('node:child_process');
  const result = spawnSync(process.execPath, ['-e', "require('./src/config')"], {
    cwd: process.cwd(),
    env: { ...process.env, BOT_PREFIX: 'bad prefix' },
    encoding: 'utf8'
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /BOT_PREFIX cannot contain whitespace/);
});

test('config trims and accepts a short custom prefix', () => {
  const { spawnSync } = require('node:child_process');
  const result = spawnSync(process.execPath, ['-e', "process.stdout.write(require('./src/config').prefix)"], {
    cwd: process.cwd(),
    env: { ...process.env, BOT_PREFIX: ' ! ' },
    encoding: 'utf8'
  });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '!');
});
