'use strict';

const { createAiChatService } = require('./ai-chat-service');
const aiChat = createAiChatService();

module.exports = { sendAiMessage: aiChat.send, clearAiConversation: aiChat.clear, getAiChatStats: aiChat.getStats };
