'use strict';

const { createJsonStore, isPlainObject } = require('./json-store');

const DEFAULT_SETTINGS = Object.freeze({ schemaVersion: 1, users: {}, groups: {} });

function isSettings(value) {
  return isPlainObject(value) && value.schemaVersion === 1
    && isPlainObject(value.users) && isPlainObject(value.groups);
}

function validId(id) {
  return typeof id === 'string' && id.length > 0 && id.length <= 160
    && !['__proto__', 'prototype', 'constructor'].includes(id);
}

function createSettingsStore(options = {}) {
  const store = createJsonStore({
    filePath: options.filePath,
    defaults: DEFAULT_SETTINGS,
    validate: isSettings
  });

  async function set(scope, id, key, value) {
    if (!validId(id) || typeof key !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)
      || ['__proto__', 'prototype', 'constructor'].includes(key)) {
      throw new TypeError('Invalid setting key or ID');
    }
    await store.update(data => {
      data[scope][id] ||= {};
      data[scope][id][key] = value;
    });
    return get(scope, id);
  }

  async function get(scope, id) {
    if (!validId(id)) throw new TypeError('Invalid ID');
    const data = await store.get();
    return data[scope][id] || {};
  }

  return Object.freeze({
    load: () => store.load(),
    get: () => store.get(),
    getUser: id => get('users', id),
    setUser: (id, key, value) => set('users', id, key, value),
    getGroup: id => get('groups', id),
    setGroup: (id, key, value) => set('groups', id, key, value)
  });
}

module.exports = { createSettingsStore, DEFAULT_SETTINGS, isSettings };
