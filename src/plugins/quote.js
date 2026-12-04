'use strict';

const { QUOTES, getQuote, randomQuote } = require('../services/quotes');

module.exports = {
  name: 'quote',
  description: 'Show a motivational quote (optional: .quote 3)',
  async execute(context) {
    const raw = context.args?.[0];
    if (raw === undefined) return randomQuote(context.random);
    const index = Number(raw);
    if (!Number.isInteger(index)) return 'Usage: .quote or .quote <number from 1 to ' + QUOTES.length + '>';
    const quote = getQuote(index);
    if (!quote) return 'No quote number ' + index + '. Pick a number from 1 to ' + QUOTES.length + '.';
    return quote;
  }
};
