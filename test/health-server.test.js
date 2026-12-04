'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { startHealthServer } = require('../src/services/health-server');

test('health server answers 200 on / and /health and 404 elsewhere', async () => {
  const { port, close } = await startHealthServer(0, { host: '127.0.0.1' });
  try {
    const root = await fetch('http://127.0.0.1:' + port + '/');
    assert.equal(root.status, 200);
    assert.match(await root.text(), /RAOUF-MD is running/);
    const health = await fetch('http://127.0.0.1:' + port + '/health');
    assert.equal(health.status, 200);
    const missing = await fetch('http://127.0.0.1:' + port + '/nope');
    assert.equal(missing.status, 404);
  } finally {
    await close();
  }
});

test('health server rejects a port that is already in use', async () => {
  const first = await startHealthServer(0, { host: '127.0.0.1' });
  try {
    await assert.rejects(startHealthServer(first.port, { host: '127.0.0.1' }));
  } finally {
    await first.close();
  }
});
