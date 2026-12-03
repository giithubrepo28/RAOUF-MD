'use strict';

const config = require('../config');
const startedAt = Date.now();

module.exports = {
  menu: {
    description: 'Show the command list',
    async execute() {
      return [
        `╭───「 ${config.name} 」───╮`,
        '│ .menu     - Show commands',
        '│ .ping     - Check bot status',
        '│ .info     - Bot information',
        '│ .runtime  - Show core runtime',
        '╰────────────────────╯'
      ].join('\n');
    }
  },
  ping: { description: 'Check bot status', async execute() { return '🏓 RAOUF-MD core is responding!'; } },
  info: {
    description: 'Show bot information',
    async execute() { return `🤖 ${config.name}\nVersion: ${config.version}\nMode: Offline development core`; }
  },
  runtime: {
    description: 'Show core runtime',
    async execute() {
      const totalSeconds = Math.floor((Date.now() - startedAt) / 1000);
      const hours = Math.floor(totalSeconds / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      return `⏱️ Core runtime: ${hours}h ${minutes}m ${seconds}s`;
    }
  }
};
