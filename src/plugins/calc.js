'use strict';

const MAX_INPUT = 120;
const MAX_TOKENS = 100;
const MAX_ABS_RESULT = 1e12;

function tokenize(input) {
  if (typeof input !== 'string' || !input.trim() || input.length > MAX_INPUT) return null;
  const tokens = [];
  let index = 0;
  while (index < input.length) {
    if (/\s/.test(input[index])) { index += 1; continue; }
    const rest = input.slice(index);
    const number = /^(?:\d+(?:\.\d*)?|\.\d+)/.exec(rest);
    if (number) {
      tokens.push({ type: 'number', value: Number(number[0]) });
      index += number[0].length;
    } else if ('+-*/%()'.includes(input[index])) {
      tokens.push({ type: input[index], value: input[index] });
      index += 1;
    } else return null;
    if (tokens.length > MAX_TOKENS) return null;
  }
  return tokens;
}

function evaluate(input) {
  const tokens = tokenize(input);
  if (!tokens) return { ok: false, error: 'Invalid expression. Sirf numbers, + - * / % aur brackets use karein.' };
  let position = 0;
  function expression() {
    let value = term();
    while (tokens[position]?.type === '+' || tokens[position]?.type === '-') {
      const op = tokens[position++].type;
      const right = term();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  }
  function term() {
    let value = unary();
    while (['*', '/', '%'].includes(tokens[position]?.type)) {
      const op = tokens[position++].type;
      const right = unary();
      if ((op === '/' || op === '%') && right === 0) throw new Error('Zero se divide nahi kar sakte.');
      value = op === '*' ? value * right : op === '/' ? value / right : value % right;
    }
    return value;
  }
  function unary() {
    if (tokens[position]?.type === '+') { position += 1; return unary(); }
    if (tokens[position]?.type === '-') { position += 1; return -unary(); }
    return primary();
  }
  function primary() {
    const token = tokens[position++];
    if (!token) throw new Error('Expression incomplete hai.');
    if (token.type === 'number') return token.value;
    if (token.type === '(') {
      const value = expression();
      if (tokens[position]?.type !== ')') throw new Error('Brackets match nahi ho rahe.');
      position += 1;
      return value;
    }
    throw new Error('Expression samajh nahi aayi.');
  }
  try {
    const result = expression();
    if (position !== tokens.length) return { ok: false, error: 'Expression mein extra ya invalid hissa hai.' };
    if (!Number.isFinite(result) || Math.abs(result) > MAX_ABS_RESULT) {
      return { ok: false, error: 'Result allowed limit se bahar hai.' };
    }
    return { ok: true, value: Number(result.toFixed(10)) };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}

module.exports = {
  name: 'calc',
  aliases: ['calculate'],
  description: 'Safely calculate arithmetic (.calc 2*(3+4))',
  async execute(context) {
    const input = (context.args || []).join(' ');
    if (!input.trim()) return 'Usage: .calc <math expression> — example: .calc 2*(3+4)';
    const result = evaluate(input);
    return result.ok ? '🧮 Result: ' + result.value : 'Calculator: ' + result.error;
  },
  evaluate
};
