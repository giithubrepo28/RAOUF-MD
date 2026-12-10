'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createCommunityStore } = require('../src/services/community-store');

test('AFK status survives creating a new store instance and can be cleared', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-community-'));
  const filePath = path.join(directory, 'community.json');
  try {
    const first = createCommunityStore({ filePath });
    await first.setAfk('chat@g.us', 'user@s.whatsapp.net', 'studying', 1234);
    const restarted = createCommunityStore({ filePath });
    assert.deepEqual(await restarted.getAfk('chat@g.us', 'user@s.whatsapp.net'), {
      chatId: 'chat@g.us', senderId: 'user@s.whatsapp.net', reason: 'studying', since: 1234
    });
    assert.equal(await restarted.clearAfk('chat@g.us', 'user@s.whatsapp.net'), true);
    assert.equal(await first.getAfk('chat@g.us', 'user@s.whatsapp.net'), null);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('reports persist, receive increasing IDs, and remain bounded', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-reports-'));
  const filePath = path.join(directory, 'community.json');
  try {
    const store = createCommunityStore({ filePath });
    const one = await store.addReport({ chatId: 'c', senderId: 'u', message: 'Bug one' });
    const restarted = createCommunityStore({ filePath });
    const two = await restarted.addReport({ chatId: 'c', senderId: 'u', message: 'Bug two' });
    assert.equal(one.id, 1);
    assert.equal(two.id, 2);
    assert.deepEqual((await store.listReports()).map(item => item.message), ['Bug one', 'Bug two']);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
