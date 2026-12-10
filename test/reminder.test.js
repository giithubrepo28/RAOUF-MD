'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createReminderService } = require('../src/services/reminder');

function fakeTimers() {
  const pending = new Map();
  let nextId = 1;
  return {
    pending,
    setTimeout(fn, delay) { const id = nextId++; pending.set(id, { fn, delay }); return id; },
    clearTimeout(id) { pending.delete(id); },
    async fireAll() {
      const jobs = [...pending.values()];
      pending.clear();
      for (const job of jobs) await job.fn();
    }
  };
}

async function tempFile() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-reminders-'));
  return { directory, filePath: path.join(directory, 'reminders.json') };
}

test('reminder service persists, lists, fires, and removes reminders', async () => {
  const temp = await tempFile();
  try {
    const timers = fakeTimers();
    const delivered = [];
    const service = createReminderService({ ...timers, filePath: temp.filePath, now: () => 1000 });
    service.setDeliver(reminder => delivered.push(reminder));
    const scheduled = await service.schedule({ chatId: 'chat', senderId: 'user', text: 'call mom', delayMs: 60000 });
    assert.equal(scheduled.ok, true);
    assert.equal(scheduled.id, 1);
    assert.equal(scheduled.dueAt, 61000);
    assert.equal((await service.list('chat', 'user')).length, 1);
    const restarted = createReminderService({ ...fakeTimers(), filePath: temp.filePath, now: () => 2000 });
    assert.equal((await restarted.list('chat', 'user')).length, 1);
    await timers.fireAll();
    assert.equal(delivered.length, 1);
    assert.equal(delivered[0].text, 'call mom');
    assert.equal((await service.list('chat', 'user')).length, 0);
  } finally { await fs.rm(temp.directory, { recursive: true, force: true }); }
});

test('reminder service enforces per-sender limits, 24h cap, and text rules', async () => {
  const temp = await tempFile();
  try {
    const service = createReminderService({ ...fakeTimers(), filePath: temp.filePath, maxPerChat: 2, now: () => 0 });
    assert.equal((await service.schedule({ chatId: 'c', senderId: 'u', text: 'a', delayMs: 1000 })).ok, true);
    assert.equal((await service.schedule({ chatId: 'c', senderId: 'u', text: 'b', delayMs: 1000 })).ok, true);
    assert.deepEqual(await service.schedule({ chatId: 'c', senderId: 'u', text: 'c', delayMs: 1000 }), { ok: false, reason: 'too-many' });
    assert.equal((await service.schedule({ chatId: 'c', senderId: 'v', text: 'd', delayMs: 1000 })).ok, true);
    assert.deepEqual(await service.schedule({ chatId: 'c', senderId: 'u', text: 'e', delayMs: 25 * 60 * 60 * 1000 }), { ok: false, reason: 'too-far' });
    assert.deepEqual(await service.schedule({ chatId: 'c', senderId: 'u', text: ' ', delayMs: 1000 }), { ok: false, reason: 'invalid-text' });
    assert.deepEqual(await service.schedule({ chatId: 'c', senderId: 'u', text: 'e', delayMs: 0 }), { ok: false, reason: 'invalid-delay' });
  } finally { await fs.rm(temp.directory, { recursive: true, force: true }); }
});

test('reminder cancellation is limited to its creator and persists', async () => {
  const temp = await tempFile();
  try {
    const timers = fakeTimers();
    const service = createReminderService({ ...timers, filePath: temp.filePath, now: () => 0 });
    const one = await service.schedule({ chatId: 'c', senderId: 'u', text: 'a', delayMs: 1000 });
    assert.equal(await service.cancel('c', 'someone-else', one.id), false);
    assert.equal(await service.cancel('c', 'u', one.id), true);
    assert.equal(await service.cancel('c', 'u', one.id), false);
    assert.equal(timers.pending.size, 0);
    assert.equal((await service.list('c', 'u')).length, 0);
  } finally { await fs.rm(temp.directory, { recursive: true, force: true }); }
});

test('restoring a reminder schedules its remaining time after restart', async () => {
  const temp = await tempFile();
  try {
    const first = createReminderService({ ...fakeTimers(), filePath: temp.filePath, now: () => 1000 });
    await first.schedule({ chatId: 'c', senderId: 'u', text: 'persist me', delayMs: 5000 });
    const timers = fakeTimers();
    const restarted = createReminderService({ ...timers, filePath: temp.filePath, now: () => 3000 });
    let delivered = 0;
    restarted.setDeliver(() => { delivered += 1; });
    await restarted.ready();
    assert.equal(timers.pending.size, 1);
    assert.equal([...timers.pending.values()][0].delay, 3000);
    await timers.fireAll();
    assert.equal(delivered, 1);
    assert.equal((await restarted.list('c', 'u')).length, 0);
  } finally { await fs.rm(temp.directory, { recursive: true, force: true }); }
});
