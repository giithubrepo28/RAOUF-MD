'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const dice = require('../src/plugins/dice');

test('dice rolls a single d6 by default', async () => {
  assert.equal(await dice.execute({ args: [], random: () => 0 }), '🎲 You rolled 1d6: 1');
  assert.equal(await dice.execute({ args: [], random: () => 0.999 }), '🎲 You rolled 1d6: 6');
});

test('dice supports a single side count and NdM rolls with a total', async () => {
  assert.equal(await dice.execute({ args: ['20'], random: () => 0.5 }), '🎲 You rolled 1d20: 11');
  let calls = 0;
  const sequence = [0.1, 0.9];
  const result = await dice.execute({
    args: ['2d6'],
    random: () => sequence[calls++ % sequence.length]
  });
  assert.equal(result, '🎲 You rolled 2d6: 1 + 6 = 7');
});

test('dice rejects out-of-range and malformed rolls', async () => {
  assert.match(await dice.execute({ args: ['1'] }), /Usage:/);
  assert.match(await dice.execute({ args: ['101'] }), /Usage:/);
  assert.match(await dice.execute({ args: ['11d6'] }), /Usage:/);
  assert.match(await dice.execute({ args: ['2d1'] }), /Usage:/);
  assert.match(await dice.execute({ args: ['abc'] }), /Usage:/);
  assert.equal(await dice.execute({ args: ['2D6'], random: () => 0 }), '🎲 You rolled 2d6: 1 + 1 = 2');
});
