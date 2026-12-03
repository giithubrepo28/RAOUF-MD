'use strict';

const config = require('../config');

module.exports = {
  name: 'owner',
  description: 'Show configured owner label',
  async execute() { return '👑 ' + config.ownerName + '\nOwner contact details have not been configured.'; }
};
