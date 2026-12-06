'use strict';

function isHttpUrl(raw) {
  return /^https?:\/\//i.test(raw);
}

function normalizeYouTubeLink(raw) {
  if (/^(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(raw)) return 'https://' + raw;
  return null;
}

module.exports = {
  name: 'download',
  aliases: ['dl'],
  description: 'Resolve a YouTube link or search for a video',
  permission: 'user',
  cooldownMs: 5000,
  async execute(context) {
    const raw = Array.isArray(context.args) ? context.args.join(' ').trim() : '';
    if (!raw) return 'Usage: .download <YouTube link or search words>';
    const registry = context.mediaProviderRegistry;
    if (!registry || typeof registry.download !== 'function') {
      return 'Media downloader is not configured yet.';
    }

    let result;
    if (isHttpUrl(raw)) {
      result = await registry.download(raw, context);
    } else {
      const link = normalizeYouTubeLink(raw);
      if (link) result = await registry.download(link, context);
      else if (typeof registry.search === 'function') result = await registry.search(raw, context);
      else result = { ok: false, reason: 'search-unavailable' };
    }

    if (!result || result.ok !== true) {
      switch (result && result.reason) {
        case 'provider-unavailable':
          return 'This website is not supported yet. Only YouTube links are supported.';
        case 'private-host':
          return 'Private or local network URLs are not allowed.';
        case 'unsupported-media':
          return 'That YouTube link is not a video. Send a video, Shorts, or music link.';
        case 'not-found':
          return 'No matching video found. Try different search words or a full video link.';
        case 'invalid-query':
          return 'Search words are too long. Keep the search under 100 characters.';
        case 'search-unavailable':
          return 'Search is not available right now.';
        case 'provider-error':
          return 'YouTube did not respond. Please try again in a moment.';
        default:
          return 'Invalid URL. Please provide a valid public HTTPS link.';
      }
    }
    return typeof result.text === 'string' ? result.text : 'Provider completed the request.';
  }
};
