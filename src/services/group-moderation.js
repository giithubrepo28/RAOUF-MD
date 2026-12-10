'use strict';

const { createSettingsStore } = require('../storage/settings-store');
const { createWarningStore } = require('./warning-store');
const { checkAntiLink, checkAntiCaps, createSpamGuard } = require('../core/moderation');

function createGroupModeration(options = {}) {
  const settings = options.settingsStore || createSettingsStore({
    filePath: options.filePath || process.env.BOT_SETTINGS_PATH
      || require('node:path').join(process.cwd(), 'data', 'settings.json')
  });
  const warnings = options.warningStore || createWarningStore({
    settingsStore: settings,
    maxWarnings: options.maxWarnings
  });
  const spamGuard = options.spamGuard || createSpamGuard(options.spamOptions);

  async function evaluate(message, context = {}) {
    if (!context.isGroup || typeof context.groupId !== 'string' || !context.groupId) {
      return { blocked: false, reason: 'not-group', warningCount: null };
    }
    if (typeof context.senderId !== 'string' || !context.senderId) {
      return { blocked: false, reason: 'missing-sender', warningCount: null };
    }

    const config = await settings.getGroup(context.groupId);
    const isAdmin = context.role === 'admin' || context.role === 'owner';
    let reason = null;
    const link = checkAntiLink(message, { enabled: config.antilink === true, allowAdmins: true, isAdmin });
    if (link.blocked) reason = link.reason;
    if (!reason && config.anticaps === true && !isAdmin) {
      const caps = checkAntiCaps(message, { enabled: true, threshold: 0.8, minLength: 12 });
      if (caps.blocked) reason = caps.reason;
    }
    if (!reason && !isAdmin && Array.isArray(config.badwords) && config.badwords.length) {
      const tokens = new Set(String(message || '').normalize('NFKC').toLocaleLowerCase().match(/[\\p{L}\\p{N}_]+/gu) || []);
      if (config.badwords.some(word => tokens.has(String(word).normalize('NFKC').toLocaleLowerCase()))) {
        reason = 'badword-detected';
      }
    }
    if (!reason && config.antispam === true && !isAdmin) {
      const spam = spamGuard.check(context.senderId, message, {
        maxMessages: config.spamMaxMessages,
        windowMs: Number.isFinite(config.spamWindowSeconds) ? config.spamWindowSeconds * 1000 : undefined,
        duplicateLimit: config.spamDuplicateLimit
      });
      if (!spam.allowed) reason = spam.reason === 'duplicate-message' ? 'duplicate-spam-detected' : 'spam-detected';
    }
    if (!reason) return { blocked: false, reason: 'clean', warningCount: null };
    const description = reason === 'link-detected'
      ? 'Automatic warning: link is not allowed'
      : reason === 'caps-detected'
        ? 'Automatic warning: excessive capital letters'
        : reason === 'badword-detected' ? 'Automatic warning: blocked word used'
          : reason === 'duplicate-spam-detected' ? 'Automatic warning: repeated message spam'
            : 'Automatic warning: message rate limit exceeded';
    const warningCount = await warnings.add(context.groupId, context.senderId, description);
    return { blocked: true, reason, warningCount };
  }
  return Object.freeze({ evaluate });
}

module.exports = { createGroupModeration };
