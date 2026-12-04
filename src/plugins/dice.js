'use strict';

// .dice — roll dice. Forms: .dice (1d6), .dice 20 (1d20), .dice 2d6.
const MAX_COUNT = 10;
const MAX_SIDES = 100;

function parseDice(raw) {
  if (raw === undefined) return { ok: true, count: 1, sides: 6 };
  const single = /^([0-9]{1,3})$/.exec(raw);
  if (single) {
    const sides = Number(single[1]);
    if (sides < 2 || sides > MAX_SIDES) return { ok: false };
    return { ok: true, count: 1, sides };
  }
  const pair = /^([0-9]{1,2})d([0-9]{1,3})$/i.exec(raw);
  if (pair) {
    const count = Number(pair[1]);
    const sides = Number(pair[2]);
    if (count < 1 || count > MAX_COUNT || sides < 2 || sides > MAX_SIDES) return { ok: false };
    return { ok: true, count, sides };
  }
  return { ok: false };
}

module.exports = {
  name: 'dice',
  description: 'Roll dice (.dice, .dice 20, .dice 2d6)',
  async execute(context) {
    const parsed = parseDice(context.args?.[0]);
    if (!parsed.ok) return 'Usage: .dice, .dice 20, or .dice 2d6 (up to 10 dice, up to 100 sides).';
    const random = typeof context.random === 'function' ? context.random : Math.random;
    const rolls = [];
    for (let i = 0; i < parsed.count; i += 1) {
      rolls.push(1 + Math.floor(random() * parsed.sides));
    }
    const total = rolls.reduce((sum, value) => sum + value, 0);
    const label = parsed.count + 'd' + parsed.sides;
    if (parsed.count === 1) return '🎲 You rolled ' + label + ': ' + rolls[0];
    return '🎲 You rolled ' + label + ': ' + rolls.join(' + ') + ' = ' + total;
  }
};
