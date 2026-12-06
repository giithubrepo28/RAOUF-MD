'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const plugins = require('../src/plugins/group-admin');
const { loadCommands } = require('../src/core/plugin-loader');

const commands = loadCommands(plugins);

test('admin actions require group context and a trusted mention', async () => {
  const kick = commands.kick;
  assert.match(await kick.execute({ isGroup: false, groupId: null, senderId: 'admin' }), /inside a group/i);
  assert.match(await kick.execute({ isGroup: true, groupId: 'g1', senderId: 'admin' }), /mention exactly one/i);
});

test('admin actions prevent self-targeting and targeting admins', async () => {
  const ban = commands.ban;
  assert.match(await ban.execute({
    isGroup: true, groupId: 'g1', senderId: 'u1', mentionedUserId: 'u1'
  }), /yourself/i);
  assert.match(await ban.execute({
    isGroup: true, groupId: 'g1', senderId: 'u1',
    mentionedUserId: 'u2', mentionedUserRole: 'admin'
  }), /cannot target another group admin/i);
});

test('kick reports adapter absence without claiming the member was removed', async () => {
  const result = await commands.kick.execute({
    isGroup: true, groupId: 'g1', senderId: 'admin',
    mentionedUserId: 'member'
  });
  assert.match(result, /not connected yet/i);
  assert.match(result, /no group action was performed/i);
});

test('ban reply states automatic removal on rejoin', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-ban-reply-'));
  try {
    process.env.BOT_SETTINGS_PATH = path.join(directory, 'settings.json');
    // Re-require the plugin so its actions use the temp settings path.
    delete require.cache[require.resolve('../src/plugins/group-admin')];
    const freshCommands = loadCommands(require('../src/plugins/group-admin'));
    const result = await freshCommands.ban.execute({
      isGroup: true, groupId: 'g1', senderId: 'admin',
      mentionedUserId: 'member@s.whatsapp.net'
    });
    assert.match(result, /rejoin/i);
    assert.match(result, /automatically/i);
    assert.doesNotMatch(result, /not enabled yet/i);
  } finally {
    delete process.env.BOT_SETTINGS_PATH;
    await fs.rm(directory, { recursive: true, force: true });
  }
});
