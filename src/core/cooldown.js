'use strict';

function createCooldownStore(options = {}) {
  const durationMs = Number.isFinite(options.durationMs) && options.durationMs >= 0 ? options.durationMs : 3000;
  const maxEntries = Number.isInteger(options.maxEntries) && options.maxEntries > 0 ? options.maxEntries : 5000;
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const entries = new Map();

  function check(key, customDurationMs = durationMs) {
    if (typeof key !== 'string' || !key) return { allowed: false, remainingMs: durationMs };
    const duration = Number.isFinite(customDurationMs) && customDurationMs >= 0 ? customDurationMs : durationMs;
    const current = now();
    const previous = entries.get(key);
    if (previous !== undefined) {
      const remainingMs = duration - (current - previous);
      if (remainingMs > 0) return { allowed: false, remainingMs };
    }
    if (entries.size >= maxEntries && !entries.has(key)) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey !== undefined) entries.delete(oldestKey);
    }
    entries.delete(key);
    entries.set(key, current);
    return { allowed: true, remainingMs: 0 };
  }

  function clear(key) {
    if (key === undefined) entries.clear();
    else entries.delete(key);
  }

  return Object.freeze({ check, clear, get size() { return entries.size; } });
}

module.exports = { createCooldownStore };
