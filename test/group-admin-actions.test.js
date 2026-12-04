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

test('rejoining banned members are removed through the WhatsApp adapter', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-ban-rejoin-'));
  try {
    const settingsStore = createSettingsStore({ filePath: path.join(directory, 'settings.json') });
    const removed = [];
    const actions = createGroupAdminActions({
      settingsStore,
      adapter: { removeParticipant: async (...args) => removed.push(args) }
    });
    await actions.act('ban', 'group@g.us', 'banned@s.whatsapp.net');
    removed.length = 0;
    const result = await actions.handleParticipantUpdate({
      id: 'group@g.us',
      action: 'add',
      participants: ['banned@s.whatsapp.net', 'ordinary@s.whatsapp.net']
    });
    assert.deepEqual(result, { checked: 2, removed: 1, failed: [] });
    assert.deepEqual(removed, [['group@g.us', 'banned@s.whatsapp.net']]);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('ban rejoin enforcement ignores non-add events and invalid group updates', async () => {
  const removed = [];
  const actions = createGroupAdminActions({
    adapter: { removeParticipant: async (...args) => removed.push(args) }
  });
  assert.deepEqual(await actions.handleParticipantUpdate({
    id: 'group@g.us', action: 'remove', participants: ['member@s.whatsapp.net']
  }), { checked: 0, removed: 0, failed: [] });
  assert.deepEqual(await actions.handleParticipantUpdate({
    id: 'not-a-group', action: 'add', participants: ['member@s.whatsapp.net']
  }), { checked: 0, removed: 0, failed: [] });
  assert.equal(removed.length, 0);
});

test('one failed removal does not abort enforcement for the rest', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-ban-rejoin-fail-'));
  try {
    const settingsStore = createSettingsStore({ filePath: path.join(directory, 'settings.json') });
    const attempted = [];
    let failRemovals = false;
    const actions = createGroupAdminActions({
      settingsStore,
      adapter: {
        removeParticipant: async (groupId, userId) => {
          attempted.push(userId);
          if (failRemovals && userId === 'first@s.whatsapp.net') throw new Error('member left already');
        }
      }
    });
    await actions.act('ban', 'group@g.us', 'first@s.whatsapp.net');
    await actions.act('ban', 'group@g.us', 'second@s.whatsapp.net');
    attempted.length = 0;
    failRemovals = true;
    const result = await actions.handleParticipantUpdate({
      id: 'group@g.us',
      action: 'add',
      participants: ['first@s.whatsapp.net', 'second@s.whatsapp.net', 'ordinary@s.whatsapp.net']
    });
    assert.equal(result.checked, 3);
    assert.equal(result.removed, 1);
    assert.equal(result.failed.length, 1);
    assert.equal(result.failed[0].userId, 'first@s.whatsapp.net');
    assert.match(result.failed[0].reason, /left already/);
    assert.deepEqual(attempted, ['first@s.whatsapp.net', 'second@s.whatsapp.net']);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('ban rejoin enforcement matches canonical JIDs and @lid identities', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-ban-rejoin-lid-'));
  try {
    const settingsStore = createSettingsStore({ filePath: path.join(directory, 'settings.json') });
    const removed = [];
    const actions = createGroupAdminActions({
      settingsStore,
      adapter: { removeParticipant: async (...args) => removed.push(args) }
    });
    // Banned with a device suffix; rejoins with the plain JID.
    await actions.act('ban', 'group@g.us', '923001234567:3@s.whatsapp.net');
    // Banned and rejoining under a linked-identity JID.
    await actions.act('ban', 'group@g.us', '123456789012345@lid');
    removed.length = 0;
    const result = await actions.handleParticipantUpdate({
      id: 'group@g.us',
      action: 'add',
      participants: ['923001234567@s.whatsapp.net', '123456789012345@lid']
    });
    assert.deepEqual(result, { checked: 2, removed: 2, failed: [] });
    assert.deepEqual(removed, [
      ['group@g.us', '923001234567@s.whatsapp.net'],
      ['group@g.us', '123456789012345@lid']
    ]);
    // The stored ban list holds the canonical forms.
    assert.equal(await actions.isBanned('group@g.us', '923001234567:9@s.whatsapp.net'), true);
    assert.equal(await actions.isBanned('group@g.us', '123456789012345@lid'), true);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
