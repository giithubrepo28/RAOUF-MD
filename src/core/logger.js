'use strict';

const DEFAULT_LEVELS = Object.freeze({ debug: 10, info: 20, warn: 30, error: 40, silent: 99 });

function normalizeSecrets(secrets) {
  if (!Array.isArray(secrets)) return [];
  return secrets.filter(value => typeof value === 'string' && value.length >= 3);
}

function redactText(value, secrets = []) {
  let output = String(value);
  for (const secret of normalizeSecrets(secrets)) {
    output = output.split(secret).join('[REDACTED]');
  }
  return output;
}

function safeSerialize(value, secrets = [], seen = new WeakSet()) {
  const safeSecrets = normalizeSecrets(secrets);
  if (typeof value === 'string') return redactText(value, safeSecrets);
  if (value instanceof Error) {
    return {
      name: redactText(value.name, safeSecrets),
      message: redactText(value.message, safeSecrets),
      stack: value.stack ? redactText(value.stack, safeSecrets) : undefined
    };
  }
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  if (Array.isArray(value)) {
    const items = value.map(item => safeSerialize(item, safeSecrets, seen));
    // Only ancestors count as circular: release this object once its own
    // branch is done, so the same object in a sibling branch is not falsely
    // reported as circular.
    seen.delete(value);
    return items;
  }
  const result = {};
  for (const [key, item] of Object.entries(value)) {
    if (/^(authorization|cookie|password|token|api[_-]?key|secret)$/i.test(key)) {
      result[key] = '[REDACTED]';
    } else {
      result[key] = safeSerialize(item, safeSecrets, seen);
    }
  }
  seen.delete(value);
  return result;
}

function createLogger(options = {}) {
  const level = options.level || 'info';
  if (!Object.prototype.hasOwnProperty.call(DEFAULT_LEVELS, level)) {
    throw new TypeError('Logger level must be debug, info, warn, error, or silent.');
  }
  const sink = options.sink || console;
  const secrets = normalizeSecrets(options.secrets);
  const now = typeof options.now === 'function' ? options.now : () => new Date();
  const methods = { debug: 'log', info: 'log', warn: 'warn', error: 'error' };

  function write(method, args) {
    if (DEFAULT_LEVELS[method] < DEFAULT_LEVELS[level]) return;
    const output = args.map(value => safeSerialize(value, secrets));
    const writer = typeof sink[methods[method]] === 'function'
      ? sink[methods[method]].bind(sink)
      : (typeof sink.log === 'function' ? sink.log.bind(sink) : null);
    if (!writer) return;
    let timestamp;
    try { timestamp = now().toISOString(); } catch { timestamp = new Date().toISOString(); }
    writer(`[${timestamp}] [${method.toUpperCase()}]`, ...output);
  }

  return Object.freeze({
    debug: (...args) => write('debug', args),
    info: (...args) => write('info', args),
    warn: (...args) => write('warn', args),
    error: (...args) => write('error', args)
  });
}

module.exports = { createLogger, safeSerialize, redactText };
