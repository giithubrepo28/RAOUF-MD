'use strict';

// Bounded in-memory reminders. Nothing is persisted: reminders are lost
// when the process restarts, and they can only be delivered while the bot
// is connected (the bridge wires a deliver function on start).
const MAX_REMINDERS_PER_CHAT = 5;
const MAX_DELAY_MS = 24 * 60 * 60 * 1000;
const MAX_TEXT_LENGTH = 500;

function createReminderService(options = {}) {
  const scheduleFn = typeof options.setTimeout === 'function' ? options.setTimeout : setTimeout;
  const cancelFn = typeof options.clearTimeout === 'function' ? options.clearTimeout : clearTimeout;
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const maxPerChat = Number.isInteger(options.maxPerChat) && options.maxPerChat > 0
    ? options.maxPerChat : MAX_REMINDERS_PER_CHAT;
  const maxDelayMs = Number.isInteger(options.maxDelayMs) && options.maxDelayMs > 0
    ? options.maxDelayMs : MAX_DELAY_MS;

  let deliver = null;
  let nextId = 1;
  const byChat = new Map();

  function chatList(chatId) {
    let list = byChat.get(chatId);
    if (!list) {
      list = new Map();
      byChat.set(chatId, list);
    }
    return list;
  }

  function remove(reminder) {
    const list = byChat.get(reminder.chatId);
    if (list) {
      list.delete(reminder.id);
      if (list.size === 0) byChat.delete(reminder.chatId);
    }
  }

  function fire(reminder) {
    remove(reminder);
    if (typeof deliver !== 'function') return;
    try {
      Promise.resolve(deliver(reminder)).catch(() => { /* Delivery failure is not retried. */ });
    } catch { /* Delivery must never break the timer loop. */ }
  }

  return Object.freeze({
    setDeliver(fn) { deliver = typeof fn === 'function' ? fn : null; },

    schedule({ chatId, senderId, text, delayMs }) {
      if (typeof chatId !== 'string' || !chatId || typeof senderId !== 'string' || !senderId) {
        return { ok: false, reason: 'invalid-context' };
      }
      if (typeof text !== 'string' || !text.trim() || text.trim().length > MAX_TEXT_LENGTH) {
        return { ok: false, reason: 'invalid-text' };
      }
      if (!Number.isFinite(delayMs) || delayMs <= 0) return { ok: false, reason: 'invalid-delay' };
      if (delayMs > maxDelayMs) return { ok: false, reason: 'too-far' };
      const list = chatList(chatId);
      const ownCount = [...list.values()].filter(item => item.senderId === senderId).length;
      if (ownCount >= maxPerChat) return { ok: false, reason: 'too-many' };
      const reminder = {
        id: nextId,
        chatId,
        senderId,
        text: text.trim(),
        dueAt: now() + delayMs
      };
      nextId += 1;
      reminder.timer = scheduleFn(() => fire(reminder), delayMs);
      list.set(reminder.id, reminder);
      return { ok: true, id: reminder.id, dueAt: reminder.dueAt };
    },

    list(chatId, senderId) {
      const list = byChat.get(chatId);
      if (!list) return [];
      return [...list.values()]
        .filter(item => !senderId || item.senderId === senderId)
        .sort((a, b) => a.dueAt - b.dueAt)
        .map(item => ({ id: item.id, chatId: item.chatId, senderId: item.senderId, text: item.text, dueAt: item.dueAt }));
    },

    cancel(chatId, senderId, id) {
      const list = byChat.get(chatId);
      const reminder = list?.get(id);
      if (!reminder || reminder.senderId !== senderId) return false;
      cancelFn(reminder.timer);
      remove(reminder);
      return true;
    }
  });
}

module.exports = { createReminderService, MAX_REMINDERS_PER_CHAT, MAX_DELAY_MS, MAX_TEXT_LENGTH };
