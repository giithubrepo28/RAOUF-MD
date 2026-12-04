'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createReminderService } = require('../src/services/reminder');
const plugins = require('../src/plugins/remind');

const remind = plugins[0];

function serviceWithClock() {
  const timers = { setTimeout: (fn) => { timers.fns.push(fn); return timers.fns.length; }, clearTimeout: () => {} };
  timers.fns = [];
  return createReminderService({ ...timers, now: () => 1000 });
}

const base = (overrides = {}) => ({
  chatId: 'chat@g.us',
  senderId: 'user@s.whatsapp.net',
  commandName: 'remind',
  reminderService: serviceWithClock(),
  ...overrides
});

test('remind plugin schedules a reminder and confirms the delay', async () => {
  const result = await remind.execute(base({ args: ['10m', 'call', 'mom'] }));
  assert.match(result, /Reminder #1 set for 10m/);
  assert.match(result, /call mom/);
});

test('remind plugin rejects bad time formats and missing text', async () => {
  assert.match(await remind.execute(base({ args: ['tomorrow', 'do', 'it'] })), /Usage:/);
  assert.match(await remind.execute(base({ args: ['10m'] })), /Usage:/);
  assert.match(await remind.execute(base({ args: ['25h', 'too', 'far'] })), /24 hours/);
});

test('remind plugin lists and cancels the sender’s own reminders', async () => {
  const context = base({ args: ['5m', 'first'] });
  await remind.execute(context);
  assert.match(await remind.execute(base({ args: ['list'], reminderService: context.reminderService })), /#1/);
  assert.match(
    await remind.execute(base({ args: ['cancel', '1'], reminderService: context.reminderService })),
    /cancelled/
  );
  assert.match(
    await remind.execute(base({ args: ['cancel', '9'], reminderService: context.reminderService })),
    /No reminder #9/
  );
});

test('reminders alias lists pending reminders', async () => {
  const context = base({ args: ['5m', 'first'] });
  await remind.execute(context);
  const result = await remind.execute(base({
    args: [],
    commandName: 'reminders',
    reminderService: context.reminderService
  }));
  assert.match(result, /Your reminders:/);
});

test('remind plugin explains itself without a reminder service', async () => {
  const result = await remind.execute({ chatId: 'c', senderId: 'u', args: ['10m', 'x'] });
  assert.match(result, /not set up yet/);
});
