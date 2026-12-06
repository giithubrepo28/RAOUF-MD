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

test('recognizes the bot as admin when its JID carries a device suffix', async () => {
  calls = [];
  const adapter = createWhatsAppGroupAdapter();
  adapter.setSocket(makeSocket({
    user: { id: '923000000000:12@s.whatsapp.net' },
    groupMetadata: async () => ({ participants: [
      { id: '923000000000@s.whatsapp.net', admin: 'admin' },
      { id: 'member@s.whatsapp.net', admin: null }
    ] })
  }));
  await adapter.removeParticipant('123@g.us', 'member@s.whatsapp.net');
  assert.deepEqual(calls, [['123@g.us', ['member@s.whatsapp.net'], 'remove']]);
});

test('refuses to target the bot itself, even with a device suffix', async () => {
  const adapter = createWhatsAppGroupAdapter();
  adapter.setSocket(makeSocket({ user: { id: 'bot:5@s.whatsapp.net' } }));
  await assert.rejects(adapter.removeParticipant('123@g.us', 'bot@s.whatsapp.net'), /valid group ID/i);
  await assert.rejects(adapter.removeParticipant('123@g.us', 'bot:5@s.whatsapp.net'), /valid group ID/i);
});

test('uses the shared metadata fetcher when one is set', async () => {
  calls = [];
  const adapter = createWhatsAppGroupAdapter();
  let fetcherCalls = 0;
  adapter.setMetadataFetcher(async () => {
    fetcherCalls += 1;
    return { participants: [
      { id: 'bot@s.whatsapp.net', admin: 'admin' },
      { id: 'member@s.whatsapp.net', admin: null }
    ] };
  });
  adapter.setSocket(makeSocket({
    groupMetadata: async () => { throw new Error('socket metadata must not be called'); }
  }));
  await adapter.removeParticipant('123@g.us', 'member@s.whatsapp.net');
  assert.equal(fetcherCalls, 1);
  assert.deepEqual(calls, [['123@g.us', ['member@s.whatsapp.net'], 'remove']]);
  adapter.clearSocket();
  await assert.rejects(adapter.removeParticipant('123@g.us', 'member@s.whatsapp.net'), /not connected/i);
});
