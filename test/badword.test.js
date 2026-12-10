'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createCommandHandler } = require('../src/core/command-handler');
const { loadCommands } = require('../src/core/plugin-loader');
const badword = require('../src/plugins/badword');

test('badword command requires admin, group context, and validates bounded words', async () => {
  const handler = createCommandHandler(loadCommands([badword]));
  const denied = await handler('.badword add rude', { role: 'user', isGroup: true, groupId: 'g1' });
  assert.equal(denied.ok, false);
  const privateChat = await handler('.badword add rude', { role: 'admin', isGroup: false });
  assert.match(privateChat.text, /group/i);
  const invalid = await handler('.badword add two words', { role: 'admin', isGroup: true, groupId: 'g1' });
  assert.match(invalid.text, /1-40 characters/);
});

test('badword command adds, lists, prevents duplicates, and removes words per group', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-badword-'));
  const oldPath = process.env.BOT_SETTINGS_PATH;
  process.env.BOT_SETTINGS_PATH = path.join(directory, 'settings.json');
  try {
    const handler = createCommandHandler(loadCommands([badword]));
    const context = { role: 'admin', isGroup: true, groupId: 'g1' };
    assert.match((await handler('.badword add Rude', context)).text, /Added/);
    assert.match((await handler('.badword add rude', context)).text, /already/);
    assert.match((await handler('.badword list', context)).text, /rude/);
    assert.match((await handler('.badword remove RUDE', context)).text, /Removed/);
    assert.match((await handler('.badword list', context)).text, /No custom/);
  } finally {
    if (oldPath === undefined) delete process.env.BOT_SETTINGS_PATH; else process.env.BOT_SETTINGS_PATH = oldPath;
    await fs.rm(directory, { recursive: true, force: true });
  }
});
