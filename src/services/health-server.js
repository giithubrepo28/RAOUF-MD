'use strict';

const http = require('node:http');

// Minimal health endpoint for hosts that require the process to bind a
// port (for example Render web services). Only started when a PORT is set;
// the bot itself never needs an HTTP server.
function startHealthServer(port, options = {}) {
  const host = typeof options.host === 'string' && options.host ? options.host : '0.0.0.0';
  const server = http.createServer((req, res) => {
    if (req.url === '/' || req.url === '/health') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('RAOUF-MD is running\n');
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found\n');
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve({
      server,
      port: server.address().port,
      close: () => new Promise(done => server.close(() => done()))
    }));
  });
}

module.exports = { startHealthServer };
