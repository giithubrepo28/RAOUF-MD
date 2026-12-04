'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createReminderService } = require('../src/services/reminder');

function fakeTimers() {
  const pending = new Map();
  let nextId = 1;
  return {
    pending,
    setTimeout(fn) {
      const id = nextId;
      nextId += 1;
      pending.set(id, fn);
      return id;
    },
    clearTimeout(id) { pending.delete(id); },
    fireAll() {
      for (const fn of [...pending.values()]) fn();
      pending.clear();
    }
  };
}

test('reminder service schedules, lists, and fires reminders', () => {
  const timers = fakeTimers();
  const delivered = [];
  const service = createReminderService({ ...timers, now: () => 1000 });
  service.setDeliver(reminder => delivered.push(reminder));
  const scheduled = service.schedule({ chatId: 'chat', senderId: 'user', text: 'call mom', delayMs: 60000 });
  assert.equal(scheduled.ok, true);
  assert.equal(scheduled.id, 1);
  assert.equal(scheduled.dueAt, 61000);
  assert.equal(service.list('chat', 'user').length, 1);
  timers.fireAll();
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].text, 'call mom');
  assert.equal(service.list('chat', 'user').length, 0);
});

test('reminder service enforces the per-chat limit, the 24h cap, and text rules', () => {
  const timers = fakeTimers();
  const service = createReminderService({ ...timers, maxPerChat: 2, now: () => 0 });
  assert.equal(service.schedule({ chatId: 'c', senderId: 'u', text: 'a', delayMs: 1000 }).ok, true);
  assert.equal(service.schedule({ chatId: 'c', senderId: 'u', text: 'b', delayMs: 1000 }).ok, true);
  assert.deepEqual(
    service.schedule({ chatId: 'c', senderId: 'u', text: 'c', delayMs: 1000 }),
    { ok: false, reason: 'too-many' }
  );
  // The cap is per sender: another sender in the same chat still has room.
  assert.equal(service.schedule({ chatId: 'c', senderId: 'v', text: 'd', delayMs: 1000 }).ok, true);
  assert.deepEqual(
    service.schedule({ chatId: 'c', senderId: 'u', text: 'e', delayMs: 25 * 60 * 60 * 1000 }),
    { ok: false, reason: 'too-far' }
  );
  assert.deepEqual(
    service.schedule({ chatId: 'c', senderId: 'u', text: '   ', delayMs: 1000 }),
    { ok: false, reason: 'invalid-text' }
  );
  assert.deepEqual(
    service.schedule({ chatId: 'c', senderId: 'u', text: 'e', delayMs: 0 }),
    { ok: false, reason: 'invalid-delay' }
  );
});

test('reminder service cancels only the owner’s own reminder', () => {
  const timers = fakeTimers();
  const service = createReminderService({ ...timers, now: () => 0 });
  const one = service.schedule({ chatId: 'c', senderId: 'u', text: 'a', delayMs: 1000 });
  assert.equal(service.cancel('c', 'someone-else', one.id), false);
  assert.equal(service.cancel('c', 'u', one.id), true);
  assert.equal(service.cancel('c', 'u', one.id), false);
  assert.equal(timers.pending.size, 0);
});

test('a fired reminder without a deliver function is dropped silently', () => {
  const timers = fakeTimers();
  const service = createReminderService({ ...timers, now: () => 0 });
  service.schedule({ chatId: 'c', senderId: 'u', text: 'a', delayMs: 1000 });
  timers.fireAll();
  assert.equal(service.list('c', 'u').length, 0);
});
