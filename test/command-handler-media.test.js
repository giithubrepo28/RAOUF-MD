'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createCommandHandler } = require('../src/core/command-handler');

test('handler passes sticker and image results through with their text', async () => {
  const stickerBytes = Buffer.from('webp');
  const commands = {
    sticker: {
      description: 'sticker',
      permission: 'user',
      cooldownMs: 0,
      execute: async () => ({ text: 'Sticker ready.', sticker: stickerBytes })
    },
    toimg: {
      description: 'image',
      permission: 'user',
      cooldownMs: 0,
      execute: async () => ({ text: 'Image ready.', image: Buffer.from('png') })
    }
  };
  const handle = createCommandHandler(commands, { prefix: '.' });
  const stickerResult = await handle('.sticker');
  assert.equal(stickerResult.ok, true);
  assert.equal(stickerResult.text, 'Sticker ready.');
  assert.ok(Buffer.isBuffer(stickerResult.sticker));
  assert.equal(stickerResult.sticker.toString(), 'webp');
  const imageResult = await handle('.toimg');
  assert.equal(imageResult.text, 'Image ready.');
  assert.ok(Buffer.isBuffer(imageResult.image));
});

test('handler still stringifies plain string results as before', async () => {
  const commands = {
    ping: { description: 'ping', permission: 'user', cooldownMs: 0, execute: async () => 'Pong!' }
  };
  const handle = createCommandHandler(commands, { prefix: '.' });
  assert.deepEqual(await handle('.ping'), { ok: true, text: 'Pong!' });
});
