'use strict';

const BLOCKED_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function validateMediaUrl(input) {
  if (typeof input !== 'string' || input.length > 2048) return { ok: false, reason: 'invalid-url' };
  let url;
  try { url = new URL(input); } catch { return { ok: false, reason: 'invalid-url' }; }
  if (url.protocol !== 'https:' || url.username || url.password) return { ok: false, reason: 'https-required' };
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || BLOCKED_HOSTS.has(host) || host.endsWith('.localhost') || host.endsWith('.local') ||
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) ||
      host === '0.0.0.0' || host.startsWith('169.254.')) {
    return { ok: false, reason: 'private-host' };
  }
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
      const host = rawHost.toLowerCase();
      if (byHost.has(host)) throw new Error('Duplicate media provider host: ' + host);
      byHost.set(host, provider);
    }
  }
  return Object.freeze({
    has(host) { return byHost.has(String(host).toLowerCase()); },
    async download(input, context = {}) {
      const checked = validateMediaUrl(input);
      if (!checked.ok) return { ok: false, reason: checked.reason };
      const provider = byHost.get(checked.host);
      if (!provider) return { ok: false, reason: 'provider-unavailable' };
      return provider.download(checked.url, context);
    }
  });
}

module.exports = { validateMediaUrl, createMediaProviderRegistry };
