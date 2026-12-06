'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const download = require('../src/plugins/download');

function stubRegistry(overrides = {}) {
  const calls = { download: [], search: [] };
  return {
    calls,
    download: async (input) => {
      calls.download.push(String(input));
      return overrides.download || { ok: true, text: 'downloaded' };
    },
    search: async (query) => {
      calls.search.push(query);
      return overrides.search || { ok: true, text: 'found' };
    }
  };
}

test('returns usage with no input', async () => {
  assert.equal(await download.execute({ args: [] }), 'Usage: .download <YouTube link or search words>');
});

test('reports not configured without a registry', async () => {
  assert.equal(
    await download.execute({ args: ['https://youtu.be/dQw4w9WgXcQ'] }),
    'Media downloader is not configured yet.'
  );
});

test('sends full URLs to the registry download', async () => {
  const registry = stubRegistry();
  const text = await download.execute({
    args: ['https://youtu.be/dQw4w9WgXcQ'],
    mediaProviderRegistry: registry
  });
  assert.equal(text, 'downloaded');
  assert.deepEqual(registry.calls.download, ['https://youtu.be/dQw4w9WgXcQ']);
  assert.deepEqual(registry.calls.search, []);
});

test('sends search words to registry search', async () => {
  const registry = stubRegistry();
  const text = await download.execute({
    args: ['lofi', 'hip', 'hop'],
    mediaProviderRegistry: registry
  });
  assert.equal(text, 'found');
  assert.deepEqual(registry.calls.search, ['lofi hip hop']);
  assert.deepEqual(registry.calls.download, []);
});

test('normalizes bare youtube.com links before downloading', async () => {
  const registry = stubRegistry();
  await download.execute({
    args: ['youtube.com/watch?v=dQw4w9WgXcQ'],
    mediaProviderRegistry: registry
  });
  assert.deepEqual(registry.calls.download, ['https://youtube.com/watch?v=dQw4w9WgXcQ']);
});

test('maps failure reasons to clear messages without leaking internals', async () => {
  const expected = {
    'provider-unavailable': /not supported yet/,
    'private-host': /Private or local/,
    'unsupported-media': /not a video/,
    'not-found': /No matching video found/,
    'invalid-query': /under 100 characters/,
    'search-unavailable': /not available/,
    'provider-error': /did not respond/,
    'invalid-url': /valid public HTTPS/
  };
  for (const [reason, pattern] of Object.entries(expected)) {
    const registry = stubRegistry({ download: { ok: false, reason }, search: { ok: false, reason } });
    const text = await download.execute({
      args: ['https://youtu.be/dQw4w9WgXcQ'],
      mediaProviderRegistry: registry
    });
    assert.match(text, pattern, reason);
    assert.doesNotMatch(text, /Error|stack|undefined|null/, reason);
  }
});
