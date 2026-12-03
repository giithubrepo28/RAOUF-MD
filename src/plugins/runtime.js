'use strict';

const startedAt = Date.now();

function formatRuntime() {
  const totalSeconds = Math.floor((Date.now() - startedAt) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours + 'h ' + minutes + 'm ' + seconds + 's';
}

module.exports = {
  name: 'runtime',
  aliases: ['uptime'],
  description: 'Show core runtime',
  async execute() { return '⏱️ Core runtime: ' + formatRuntime(); }
};
