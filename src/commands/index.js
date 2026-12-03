'use strict';

const config = require('../config');
const startedAt = Date.now();

function formatRuntime() {
  const totalSeconds = Math.floor((Date.now() - startedAt) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours}h ${minutes}m ${seconds}s`;
}

const commands = {
  menu: {
    aliases: ['help'],
    description: 'Show the command list',
    async execute() {
      const lines = [
        `╭───「 ${config.name} 」───╮`,
        ...Object.entries(commands).map(([name, command]) =>
          `│ ${config.prefix}${name.padEnd(9)} - ${command.description}`
        ),
        '╰────────────────────────╯'
      ];
      return lines.join('\n');
    }
  },
  ping: {
    description: 'Check bot status',
    async execute() {
      return '🏓 RAOUF-MD core is responding!';
    }
  },
  info: {
    description: 'Show bot information',
    async execute() {
      return `🤖 ${config.name}\nVersion: ${config.version}\nMode: Offline development core`;
    }
  },
  owner: {
    description: 'Show configured owner label',
    async execute() {
      return `👑 ${config.ownerName}\nOwner contact details have not been configured.`;
    }
  },
  runtime: {
    aliases: ['uptime'],
    description: 'Show core runtime',
    async execute() {
      return `⏱️ Core runtime: ${formatRuntime()}`;
    }
  }
};

module.exports = commands;
