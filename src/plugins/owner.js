'use strict';

const config = require('../config');

module.exports = {
  name: 'owner',
  description: 'Show configured owner label',
  async execute() {
    const count = Array.isArray(config.ownerNumbers) ? config.ownerNumbers.length : 0;
    if (count === 0) return '👑 ' + config.ownerName + '\nOwner contact details have not been configured.';
    return '👑 ' + config.ownerName + '\nOwner is configured (' + count + (count === 1 ? ' number' : ' numbers')
      + '). Contact details are private and are not shown here.';
  }
};
