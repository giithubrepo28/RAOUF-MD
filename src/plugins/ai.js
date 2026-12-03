'use strict';

const { askAi } = require('../services/ai-client');

module.exports = {
  name: 'ai',
  aliases: ['ask'],
  description: 'Ask the configured AI assistant',
  async execute({ args }) {
    if (!args.length) return 'Usage: .ai your question';
    try {
      return await askAi(args.join(' '));
    } catch (error) {
      const safeMessages = [
        'AI is not configured. Set AI_API_URL, AI_API_KEY, and AI_MODEL in your private environment.',
        'Please provide a message for the AI.',
        'AI request timed out. Please try again.'
      ];
      return safeMessages.includes(error.message) ? error.message : 'AI service is unavailable right now. Check your provider settings and try again.';
    }
  }
};
