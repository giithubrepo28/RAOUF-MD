'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createSettingsStore } = require('../src/storage/settings-store');
const { createGroupWelcome } = require('../src/services/group-welcome');

test('welcome and goodbye messages require their group toggles and mention participants', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-welcome-'));
  const settingsStore = createSettingsStore({ filePath: path.join(directory, 'settings.json') });
  const sent = [];
  const service = createGroupWelcome({ settingsStore, sendMessage: async (...args) => sent.push(args) });
  try {
    const groupId = 'group@g.us';
    const member = 'member@s.whatsapp.net';
    assert.deepEqual(await service.handleParticipantUpdate({ id: groupId, action: 'add', participants: [member] }), { sent: 0, skipped: 1 });
    await settingsStore.setGroup(groupId, 'welcome', true);
    assert.deepEqual(await service.handleParticipantUpdate({ id: groupId, action: 'add', participants: [member] }), { sent: 1, skipped: 0 });
    assert.equal(sent[0][0], groupId);
    assert.deepEqual(sent[0][1].mentions, [member]);
    assert.match(sent[0][1].text, /Welcome/);
    await settingsStore.setGroup(groupId, 'goodbye', true);
    await service.handleParticipantUpdate({ id: groupId, action: 'remove', participants: [member] });
    assert.match(sent[1][1].text, /group se chalay gaye/);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('welcome handler ignores invalid participant events and isolates send failures', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-welcome-'));
  const settingsStore = createSettingsStore({ filePath: path.join(directory, 'settings.json') });
  const service = createGroupWelcome({ settingsStore, sendMessage: async () => { throw new Error('send failed'); } });
  try {
    await settingsStore.setGroup('group@g.us', 'welcome', true);
    assert.deepEqual(await service.handleParticipantUpdate({ id: 'bad', action: 'add', participants: ['x'] }), { sent: 0, skipped: 0 });
    assert.deepEqual(await service.handleParticipantUpdate({ id: 'group@g.us', action: 'add', participants: ['valid@s.whatsapp.net'] }), { sent: 0, skipped: 1 });
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});
