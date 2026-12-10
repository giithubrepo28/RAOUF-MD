'use strict';

const path = require('node:path');
const { createWhatsAppBridge } = require('./whatsapp-bridge');
const { isOwnerNumber } = require('../core/permissions');
const { MAX_STICKER_INPUT_BYTES } = require('./sticker');

function defaultLoadBaileys() {
  return import('@whiskeysockets/baileys');
}

function defaultLoadQr() {
  return require('qrcode-terminal');
}

function createWhatsAppClient(options = {}) {
  if (typeof options.handleCommand !== 'function') {
    throw new TypeError('handleCommand must be a function.');
  }

  const authDir = path.resolve(options.authDir || process.env.BOT_WHATSAPP_AUTH_DIR
    || path.join(process.cwd(), 'auth_info'));
  const prefix = options.prefix || '.';
  const loadBaileys = options.loadBaileys || defaultLoadBaileys;
  const loadQr = options.loadQr || defaultLoadQr;
  const onStatus = typeof options.onStatus === 'function' ? options.onStatus : () => {};
  const onError = typeof options.onError === 'function' ? options.onError : () => {};
  const reconnectDelayMs = Number.isInteger(options.reconnectDelayMs)
    ? Math.max(1000, Math.min(options.reconnectDelayMs, 60000)) : 5000;
  const schedule = options.setTimeout || setTimeout;
  const cancel = options.clearTimeout || clearTimeout;

  let running = false;
  let socket = null;
  let bridge = null;
  let reconnectTimer = null;
  let connecting = null;
  let authState = null;
  let saveCredentials = null;
  let disconnectReason = null;

  function reportError(error) {
    try { onError(error); } catch { /* Observability must not crash the client. */ }
  }

  function reportStatus(status, details = {}) {
    try { onStatus({ status, ...details }); } catch (error) { reportError(error); }
  }

  function scheduleReconnect() {
    if (!running || reconnectTimer) return;
    reconnectTimer = schedule(() => {
      reconnectTimer = null;
      connect().catch(reportError);
    }, reconnectDelayMs);
  }

  async function resolveRole({ chatId, senderId, isGroup }) {
    if (options.ownerJid && senderId === options.ownerJid) return 'owner';
    if (isOwnerNumber(senderId, options.ownerNumbers)) return 'owner';
    if (!isGroup || !socket || typeof socket.groupMetadata !== 'function') return 'user';
    try {
      const metadata = await socket.groupMetadata(chatId);
      const member = metadata?.participants?.find(participant =>
        participant.id === senderId || participant.jid === senderId);
      if (member?.admin === 'superadmin') return 'superadmin';
      if (member?.admin === 'admin') return 'admin';
    } catch (error) {
      reportError(error);
    }
    return 'user';
  }

  async function resolveGroupMetadata({ chatId, isGroup = true }) {
    if (!isGroup || !socket || typeof socket.groupMetadata !== 'function') return null;
    try { return await socket.groupMetadata(chatId); }
    catch (error) { reportError(error); return null; }
  }

  async function resolveMentionedRole({ chatId, mentionedUserId, isGroup }) {
    if (isOwnerNumber(mentionedUserId, options.ownerNumbers)) return 'owner';
    if (!isGroup || !socket || typeof socket.groupMetadata !== 'function') return 'user';
    try {
      const metadata = await socket.groupMetadata(chatId);
      const member = metadata?.participants?.find(participant =>
        participant.id === mentionedUserId || participant.jid === mentionedUserId);
      if (member?.admin === 'superadmin') return 'superadmin';
      if (member?.admin === 'admin') return 'admin';
    } catch (error) {
      reportError(error);
    }
    return 'user';
  }

  async function connect() {
    if (!running) return null;
    if (connecting) return connecting;

    connecting = (async () => {
      const baileys = await loadBaileys();
      if (!running) return null;
      const makeWASocket = baileys.default || baileys.makeWASocket;
      if (typeof makeWASocket !== 'function' || typeof baileys.useMultiFileAuthState !== 'function') {
        throw new Error('Installed Baileys package does not expose the expected socket and auth APIs.');
      }

      const auth = await baileys.useMultiFileAuthState(authDir);
      authState = auth.state;
      saveCredentials = auth.saveCreds;
      const nextSocket = makeWASocket({
        auth: authState,
        printQRInTerminal: false,
        markOnlineOnConnect: false,
        syncFullHistory: false,
        ...(options.socketConfig || {})
      });
      socket = nextSocket;
      if (options.moderationAdapter && typeof options.moderationAdapter.setSocket === 'function') {
        options.moderationAdapter.setSocket(nextSocket);
      }
      disconnectReason = baileys.DisconnectReason || {};

      // Download a quoted or directly sent image so media commands
      // (.sticker, .toimg) can use it. Injectable for tests; otherwise the
      // Baileys helper. A silent logger stub is enough here — download
      // failures are reported through onError and resolve to null.
      const downloadMediaMessage = typeof options.downloadMediaMessage === 'function'
        ? options.downloadMediaMessage
        : (typeof baileys.downloadMediaMessage === 'function' ? baileys.downloadMediaMessage : null);
      const silentLogger = {};
      for (const level of ['trace', 'debug', 'info', 'warn', 'error', 'fatal']) silentLogger[level] = () => {};
      silentLogger.child = () => silentLogger;
      const resolveMedia = async ({ message }) => {
        if (typeof downloadMediaMessage !== 'function') return null;
        try {
          const buffer = await downloadMediaMessage(message, 'buffer', {}, {
            logger: silentLogger,
            reuploadRequest: typeof nextSocket.updateMediaMessage === 'function'
              ? nextSocket.updateMediaMessage.bind(nextSocket) : undefined
          });
          if (!Buffer.isBuffer(buffer) || buffer.length === 0
            || buffer.length > MAX_STICKER_INPUT_BYTES) return null;
          return buffer;
        } catch (error) {
          reportError(error);
          return null;
        }
      };

      bridge = createWhatsAppBridge({
        socket: nextSocket,
        prefix,
        handleCommand: options.handleCommand,
        resolveRole,
        resolveMentionedRole,
        resolveMedia,
        resolveGroupMetadata,
        reminderService: options.reminderService || null,
        communityStore: options.communityStore || null,
        groupModeration: options.groupModeration || null,
        onGroupParticipantsUpdate: options.onGroupParticipantsUpdate,
        onQr: qr => {
          try {
            const terminalQr = loadQr();
            if (terminalQr && typeof terminalQr.generate === 'function') {
              terminalQr.generate(qr, { small: true });
            }
          } catch (error) {
            reportError(error);
            reportStatus('qr-ready', { qr });
          }
          reportStatus('qr-ready');
        },
        onConnectionUpdate: update => {
          if (update.connection === 'open') {
            reportStatus('connected', { user: nextSocket.user?.id || null });
          }
          if (update.connection === 'close') {
            const statusCode = update.lastDisconnect?.error?.output?.statusCode
              ?? update.lastDisconnect?.error?.statusCode;
            bridge?.stop();
            if (socket === nextSocket) socket = null;
            if (options.moderationAdapter && typeof options.moderationAdapter.clearSocket === 'function') {
              options.moderationAdapter.clearSocket();
            }
            if (statusCode === disconnectReason.loggedOut) {
              running = false;
              reportStatus('logged-out');
            } else {
              reportStatus('disconnected', { willReconnect: running });
              scheduleReconnect();
            }
          }
        },
        onError: reportError
      });

      if (typeof nextSocket.ev?.on !== 'function') {
        throw new Error('Baileys socket did not expose its event emitter.');
      }
      nextSocket.ev.on('creds.update', saveCredentials);
      bridge.start();
      reportStatus('connecting');
      return nextSocket;
    })();

    try {
      return await connecting;
    } catch (error) {
      reportError(error);
      reportStatus('connection-error');
      scheduleReconnect();
      throw error;
    } finally {
      connecting = null;
    }
  }

  async function start() {
    if (running) return false;
    running = true;
    await connect();
    return true;
  }

  async function stop() {
    if (!running && !socket && !reconnectTimer) return false;
    running = false;
    if (reconnectTimer) {
      cancel(reconnectTimer);
      reconnectTimer = null;
    }
    if (bridge) {
      bridge.stop();
      bridge = null;
    }
    const current = socket;
    socket = null;
    if (options.moderationAdapter && typeof options.moderationAdapter.clearSocket === 'function') {
      options.moderationAdapter.clearSocket();
    }
    if (current && typeof current.end === 'function') {
      try { current.end(new Error('RAOUF-MD client stopped.')); } catch (error) { reportError(error); }
    }
    reportStatus('stopped');
    return true;
  }

  return Object.freeze({
    start,
    stop,
    getStatus: () => ({
      running,
      connected: Boolean(socket?.user),
      authDir
    })
  });
}

module.exports = { createWhatsAppClient };
