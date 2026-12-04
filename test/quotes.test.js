'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { QUOTES, getQuote, randomQuote } = require('../src/services/quotes');
const quotePlugin = require('../src/plugins/quote');

test('quote list is non-empty and every quote is a short original line', () => {
  assert.ok(QUOTES.length >= 10);
  for (const quote of QUOTES) {
    assert.equal(typeof quote, 'string');
    assert.ok(quote.length > 10 && quote.length <= 160);
  }
  assert.equal(new Set(QUOTES).size, QUOTES.length);
});

test('getQuote returns quotes by 1-based index and null outside the range', () => {
  assert.equal(getQuote(1), QUOTES[0]);
  assert.equal(getQuote(QUOTES.length), QUOTES[QUOTES.length - 1]);
  assert.equal(getQuote(0), null);
  assert.equal(getQuote(QUOTES.length + 1), null);
  assert.equal(getQuote(1.5), null);
});

test('randomQuote picks from the list using the injected random function', () => {
  assert.equal(randomQuote(() => 0), QUOTES[0]);
  assert.equal(randomQuote(() => 0.999), QUOTES[QUOTES.length - 1]);
});

test('quote plugin returns a random quote, a numbered quote, or a usage error', async () => {
  assert.equal(await quotePlugin.execute({ args: [], random: () => 0 }), QUOTES[0]);
  assert.equal(await quotePlugin.execute({ args: ['2'] }), QUOTES[1]);
  assert.match(await quotePlugin.execute({ args: ['abc'] }), /Usage:/);
  assert.match(await quotePlugin.execute({ args: ['99'] }), /No quote number 99/);
});
