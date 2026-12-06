'use strict';

const { calculate } = require('../services/safe-calculator');

module.exports = {
  name: 'calc',
  aliases: ['calculate'],
  description: 'Safely calculate a basic arithmetic expression',
  cooldownMs: 1000,
  async execute({ args }) {
    const expression = args.join(' ');
    if (!expression) return 'Usage: .calc (12 + 8) * 3';
    try {
      return '🧮 Result: ' + calculate(expression);
    } catch (error) {
      if (error.message === 'division-by-zero') return 'Cannot divide by zero.';
      if (error.message === 'invalid-result') return 'That calculation is outside the supported number range.';
      return 'Invalid expression. Use numbers, +, -, *, /, %, and parentheses only.';
    }
  }
};
