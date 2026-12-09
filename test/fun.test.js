'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fun = require('../src/plugins/fun');
const commands = Object.fromEntries(fun.map(command => [command.name, command]));

test('fun commands return bounded clean offline content', async () => {
  assert.match(await commands.joke.execute({ random: () => 0 }), /Teacher/);
  assert.match(await commands.fact.execute({ random: () => 0 }), /Octopus/);
  assert.match(await commands.compliment.execute({ random: () => 0 }), /positive energy/);
});

test('riddle reveals an answer only on explicit answer request', async () => {
  const prompt = await commands.riddle.execute({ args: [], random: () => 0 });
  assert.match(prompt, /\.riddle answer/);
  assert.equal(await commands.riddle.execute({ args: ['answer'], random: () => 0 }), 'Answer: Towel');
});

test('8ball requires a question and returns a deterministic answer', async () => {
  assert.match(await commands['8ball'].execute({ args: [] }), /Usage:/);
  assert.equal(await commands['8ball'].execute({ args: ['Will', 'it', 'work?'], random: () => 0 }), '🎱 Haan, chances achay lag rahe hain.');
});
