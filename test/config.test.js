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
    env: { ...process.env, BOT_PREFIX: 'x y' },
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

test('config parses comma-separated owner numbers and defaults to none', () => {
  const { spawnSync } = require('node:child_process');
  const script = "process.stdout.write(JSON.stringify(require('./src/config').ownerNumbers))";
  const withOwners = spawnSync(process.execPath, ['-e', script], {
    cwd: process.cwd(),
    env: { ...process.env, BOT_OWNER_NUMBER: '923001234567, 923001234568' },
    encoding: 'utf8'
  });
  assert.equal(withOwners.status, 0);
  assert.deepEqual(JSON.parse(withOwners.stdout), ['923001234567', '923001234568']);
  const withoutOwners = spawnSync(process.execPath, ['-e', script], {
    cwd: process.cwd(),
    env: { ...process.env, BOT_OWNER_NUMBER: '' },
    encoding: 'utf8'
  });
  assert.equal(withoutOwners.status, 0);
  assert.deepEqual(JSON.parse(withoutOwners.stdout), []);
});

test('config rejects invalid owner numbers', () => {
  const { spawnSync } = require('node:child_process');
  const script = "require('./src/config')";
  for (const bad of ['abc', '92300-1234567', '1234', '923001234567890123456789']) {
    const result = spawnSync(process.execPath, ['-e', script], {
      cwd: process.cwd(),
      env: { ...process.env, BOT_OWNER_NUMBER: bad },
      encoding: 'utf8'
    });
    assert.notEqual(result.status, 0, bad);
    assert.match(result.stderr, /BOT_OWNER_NUMBER/);
  }
  const tooMany = spawnSync(process.execPath, ['-e', script], {
    cwd: process.cwd(),
    env: { ...process.env, BOT_OWNER_NUMBER: Array.from({ length: 11 }, (_, i) => '9230000000' + i).join(',') },
    encoding: 'utf8'
  });
  assert.notEqual(tooMany.status, 0);
  assert.match(tooMany.stderr, /BOT_OWNER_NUMBER/);
});
