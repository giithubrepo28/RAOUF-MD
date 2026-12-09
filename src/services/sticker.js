'use strict';

const { validateMediaUrl } = require('./media-provider-registry');

const MAX_STICKER_INPUT_BYTES = 5 * 1024 * 1024;
const STICKER_SIZE = 512;
const FETCH_TIMEOUT_MS = 15000;

function defaultSharp() {
  return require('sharp');
}

function defaultFetch(input, init) {
  return fetch(input, init);
}

function isValidInput(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return { ok: false, reason: 'invalid-image' };
  if (buffer.length > MAX_STICKER_INPUT_BYTES) return { ok: false, reason: 'too-large' };
  return { ok: true };
}

async function convert(buffer, format, sharpImpl) {
  const checked = isValidInput(buffer);
  if (!checked.ok) return checked;
  const sharp = typeof sharpImpl === 'function' ? sharpImpl : defaultSharp();
  try {
    let pipeline = sharp(buffer).resize(STICKER_SIZE, STICKER_SIZE, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    });
    pipeline = format === 'webp' ? pipeline.webp({ quality: 80 }) : pipeline.png();
    const output = await pipeline.toBuffer();
    if (!Buffer.isBuffer(output) || output.length === 0) return { ok: false, reason: 'invalid-image' };
    return { ok: true, buffer: output, format };
  } catch {
    return { ok: false, reason: 'invalid-image' };
  }
}

async function createStickerBuffer(buffer, deps = {}) {
  return convert(buffer, 'webp', deps.sharpImpl);
}

async function createImageBuffer(buffer, deps = {}) {
  return convert(buffer, 'png', deps.sharpImpl);
}

async function fetchImageBuffer(input, deps = {}) {
  const checked = validateMediaUrl(input);
  if (!checked.ok) return { ok: false, reason: checked.reason };
  const fetchImpl = typeof deps.fetchImpl === 'function' ? deps.fetchImpl : defaultFetch;
  const timeoutMs = Number.isInteger(deps.timeoutMs) && deps.timeoutMs > 0 ? deps.timeoutMs : FETCH_TIMEOUT_MS;
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      try { controller.abort(); } catch { /* Abort is best effort. */ }
      reject(new Error('fetch timed out'));
    }, timeoutMs);
  });
  try {
    return await Promise.race([readImage(checked.url.toString(), fetchImpl, controller.signal), timeout]);
  } catch {
    return { ok: false, reason: 'fetch-failed' };
  } finally {
    clearTimeout(timer);
  }
}

async function readImage(url, fetchImpl, signal) {
  const response = await fetchImpl(url, { signal, redirect: 'error' });
  if (!response || typeof response !== 'object' || response.ok !== true) {
    return { ok: false, reason: 'fetch-failed' };
  }
  const contentType = String(response.headers?.get?.('content-type') || '').toLowerCase();
  if (!contentType.startsWith('image/')) return { ok: false, reason: 'not-an-image' };
  const declaredLength = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_STICKER_INPUT_BYTES) {
    return { ok: false, reason: 'too-large' };
  }
  // Stream with a hard cap so a missing or lying content-length cannot
  // grow the buffer without bound.
  const reader = response.body?.getReader?.();
  if (!reader || typeof reader.read !== 'function') {
    const fallback = Buffer.from(await response.arrayBuffer());
    if (fallback.length > MAX_STICKER_INPUT_BYTES) return { ok: false, reason: 'too-large' };
    return { ok: true, buffer: fallback, contentType };
  }
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_STICKER_INPUT_BYTES) {
      try { await reader.cancel(); } catch { /* Best effort only. */ }
      return { ok: false, reason: 'too-large' };
    }
    chunks.push(Buffer.from(value));
  }
  return { ok: true, buffer: Buffer.concat(chunks), contentType };
}

function createStickerService(deps = {}) {
  return Object.freeze({
    createStickerBuffer: buffer => createStickerBuffer(buffer, deps),
    createImageBuffer: buffer => createImageBuffer(buffer, deps),
    fetchImageBuffer: input => fetchImageBuffer(input, deps)
  });
}

module.exports = {
  MAX_STICKER_INPUT_BYTES,
  STICKER_SIZE,
  FETCH_TIMEOUT_MS,
  createStickerBuffer,
  createImageBuffer,
  fetchImageBuffer,
  createStickerService
};
