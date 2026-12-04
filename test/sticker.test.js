'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const {
  createStickerBuffer,
  createImageBuffer,
  fetchImageBuffer,
  MAX_STICKER_INPUT_BYTES
} = require('../src/services/sticker');

async function tinyPng() {
  return sharp({
    create: { width: 8, height: 8, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } }
  }).png().toBuffer();
}

async function tinyWebp() {
  return sharp({
    create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 255, b: 0, alpha: 1 } }
  }).webp().toBuffer();
}

function stubFetch({ body, contentType = 'image/png', ok = true, contentLength, never = false }) {
  return async () => {
    if (never) return new Promise(() => {});
    return {
      ok,
      headers: {
        get: name => {
          if (name === 'content-type') return contentType;
          if (name === 'content-length') return contentLength ?? String(body.length);
          return null;
        }
      },
      body: {
        getReader() {
          let done = false;
          return {
            async read() {
              if (done) return { done: true, value: undefined };
              done = true;
              return { done: false, value: new Uint8Array(body) };
            },
            async cancel() {}
          };
        }
      },
      async arrayBuffer() { return body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength); }
    };
  };
}

test('sticker conversion resizes any image to a 512x512 WebP sticker', async () => {
  const input = await tinyPng();
  const result = await createStickerBuffer(input);
  assert.equal(result.ok, true);
  assert.equal(result.format, 'webp');
  const metadata = await sharp(result.buffer).metadata();
  assert.equal(metadata.format, 'webp');
  assert.equal(metadata.width, 512);
  assert.equal(metadata.height, 512);
});

test('sticker conversion rejects non-image input and oversized input', async () => {
  assert.deepEqual(await createStickerBuffer(Buffer.from('not an image')), { ok: false, reason: 'invalid-image' });
  assert.deepEqual(await createStickerBuffer(null), { ok: false, reason: 'invalid-image' });
  assert.deepEqual(
    await createStickerBuffer(Buffer.alloc(MAX_STICKER_INPUT_BYTES + 1)),
    { ok: false, reason: 'too-large' }
  );
});

test('image conversion turns a WebP sticker into a 512x512 PNG', async () => {
  const input = await tinyWebp();
  const result = await createImageBuffer(input);
  assert.equal(result.ok, true);
  assert.equal(result.format, 'png');
  const metadata = await sharp(result.buffer).metadata();
  assert.equal(metadata.format, 'png');
  assert.equal(metadata.width, 512);
  assert.equal(metadata.height, 512);
});

test('fetch accepts a public image URL and returns its bytes', async () => {
  const body = await tinyPng();
  const result = await fetchImageBuffer('https://example.com/cat.png', {
    fetchImpl: stubFetch({ body })
  });
  assert.equal(result.ok, true);
  assert.ok(Buffer.isBuffer(result.buffer));
  assert.equal(result.buffer.length, body.length);
});

test('fetch rejects private hosts, non-image content, and oversized images', async () => {
  const body = await tinyPng();
  assert.deepEqual(
    await fetchImageBuffer('http://127.0.0.1/cat.png', { fetchImpl: stubFetch({ body }) }),
    { ok: false, reason: 'https-required' }
  );
  assert.deepEqual(
    await fetchImageBuffer('https://192.168.1.10/cat.png', { fetchImpl: stubFetch({ body }) }),
    { ok: false, reason: 'private-host' }
  );
  assert.deepEqual(
    await fetchImageBuffer('https://example.com/cat.png', {
      fetchImpl: stubFetch({ body, contentType: 'text/html' })
    }),
    { ok: false, reason: 'not-an-image' }
  );
  assert.deepEqual(
    await fetchImageBuffer('https://example.com/cat.png', {
      fetchImpl: stubFetch({ body, contentLength: String(MAX_STICKER_INPUT_BYTES + 1) })
    }),
    { ok: false, reason: 'too-large' }
  );
  assert.deepEqual(
    await fetchImageBuffer('not a url', { fetchImpl: stubFetch({ body }) }),
    { ok: false, reason: 'invalid-url' }
  );
});

test('fetch times out instead of hanging on a stalled response', async () => {
  const result = await fetchImageBuffer('https://example.com/slow.png', {
    fetchImpl: stubFetch({ body: Buffer.alloc(0), never: true }),
    timeoutMs: 20
  });
  assert.deepEqual(result, { ok: false, reason: 'fetch-failed' });
});
