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

test('riddle answer always matches the explicitly selected riddle', async () => {
  const prompt = await commands.riddle.execute({ args: ['2'] });
  assert.match(prompt, /Paheli 2:/);
  assert.match(prompt, /\.riddle answer 2/);
  assert.equal(await commands.riddle.execute({ args: ['answer', '2'] }), 'Answer 2: Aap ka naam');
  assert.equal(await commands.riddle.execute({ args: [] }), await commands.riddle.execute({ args: ['1'] }));
  assert.equal(await commands.riddle.execute({ args: ['answer'] }), 'Answer 1: Towel');
  assert.match(await commands.riddle.execute({ args: ['answer', '99'] }), /Usage:/);
  assert.match(await commands.riddle.execute({ args: ['0'] }), /Usage:/);
});

test('8ball requires a question and returns a deterministic answer', async () => {
  assert.match(await commands['8ball'].execute({ args: [] }), /Usage:/);
  assert.equal(await commands['8ball'].execute({ args: ['Will', 'it', 'work?'], random: () => 0 }), '🎱 Haan, chances achay lag rahe hain.');
});
