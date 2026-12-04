'use strict';

// Builds the media provider registry with every live adapter the bot ships.
// Adapters are explicit, original code: no provider is added implicitly
// and no remote provider list is ever fetched.

const { createMediaProviderRegistry } = require('./media-provider-registry');
const { createYouTubeProvider } = require('./media/youtube-provider');

function createDefaultMediaProviderRegistry(options = {}) {
  return createMediaProviderRegistry([
    createYouTubeProvider(options.youtube || {})
  ]);
}

module.exports = { createDefaultMediaProviderRegistry };
