'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateMediaUrl, createMediaProviderRegistry } = require('../src/services/media-provider-registry');

test('accepts public HTTPS URLs', () => {
  assert.equal(validateMediaUrl('https://example.com/video').ok, true);
});

test('rejects non-HTTPS, credentials, malformed and oversized URLs', () => {
  for (const value of ['http://example.com', 'javascript:alert(1)', 'https://user:pass@example.com', 'not a url', 'x'.repeat(2049)]) {
    assert.equal(validateMediaUrl(value).ok, false);
  }
});

test('rejects local and private network hosts', () => {
  for (const value of ['https://localhost/a', 'https://127.0.0.1/a', 'https://192.168.1.2/a', 'https://10.0.0.2/a', 'https://server.local/a']) {
    assert.equal(validateMediaUrl(value).reason, 'private-host');
  }
});

test('routes only exact configured hosts to authorized providers', async () => {
  let called = false;
  const registry = createMediaProviderRegistry([{ hosts: ['media.example'], async download(url) { called = true; return { ok: true, text: url.hostname }; } }]);
  assert.deepEqual(await registry.download('https://unknown.example/a'), { ok: false, reason: 'provider-unavailable' });
  assert.deepEqual(await registry.download('https://media.example/a'), { ok: true, text: 'media.example' });
  assert.equal(called, true);
});

test('rejects duplicate hosts and malformed providers', () => {
  assert.throws(() => createMediaProviderRegistry([{ hosts: ['a.example'], download() {} }, { hosts: ['a.example'], download() {} }]), /Duplicate/);
  assert.throws(() => createMediaProviderRegistry([{ hosts: [], download: true }]), /provider/);
});
