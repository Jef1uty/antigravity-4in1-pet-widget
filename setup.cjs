#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawn } = require('node:child_process');
const { readAsarLayout, patchAsarArchive, validateAsarCandidate } = require('./src/asar_patcher');

const REPO_ROOT = __dirname;
const PLUGIN_ID = 'antigravity-4in1-pet-widget';
const SIDECAR_DIR_NAME = 'antigravity-4in1-pet';
const GEMINI_CONFIG_DIR = process.env.ANTIGRAVITY_CONFIG_DIR
  ? path.resolve(process.env.ANTIGRAVITY_CONFIG_DIR)
  : path.join(os.homedir(), '.gemini', 'config');

const PLUGIN_DEST_DIR = path.join(GEMINI_CONFIG_DIR, 'plugins', PLUGIN_ID);
const HUD_BEGIN = '// ===== AGY_4IN1_PET_HUD_BEGIN =====';
const HUD_END = '// ===== AGY_4IN1_PET_HUD_END =====';
const LEGACY_XIAOKE_BEGIN = '// ===== XIAOKE_AGY_HUD_BEGIN =====';
const LEGACY_XIAOKE_END = '// ===== XIAOKE_AGY_HUD_END =====';
const NEKO_BEGIN = '// ===== GEMINI_NEKO_HUD_BEGIN =====';
const NEKO_END = '// ===== GEMINI_NEKO_HUD_END =====';

function resolveNodeExecutable() {
  const execPath = process.execPath;
  if (execPath && /^node(\.exe)?$/i.test(path.basename(execPath)) && fs.existsSync(execPath)) {
    return execPath.replace(/\\/g, '/');
  }
  return 'node';
}

function resolveAntigravityResourcesDir(explicitDir) {
  if (explicitDir && fs.existsSync(path.join(explicitDir, 'app.asar'))) return explicitDir;
  const candidates = [];
  if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    candidates.push(
      path.join(localApp, 'Programs', 'antigravity', 'resources'),
      path.join(localApp, 'Programs', 'Antigravity', 'resources')
    );
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Antigravity.app/Contents/Resources');
  } else {
    candidates.push(
      '/opt/Antigravity/resources',
      '/usr/share/antigravity/resources',
      path.join(os.homedir(), '.local', 'share', 'antigravity', 'resources')
    );
  }
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'app.asar'))) return dir;
  }
  return '';
}

function killAntigravityWindows() {
  if (process.platform !== 'win32') return;
  try {
    execFileSync('taskkill.exe', ['/f', '/im', 'Antigravity.exe', '/t'], { stdio: 'ignore', timeout: 8000 });
  } catch {}
}

function relaunchAntigravityWindows(resourcesDir) {
  if (process.platform !== 'win32' || !resourcesDir) return;
  const exe = path.join(path.dirname(resourcesDir), 'Antigravity.exe');
  if (!fs.existsSync(exe)) return;
  try {
    const child = spawn(exe, [], { detached: true, stdio: 'ignore', windowsHide: false });
    child.unref();
  } catch {}
}

