'use strict';

const { createSettingsStore } = require('../storage/settings-store');
const { createWarningStore } = require('./warning-store');
const { checkAntiLink, createSpamGuard } = require('../core/moderation');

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

    const link = checkAntiLink(message, {
      enabled: config.antilink === true,
      allowAdmins: true,
      isAdmin
    });
    if (link.blocked) reason = link.reason;

    if (!reason && config.antispam === true && !isAdmin) {
      // Key by group AND sender: the same person spamming in two groups
      // must not share one rate-limit budget.
      const spam = spamGuard.check(JSON.stringify([context.groupId, context.senderId]));
      if (!spam.allowed) reason = 'spam-detected';
    }

    if (!reason) return { blocked: false, reason: 'clean', warningCount: null };

    const warningCount = await warnings.add(
      context.groupId,
      context.senderId,
      reason === 'link-detected' ? 'Automatic warning: link is not allowed' : 'Automatic warning: message rate limit exceeded'
    );
    return { blocked: true, reason, warningCount };
  }

  return Object.freeze({ evaluate });
}

module.exports = { createGroupModeration };
