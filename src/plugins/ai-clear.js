'use strict';

const { clearAiConversation } = require('../services/ai-chat-runtime');

module.exports = {
  name: 'aiclear',
  aliases: ['clearai'],
  description: 'Clear your AI conversation context',
  cooldownMs: 1500,
  async execute(context) {
    const conversationId = context.isGroup && context.groupId
      ? 'group:' + context.groupId + ':user:' + (context.senderId || 'unknown')
      : 'private:' + (context.senderId || 'unknown');
    clearAiConversation(conversationId);
    return 'Your AI conversation context has been cleared.';
  }
};
