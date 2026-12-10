'use strict';

const LINK_PATTERN = /(?:https?:\\/\\/|www\\.)[^\\s]+/i;

function normalizeMessage(text) {
  return typeof text === 'string' ? text.trim() : '';
}

function checkAntiLink(text, options = {}) {
  const message = normalizeMessage(text);
  if (!message) return { blocked: false, reason: 'empty' };
  if (!options.enabled) return { blocked: false, reason: 'disabled' };
  if (options.allowAdmins && options.isAdmin === true) return { blocked: false, reason: 'admin-exempt' };
  const hasLink = LINK_PATTERN.test(message);
  return { blocked: hasLink, reason: hasLink ? 'link-detected' : 'clean' };
}

function checkAntiCaps(text, options = {}) {
  const message = normalizeMessage(text);
  if (!options.enabled || message.length < (options.minLength || 12)) {
    return { blocked: false, reason: 'disabled-or-short' };
  }
  const letters = message.match(/[A-Za-z]/g) || [];
  if (letters.length < (options.minLetters || 10)) return { blocked: false, reason: 'too-few-letters' };
  const upper = message.match(/[A-Z]/g) || [];
  const ratio = upper.length / letters.length;
  const threshold = Number.isFinite(options.threshold) ? options.threshold : 0.8;
  return { blocked: ratio >= threshold, reason: ratio >= threshold ? 'caps-detected' : 'clean' };
}

function createSpamGuard(options = {}) {
  const defaultWindowMs = Number.isFinite(options.windowMs) ? Math.max(1000, options.windowMs) : 10000;
  const defaultMaxMessages = Number.isInteger(options.maxMessages) ? Math.max(1, options.maxMessages) : 5;
  const defaultDuplicateLimit = Number.isInteger(options.duplicateLimit) ? Math.max(2, options.duplicateLimit) : 3;
  const maxEntries = Number.isInteger(options.maxEntries) ? Math.max(10, options.maxEntries) : 5000;
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const activity = new Map();

  function check(senderId, message, limits = {}) {
    if (typeof senderId !== 'string' || !senderId.trim()) {
      return { allowed: false, reason: 'missing-sender', remaining: 0 };
    }
    const windowMs = Number.isFinite(limits.windowMs) ? Math.max(1000, limits.windowMs) : defaultWindowMs;
    const maxMessages = Number.isInteger(limits.maxMessages) ? Math.max(1, limits.maxMessages) : defaultMaxMessages;
    const duplicateLimit = Number.isInteger(limits.duplicateLimit)
      ? Math.max(2, limits.duplicateLimit) : defaultDuplicateLimit;
    const timestamp = now();
    const previous = activity.get(senderId) || [];
    const recent = previous.filter(item => timestamp - item.time < windowMs && timestamp >= item.time);
    const normalized = normalizeMessage(message).normalize('NFKC').toLocaleLowerCase();
    if (normalized) {
      const duplicates = recent.filter(item => item.message === normalized).length;
      if (duplicates >= duplicateLimit - 1) {
        activity.set(senderId, recent);
        return { allowed: false, reason: 'duplicate-message', remaining: Math.max(0, windowMs - (timestamp - recent[0].time)) };
      }
    }
    if (recent.length >= maxMessages) {
      activity.set(senderId, recent);
      return { allowed: false, reason: 'rate-limit', remaining: Math.max(0, windowMs - (timestamp - recent[0].time)) };
    }
    recent.push({ time: timestamp, message: normalized });
    activity.delete(senderId);
    activity.set(senderId, recent);
    if (activity.size > maxEntries) activity.delete(activity.keys().next().value);
    return { allowed: true, reason: 'ok', remaining: 0 };
  }

  function clear(senderId) {
    if (senderId === undefined) activity.clear();
    else activity.delete(senderId);
  }

  return Object.freeze({ check, clear, size: () => activity.size });
}

module.exports = { checkAntiLink, checkAntiCaps, createSpamGuard };