function stripBlock(text, beginMarker, endMarker) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\n?${esc(beginMarker)}[\\s\\S]*?${esc(endMarker)}\\n?`, 'g');
  return String(text || '').replace(re, '').trimEnd();
}

function copyDirRecursive(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const sp = path.join(src, entry.name);
    const dp = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(sp, dp);
    } else {
      fs.copyFileSync(sp, dp);
    }
  }
}

function installPluginFiles() {
  const nodeBin = resolveNodeExecutable();
  fs.mkdirSync(PLUGIN_DEST_DIR, { recursive: true });

  for (const f of ['plugin.json', 'README.md']) {
    const sp = path.join(REPO_ROOT, f);
    if (fs.existsSync(sp)) fs.copyFileSync(sp, path.join(PLUGIN_DEST_DIR, f));
  }

  copyDirRecursive(path.join(REPO_ROOT, 'app'), path.join(PLUGIN_DEST_DIR, 'app'));
  copyDirRecursive(path.join(REPO_ROOT, 'src'), path.join(PLUGIN_DEST_DIR, 'src'));
  copyDirRecursive(path.join(REPO_ROOT, 'assets'), path.join(PLUGIN_DEST_DIR, 'assets'));
  copyDirRecursive(path.join(REPO_ROOT, 'skills'), path.join(PLUGIN_DEST_DIR, 'skills'));
  copyDirRecursive(path.join(REPO_ROOT, 'sidecars'), path.join(PLUGIN_DEST_DIR, 'sidecars'));

  const sidecarJsonPath = path.join(PLUGIN_DEST_DIR, 'sidecars', SIDECAR_DIR_NAME, 'sidecar.json');
  if (fs.existsSync(sidecarJsonPath)) {
    const manifest = JSON.parse(fs.readFileSync(sidecarJsonPath, 'utf8'));
    manifest.command = nodeBin;
    fs.writeFileSync(sidecarJsonPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  }

  return { pluginDir: PLUGIN_DEST_DIR, nodeBin };
}

function buildPatchedAsar(resourcesDir, stripOnly = false) {
  const asarPath = path.join(resourcesDir, 'app.asar');
  const stagedPath = path.join(resourcesDir, 'app.asar.4in1-pet-staged');
  const bakPath = path.join(resourcesDir, 'app.asar.4in1-pet.bak');
  const legacyBakPath = path.join(resourcesDir, 'app.asar.xiaoke.bak');
  const zhBakPath = path.join(resourcesDir, 'app.asar.bak');

  if (!fs.existsSync(asarPath)) {
    return { ok: false, error: `app.asar not found in ${resourcesDir}` };
  }

  const mainBridge = fs.readFileSync(path.join(REPO_ROOT, 'hud', 'main_bridge.js'), 'utf8').trim();
  const preloadHud = fs.readFileSync(path.join(REPO_ROOT, 'hud', 'preload_hud.js'), 'utf8').trim();

  const buildDir = fs.mkdtempSync(path.join(resourcesDir, '.4in1-pet-hud-build-'));
  try {
    const sourceCopy = path.join(buildDir, 'source.asar');
    fs.copyFileSync(asarPath, sourceCopy);
    if (!fs.existsSync(bakPath) && !fs.existsSync(legacyBakPath) && !fs.existsSync(zhBakPath)) {
      fs.copyFileSync(asarPath, bakPath);
    }

    const candidatePath = path.join(buildDir, 'candidate.asar');
    const modifierMap = new Map([
      [
        'dist/main.js',
        (orig) => {
          let cleaned = stripBlock(orig, HUD_BEGIN, HUD_END);
          cleaned = stripBlock(cleaned, LEGACY_XIAOKE_BEGIN, LEGACY_XIAOKE_END);
          if (!stripOnly) {
            // Remove old gemini-neko-cockpit HUD injection so widgets don't overlap
            cleaned = stripBlock(cleaned, NEKO_BEGIN, NEKO_END);
          }
          return stripOnly ? cleaned + '\n' : cleaned + '\n\n' + mainBridge + '\n';
        }
      ],
      [
        'dist/preload.js',
        (orig) => {
          let cleaned = stripBlock(orig, HUD_BEGIN, HUD_END);
          cleaned = stripBlock(cleaned, LEGACY_XIAOKE_BEGIN, LEGACY_XIAOKE_END);
          if (!stripOnly) {
            cleaned = stripBlock(cleaned, NEKO_BEGIN, NEKO_END);
          }
          return stripOnly ? cleaned + '\n' : cleaned + '\n\n' + preloadHud + '\n';
        }
      ]
    ]);

    const modified = patchAsarArchive(sourceCopy, candidatePath, modifierMap);
    if (!modified.has('dist/main.js') || !modified.has('dist/preload.js')) {
      throw new Error('app.asar is missing dist/main.js or dist/preload.js');
    }

    const requiredMarkers = stripOnly
      ? []
      : [
          { file: 'dist/main.js', marker: HUD_BEGIN },
          { file: 'dist/preload.js', marker: HUD_BEGIN }
        ];
    validateAsarCandidate(sourceCopy, candidatePath, ['dist/main.js', 'dist/preload.js'], requiredMarkers);

    for (const [relPath, buf] of modified.entries()) {
      const checkPath = path.join(buildDir, path.basename(relPath));
      fs.writeFileSync(checkPath, buf);
      execFileSync(process.execPath, ['--check', checkPath], { stdio: 'pipe' });
    }

    try {
      fs.copyFileSync(candidatePath, asarPath);
      try { fs.rmSync(stagedPath, { force: true }); } catch {}
      return { ok: true, applied: true, asarPath };
    } catch (writeErr) {
      fs.copyFileSync(candidatePath, stagedPath);
      return {
        ok: true,
        applied: false,
        staged: true,
        stagedPath,
        reason: writeErr && writeErr.code ? writeErr.code : String(writeErr)
      };
    }
  } finally {
    try { fs.rmSync(buildDir, { recursive: true, force: true }); } catch {}
  }
}

function checkStatus(resourcesDir) {
  const result = {
    pluginInstalled: fs.existsSync(path.join(PLUGIN_DEST_DIR, 'plugin.json')),
    pluginDir: PLUGIN_DEST_DIR,
    resourcesDir: resourcesDir || '',
    petMainPatched: false,
    petPreloadPatched: false,
    legacyXiaokeHudPresent: false,
    nekoHudPresent: false,
    zhLocalizationIntact: false,
    stagedPresent: false
  };
  if (resourcesDir && fs.existsSync(path.join(resourcesDir, 'app.asar'))) {
    const layout = readAsarLayout(path.join(resourcesDir, 'app.asar'));
    const mainBuf = layout.files.get('dist/main.js')?.body?.toString('utf8') || '';
    const preloadBuf = layout.files.get('dist/preload.js')?.body?.toString('utf8') || '';
    result.petMainPatched = mainBuf.includes(HUD_BEGIN);
    result.petPreloadPatched = preloadBuf.includes(HUD_BEGIN);
    result.legacyXiaokeHudPresent = mainBuf.includes(LEGACY_XIAOKE_BEGIN) || preloadBuf.includes(LEGACY_XIAOKE_BEGIN);
    result.nekoHudPresent = mainBuf.includes(NEKO_BEGIN) || preloadBuf.includes(NEKO_BEGIN);
    result.zhLocalizationIntact = mainBuf.includes('AG_ZH') || preloadBuf.includes('AG_ZH');
    result.stagedPresent = fs.existsSync(path.join(resourcesDir, 'app.asar.4in1-pet-staged'));
  }
  return result;
}

function main() {
  const args = process.argv.slice(2);
  const flag = (name) => args.includes(name);
  const idxDir = args.indexOf('--install-dir');
  const explicitDir = idxDir >= 0 ? args[idxDir + 1] : '';
  const resourcesDir = resolveAntigravityResourcesDir(explicitDir);

  if (flag('--check')) {
    console.log(JSON.stringify(checkStatus(resourcesDir), null, 2));
    return;
  }

  if (flag('--kill')) {
    killAntigravityWindows();
    // Brief wait for file locks to release
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1200);
  }

  if (flag('--apply-staged')) {
    if (!resourcesDir) {
      console.error('Antigravity resources directory not found.');
      process.exit(1);
    }
    const stagedPath = path.join(resourcesDir, 'app.asar.4in1-pet-staged');
    const asarPath = path.join(resourcesDir, 'app.asar');
    if (!fs.existsSync(stagedPath)) {
      console.error('No staged file found:', stagedPath);
      process.exit(1);
    }
    fs.copyFileSync(stagedPath, asarPath);
    fs.rmSync(stagedPath, { force: true });
    console.log('Applied staged app.asar successfully.');
    if (flag('--relaunch')) relaunchAntigravityWindows(resourcesDir);
    return;
  }

  if (flag('--uninstall')) {
    if (resourcesDir) {
      const res = buildPatchedAsar(resourcesDir, true);
      console.log('ASAR uninstall result:', JSON.stringify(res));
    }
    try { fs.rmSync(PLUGIN_DEST_DIR, { recursive: true, force: true }); } catch {}
    console.log('Removed plugin directory:', PLUGIN_DEST_DIR);
    if (flag('--relaunch')) relaunchAntigravityWindows(resourcesDir);
    return;
  }

  const deployed = installPluginFiles();
  console.log('Deployed plugin to:', deployed.pluginDir);

  if (!flag('--plugin-only')) {
    if (!resourcesDir) {
      console.warn('Antigravity resources directory not found; skipped app.asar patch.');
    } else {
      const res = buildPatchedAsar(resourcesDir, false);
      console.log('ASAR patch result:', JSON.stringify(res));
      if (!res.ok) process.exit(1);
    }
  }

  if (flag('--relaunch')) {
    relaunchAntigravityWindows(resourcesDir);
  }
}

main();
