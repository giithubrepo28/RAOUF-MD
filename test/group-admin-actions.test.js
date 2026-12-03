'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createSettingsStore } = require('../src/storage/settings-store');
const { createGroupAdminActions } = require('../src/services/group-admin-actions');

test('ban and mute lists persist and can be reversed', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-admin-'));
  try {
    const settingsStore = createSettingsStore({ filePath: path.join(directory, 'settings.json') });
    const actions = createGroupAdminActions({ settingsStore });
    assert.equal((await actions.act('ban', 'group-1', 'user-1')).ok, true);
    assert.equal(await actions.isBanned('group-1', 'user-1'), true);
    assert.equal((await actions.act('unban', 'group-1', 'user-1')).ok, true);
    assert.equal(await actions.isBanned('group-1', 'user-1'), false);
    await actions.act('mute', 'group-1', 'user-1');
    assert.equal(await actions.isMuted('group-1', 'user-1'), true);
    await actions.act('unmute', 'group-1', 'user-1');
    assert.equal(await actions.isMuted('group-1', 'user-1'), false);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('kick never claims success without a WhatsApp adapter', async () => {
  const actions = createGroupAdminActions();
  assert.deepEqual(await actions.act('kick', 'group-1', 'user-1'), {
    ok: false, reason: 'whatsapp-not-connected'
  });
});

test('kick delegates to adapter with exact group and member IDs', async () => {
  const calls = [];
  const actions = createGroupAdminActions({
    adapter: { removeParticipant: async (...args) => calls.push(args) }
  });
  assert.deepEqual(await actions.act('kick', 'group-1', 'user-1'), {
    ok: true, action: 'kick'
  });
  assert.deepEqual(calls, [['group-1', 'user-1']]);
});

test('invalid identifiers and unknown actions are rejected', async () => {
  const actions = createGroupAdminActions();
  assert.equal((await actions.act('ban', '', 'user-1')).reason, 'invalid-target');
  assert.equal((await actions.act('dance', 'group-1', 'user-1')).reason, 'unsupported-action');
});
