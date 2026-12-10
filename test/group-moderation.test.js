'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createSettingsStore } = require('../src/storage/settings-store');
const { createWarningStore } = require('../src/services/warning-store');
const { createGroupModeration } = require('../src/services/group-moderation');

test('group moderation applies configured anti-link and records a warning', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-mod-'));
  try {
    const filePath = path.join(directory, 'settings.json');
    const settings = createSettingsStore({ filePath });
    const warnings = createWarningStore({ settingsStore: settings });
    await settings.setGroup('g1', 'antilink', true);
    const moderation = createGroupModeration({ settingsStore: settings, warningStore: warnings });
    const result = await moderation.evaluate('https://example.com', {
      isGroup: true, groupId: 'g1', senderId: 'u1', role: 'user'
    });
    assert.deepEqual(
      { blocked: result.blocked, reason: result.reason, warningCount: result.warningCount },
      { blocked: true, reason: 'link-detected', warningCount: 1 }
    );
    assert.equal((await warnings.list('g1', 'u1')).length, 1);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('admins are exempt and private chats are not moderated', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-mod-admin-'));
  try {
    const settings = createSettingsStore({ filePath: path.join(directory, 'settings.json') });
    await settings.setGroup('g1', 'antilink', true);
    const moderation = createGroupModeration({ settingsStore: settings });
    const admin = await moderation.evaluate('https://example.com', {
      isGroup: true, groupId: 'g1', senderId: 'admin1', role: 'admin'
    });
    const privateChat = await moderation.evaluate('https://example.com', {
      isGroup: false, groupId: null, senderId: 'u1', role: 'user'
    });
    assert.equal(admin.blocked, false);
    assert.equal(privateChat.reason, 'not-group');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('anti-spam settings rate-limit repeated senders and record warnings', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-mod-spam-'));
  try {
    const settings = createSettingsStore({ filePath: path.join(directory, 'settings.json') });
    const warnings = createWarningStore({ settingsStore: settings });
    await settings.setGroup('g1', 'antispam', true);
    let time = 1000;
    const { createSpamGuard } = require('../src/core/moderation');
    const guard = createSpamGuard({ windowMs: 10000, maxMessages: 1, now: () => time });
    const moderation = createGroupModeration({ settingsStore: settings, warningStore: warnings, spamGuard: guard });
    const context = { isGroup: true, groupId: 'g1', senderId: 'u1', role: 'user' };
    assert.equal((await moderation.evaluate('hello', context)).blocked, false);
    time += 10;
    const blocked = await moderation.evaluate('again', context);
    assert.equal(blocked.reason, 'spam-detected');
    assert.equal(blocked.warningCount, 1);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('custom blocked words match whole Unicode words and exempt admins', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-mod-words-'));
  try {
    const settings = createSettingsStore({ filePath: path.join(directory, 'settings.json') });
    await settings.setGroup('g1', 'badwords', ['badword', 'café']);
    const moderation = createGroupModeration({ settingsStore: settings });
    const context = { isGroup: true, groupId: 'g1', senderId: 'u1', role: 'user' };
    assert.equal((await moderation.evaluate('That BADWORD is not allowed', context)).reason, 'badword-detected');
    assert.equal((await moderation.evaluate('This word is notbadwordish', { ...context, senderId: 'u2' })).blocked, false);
    assert.equal((await moderation.evaluate('CAFÉ', { ...context, senderId: 'u3' })).reason, 'badword-detected');
    assert.equal((await moderation.evaluate('BADWORD', { ...context, role: 'admin', senderId: 'admin' })).blocked, false);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('anti-caps blocks excessive uppercase messages only when enabled', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-mod-caps-'));
  try {
    const settings = createSettingsStore({ filePath: path.join(directory, 'settings.json') });
    await settings.setGroup('g1', 'anticaps', true);
    const warnings = createWarningStore({ settingsStore: settings });
    const moderation = createGroupModeration({ settingsStore: settings, warningStore: warnings });
    const context = { isGroup: true, groupId: 'g1', senderId: 'u1', role: 'user' };
    const blocked = await moderation.evaluate('THIS MESSAGE IS ALL UPPERCASE NOW', context);
    assert.equal(blocked.blocked, true);
    assert.equal(blocked.reason, 'caps-detected');
    assert.equal(blocked.warningCount, 1);
    const normal = await moderation.evaluate('This is a normal message', { ...context, senderId: 'u2' });
    assert.equal(normal.blocked, false);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('anti-spam blocks repeated messages and supports group-specific limits', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'raouf-md-duplicate-spam-'));
  try {
    const settings = createSettingsStore({ filePath: path.join(directory, 'settings.json') });
    const warnings = createWarningStore({ settingsStore: settings });
    await settings.setGroup('g1', 'antispam', true);
    await settings.setGroup('g1', 'spamDuplicateLimit', 2);
    await settings.setGroup('g1', 'spamMaxMessages', 10);
    const moderation = createGroupModeration({ settingsStore: settings, warningStore: warnings });
    const context = { isGroup: true, groupId: 'g1', senderId: 'u1', role: 'user' };
    assert.equal((await moderation.evaluate('Same message', context)).blocked, false);
    const duplicate = await moderation.evaluate('same MESSAGE', context);
    assert.equal(duplicate.blocked, true);
    assert.equal(duplicate.reason, 'duplicate-spam-detected');
    assert.equal(duplicate.warningCount, 1);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
