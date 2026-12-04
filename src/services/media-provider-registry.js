'use strict';

const net = require('node:net');

function ipv4ToNumber(host) {
  const parts = host.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
  return (((parts[0] * 256 + parts[1]) * 256 + parts[2]) * 256 + parts[3]);
}

function isNonPublicIpv4(host) {
  const value = ipv4ToNumber(host);
  if (value === null) return false;
  const ranges = [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10],
    ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
    ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16],
    ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
    ['224.0.0.0', 4], ['240.0.0.0', 4]
  ];
  return ranges.some(([base, bits]) => {
    const start = ipv4ToNumber(base);
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return ((value >>> 0) & mask) === ((start >>> 0) & mask);
  });
}

function isBlockedHost(host) {
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) return true;

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) return isNonPublicIpv4(host);

  // IPv6 literals are deliberately disallowed for now. This avoids loopback,
  // link-local, unique-local, multicast and IPv4-mapped address edge cases.
  // Providers should use a public DNS hostname instead.
  if (ipVersion === 6) return true;

  return false;
}

function validateMediaUrl(input) {
  if (typeof input !== 'string' || input.length > 2048) return { ok: false, reason: 'invalid-url' };
  let url;
  try { url = new URL(input); } catch { return { ok: false, reason: 'invalid-url' }; }
  if (url.protocol !== 'https:' || url.username || url.password) return { ok: false, reason: 'https-required' };

  // URL normalizes many numeric IPv4 spellings (for example, 2130706433)
  // before hostname is read. Strip a DNS root dot before matching.
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (isBlockedHost(host)) return { ok: false, reason: 'private-host' };

  return { ok: true, url, host };
}

function createMediaProviderRegistry(providers = []) {
  if (!Array.isArray(providers)) throw new TypeError('Media providers must be an array.');
  const byHost = new Map();
  for (const provider of providers) {
    if (!provider || typeof provider !== 'object' || !Array.isArray(provider.hosts) ||
        typeof provider.download !== 'function') throw new TypeError('Each media provider needs hosts and a download function.');
    for (const rawHost of provider.hosts) {
      if (typeof rawHost !== 'string' || !/^[a-z0-9.-]+$/i.test(rawHost)) throw new TypeError('Invalid provider host.');
      const host = rawHost.toLowerCase().replace(/\.$/, '');
      if (!host || isBlockedHost(host)) throw new TypeError('Provider host must be a public hostname.');
      if (byHost.has(host)) throw new Error('Duplicate media provider host: ' + host);
      byHost.set(host, provider);
    }
  }
  return Object.freeze({
    has(host) { return byHost.has(String(host).toLowerCase().replace(/\.$/, '')); },
    async download(input, context = {}) {
      const checked = validateMediaUrl(input);
      if (!checked.ok) return { ok: false, reason: checked.reason };
      const provider = byHost.get(checked.host);
      if (!provider) return { ok: false, reason: 'provider-unavailable' };
      return provider.download(checked.url, context);
    },
    async search(query, context = {}) {
      if (typeof query !== 'string' || !query.trim()) return { ok: false, reason: 'invalid-query' };
      for (const provider of providers) {
        if (typeof provider.search === 'function') return provider.search(query, context);
      }
      return { ok: false, reason: 'search-unavailable' };
    }
  });
}

module.exports = { validateMediaUrl, createMediaProviderRegistry };
