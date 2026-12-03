'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function createJsonStore(options = {}) {
  const filePath = options.filePath;
  const defaults = options.defaults === undefined ? {} : options.defaults;
  const validate = options.validate || isPlainObject;

  if (typeof filePath !== 'string' || filePath.trim() === '') {
    throw new TypeError('A non-empty filePath is required');
  }
  if (!validate(clone(defaults))) {
    throw new TypeError('Default data does not pass validation');
  }

  let writeQueue = Promise.resolve();
  let current = clone(defaults);
  let loaded = false;

  async function load() {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!validate(parsed)) throw new Error('Stored data has an invalid shape');
      current = parsed;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      current = clone(defaults);
    }
    loaded = true;
    return clone(current);
  }

  async function persist(snapshot) {
    const directory = path.dirname(filePath);
    await fs.mkdir(directory, { recursive: true });
    const tempPath = path.join(directory,
      `.${path.basename(filePath)}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`);
    try {
      await fs.writeFile(tempPath, JSON.stringify(snapshot, null, 2) + '\n', {
        encoding: 'utf8', flag: 'wx', mode: 0o600
      });
      await fs.rename(tempPath, filePath);
      current = snapshot;
      loaded = true;
      return clone(current);
    } catch (error) {
      await fs.rm(tempPath, { force: true }).catch(() => {});
      throw error;
    }
  }

  async function save(value) {
    if (!validate(value)) throw new TypeError('Data does not pass validation');
    const snapshot = clone(value);
    const task = writeQueue.then(() => persist(snapshot));
    writeQueue = task.catch(() => {});
    return task;
  }

  async function update(mutator) {
    if (typeof mutator !== 'function') throw new TypeError('mutator must be a function');
    const task = writeQueue.then(async () => {
      if (!loaded) await load();
      const draft = clone(current);
      const result = await mutator(draft);
      const next = result === undefined ? draft : result;
      if (!validate(next)) throw new TypeError('Updated data does not pass validation');
      return persist(clone(next));
    });
    writeQueue = task.catch(() => {});
    return task;
  }

  async function get() {
    await writeQueue;
    if (!loaded) await load();
    return clone(current);
  }

  return Object.freeze({ load, save, update, get });
}

module.exports = { createJsonStore, isPlainObject };
