'use strict';

const { createSettingsStore } = require('../storage/settings-store');
const path = require('node:path');

function createGroupWelcome(options = {}) {
  const settings = options.settingsStore || createSettingsStore({
    filePath: options.filePath || process.env.BOT_SETTINGS_PATH || path.join(process.cwd(), 'data', 'settings.json')
  });
  const sendMessage = options.sendMessage;
  if (typeof sendMessage !== 'function') throw new TypeError('sendMessage must be a function.');

  async function handleParticipantUpdate(update = {}, deliver = sendMessage) {
    if (!['add', 'remove', 'leave'].includes(update.action)
      || typeof update.id !== 'string' || !update.id.endsWith('@g.us')
      || !Array.isArray(update.participants)) return { sent: 0, skipped: 0 };
    const config = await settings.getGroup(update.id);
    const isWelcome = update.action === 'add';
    const enabled = isWelcome ? config.welcome === true : config.goodbye === true;
    if (!enabled) return { sent: 0, skipped: update.participants.length };
    let sent = 0;
    let skipped = 0;
    for (const participant of update.participants) {
      if (typeof participant !== 'string' || !participant || participant.length > 160) { skipped += 1; continue; }
      const text = isWelcome
        ? '👋 Welcome @' + participant.split('@')[0] + '! Group mein khush aamdeed.'
        : '👋 @' + participant.split('@')[0] + ' group se chalay gaye.';
      try {
        await deliver(update.id, { text, mentions: [participant] });
        sent += 1;
      } catch {
        skipped += 1;
      }
    }
    return { sent, skipped };
  }
  return Object.freeze({ handleParticipantUpdate });
}

module.exports = { createGroupWelcome };
