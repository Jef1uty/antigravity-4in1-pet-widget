// ===== AGY_4IN1_PET_HUD_BEGIN =====
(function () {
  try {
    const electron = require('electron');
    const { app, ipcMain, BrowserWindow, session } = electron || {};
    if (!app || !ipcMain || globalThis.__AGY_4IN1_PET_MAIN_BRIDGE__) return;
    globalThis.__AGY_4IN1_PET_MAIN_BRIDGE__ = true;

    const fs = require('fs');
    const os = require('os');
    const path = require('path');
    const { spawn } = require('child_process');

    const PLUGIN_ID = 'antigravity-4in1-pet-widget';
    const INSTALLED_DIR = path.join(os.homedir(), '.gemini', 'config', 'plugins', PLUGIN_ID);
    const ENV_DEV_DIR = process.env.AGY_4IN1_PET_DIR || '';
    const PLUGIN_DIR = fs.existsSync(path.join(INSTALLED_DIR, 'app', 'server.mjs'))
      ? INSTALLED_DIR
      : ENV_DEV_DIR && fs.existsSync(path.join(ENV_DEV_DIR, 'app', 'server.mjs'))
      ? ENV_DEV_DIR
      : INSTALLED_DIR;

    const SERVER_JS = path.join(PLUGIN_DIR, 'app', 'server.mjs');
    let quotaEngine = null;
    try { quotaEngine = require(path.join(PLUGIN_DIR, 'src', 'quota_engine.cjs')); } catch {}

    let serverProc = null;
    let serverUrl = '';
    let startPromise = null;
    let cspHooked = false;

    function resolveNodeBin() {
      const sidecarJson = path.join(PLUGIN_DIR, 'sidecars', 'antigravity-4in1-pet', 'sidecar.json');
      try {
        if (fs.existsSync(sidecarJson)) {
          const obj = JSON.parse(fs.readFileSync(sidecarJson, 'utf8'));
          if (obj && obj.command && fs.existsSync(obj.command)) return obj.command;
        }
      } catch {}
      const winDefault = 'C:\\Program Files\\nodejs\\node.exe';
      if (process.platform === 'win32' && fs.existsSync(winDefault)) return winDefault;
      return 'node';
    }

    function ensureServer() {
      if (serverUrl && serverProc && !serverProc.killed) return Promise.resolve(serverUrl);
      if (startPromise) return startPromise;

      startPromise = new Promise((resolve) => {
        if (!fs.existsSync(SERVER_JS)) {
          resolve('');
          return;
        }
        try {
          const nodeBin = resolveNodeBin();
          const child = spawn(nodeBin, [SERVER_JS], {
            cwd: path.dirname(SERVER_JS),
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
            env: {
              ...process.env,
              AGY_4IN1_PET_DATA_DIR: path.join(INSTALLED_DIR, 'data')
            }
          });
          serverProc = child;

          let resolved = false;
          let buf = '';
          const finish = (url) => {
            if (resolved) return;
            resolved = true;
            serverUrl = url || '';
            hookCspForUrl(serverUrl);
            resolve(serverUrl);
          };

          child.stdout.on('data', (chunk) => {
            buf += chunk.toString('utf8');
            const m = buf.match(/READY\s+(http:\/\/127\.0\.0\.1:\d+)/);
            if (m) finish(m[1]);
          });

          child.on('exit', () => {
            serverProc = null;
            serverUrl = '';
            startPromise = null;
            finish('');
          });

          child.on('error', () => {
            serverProc = null;
            serverUrl = '';
            startPromise = null;
            finish('');
          });

          setTimeout(() => finish(serverUrl), 6000);
        } catch {
          resolve('');
        }
      });

      return startPromise;
    }

    function hookCspForUrl(url) {
      if (!url || cspHooked || !session || !session.defaultSession) return;
      cspHooked = true;
      try {
        session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
          const headers = details.responseHeaders;
          if (!headers) {
            callback({ responseHeaders: headers });
            return;
          }
          for (const key of Object.keys(headers)) {
            if (key.toLowerCase() === 'content-security-policy' && Array.isArray(headers[key])) {
              headers[key] = headers[key].map((csp) => {
                if (typeof csp !== 'string' || csp.includes(url)) return csp;
                return csp.replace(
                  /(default-src|script-src|connect-src|img-src|media-src|style-src)([^;]*)/gi,
                  (_m, dir, val) => `${dir}${val} ${url}`
                );
              });
            }
          }
          callback({ responseHeaders: headers });
        });
      } catch {}
    }

    ipcMain.handle('agy-4in1-pet:get-server-url', async () => {
      const url = await ensureServer();
      return { ok: Boolean(url), baseUrl: url };
    });

    app.whenReady().then(() => {
      ensureServer();
      if (quotaEngine && typeof quotaEngine.detectLatestTurnEnd === 'function') {
        setInterval(() => {
          try {
            const ev = quotaEngine.detectLatestTurnEnd();
            if (!ev) return;
            for (const win of BrowserWindow.getAllWindows()) {
              if (!win || win.isDestroyed() || !win.webContents) continue;
              win.webContents
                .executeJavaScript('window.__xiaokeOnAntigravityTurnEnd && window.__xiaokeOnAntigravityTurnEnd()', true)
                .catch(() => {});
            }
          } catch {}
        }, 3000);
      }
    });

    app.on('will-quit', () => {
      try {
        if (serverProc && !serverProc.killed) serverProc.kill();
      } catch {}
    });
  } catch (err) {
    try { console.error('[antigravity-4in1-pet] main bridge error:', err); } catch {}
  }
})();
// ===== AGY_4IN1_PET_HUD_END =====
