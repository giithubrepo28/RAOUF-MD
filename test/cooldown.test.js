'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createCooldownStore } = require('../src/core/cooldown');

test('cooldown allows first use and blocks repeated use until expiry', () => {
  let time = 1000;
  const store = createCooldownStore({ durationMs: 2000, now: () => time });
  assert.equal(store.check('user-1').allowed, true);
  assert.equal(store.check('user-1').allowed, false);
  time += 2001;
  assert.equal(store.check('user-1').allowed, true);
});

test('cooldown stores are isolated by key and can be cleared', () => {
  const store = createCooldownStore({ durationMs: 1000 });
  assert.equal(store.check('a').allowed, true);
  assert.equal(store.check('b').allowed, true);
  store.clear('a');
  assert.equal(store.check('a').allowed, true);
  store.clear();
  assert.equal(store.size, 0);
});

test('cooldown map has a bounded number of entries', () => {
  const store = createCooldownStore({ maxEntries: 2 });
  store.check('a'); store.check('b'); store.check('c');
  assert.ok(store.size <= 2);
});
