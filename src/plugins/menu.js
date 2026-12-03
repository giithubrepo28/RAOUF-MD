'use strict';

const config = require('../config');

module.exports = {
  name: 'menu',
  aliases: ['help'],
  description: 'Show the command list',
  async execute({ commands }) {
    const lines = [
      '╭───「 ' + config.name + ' 」───╮',
      ...Object.entries(commands).map(([name, command]) => '│ ' + config.prefix + name.padEnd(9) + ' - ' + command.description),
      '╰────────────────────────╯'
    ];
    return lines.join('\n');
  }
};
