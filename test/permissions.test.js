'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { hasPermission } = require('../src/core/permissions');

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
