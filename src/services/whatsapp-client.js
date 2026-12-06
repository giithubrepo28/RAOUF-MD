'use strict';

const path = require('node:path');
const { createWhatsAppBridge } = require('./whatsapp-bridge');
const { normalizeJid } = require('../core/util');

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
  // Short-lived group metadata cache (M7): one moderation command used to
  // trigger up to 3 metadata fetches. Entries expire after 60 s and are
  // dropped for a group when its participants change.
  const metadataCache = new Map();
  const METADATA_TTL_MS = 60000;
  const ownerJid = options.ownerJid ? normalizeJid(options.ownerJid) : null;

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

  async function getGroupMetadata(chatId) {
    if (!socket || typeof socket.groupMetadata !== 'function') {
      throw new Error('WhatsApp is not connected.');
    }
    const cached = metadataCache.get(chatId);
    if (cached && cached.expiresAt > Date.now()) return cached.metadata;
    const metadata = await socket.groupMetadata(chatId);
    metadataCache.set(chatId, { metadata, expiresAt: Date.now() + METADATA_TTL_MS });
    return metadata;
  }

  async function resolveRole({ chatId, senderId, isGroup }) {
    if (ownerJid && senderId && normalizeJid(senderId) === ownerJid) return 'owner';
    if (!isGroup || !socket || typeof socket.groupMetadata !== 'function') return 'user';
    try {
      const metadata = await getGroupMetadata(chatId);
      const member = metadata?.participants?.find(participant =>
        participant.id === senderId || participant.jid === senderId);
      if (member?.admin === 'superadmin') return 'superadmin';
      if (member?.admin === 'admin') return 'admin';
    } catch (error) {
      reportError(error);
    }
    return 'user';
  }

  async function resolveMentionedRole({ chatId, mentionedUserId, isGroup }) {
    if (!isGroup || !socket || typeof socket.groupMetadata !== 'function') return 'user';
    try {
      const metadata = await getGroupMetadata(chatId);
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
      if (options.moderationAdapter && typeof options.moderationAdapter.setMetadataFetcher === 'function') {
        options.moderationAdapter.setMetadataFetcher(getGroupMetadata);
      }
      disconnectReason = baileys.DisconnectReason || {};

      bridge = createWhatsAppBridge({
        socket: nextSocket,
        prefix,
        handleCommand: options.handleCommand,
        resolveRole,
        resolveMentionedRole,
        onGroupParticipantsUpdate: update => {
          // Membership changed: drop this group's cached metadata so the
          // next command re-reads it. Identical on the #5 branch (which
          // adds the passthrough) so the two versions merge cleanly.
          if (update && typeof update.id === 'string') metadataCache.delete(update.id);
          if (typeof options.onGroupParticipantsUpdate === 'function') {
            return options.onGroupParticipantsUpdate(update);
          }
          return undefined;
        },
        onQr: qr => {
          try {
            const terminalQr = loadQr();
            if (terminalQr && typeof terminalQr.generate === 'function') {
              terminalQr.generate(qr, { small: true });
            }
          } catch (error) {
            reportError(error);
            // Never hand the QR itself (a login credential) to status
            // listeners — only a flag. The QR is rendered to the terminal.
            reportStatus('qr-ready', { qrAvailable: true });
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
            metadataCache.clear();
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
      // Do NOT rethrow: start() awaits connect(), and index.js exits the
      // process on a thrown error — which would kill the reconnect timer
      // that was just scheduled. Report and stay alive to retry.
      reportError(error);
      reportStatus('connection-error');
      scheduleReconnect();
      return null;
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
