'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createReminderService } = require('../src/services/reminder');
const plugins = require('../src/plugins/remind');

const remind = plugins[0];
async function makeService() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-remind-plugin-'));
  const service = createReminderService({
    filePath: path.join(directory, 'reminders.json'),
    setTimeout: () => 1,
    clearTimeout: () => {},
    now: () => 1000
  });
  return { directory, service };
}
const base = (service, overrides = {}) => ({
  chatId: 'chat@g.us',
  senderId: 'user@s.whatsapp.net',
  commandName: 'remind',
  reminderService: service,
  ...overrides
});

test('remind plugin schedules a persistent reminder and confirms the delay', async () => {
  const { directory, service } = await makeService();
  try {
    const result = await remind.execute(base(service, { args: ['10m', 'call', 'mom'] }));
    assert.match(result, /Reminder #1 set for 10m/);
    assert.match(result, /call mom/);
    assert.equal((await service.list('chat@g.us', 'user@s.whatsapp.net')).length, 1);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('remind plugin rejects bad time formats and missing text', async () => {
  const { directory, service } = await makeService();
  try {
    assert.match(await remind.execute(base(service, { args: ['tomorrow', 'do', 'it'] })), /Usage:/);
    assert.match(await remind.execute(base(service, { args: ['10m'] })), /Usage:/);
    assert.match(await remind.execute(base(service, { args: ['25h', 'too', 'far'] })), /24 hours/);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('remind plugin lists and cancels only the sender’s own reminders', async () => {
  const { directory, service } = await makeService();
  try {
    const context = base(service, { args: ['5m', 'first'] });
    await remind.execute(context);
    assert.match(await remind.execute(base(service, { args: ['list'] })), /#1/);
    assert.match(await remind.execute(base(service, { args: ['cancel', '1'] })), /cancelled/);
    assert.match(await remind.execute(base(service, { args: ['cancel', '9'] })), /No reminder #9/);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('reminders alias lists pending reminders', async () => {
  const { directory, service } = await makeService();
  try {
    await remind.execute(base(service, { args: ['5m', 'first'] }));
    const result = await remind.execute(base(service, { args: [], commandName: 'reminders' }));
    assert.match(result, /Your reminders:/);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('remind plugin explains itself without a reminder service', async () => {
  const result = await remind.execute({ chatId: 'c', senderId: 'u', args: ['10m', 'x'] });
  assert.match(result, /not set up yet/);
});
