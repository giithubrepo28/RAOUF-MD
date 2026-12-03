'use strict';

const config = require('../config');

module.exports = {
  name: 'info',
  description: 'Show bot information',
  async execute() { return '🤖 ' + config.name + '\nVersion: ' + config.version + '\nMode: Offline development core'; }
};
