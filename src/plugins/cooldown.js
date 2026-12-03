'use strict';

const { createCooldownStore } = require('../core/cooldown');
const store = createCooldownStore({ durationMs: 3000, maxEntries: 5000 });

module.exports = { createCooldownStore };
