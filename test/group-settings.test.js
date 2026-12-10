'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { loadCommands } = require('../src/core/plugin-loader');
const groupSettings = require('../src/plugins/group-settings');
const { createCommandHandler } = require('../src/core/command-handler');

test('group settings requires admin permission and group context', async () => {
  const handler = createCommandHandler(loadCommands([groupSettings]));
  const denied = await handler('.groupsettings antilink on', { role: 'user', isGroup: true, groupId: 'g1' });
  assert.equal(denied.ok, false);
  assert.match(denied.text, /permission/i);
  const privateChat = await handler('.groupsettings antilink on', { role: 'admin', isGroup: false, groupId: null });
  assert.equal(privateChat.ok, true);
  assert.match(privateChat.text, /group/i);
});

test('group settings validates keys and persists valid changes', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-group-command-'));
  const oldPath = process.env.BOT_SETTINGS_PATH;
  process.env.BOT_SETTINGS_PATH = path.join(directory, 'settings.json');
  try {
    const handler = createCommandHandler(loadCommands([groupSettings]));
    const invalid = await handler('.groupsettings random on', { role: 'admin', isGroup: true, groupId: 'g1' });
    assert.match(invalid.text, /supported/i);
    const enabled = await handler('.groupsettings antilink on', { role: 'admin', isGroup: true, groupId: 'g1' });
    assert.equal(enabled.ok, true);
    assert.match(enabled.text, /ON/);
  } finally {
    if (oldPath === undefined) delete process.env.BOT_SETTINGS_PATH;
    else process.env.BOT_SETTINGS_PATH = oldPath;
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('group settings validates and stores anti-spam tuning values', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-spam-settings-'));
  const oldPath = process.env.BOT_SETTINGS_PATH;
  process.env.BOT_SETTINGS_PATH = path.join(directory, 'settings.json');
  try {
    const handler = createCommandHandler(loadCommands([groupSettings]));
    const context = { role: 'admin', isGroup: true, groupId: 'g-spam' };
    const saved = await handler('.groupsettings spamlimit 8', context);
    assert.equal(saved.ok, true);
    assert.match(saved.text, /8/);
    const invalid = await handler('.groupsettings spamwindow 1000', context);
    assert.match(invalid.text, /between 3 and 60/i);
    const view = await handler('.groupsettings', context);
    assert.match(view.text, /8 messages/);
  } finally {
    if (oldPath === undefined) delete process.env.BOT_SETTINGS_PATH;
    else process.env.BOT_SETTINGS_PATH = oldPath;
    await fs.rm(directory, { recursive: true, force: true });
  }
});
