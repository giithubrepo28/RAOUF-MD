'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { calculate } = require('../src/services/safe-calculator');

test('calculates arithmetic with normal operator precedence', () => {
  assert.equal(calculate('2 + 3 * 4'), 14);
  assert.equal(calculate('(2 + 3) * 4'), 20);
  assert.equal(calculate('10 / 2 - 3'), 2);
});

test('supports decimals, unary signs and modulo', () => {
  assert.equal(calculate('-.5 + 2.25'), 1.75);
  assert.equal(calculate('-(3 + 2) * 2'), -10);
  assert.equal(calculate('17 % 5'), 2);
});

test('rejects malformed expressions and unsupported syntax', () => {
  for (const expression of ['', '2 +', '(2 * 3', '2 ** 3', 'process.exit()', '1;2', '1e5']) {
    assert.throws(() => calculate(expression));
  }
});

test('rejects division by zero, oversized input and excessive tokens', () => {
  assert.throws(() => calculate('5 / 0'), /division-by-zero/);
  assert.throws(() => calculate('1'.repeat(121)), /invalid-expression/);
  assert.throws(() => calculate(Array(42).fill('1').join('+')), /too-many-tokens/);
});

test('normalizes negative zero and returns finite decimal results', () => {
  assert.equal(calculate('0 / -2'), 0);
  assert.equal(calculate('1 / 4'), 0.25);
});
