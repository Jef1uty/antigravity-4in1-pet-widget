'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const PLUGIN_DIR = path.resolve(__dirname, '..', '..');
const { readAntigravityQuota } = require(path.join(PLUGIN_DIR, 'src', 'quota_engine.cjs'));
const RUNTIME_PTR = path.join(PLUGIN_DIR, 'runtime_server.json');

let cachedQuota = {
  ok: false,
  text: '',
  low: false,
  bars: [],
  note: '正在等待查询 Antigravity 额度...',
  ts: 0
};

async function refresh() {
  try {
    cachedQuota = await readAntigravityQuota();
  } catch {}
}

refresh();
const timer = setInterval(refresh, 10000);
if (timer.unref) timer.unref();

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url || '/', 'http://127.0.0.1');
  if (u.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, pid: process.pid }));
    return;
  }
  if (u.pathname === '/quota') {
    if (u.searchParams.get('force') === '1') {
      await refresh();
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(cachedQuota));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(0, '127.0.0.1', () => {
  const addr = server.address();
  const port = addr && typeof addr === 'object' ? addr.port : 0;
  try {
    fs.writeFileSync(
      RUNTIME_PTR,
      JSON.stringify({ pid: process.pid, port, updatedAt: Date.now() }, null, 2),
      'utf8'
    );
  } catch {}
});

function shutdown() {
  clearInterval(timer);
  try { server.close(() => process.exit(0)); } catch { process.exit(0); }
  setTimeout(() => process.exit(0), 500);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
