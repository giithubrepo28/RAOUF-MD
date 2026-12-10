'use strict';

const path = require('node:path');
const { createJsonStore } = require('../storage/json-store');

const MAX_REMINDERS_PER_CHAT = 5;
const MAX_DELAY_MS = 24 * 60 * 60 * 1000;
const MAX_TEXT_LENGTH = 500;
const DEFAULT_DATA = Object.freeze({ schemaVersion: 1, nextId: 1, reminders: [] });

function validData(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && value.schemaVersion === 1 && Number.isSafeInteger(value.nextId) && value.nextId > 0
    && Array.isArray(value.reminders)
    && value.reminders.every(item => item && Number.isSafeInteger(item.id)
      && typeof item.chatId === 'string' && typeof item.senderId === 'string'
      && typeof item.text === 'string' && Number.isFinite(item.dueAt));
}

function createReminderService(options = {}) {
  const scheduleFn = typeof options.setTimeout === 'function' ? options.setTimeout : setTimeout;
  const cancelFn = typeof options.clearTimeout === 'function' ? options.clearTimeout : clearTimeout;
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const maxPerChat = Number.isInteger(options.maxPerChat) && options.maxPerChat > 0 ? options.maxPerChat : MAX_REMINDERS_PER_CHAT;
  const maxDelayMs = Number.isInteger(options.maxDelayMs) && options.maxDelayMs > 0 ? options.maxDelayMs : MAX_DELAY_MS;
  const store = options.store || createJsonStore({
    filePath: options.filePath || process.env.BOT_REMINDERS_PATH || path.join(process.cwd(), 'data', 'reminders.json'),
    defaults: DEFAULT_DATA,
    validate: validData
  });
  let deliver = null;
  let restorePromise = null;
  const timers = new Map();

  function arm(reminder) {
    if (timers.has(reminder.id)) cancelFn(timers.get(reminder.id));
    const delay = Math.max(0, reminder.dueAt - now());
    const timer = scheduleFn(() => { void fire(reminder); }, delay);
    timers.set(reminder.id, timer);
  }

  async function fire(reminder) {
    timers.delete(reminder.id);
    await store.update(data => { data.reminders = data.reminders.filter(item => item.id !== reminder.id); });
    if (typeof deliver === 'function') {
      try { await deliver(reminder); } catch { /* Delivery failure is not retried. */ }
    }
  }

  async function restore() {
    const data = await store.get();
    for (const reminder of data.reminders) arm(reminder);
    return data.reminders.length;
  }

  return Object.freeze({
    setDeliver(fn) {
      deliver = typeof fn === 'function' ? fn : null;
      if (deliver && !restorePromise) {
        restorePromise = restore().catch(error => { restorePromise = null; throw error; });
        restorePromise.catch(() => {});
      }
    },

    async schedule({ chatId, senderId, text, delayMs }) {
      if (typeof chatId !== 'string' || !chatId || typeof senderId !== 'string' || !senderId) return { ok: false, reason: 'invalid-context' };
      if (typeof text !== 'string' || !text.trim() || text.trim().length > MAX_TEXT_LENGTH) return { ok: false, reason: 'invalid-text' };
      if (!Number.isFinite(delayMs) || delayMs <= 0) return { ok: false, reason: 'invalid-delay' };
      if (delayMs > maxDelayMs) return { ok: false, reason: 'too-far' };
      let created;
      await store.update(data => {
        const ownCount = data.reminders.filter(item => item.chatId === chatId && item.senderId === senderId).length;
        if (ownCount >= maxPerChat) return;
        created = { id: data.nextId++, chatId, senderId, text: text.trim(), dueAt: now() + delayMs };
        data.reminders.push(created);
      });
      if (!created) return { ok: false, reason: 'too-many' };
      arm(created);
      return { ok: true, id: created.id, dueAt: created.dueAt };
    },

    async list(chatId, senderId) {
      const data = await store.get();
      return data.reminders.filter(item => item.chatId === chatId && (!senderId || item.senderId === senderId))
        .sort((a, b) => a.dueAt - b.dueAt).map(item => ({ ...item }));
    },

    async cancel(chatId, senderId, id) {
      let removed = false;
      await store.update(data => {
        const item = data.reminders.find(entry => entry.id === id && entry.chatId === chatId && entry.senderId === senderId);
        if (!item) return;
        data.reminders = data.reminders.filter(entry => entry.id !== id);
        removed = true;
      });
      if (removed && timers.has(id)) {
        cancelFn(timers.get(id));
        timers.delete(id);
      }
      return removed;
    },

    restore,
    ready: () => restorePromise || Promise.resolve(0)
  });
}

module.exports = { createReminderService, MAX_REMINDERS_PER_CHAT, MAX_DELAY_MS, MAX_TEXT_LENGTH, validData };
