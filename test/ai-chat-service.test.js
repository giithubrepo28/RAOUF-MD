'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAiChatService } = require('../src/services/ai-chat-service');

test('AI chat service carries recent conversation context forward', async () => {
  const prompts = [];
  const chat = createAiChatService({ askAi: async messages => { prompts.push(messages); return 'answer ' + prompts.length; } });
  assert.equal(await chat.send('user-1', 'My name is Raouf'), 'answer 1');
  assert.equal(await chat.send('user-1', 'What is my name?'), 'answer 2');
  assert.equal(prompts[1][0].role, 'system');
  assert.ok(prompts[1].some(item => item.role === 'user' && item.content === 'My name is Raouf'));
  assert.ok(prompts[1].some(item => item.role === 'assistant' && item.content === 'answer 1'));
});

test('AI chat service isolates conversations and supports clearing', async () => {
  const prompts = [];
  const chat = createAiChatService({ askAi: async messages => { prompts.push(messages); return 'ok'; } });
  await chat.send('a', 'secret context');
  await chat.send('b', 'hello');
  assert.ok(!prompts[1].some(item => typeof item.content === 'string' && item.content.includes('secret context')));
  chat.clear('a');
  assert.deepEqual(chat.getStats(), { conversations: 1, messages: 2 });
  chat.clear();
  assert.deepEqual(chat.getStats(), { conversations: 0, messages: 0 });
});

test('AI chat service trims long multi-turn history instead of failing on length', async () => {
  const prompts = [];
  const chat = createAiChatService({ askAi: async messages => { prompts.push(messages); return 'ok'; } });
  for (let i = 0; i < 6; i += 1) {
    await chat.send('long-user', 'x'.repeat(900) + ' turn ' + i);
  }
  const last = prompts[prompts.length - 1];
  assert.equal(last[0].role, 'system');
  const turnsLength = last.slice(1).reduce((sum, item) => sum + item.content.length, 0);
  assert.ok(turnsLength <= 4000, 'trimmed transcript fits the 4000-character client limit');
  assert.match(last[last.length - 1].content, /turn 5/);
});

test('AI chat service bounds retained history and rejects invalid input', async () => {
  const chat = createAiChatService({ maxHistory: 2, askAi: async () => 'ok' });
  await chat.send('a', 'one');
  await chat.send('a', 'two');
  assert.deepEqual(chat.getStats(), { conversations: 1, messages: 2 });
  await assert.rejects(() => chat.send('', 'hello'), /conversationId/);
  await assert.rejects(() => chat.send('a', ''), /message/);
});

test('failed AI request does not save an incomplete conversation turn', async () => {
  const chat = createAiChatService({ askAi: async () => { throw new Error('offline'); } });
  await assert.rejects(() => chat.send('a', 'hello'), /offline/);
  assert.deepEqual(chat.getStats(), { conversations: 0, messages: 0 });
});
