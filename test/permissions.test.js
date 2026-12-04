'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { hasPermission, isOwnerNumber } = require('../src/core/permissions');

test('permission checks distinguish user, admin, and owner', () => {
  assert.equal(hasPermission({ role: 'user' }, 'user'), true);
  assert.equal(hasPermission({ role: 'user' }, 'admin'), false);
  assert.equal(hasPermission({ role: 'admin' }, 'admin'), true);
  assert.equal(hasPermission({ role: 'admin' }, 'owner'), false);
  assert.equal(hasPermission({ role: 'owner' }, 'owner'), true);
});

test('unknown roles never gain elevated permissions', () => {
  assert.equal(hasPermission({ role: 'unknown' }, 'admin'), false);
  assert.equal(hasPermission({}, 'owner'), false);
});

test('isOwnerNumber matches only configured numbers on phone JIDs', () => {
  const owners = ['923001234567', '923001234568'];
  assert.equal(isOwnerNumber('923001234567@s.whatsapp.net', owners), true);
  assert.equal(isOwnerNumber('923001234568@s.whatsapp.net', owners), true);
  assert.equal(isOwnerNumber('923009999999@s.whatsapp.net', owners), false);
  assert.equal(isOwnerNumber('923001234567@s.whatsapp.net', []), false);
  assert.equal(isOwnerNumber('923001234567@s.whatsapp.net', undefined), false);
  assert.equal(isOwnerNumber('923001234567@lid', owners), false);
  assert.equal(isOwnerNumber('not-a-jid', owners), false);
  assert.equal(isOwnerNumber(null, owners), false);
});
