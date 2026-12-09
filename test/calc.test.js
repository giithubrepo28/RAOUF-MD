'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const calc = require('../src/plugins/calc');

test('calculator respects arithmetic precedence, brackets and unary signs', async () => {
  assert.equal((await calc.execute({ args: ['2', '+', '3', '*', '4'] })), '🧮 Result: 14');
  assert.equal((await calc.execute({ args: ['2*(3+4)'] })), '🧮 Result: 14');
  assert.equal((await calc.execute({ args: ['-5+2'] })), '🧮 Result: -3');
  assert.equal((await calc.execute({ args: ['10%3'] })), '🧮 Result: 1');
});

test('calculator rejects unsafe, malformed and excessive expressions', async () => {
  assert.match(await calc.execute({ args: [''] }), /Usage:/);
  assert.match(await calc.execute({ args: ['1/0'] }), /Zero/);
  assert.match(await calc.execute({ args: ['2+unknown'] }), /Invalid expression/);
  assert.match(await calc.execute({ args: ['(2+3'] }), /Brackets/);
  assert.match(await calc.execute({ args: ['9'.repeat(130)] }), /Invalid expression/);
  assert.match(await calc.execute({ args: ['9999999999999*9999999999999'] }), /limit/);
});
