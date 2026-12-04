'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const plugins = require('../src/plugins/sticker');

const sticker = plugins.find(plugin => plugin.name === 'sticker');
const toimg = plugins.find(plugin => plugin.name === 'toimg');

async function tinyPng() {
  return sharp({
    create: { width: 8, height: 8, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } }
  }).png().toBuffer();
}

function stubService() {
  return {
    async fetchImageBuffer() { return { ok: true, buffer: await tinyPng() }; },
    async createStickerBuffer() { return { ok: true, buffer: Buffer.from('webp-bytes'), format: 'webp' }; },
    async createImageBuffer() { return { ok: true, buffer: Buffer.from('png-bytes'), format: 'png' }; }
  };
}

test('sticker plugin converts a URL image and returns the sticker buffer', async () => {
  const result = await sticker.execute({
    args: ['https://example.com/cat.png'],
    stickerService: stubService()
  });
  assert.equal(typeof result, 'object');
  assert.ok(Buffer.isBuffer(result.sticker));
  assert.equal(result.sticker.toString(), 'webp-bytes');
});

test('sticker plugin converts a replied image from the media buffer', async () => {
  const result = await sticker.execute({
    args: [],
    mediaBuffer: await tinyPng(),
    stickerService: stubService()
  });
  assert.ok(Buffer.isBuffer(result.sticker));
});

test('sticker plugin explains itself when no image is given', async () => {
  const result = await sticker.execute({ args: [], stickerService: stubService() });
  assert.match(result, /reply to an image|image link/);
});

test('sticker plugin maps a failed download to a clear message', async () => {
  const service = stubService();
  service.fetchImageBuffer = async () => ({ ok: false, reason: 'not-an-image' });
  const result = await sticker.execute({ args: ['https://example.com/page'], stickerService: service });
  assert.match(result, /not an image/);
});

test('toimg plugin converts a sticker to a PNG image buffer', async () => {
  const result = await toimg.execute({
    args: [],
    mediaBuffer: await tinyPng(),
    stickerService: stubService()
  });
  assert.ok(Buffer.isBuffer(result.image));
  assert.equal(result.image.toString(), 'png-bytes');
});
