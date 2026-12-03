'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createWarningStore } = require('../src/services/warning-store');

test('warnings add, list, and reset persist by group and member', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-warnings-'));
  const filePath = path.join(directory, 'settings.json');
  let tick = 0;
  try {
    const store = createWarningStore({ filePath, now: () => 't' + (++tick) });
    assert.equal(await store.add('group-1', 'user-1', 'spam'), 1);
    assert.equal(await store.add('group-1', 'user-1', 'links'), 2);
    assert.equal((await store.list('group-1', 'user-1')).length, 2);
    assert.equal((await store.list('group-2', 'user-1')).length, 0);
    await store.reset('group-1', 'user-1');
    assert.equal((await store.list('group-1', 'user-1')).length, 0);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('warning store validates identities and caps history', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-warnings-cap-'));
  try {
    const store = createWarningStore({ filePath: path.join(directory, 'settings.json'), maxWarnings: 2 });
    await assert.rejects(store.add('g1', '', 'x'), /user ID/i);
    await assert.rejects(store.add('g1', 'u1', 'x'.repeat(241)), /240/);
    await store.add('g1', 'u1', 'one');
    await store.add('g1', 'u1', 'two');
    await store.add('g1', 'u1', 'three');
    const items = await store.list('g1', 'u1');
    assert.equal(items.length, 2);
    assert.equal(items[0].reason, 'two');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
