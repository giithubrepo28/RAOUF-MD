'use strict';

// Built-in plugins are explicitly listed: no remote or arbitrary code loading.
module.exports = [
  require('./menu'),
  require('./ping'),
  require('./info'),
  require('./owner'),
  require('./runtime'),
  require('./ai'),
  require('./ai-clear'),
  require('./download'),
  require('./quote'),
  require('./dice'),
  ...require('./sticker'),
  ...require('./remind'),
  require('./group-settings'),
  ...require('./warnings'),
  ...require('./group-admin'),
  ...require('./community'),
  ...require('./fun'),
  require('./calc'),
  require('./badword')
];
