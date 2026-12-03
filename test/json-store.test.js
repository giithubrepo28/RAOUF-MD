'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createJsonStore } = require('../src/storage/json-store');

async function withTempDir(run) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-store-'));
  try { await run(directory); }
  finally { await fs.rm(directory, { recursive: true, force: true }); }
}

test('loads defaults when the file does not exist', async () => {
  await withTempDir(async directory => {
    const store = createJsonStore({ filePath: path.join(directory, 'data.json'), defaults: { count: 0 } });
    assert.deepEqual(await store.load(), { count: 0 });
  });
});

test('persists data and returns defensive copies', async () => {
  await withTempDir(async directory => {
    const filePath = path.join(directory, 'data.json');
    const store = createJsonStore({ filePath, defaults: { enabled: false } });
    await store.save({ enabled: true });
    const returned = await store.get();
    returned.enabled = false;
    assert.deepEqual(JSON.parse(await fs.readFile(filePath, 'utf8')), { enabled: true });
    assert.deepEqual(await store.get(), { enabled: true });
  });
});

test('rejects malformed JSON instead of silently overwriting it', async () => {
  await withTempDir(async directory => {
    const filePath = path.join(directory, 'data.json');
    await fs.writeFile(filePath, '{broken');
    const store = createJsonStore({ filePath, defaults: {} });
    await assert.rejects(store.load(), SyntaxError);
  });
});

test('serializes concurrent updates without losing changes', async () => {
  await withTempDir(async directory => {
    const store = createJsonStore({ filePath: path.join(directory, 'data.json'), defaults: { count: 0 } });
    await Promise.all(Array.from({ length: 30 }, () => store.update(data => { data.count += 1; })));
    assert.deepEqual(await store.get(), { count: 30 });
  });
});

test('rejects invalid values', async () => {
  await withTempDir(async directory => {
    const store = createJsonStore({ filePath: path.join(directory, 'data.json'), defaults: {} });
    await assert.rejects(store.save([]), TypeError);
  });
});
