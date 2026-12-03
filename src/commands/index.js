'use strict';

const { loadCommands } = require('../core/plugin-loader');
const plugins = require('../plugins');

module.exports = loadCommands(plugins);
