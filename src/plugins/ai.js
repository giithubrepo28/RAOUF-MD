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
      return error.message || 'AI service is temporarily unavailable.';
    }
  }
};
