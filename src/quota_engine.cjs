'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');

const DAEMON_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'daemon');
const BRAIN_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');

let cachedHub = null;

function isProcessAlive(pid) {
  if (!pid || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err && err.code === 'EPERM';
  }
}

function findHub() {
  if (cachedHub && isProcessAlive(cachedHub.pid)) {
    return cachedHub;
  }
  cachedHub = null;

  // 1. Check ~/.gemini/antigravity/daemon/hub_*.json (same as XiaokePet AntigravityQuota.cs)
  try {
    if (fs.existsSync(DAEMON_DIR)) {
      const files = fs.readdirSync(DAEMON_DIR).filter((f) => /^hub_.*\.json$/i.test(f));
      let best = null;
      for (const f of files) {
        const full = path.join(DAEMON_DIR, f);
        try {
          const stat = fs.statSync(full);
          const obj = JSON.parse(fs.readFileSync(full, 'utf8'));
          const pid = Number(obj && obj.pid);
          const token = obj && typeof obj.csrfToken === 'string' ? obj.csrfToken : '';
          const httpsPort = Number(obj && obj.httpsPort) || 0;
          const httpPort = Number(obj && obj.httpPort) || 0;
          if (!pid || !token || !isProcessAlive(pid)) continue;
          if (!best || stat.mtimeMs > best.mtimeMs) {
            best = { pid, token, httpsPort, httpPort, mtimeMs: stat.mtimeMs, source: 'daemon' };
          }
        } catch {}
      }
      if (best) {
        cachedHub = best;
        return best;
      }
    }
  } catch {}

  // 2. Fallback to environment variables
  if (process.env.ANTIGRAVITY_LS_ADDRESS && process.env.ANTIGRAVITY_CSRF_TOKEN) {
    const addr = String(process.env.ANTIGRAVITY_LS_ADDRESS).trim();
    const m = addr.match(/:(\d+)$/);
    const port = m ? Number(m[1]) : 5387;
    return {
      pid: process.pid,
      token: process.env.ANTIGRAVITY_CSRF_TOKEN,
      httpsPort: 0,
      httpPort: port,
      source: 'env'
    };
  }

  return null;
}

function postJson(protocol, port, method, token, payloadObj, timeoutMs = 4500) {
  return new Promise((resolve) => {
    const body = Buffer.from(JSON.stringify(payloadObj || {}), 'utf8');
    const mod = protocol === 'https' ? https : http;
    const req = mod.request(
      {
        hostname: '127.0.0.1',
        port,
        path: `/exa.language_server_pb.LanguageServerService/${method}`,
        method: 'POST',
        timeout: timeoutMs,
        rejectUnauthorized: false,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': body.length,
          'X-Codeium-Csrf-Token': token
        }
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          if (res.statusCode !== 200) {
            resolve(null);
            return;
          }
          try {
            const text = Buffer.concat(chunks).toString('utf8');
            resolve(JSON.parse(text));
          } catch {
            resolve(null);
          }
        });
      }
    );
    req.on('timeout', () => {
      try { req.destroy(); } catch {}
      resolve(null);
    });
    req.on('error', () => resolve(null));
    req.write(body);
    req.end();
  });
}

