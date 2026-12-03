'use strict';

const { createJsonStore, isPlainObject } = require('./json-store');
const { createSettingsStore, DEFAULT_SETTINGS, isSettings } = require('./settings-store');

module.exports = {
  createJsonStore,
  isPlainObject,
  createSettingsStore,
  DEFAULT_SETTINGS,
  isSettings
};
