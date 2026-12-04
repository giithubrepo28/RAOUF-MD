'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createWhatsAppGroupAdapter } = require('../src/services/whatsapp-group-adapter');

function makeSocket(overrides = {}) {
  return {
    user: { id: 'bot@s.whatsapp.net' },
    groupMetadata: async () => ({ participants: [
      { id: 'bot@s.whatsapp.net', admin: 'admin' },
      { id: 'member@s.whatsapp.net', admin: null }
    ] }),
    groupParticipantsUpdate: async (...args) => { calls.push(args); return [{ status: '200' }]; },
    ...overrides
  };
}
let calls;

test('removes only the exact mentioned non-admin participant', async () => {
  calls = [];
  const adapter = createWhatsAppGroupAdapter();
  adapter.setSocket(makeSocket());
  await adapter.removeParticipant('123@g.us', 'member@s.whatsapp.net');
  assert.deepEqual(calls, [['123@g.us', ['member@s.whatsapp.net'], 'remove']]);
});

test('requires a connected socket and bot admin privileges', async () => {
  const adapter = createWhatsAppGroupAdapter();
  await assert.rejects(adapter.removeParticipant('123@g.us', 'member@s.whatsapp.net'), /not connected/i);
  adapter.setSocket(makeSocket({ groupMetadata: async () => ({ participants: [
    { id: 'bot@s.whatsapp.net', admin: null },
    { id: 'member@s.whatsapp.net', admin: null }
  ] }) }));
  await assert.rejects(adapter.removeParticipant('123@g.us', 'member@s.whatsapp.net'), /bot must be a group admin/i);
});

test('refuses missing members, group IDs as targets, and admin targets', async () => {
  const adapter = createWhatsAppGroupAdapter();
  adapter.setSocket(makeSocket({ groupMetadata: async () => ({ participants: [
    { id: 'bot@s.whatsapp.net', admin: 'admin' },
    { id: 'admin@s.whatsapp.net', admin: 'superadmin' }
  ] }) }));
  await assert.rejects(adapter.removeParticipant('123@g.us', 'missing@s.whatsapp.net'), /not in this group/i);
  await assert.rejects(adapter.removeParticipant('123@g.us', 'admin@s.whatsapp.net'), /another group admin/i);
  await assert.rejects(adapter.removeParticipant('123@g.us', '456@g.us'), /valid group ID/i);
});

test('clears the active socket on disconnect', () => {
  const adapter = createWhatsAppGroupAdapter();
  adapter.setSocket(makeSocket());
  assert.equal(adapter.isConnected(), true);
  adapter.clearSocket();
  assert.equal(adapter.isConnected(), false);
});
