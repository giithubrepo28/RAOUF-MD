'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const plugins = require('../src/plugins/community');
const commands = Object.fromEntries(plugins.map(plugin => [plugin.name, plugin]));
const base = { chatId: 'chat@g.us', groupId: 'chat@g.us', senderId: 'user@s.whatsapp.net', isGroup: true, args: [] };

test('AFK command stores status and back clears it', async () => {
  assert.match(await commands.afk.execute({ ...base, args: ['studying'] }), /marked AFK/);
  assert.equal(plugins._state.afkUsers.size > 0, true);
  assert.match(await commands.back.execute(base), /Welcome back/);
  assert.equal(plugins._state.afkUsers.size, 0);
});

test('groupinfo reports member and admin counts from trusted metadata', async () => {
  const result = await commands.groupinfo.execute({ ...base, groupMetadata: {
    subject: 'Test Group', participants: [{ id: 'a', admin: 'admin' }, { id: 'b' }]
  } });
  assert.match(result, /Test Group/);
  assert.match(result, /Members: 2/);
  assert.match(result, /Admins: 1/);
});

test('staff lists only group admins', async () => {
  const result = await commands.staff.execute({ ...base, groupMetadata: {
    participants: [{ id: 'admin@s.whatsapp.net', admin: 'admin' }, { id: 'member@s.whatsapp.net' }]
  } });
  assert.match(result, /admin/);
  assert.doesNotMatch(result, /member/);
});

test('report validates text and stores a bounded local report', async () => {
  assert.match(await commands.report.execute({ ...base, args: [] }), /Usage/);
  const result = await commands.report.execute({ ...base, args: ['Please', 'add', 'a', 'feature'] });
  assert.match(result, /saved locally/);
  assert.equal(plugins._state.reports.size, 1);
});
