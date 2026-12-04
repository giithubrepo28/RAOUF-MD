'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createAiChatService } = require('../src/services/ai-chat-service');

test('AI chat service carries recent conversation context forward', async () => {
  const prompts = [];
  const chat = createAiChatService({ askAi: async prompt => { prompts.push(prompt); return 'answer ' + prompts.length; } });
  assert.equal(await chat.send('user-1', 'My name is Raouf'), 'answer 1');
  assert.equal(await chat.send('user-1', 'What is my name?'), 'answer 2');
  assert.match(prompts[1], /My name is Raouf/);
  assert.match(prompts[1], /Assistant: answer 1/);
});

test('AI chat service isolates conversations and supports clearing', async () => {
  const prompts = [];
  const chat = createAiChatService({ askAi: async prompt => { prompts.push(prompt); return 'ok'; } });
  await chat.send('a', 'secret context');
  await chat.send('b', 'hello');
  assert.doesNotMatch(prompts[1], /secret context/);
  chat.clear('a');
  assert.deepEqual(chat.getStats(), { conversations: 1, messages: 2 });
  chat.clear();
  assert.deepEqual(chat.getStats(), { conversations: 0, messages: 0 });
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

test('failed follow-up preserves prior conversation history without storing the failed turn', async () => {
  let shouldFail = false;
  const chat = createAiChatService({
    askAi: async () => {
      if (shouldFail) throw new Error('temporary outage');
      return 'first reply';
    }
  });
  await chat.send('existing', 'first message');
  shouldFail = true;
  await assert.rejects(() => chat.send('existing', 'failed follow-up'), /temporary outage/);
  assert.deepEqual(chat.getStats(), { conversations: 1, messages: 2 });
});
