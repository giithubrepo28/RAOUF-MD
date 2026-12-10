'use strict';

const path = require('node:path');
const { createJsonStore } = require('../storage/json-store');

const MAX_REPORTS = 100;
const DEFAULT_DATA = Object.freeze({ schemaVersion: 1, afk: {}, reports: [], nextReportId: 1 });

function validData(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && value.schemaVersion === 1
    && value.afk !== null && typeof value.afk === 'object' && !Array.isArray(value.afk)
    && Array.isArray(value.reports)
    && Number.isSafeInteger(value.nextReportId) && value.nextReportId > 0;
}

function createCommunityStore(options = {}) {
  const store = createJsonStore({
    filePath: options.filePath || process.env.BOT_COMMUNITY_PATH
      || path.join(process.cwd(), 'data', 'community.json'),
    defaults: DEFAULT_DATA,
    validate: validData
  });

  function afkKey(chatId, senderId) {
    return String(chatId) + ':' + String(senderId);
  }

  return Object.freeze({
    async setAfk(chatId, senderId, reason, since = Date.now()) {
      const key = afkKey(chatId, senderId);
      await store.update(data => {
        data.afk[key] = { chatId: String(chatId), senderId: String(senderId), reason, since };
      });
      return true;
    },
    async clearAfk(chatId, senderId) {
      let removed = false;
      await store.update(data => {
        const key = afkKey(chatId, senderId);
        removed = Object.prototype.hasOwnProperty.call(data.afk, key);
        delete data.afk[key];
      });
      return removed;
    },
    async getAfk(chatId, senderId) {
      const data = await store.get();
      return data.afk[afkKey(chatId, senderId)] || null;
    },
    async addReport(report) {
      let created;
      await store.update(data => {
        created = {
          id: data.nextReportId++,
          chatId: String(report.chatId),
          senderId: String(report.senderId),
          message: report.message,
          createdAt: report.createdAt || new Date().toISOString()
        };
        data.reports.push(created);
        if (data.reports.length > MAX_REPORTS) data.reports.splice(0, data.reports.length - MAX_REPORTS);
      });
      return created;
    },
    async listReports() {
      const data = await store.get();
      return data.reports.slice().sort((a, b) => a.id - b.id);
    }
  });
}

let defaultStore;
function getDefaultCommunityStore() {
  if (!defaultStore) defaultStore = createCommunityStore();
  return defaultStore;
}

module.exports = { createCommunityStore, getDefaultCommunityStore, MAX_REPORTS, validData };
