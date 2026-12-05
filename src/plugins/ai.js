'use strict';

const { sendAiMessage } = require('../services/ai-chat-runtime');

module.exports = {
  name: 'ai',
  aliases: ['ask'],
  description: 'Chat with the configured AI assistant',
  cooldownMs: 3000,
  async execute(context) {
    const message = context.args?.join(' ') || '';
    if (!message.trim()) return 'Usage: .ai your question\nUse .aiclear to clear this chat context.';
    const conversationId = context.isGroup && context.groupId
      ? 'group:' + context.groupId + ':user:' + (context.senderId || 'unknown')
      : 'private:' + (context.senderId || 'unknown');
    try {
      return await sendAiMessage(conversationId, message);
    } catch (error) {
      const safeMessages = [
        'AI is not configured. Set AI_API_URL, AI_API_KEY, and AI_MODEL in your private environment.',
        'Please provide a message for the AI.',
        'AI request timed out. Please try again.',
        'AI prompt is too long. Please keep it under 4000 characters.'
      ];
      return safeMessages.includes(error.message) ? error.message : 'AI service is unavailable right now. Check your provider settings and try again.';
    }
  }
};
