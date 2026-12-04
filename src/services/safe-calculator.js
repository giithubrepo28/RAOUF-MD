'use strict';

function tokenize(expression) {
  const tokens = [];
  let offset = 0;
  while (offset < expression.length) {
    if (/\s/.test(expression[offset])) {
      offset += 1;
      continue;
    }
    const rest = expression.slice(offset);
    const match = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)|^[()+\-*/%]/);
    if (!match) throw new Error('invalid-expression');
    tokens.push(match[0]);
    offset += match[0].length;
    if (tokens.length > 80) throw new Error('too-many-tokens');
  }
  return tokens;
}

function calculate(expression) {
  if (typeof expression !== 'string' || !expression.trim() || expression.length > 120) {
    throw new Error('invalid-expression');
  }

  const tokens = tokenize(expression);
  let position = 0;

  function primary() {
    const token = tokens[position];
    if (token === '(') {
      position += 1;
      const value = addition();
      if (tokens[position] !== ')') throw new Error('invalid-expression');
      position += 1;
      return value;
    }
    if (token && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(token)) {
      position += 1;
      const value = Number(token);
      if (!Number.isFinite(value)) throw new Error('invalid-result');
      return value;
    }
    throw new Error('invalid-expression');
  }

  function unary() {
    if (tokens[position] === '+') {
      position += 1;
      return unary();
    }
    if (tokens[position] === '-') {
      position += 1;
      return -unary();
    }
    return primary();
  }

  function multiplication() {
    let value = unary();
    while (['*', '/', '%'].includes(tokens[position])) {
      const operator = tokens[position++];
      const right = unary();
      if ((operator === '/' || operator === '%') && right === 0) throw new Error('division-by-zero');
      if (operator === '*') value *= right;
      else if (operator === '/') value /= right;
      else value %= right;
      if (!Number.isFinite(value)) throw new Error('invalid-result');
    }
    return value;
  }

  function addition() {
    let value = multiplication();
    while (tokens[position] === '+' || tokens[position] === '-') {
      const operator = tokens[position++];
      const right = multiplication();
      value = operator === '+' ? value + right : value - right;
      if (!Number.isFinite(value)) throw new Error('invalid-result');
    }
    return value;
  }

  const result = addition();
  if (position !== tokens.length || !Number.isFinite(result)) throw new Error('invalid-expression');
  return Object.is(result, -0) ? 0 : result;
}

module.exports = { calculate };
