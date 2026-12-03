'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createSettingsStore } = require('../src/storage/settings-store');

async function withTempDir(run) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-settings-'));
  try { await run(path.join(directory, 'settings.json')); }
  finally { await fs.rm(directory, { recursive: true, force: true }); }
}

test('stores user and group settings independently', async () => {
  await withTempDir(async filePath => {
    const settings = createSettingsStore({ filePath });
    await settings.setUser('user-1', 'language', 'ur');
    await settings.setGroup('group-1', 'antilink', true);
    assert.deepEqual(await settings.getUser('user-1'), { language: 'ur' });
    assert.deepEqual(await settings.getGroup('group-1'), { antilink: true });
  });
});

test('persists settings across store instances', async () => {
  await withTempDir(async filePath => {
    const first = createSettingsStore({ filePath });
    await first.setUser('user-2', 'mode', 'compact');
    const second = createSettingsStore({ filePath });
    assert.deepEqual(await second.getUser('user-2'), { mode: 'compact' });
  });
});

test('rejects invalid IDs and keys', async () => {
  await withTempDir(async filePath => {
    const settings = createSettingsStore({ filePath });
    await assert.rejects(settings.setUser('', 'language', 'ur'), TypeError);
    await assert.rejects(settings.setUser('__proto__', 'language', 'ur'), TypeError);
    await assert.rejects(settings.setGroup('group-2', 'constructor', true), TypeError);
    await assert.rejects(settings.setGroup('group-1', 'bad-key!', true), TypeError);
  });
});
