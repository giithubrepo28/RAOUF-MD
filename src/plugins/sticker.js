'use strict';

const { createStickerService } = require('../services/sticker');

const STICKER_USAGE = 'Send .sticker as a reply to an image, or with an image link: .sticker https://example.com/image.jpg';
const TOIMG_USAGE = 'Send .toimg as a reply to a sticker, or with an image link: .toimg https://example.com/image.webp';

function reasonText(reason) {
  if (reason === 'too-large') return 'That image is too large. Please use an image under 5 MB.';
  if (reason === 'not-an-image') return 'That link is not an image. Please send a direct image link.';
  if (reason === 'private-host') return 'Private or local network URLs are not allowed.';
  if (reason === 'fetch-failed') return 'Could not download that image. Please check the link and try again.';
  if (reason === 'https-required') return 'Please use a public HTTPS image link.';
  return 'That image could not be read. Please try another image.';
}

async function loadImage(context) {
  const service = context.stickerService || createStickerService();
  const input = context.args?.[0];
  if (typeof input === 'string' && input.trim()) {
    return service.fetchImageBuffer(input.trim());
  }
  if (Buffer.isBuffer(context.mediaBuffer) && context.mediaBuffer.length > 0) {
    return { ok: true, buffer: context.mediaBuffer };
  }
  return { ok: false, reason: 'no-input' };
}

async function convert(context, usage, converter) {
  const loaded = await loadImage(context);
  if (!loaded.ok) {
    if (loaded.reason === 'no-input') return usage;
    return reasonText(loaded.reason);
  }
  const service = context.stickerService || createStickerService();
  const result = await converter(service, loaded.buffer);
  if (!result.ok) return reasonText(result.reason);
  return result;
}

module.exports = [
  {
    name: 'sticker',
    aliases: ['s'],
    description: 'Turn a replied image or image link into a sticker',
    permission: 'user',
    cooldownMs: 5000,
    async execute(context) {
      const result = await convert(context, STICKER_USAGE, (service, buffer) => service.createStickerBuffer(buffer));
      if (typeof result === 'string') return result;
      return { text: 'Sticker ready.', sticker: result.buffer };
    }
  },
  {
    name: 'toimg',
    description: 'Turn a replied sticker or image link into a PNG image',
    permission: 'user',
    cooldownMs: 5000,
    async execute(context) {
      const result = await convert(context, TOIMG_USAGE, (service, buffer) => service.createImageBuffer(buffer));
      if (typeof result === 'string') return result;
      return { text: 'Image ready.', image: result.buffer };
    }
  }
];
