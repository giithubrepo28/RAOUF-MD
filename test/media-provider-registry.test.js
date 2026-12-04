'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateMediaUrl, createMediaProviderRegistry } = require('../src/services/media-provider-registry');

test('accepts public HTTPS URLs and normalizes a DNS root dot', () => {
  assert.equal(validateMediaUrl('https://example.com/video').ok, true);
  assert.equal(validateMediaUrl('https://example.com./video').host, 'example.com');
  assert.equal(validateMediaUrl('https://8.8.8.8/dns').ok, true);
});

test('rejects non-HTTPS, credentials, malformed and oversized URLs', () => {
  for (const value of ['http://example.com', 'javascript:alert(1)', 'https://user:pass@example.com', 'not a url', 'x'.repeat(2049)]) {
    assert.equal(validateMediaUrl(value).ok, false);
  }
});

test('rejects local, private, reserved and shorthand IPv4 hosts', () => {
  const blocked = [
    'localhost', 'sub.localhost', '127.0.0.1', '2130706433', '0x7f000001',
    '192.168.1.2', '10.0.0.2', '172.16.0.1', '172.31.255.254',
    '100.64.0.1', '169.254.1.2', '192.0.2.1', '198.18.0.1',
    '198.51.100.2', '203.0.113.4', '224.0.0.1', '240.0.0.1',
    'server.local', '[::1]', '[::]', '[fc00::1]', '[fe80::1]',
    '[ff02::1]', '[::ffff:127.0.0.1]'
  ];
  for (const host of blocked) {
    assert.equal(validateMediaUrl('https://' + host + '/a').reason, 'private-host', host);
  }
});

test('routes only exact configured hosts to authorized providers', async () => {
  let called = false;
  const registry = createMediaProviderRegistry([{ hosts: ['media.example'], async download(url) { called = true; return { ok: true, text: url.hostname }; } }]);
  assert.deepEqual(await registry.download('https://unknown.example/a'), { ok: false, reason: 'provider-unavailable' });
  assert.deepEqual(await registry.download('https://media.example/a'), { ok: true, text: 'media.example' });
  assert.equal(called, true);
});

test('rejects duplicate hosts, private provider hosts and malformed providers', () => {
  assert.throws(() => createMediaProviderRegistry([{ hosts: ['a.example'], download() {} }, { hosts: ['a.example'], download() {} }]), /Duplicate/);
  assert.throws(() => createMediaProviderRegistry([{ hosts: ['127.0.0.1'], download() {} }]), /public hostname/);
  assert.throws(() => createMediaProviderRegistry([{ hosts: [], download: true }]), /provider/);
});

test('search delegates to the first provider that supports it', async () => {
  const registry = createMediaProviderRegistry([
    { hosts: ['a.example'], async download() { return { ok: true, text: 'a' }; } },
    { hosts: ['b.example'], async download() { return { ok: true, text: 'b' }; }, async search(query) { return { ok: true, text: 'found: ' + query }; } }
  ]);
  assert.deepEqual(await registry.search('hello'), { ok: true, text: 'found: hello' });
});

test('search reports search-unavailable when no provider supports it', async () => {
  const registry = createMediaProviderRegistry([
    { hosts: ['a.example'], async download() { return { ok: true, text: 'a' }; } }
  ]);
  assert.deepEqual(await registry.search('hello'), { ok: false, reason: 'search-unavailable' });
  assert.deepEqual(await registry.search(''), { ok: false, reason: 'invalid-query' });
  assert.deepEqual(await registry.search('   '), { ok: false, reason: 'invalid-query' });
});
