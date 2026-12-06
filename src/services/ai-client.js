'use strict';

function getAiSettings(env = process.env) {
  return {
    endpoint: env.AI_API_URL || '',
    apiKey: env.AI_API_KEY || '',
    model: env.AI_MODEL || ''
  };
}

function validateEndpoint(endpoint) {
  let url;
  try { url = new URL(endpoint); } catch { throw new Error('AI_API_URL must be a valid URL.'); }
  const localHost = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(localHost && url.protocol === 'http:')) {
    throw new Error('AI_API_URL must use HTTPS (HTTP is allowed only for localhost).');
  }
  return url.toString().replace(/\/$/, '');
}

const VALID_ROLES = ['system', 'user', 'assistant'];

// Accepts a plain string (legacy: one user message) or a messages array
// [{ role, content }]. The 4000-character limit applies to user/assistant
// turn content; the fixed system instruction is not counted against it.
function normalizeMessages(prompt) {
  if (typeof prompt === 'string') {
    if (!prompt.trim()) throw new Error('Please provide a message for the AI.');
    if (prompt.length > 4000) throw new Error('AI prompt is too long. Please keep it under 4000 characters.');
    return [{ role: 'user', content: prompt.trim() }];
  }
  if (!Array.isArray(prompt) || !prompt.length) {
    throw new Error('Please provide a message for the AI.');
  }
  let turnsLength = 0;
  const messages = prompt.map(item => {
    if (!item || typeof item !== 'object' || !VALID_ROLES.includes(item.role)
      || typeof item.content !== 'string' || !item.content.trim()) {
      throw new Error('AI messages must have a valid role and non-empty text content.');
    }
    if (item.role !== 'system') turnsLength += item.content.length;
    return { role: item.role, content: item.content };
  });
  if (turnsLength > 4000) throw new Error('AI prompt is too long. Please keep it under 4000 characters.');
  return messages;
}

async function askAi(prompt, options = {}) {
  const messages = normalizeMessages(prompt);
  const settings = getAiSettings(options.env);
  if (!settings.endpoint || !settings.apiKey || !settings.model) {
    throw new Error('AI is not configured. Set AI_API_URL, AI_API_KEY, and AI_MODEL in your private environment.');
  }
  const endpoint = validateEndpoint(settings.endpoint);
  const fetchImpl = options.fetch || globalThis.fetch;
  if (typeof fetchImpl !== 'function') throw new Error('This Node.js version does not provide fetch.');
  const controller = new AbortController();
  const timeoutMs = Number.isInteger(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : 30000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(endpoint + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + settings.apiKey },
      body: JSON.stringify({ model: settings.model, messages, temperature: 0.7 }),
      signal: controller.signal
    });
    if (!response.ok) throw new Error('AI provider returned HTTP ' + response.status + '.');
    const data = await response.json();
    const answer = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (typeof answer !== 'string' || !answer.trim()) throw new Error('AI provider returned an empty response.');
    return answer.trim();
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('AI request timed out. Please try again.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { askAi, getAiSettings, validateEndpoint };