function formatResetTime(dateObj) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return '';
  const diffHours = (dateObj.getTime() - Date.now()) / 3600000;
  if (diffHours < 24) {
    const hh = String(dateObj.getHours()).padStart(2, '0');
    const mm = String(dateObj.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
  return `${dateObj.getMonth() + 1}/${dateObj.getDate()}`;
}

function formatPiece(name, left, resetDate) {
  let text = `${name} 剩余 ${Math.round(left * 100)}%`;
  const r = formatResetTime(resetDate);
  if (r) {
    text += ` · ${r} 重置`;
  }
  return text;
}

function parseSummary(obj) {
  if (!obj || !obj.response || !Array.isArray(obj.response.groups)) return null;
  const groups = obj.response.groups
    .filter((g) => g && typeof g === 'object')
    .map((g, i) => ({ group: g, index: i }))
    .sort((a, b) => {
      const an = String(a.group.displayName || '').includes('Gemini') ? 0 : 1;
      const bn = String(b.group.displayName || '').includes('Gemini') ? 0 : 1;
      return an !== bn ? an - bn : a.index - b.index;
    })
    .map((x) => x.group);

  const rows = [];
  const bars = [];

  for (const item of groups) {
    const rawName = String(item.displayName || '');
    const isGeminiModels = rawName.toLowerCase() === 'gemini models';
    const isClaudeOrGpt = !isGeminiModels && (rawName.includes('Claude') || rawName.includes('GPT'));
    const groupTitle = isGeminiModels ? 'Gemini' : (isClaudeOrGpt ? 'Claude/GPT' : rawName);

    const rawBuckets = Array.isArray(item.buckets) ? item.buckets : [];
    const cands = [];
    for (const b of rawBuckets) {
      if (!b || typeof b !== 'object') continue;
      const left = typeof b.remainingFraction === 'number' ? b.remainingFraction : Number(b.remainingFraction || 0);
      const win = String(b.window || '');
      const bName = String(b.displayName || '');
      let windowLabel = bName || win;
      if (win === '5h') windowLabel = '5小时';
      else if (win === 'daily') windowLabel = '今日';
      else if (win === 'weekly') windowLabel = '本周';

      let resetDate = null;
      if (b.resetTime) {
        const d = new Date(b.resetTime);
        if (!Number.isNaN(d.getTime())) resetDate = d;
      }
      cands.push({ win, window: windowLabel, left, reset: resetDate });
    }
    if (cands.length === 0) continue;

    let worst = cands[0];
    for (let i = 1; i < cands.length; i++) {
      const cur = cands[i];
      if (
        cur.left < worst.left ||
        (cur.left === worst.left &&
          (cur.reset ? cur.reset.getTime() : 0) > (worst.reset ? worst.reset.getTime() : 0))
      ) {
        worst = cur;
      }
    }
    const win5h = cands.find((c) => c.win === '5h');
    const chosen = worst.left > 0.1 && win5h && win5h.left < 1.0 ? win5h : worst;

    rows.push({
      name: cands.length > 1 ? `${groupTitle} ${chosen.window}` : groupTitle,
      left: chosen.left,
      reset: chosen.reset
    });

    const barGroup = isGeminiModels
      ? 'Gemini'
      : isClaudeOrGpt
      ? 'Claude/GPT'
      : rawName.replace(/^Gemini\s+(\d+\s+)?/, '');

    const orderVal = (w) => (w === '5h' ? 0 : w === 'daily' ? 1 : w === 'weekly' ? 2 : 3);
    const sortedCands = [...cands].sort((a, b) => orderVal(a.win) - orderVal(b.win));

    for (const c of sortedCands) {
      const bar = {
        label: `${barGroup} ${c.window}`.trim(),
        left: c.left,
        group: barGroup,
        window: c.window,
        resetText: formatResetTime(c.reset)
      };
      if (c.reset) {
        bar.reset = Math.floor(c.reset.getTime() / 1000);
      }
      bars.push(bar);
    }
  }

  if (rows.length === 0) return null;
  return {
    ok: true,
    text: rows.map((r) => formatPiece(r.name, r.left, r.reset)).join(' ｜ '),
    low: Math.min(...rows.map((r) => r.left)) <= 0.1,
    bars
  };
}

function parseStatus(obj) {
  const configs =
    obj &&
    obj.userStatus &&
    obj.userStatus.cascadeModelConfigData &&
    obj.userStatus.cascadeModelConfigData.clientModelConfigs;
  if (!Array.isArray(configs)) return null;

  const rows = [];
  for (const item of configs) {
    if (!item || typeof item !== 'object' || item.disabled === true) continue;
    const qi = item.quotaInfo;
    if (!qi || typeof qi !== 'object') continue;
    if (qi.remainingFraction === undefined && qi.resetTime === undefined) continue;

    const left = typeof qi.remainingFraction === 'number' ? qi.remainingFraction : Number(qi.remainingFraction || 0);
    let resetDate = null;
    if (qi.resetTime) {
      const d = new Date(qi.resetTime);
      if (!Number.isNaN(d.getTime())) resetDate = d;
    }
    const label = String(item.label || '');
    const name = label.startsWith('Gemini') ? 'Gemini' : 'Claude/GPT';
    const existing = rows.find((r) => r.name === name);
    if (!existing) {
      rows.push({ name, left, reset: resetDate });
    } else if (left < existing.left) {
      existing.left = left;
      if (resetDate) existing.reset = resetDate;
    }
  }

  if (rows.length === 0) return null;
  rows.sort((a, b) => (a.name === 'Gemini' ? 0 : 1) - (b.name === 'Gemini' ? 0 : 1));

  const pieces = [];
  const bars = [];
  rows.forEach((r, idx) => {
    const showReset = (idx === 0 || r.left <= 0.1) && r.reset;
    pieces.push(formatPiece(r.name, r.left, showReset ? r.reset : null));
    const bar = {
      label: r.name,
      left: r.left,
      group: r.name,
      window: '',
      resetText: formatResetTime(r.reset)
    };
    if (r.reset) bar.reset = Math.floor(r.reset.getTime() / 1000);
    bars.push(bar);
  });

  return {
    ok: true,
    text: pieces.join(' ｜ '),
    low: Math.min(...rows.map((r) => r.left)) <= 0.1,
    bars
  };
}

function timeHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

async function readAntigravityQuota() {
  const hub = findHub();
  if (!hub) {
    return {
      ok: false,
      text: '',
      low: false,
      bars: [],
      note: `${timeHHMM()} 未检测到正在运行的 Antigravity 服务`,
      ts: Date.now()
    };
  }

  const reqPayload = {
    metadata: { ideName: 'antigravity', extensionName: 'antigravity', locale: 'en' }
  };
  const endpoints = [];
  if (hub.httpsPort > 0) endpoints.push(['https', hub.httpsPort]);
  if (hub.httpPort > 0) endpoints.push(['http', hub.httpPort]);

  const methods = ['RetrieveUserQuotaSummary', 'GetUserStatus'];
  for (const [proto, port] of endpoints) {
    for (const method of methods) {
      const data = await postJson(proto, port, method, hub.token, reqPayload);
      if (!data) continue;
      const parsed = parseSummary(data) || parseStatus(data);
      if (parsed) {
        return {
          ...parsed,
          note: `${timeHHMM()} 已同步 Antigravity 额度`,
          ts: Date.now()
        };
      }
    }
  }

  cachedHub = null;
  return {
    ok: false,
    text: '',
    low: false,
    bars: [],
    note: `${timeHHMM()} Antigravity 服务暂未返回额度数据`,
    ts: Date.now()
  };
}

// Lightweight transcript turn-end detector (matches XiaokePet Program.cs logic)
let lastTranscriptSig = '';
let transcriptBaselined = false;
function detectLatestTurnEnd() {
  try {
    if (!fs.existsSync(BRAIN_DIR)) {
      transcriptBaselined = true;
      return null;
    }
    const dirs = fs.readdirSync(BRAIN_DIR);
    let newestFile = '';
    let newestMtime = 0;

    for (const d of dirs) {
      const p = path.join(BRAIN_DIR, d, '.system_generated', 'logs', 'transcript.jsonl');
      try {
        if (!fs.existsSync(p)) continue;
        const st = fs.statSync(p);
        if (st.mtimeMs > newestMtime) {
          newestMtime = st.mtimeMs;
          newestFile = p;
        }
      } catch {}
    }
    if (!newestFile) {
      transcriptBaselined = true;
      return null;
    }

    const stat = fs.statSync(newestFile);
    const sig = `${newestFile}:${stat.size}:${Math.floor(newestMtime)}`;

    // Baseline existing transcript on startup so the 1st new turn is never swallowed
    if (!transcriptBaselined) {
      transcriptBaselined = true;
      lastTranscriptSig = sig;
      return null;
    }

    // Only care about recently modified transcript (within 15s)
    if (Date.now() - newestMtime > 15000) return null;
    if (sig === lastTranscriptSig) return null;

    const readSize = Math.min(stat.size, 65536);
    const fd = fs.openSync(newestFile, 'r');
    let buf;
    try {
      buf = Buffer.alloc(readSize);
      fs.readSync(fd, buf, 0, readSize, stat.size - readSize);
    } finally {
      try { fs.closeSync(fd); } catch {}
    }

    const lines = buf.toString('utf8').split(/\r?\n/).filter((l) => l.trim());
    const lastLine = lines[lines.length - 1] || '';
    if (
      lastLine.includes('"type":"PLANNER_RESPONSE"') &&
      lastLine.includes('"status":"DONE"') &&
      !lastLine.includes('"tool_calls"')
    ) {
      lastTranscriptSig = sig;
      return { sig, file: newestFile, ts: Date.now() };
    }
  } catch {}
  return null;
}

module.exports = {
  readAntigravityQuota,
  detectLatestTurnEnd,
  findHub
};
