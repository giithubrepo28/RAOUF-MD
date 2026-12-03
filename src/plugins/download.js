'use strict';

module.exports = {
  name: 'download',
  aliases: ['dl'],
  description: 'Download media through an authorized, configured provider',
  permission: 'user',
  cooldownMs: 5000,
  async execute(context) {
    const input = context.args?.[0];
    if (!input) return 'Usage: .download https://supported-provider.example/media';
    if (!context.mediaProviderRegistry || typeof context.mediaProviderRegistry.download !== 'function') {
      return 'Media downloader is not configured yet. Supported providers will be enabled after authorized API integration.';
    }
    const result = await context.mediaProviderRegistry.download(input, context);
    if (!result?.ok) {
      if (result?.reason === 'provider-unavailable') return 'This website is not supported yet. Only configured, authorized providers can be used.';
      if (result?.reason === 'private-host') return 'Private or local network URLs are not allowed.';
      return 'Invalid URL. Please provide a valid public HTTPS link.';
    }
    return typeof result.text === 'string' ? result.text : 'Provider completed the request.';
  }
};
