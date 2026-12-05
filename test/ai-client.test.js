'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { getAiSettings, validateEndpoint, askAi } = require('../src/services/ai-client');

test('AI settings read provider configuration from environment', () => {
  assert.deepEqual(getAiSettings({ AI_API_URL: 'https://api.example.com/v1', AI_API_KEY: 'secret', AI_MODEL: 'model-x' }), {
    endpoint: 'https://api.example.com/v1', apiKey: 'secret', model: 'model-x'
  });
});

test('AI endpoint requires HTTPS except for localhost', () => {
  assert.equal(validateEndpoint('https://api.example.com/v1'), 'https://api.example.com/v1');
  assert.equal(validateEndpoint('http://localhost:1234/v1'), 'http://localhost:1234/v1');
  assert.throws(() => validateEndpoint('http://example.com'), /HTTPS/i);
});

test('AI client refuses to run without private credentials', async () => {
  await assert.rejects(() => askAi('Hello', { env: {} }), /not configured/i);
});

test('AI client sends compatible request and reads assistant response', async () => {
  let captured;
  const answer = await askAi('Hello', {
    env: { AI_API_URL: 'https://api.example.com/v1', AI_API_KEY: 'test-key', AI_MODEL: 'test-model' },
    fetch: async (url, options) => {
      captured = { url, options };
      return { ok: true, json: async () => ({ choices: [{ message: { content: 'Hello back' } }] }) };
    }
  });
  assert.equal(answer, 'Hello back');
  assert.equal(captured.url, 'https://api.example.com/v1/chat/completions');
  assert.equal(captured.options.headers.Authorization, 'Bearer test-key');
});

test('AI client rejects oversized prompts before making a request', async () => {
  await assert.rejects(() => askAi('x'.repeat(4001), { env: {} }), /too long/i);
});

test('AI client sends a messages array with a system role', async () => {
  let captured;
  const answer = await askAi([
    { role: 'system', content: 'Be helpful.' },
    { role: 'user', content: 'Hello' }
  ], {
    env: { AI_API_URL: 'https://api.example.com/v1', AI_API_KEY: 'test-key', AI_MODEL: 'test-model' },
    fetch: async (url, options) => {
      captured = { url, options };
      return { ok: true, json: async () => ({ choices: [{ message: { content: 'Hi' } }] }) };
    }
  });
  assert.equal(answer, 'Hi');
  assert.deepEqual(JSON.parse(captured.options.body).messages, [
    { role: 'system', content: 'Be helpful.' },
    { role: 'user', content: 'Hello' }
  ]);
});

test('AI client rejects oversized message arrays and invalid roles', async () => {
  await assert.rejects(() => askAi([{ role: 'user', content: 'x'.repeat(4001) }], { env: {} }), /too long/i);
  await assert.rejects(() => askAi([{ role: 'bogus', content: 'x' }], { env: {} }), /valid role/i);
});
