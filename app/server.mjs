import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const PLUGIN_ROOT = path.resolve(__dirname, '..')
const require = createRequire(import.meta.url)

const quotaEngine = require(path.join(PLUGIN_ROOT, 'src', 'quota_engine.cjs'))
const { DIALOGUE_POOLS: DEFAULT_DIALOGUE_POOLS } = require(path.join(PLUGIN_ROOT, 'src', 'dialogues.cjs'))
const DIALOGUE_FAMILIES = ['xiaoke', 'hajimi', 'gptniang', 'whale']

const DATA_DIR = process.env.AGY_4IN1_PET_DATA_DIR || path.join(os.homedir(), '.gemini', 'config', 'plugins', 'antigravity-4in1-pet-widget', 'data')
process.env.DSH_HOME = DATA_DIR
fs.mkdirSync(DATA_DIR, { recursive: true })

// Persisted last active role so every AGY restart restores the exact role used on close
const activeRoleFile = path.join(DATA_DIR, 'active-role.json')
function readActiveRole() {
  try {
    if (fs.existsSync(activeRoleFile)) {
      const obj = JSON.parse(fs.readFileSync(activeRoleFile, 'utf8'))
      if (obj && typeof obj.id === 'string' && obj.id.trim()) return obj.id.trim()
    }
  } catch {}
  return ''
}
function writeActiveRole(id) {
  try {
    const clean = String(id || '').trim()
    if (!clean) return
    fs.writeFileSync(activeRoleFile, JSON.stringify({ id: clean, updatedAt: Date.now() }, null, 2), 'utf8')
  } catch {}
}

// Persisted pin state for builtin roles (hajimi / gptniang / whale)
const builtinPinsFile = path.join(DATA_DIR, 'builtin-pins.json')
function readBuiltinPins() {
  try {
    if (fs.existsSync(builtinPinsFile)) {
      const obj = JSON.parse(fs.readFileSync(builtinPinsFile, 'utf8'))
      if (obj && typeof obj === 'object') return obj
    }
  } catch {}
  return {}
}
function writeBuiltinPins(obj) {
  try {
    fs.writeFileSync(builtinPinsFile, JSON.stringify(obj || {}, null, 2), 'utf8')
  } catch {}
}

// Persisted per-character roast dialogues (overrides default pool per family when user edits)
const dialoguesFile = path.join(DATA_DIR, 'dialogues.json')
function readCustomDialogues() {
  try {
    if (fs.existsSync(dialoguesFile)) {
      const obj = JSON.parse(fs.readFileSync(dialoguesFile, 'utf8'))
      if (obj && typeof obj === 'object') return obj
    }
  } catch {}
  return {}
}
function writeCustomDialogues(obj) {
  try {
    fs.writeFileSync(dialoguesFile, JSON.stringify(obj || {}, null, 2), 'utf8')
  } catch {}
}
function getEffectiveDialogues() {
  const custom = readCustomDialogues()
  const out = {}
  for (const fam of DIALOGUE_FAMILIES) {
    if (Array.isArray(custom[fam])) {
      out[fam] = custom[fam]
    } else {
      out[fam] = (DEFAULT_DIALOGUE_POOLS[fam] || []).map((item) => ({ ...item }))
    }
  }
  return out
}

// Pre-seed 512px HD animation pack if bundled in app/hd
const hdSrcDir = path.join(__dirname, 'hd')
const hdDstDir = path.join(DATA_DIR, 'xiaoke-anim-hd')
if (fs.existsSync(hdSrcDir)) {
  fs.mkdirSync(hdDstDir, { recursive: true })
  for (const name of ['xiaoke-anim-512.webp', 'xiaoke-anim-cry-512.webp']) {
    const src = path.join(hdSrcDir, name)
    const dst = path.join(hdDstDir, name)
    if (fs.existsSync(src) && !fs.existsSync(dst)) {
      try { fs.copyFileSync(src, dst) } catch {}
    }
  }
}

// Builtin multi-character definitions (Xiaoke is already provided by xiaoke-index.js as default / anim / anim-mood)
const BUILTIN_ROLES = [
  {
    id: 'builtin-hajimi-purple',
    name: '哈基米（紫瞳）',
    file: path.join(PLUGIN_ROOT, 'assets', 'chars', 'hajimi', 'purple', 'idle.webp'),
    mime: 'image/webp',
    format: 'png',
  },
  {
    id: 'builtin-hajimi-hetero',
    name: '哈基米（异瞳）',
    file: path.join(PLUGIN_ROOT, 'assets', 'chars', 'hajimi', 'heterochromia', 'idle.webp'),
    mime: 'image/webp',
    format: 'png',
  },
  {
    id: 'builtin-gptniang',
    name: 'GPT龙娘',
    file: path.join(PLUGIN_ROOT, 'assets', 'chars', 'gptniang', 'gptniang1.png'),
    mime: 'image/png',
    format: 'png',
  },
  {
    id: 'builtin-whale-1',
    name: '大肥鱼',
    file: path.join(PLUGIN_ROOT, 'assets', 'chars', 'whale', 'DSniang1.png'),
    mime: 'image/png',
    format: 'png',
  },
]
const BUILTIN_ROLE_MAP = new Map(BUILTIN_ROLES.map((r) => [r.id, r]))

const routes = new Map()
const disposers = []

function isLoopbackReq(req) {
  try {
    const h = String((req && req.headers && req.headers.host) || '')
    const u = new URL('http://' + h)
    const hn = u.hostname.toLowerCase().replace(/^\[|\]$/g, '')
    return hn === 'localhost' || hn === '127.0.0.1' || hn === '::1' || hn.endsWith('.localhost')
  } catch {
    return false
  }
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
}

const ctx = {
  webServer: {
    register(route) {
      if (!route || !route.path || typeof route.handler !== 'function') return () => {}
      routes.set(route.path, route.handler)
      return () => { routes.delete(route.path) }
    },
    tapIndex() { return () => {} },
  },
  credentials: {
    async resolve() { return null },
    async set() {},
    async delete() {},
  },
  connection: {
    requestRejection(req) { return isLoopbackReq(req) ? null : 403 },
  },
  deepseekAccount: null,
  effect(fn) {
    try {
      const d = fn()
      if (typeof d === 'function') disposers.push(d)
    } catch {}
  },
  on() { return () => {} },
  get(name) {
    if (name === 'connection') return ctx.connection
    if (name === 'credentials') return ctx.credentials
    if (name === 'webServer') return ctx.webServer
    if (name === 'deepseekAccount') return ctx.deepseekAccount
    return null
  },
  inject(_deps, cb) {
    try { cb(ctx) } catch (err) { console.error('[antigravity-4in1-pet-server] inject error:', err) }
  },
}

// Load original xiaoke-index.js routes
const { default: xiaokePlugin } = await import('./lib/xiaoke-index.js')
xiaokePlugin.apply(ctx)

// Unified helper to augment any response containing { ok, roles }
function augmentRolesPayload(data) {
  if (!data || !data.ok || !Array.isArray(data.roles)) return data
  // Remove "小克（含余额预警）" (anim-mood)
  data.roles = data.roles.filter((r) => !(r && r.id === 'anim-mood'))
  // Apply persisted pin state to 'anim' (小克（动态）), which xiaoke-index.js hardcodes as pinned: false
  const pins = readBuiltinPins()
  for (const r of data.roles) {
    if (r && r.id === 'anim') {
      const pa = pins.anim
      r.pinned = Boolean(pa && pa.pinned)
      r.pinnedAt = pa && pa.pinned ? Number(pa.pinnedAt || Date.now()) : null
    }
  }
  const existingIds = new Set(data.roles.map((r) => r && r.id))
  const injected = []
  for (const br of BUILTIN_ROLES) {
    if (!existingIds.has(br.id) && fs.existsSync(br.file)) {
      const p = pins[br.id]
      injected.push({
        id: br.id,
        name: br.name,
        url: `/dsh-xiaoke/role-image.png?id=${encodeURIComponent(br.id)}`,
        format: br.format,
        pinned: Boolean(p && p.pinned),
        pinnedAt: p && p.pinned ? Number(p.pinnedAt || Date.now()) : null,
        builtin: true,
      })
    }
  }
  // Place builtin roles right after Xiaoke builtin items (default / anim)
  let insertIdx = 0
  while (insertIdx < data.roles.length) {
    const rid = data.roles[insertIdx] && data.roles[insertIdx].id
    if (rid === 'default' || rid === 'anim') insertIdx++
    else break
  }
  data.roles.splice(insertIdx, 0, ...injected)

  // Stable sort: pinned roles first (ordered by pinnedAt asc/desc consistent with xiaoke-index.js), then unpinned
  const indexed = data.roles.map((r, i) => ({ r, i }))
  indexed.sort((a, b) => {
    const ap = a.r && a.r.pinned ? 1 : 0
    const bp = b.r && b.r.pinned ? 1 : 0
    if (ap !== bp) return bp - ap
    if (ap === 1) {
      const at = Number(a.r.pinnedAt || 0)
      const bt = Number(b.r.pinnedAt || 0)
      if (at !== bt) return bt - at
    }
    return a.i - b.i
  })
  data.roles = indexed.map((x) => x.r)

  if (actualBaseUrl) {
    for (const r of data.roles) {
      if (r && typeof r.url === 'string' && r.url.startsWith('/dsh-xiaoke/')) {
        r.url = actualBaseUrl + r.url
      }
    }
  }
  data.activeRole = readActiveRole()
  return data
}

async function runAndAugmentRoles(origHandler, req, res) {
  let capturedBody = ''
  let capturedStatus = 200
  let capturedHeaders = { 'Content-Type': 'application/json; charset=utf-8' }
  const fakeRes = {
    writeHead(code, hdrs) {
      capturedStatus = code
      if (hdrs) capturedHeaders = { ...capturedHeaders, ...hdrs }
    },
    setHeader(k, v) { capturedHeaders[k] = v },
    end(chunk) {
      if (chunk) capturedBody += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk)
    },
  }
  await origHandler(req, fakeRes)
  try {
    const data = JSON.parse(capturedBody || '{}')
    capturedBody = JSON.stringify(augmentRolesPayload(data))
  } catch {}
  res.writeHead(capturedStatus, capturedHeaders)
  res.end(capturedBody)
}

// Wrap /dsh-xiaoke/roles.json (GET & POST)
const origRolesHandler = routes.get('/dsh-xiaoke/roles.json')
if (origRolesHandler) {
  routes.set('/dsh-xiaoke/roles.json', async (req, res) => {
    return runAndAugmentRoles(origRolesHandler, req, res)
  })
}

// Wrap /dsh-xiaoke/role-pin.json so pinning works for both Xiaoke/custom and builtin roles without losing the list
const origRolePinHandler = routes.get('/dsh-xiaoke/role-pin.json')
if (origRolePinHandler) {
  routes.set('/dsh-xiaoke/role-pin.json', async (req, res) => {
    const chunks = []
    for await (const c of req) chunks.push(c)
    const rawBody = Buffer.concat(chunks).toString('utf8')
    let parsed = {}
    try { parsed = JSON.parse(rawBody || '{}') } catch {}
    const id = parsed && typeof parsed.id === 'string' ? parsed.id : ''
    if (BUILTIN_ROLE_MAP.has(id) || id === 'anim') {
      const pins = readBuiltinPins()
      if (parsed.pinned) {
        pins[id] = { pinned: true, pinnedAt: Date.now() }
      } else {
        delete pins[id]
      }
      writeBuiltinPins(pins)
      // Fetch base roles list via GET /dsh-xiaoke/roles.json then augment
      const fakeGetReq = { method: 'GET', url: '/dsh-xiaoke/roles.json', headers: { ...req.headers } }
      return runAndAugmentRoles(origRolesHandler, fakeGetReq, res)
    }
    // Replay body into original handler and augment its returned roles list
    const { Readable } = await import('node:stream')
    const replayReq = Readable.from([Buffer.from(rawBody, 'utf8')])
    replayReq.method = req.method
    replayReq.url = req.url
    replayReq.headers = req.headers
    replayReq.socket = req.socket
    return runAndAugmentRoles(origRolePinHandler, replayReq, res)
  })
}

// Wrap /dsh-xiaoke/role-delete.json so deleting a custom role keeps augmented builtin roles intact
const origRoleDeleteHandler = routes.get('/dsh-xiaoke/role-delete.json')
if (origRoleDeleteHandler) {
  routes.set('/dsh-xiaoke/role-delete.json', async (req, res) => {
    return runAndAugmentRoles(origRoleDeleteHandler, req, res)
  })
}

// Wrap bubble-imgs.json, bubble-img-upload.json, and bubble.json so relative or old-port /dsh-xiaoke/ URLs always point to actualBaseUrl
function rewriteJsonUrlsToCurrentBase(rawJson) {
  if (!rawJson || !actualBaseUrl) return rawJson
  return rawJson
    .replace(/"http:\/\/127\.0\.0\.1:\d+\/dsh-xiaoke\//g, `"${actualBaseUrl}/dsh-xiaoke/`)
    .replace(/"\/dsh-xiaoke\//g, `"${actualBaseUrl}/dsh-xiaoke/`)
}

for (const routePath of ['/dsh-xiaoke/bubble-imgs.json', '/dsh-xiaoke/bubble-img-upload.json', '/dsh-xiaoke/bubble.json']) {
  const origBubbleRoute = routes.get(routePath)
  if (!origBubbleRoute) continue
  routes.set(routePath, async (req, res) => {
    let targetReq = req
    if (routePath === '/dsh-xiaoke/bubble.json' && (req.method === 'POST' || req.method === 'PUT')) {
      const chunks = []
      for await (const c of req) chunks.push(c)
      const normalizedBody = Buffer.concat(chunks)
        .toString('utf8')
        .replace(/"http:\/\/127\.0\.0\.1:\d+\/dsh-xiaoke\//g, '"/dsh-xiaoke/')
      const { Readable } = await import('node:stream')
      targetReq = Readable.from([Buffer.from(normalizedBody, 'utf8')])
      targetReq.method = req.method
      targetReq.url = req.url
      targetReq.headers = req.headers
      targetReq.socket = req.socket
    }
    let capturedBody = ''
    let capturedStatus = 200
    let capturedHeaders = { 'Content-Type': 'application/json; charset=utf-8' }
    const fakeRes = {
      writeHead(code, hdrs) {
        capturedStatus = code
        if (hdrs) capturedHeaders = { ...capturedHeaders, ...hdrs }
      },
      setHeader(k, v) { capturedHeaders[k] = v },
      end(chunk) {
        if (chunk) capturedBody += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk)
      },
    }
    await origBubbleRoute(targetReq, fakeRes)
    const outBody = rewriteJsonUrlsToCurrentBase(capturedBody)
    if (capturedHeaders['Content-Length'] || capturedHeaders['content-length']) {
      delete capturedHeaders['Content-Length']
      delete capturedHeaders['content-length']
    }
    res.writeHead(capturedStatus, capturedHeaders)
    res.end(outBody)
  })
}

// Wrap GET /dsh-xiaoke/role-image.png to serve builtin role images
const origRoleImgHandler = routes.get('/dsh-xiaoke/role-image.png')
routes.set('/dsh-xiaoke/role-image.png', async (req, res) => {
  try {
    const u = new URL(req.url || '/', 'http://127.0.0.1')
    const id = u.searchParams.get('id') || ''
    const br = BUILTIN_ROLE_MAP.get(id)
    if (br && fs.existsSync(br.file)) {
      const buf = fs.readFileSync(br.file)
      res.writeHead(200, {
        'Content-Type': br.mime,
        'Cache-Control': 'public, max-age=3600',
      })
      res.end(buf)
      return
    }
  } catch {}
  if (origRoleImgHandler) return origRoleImgHandler(req, res)
  res.writeHead(404)
  res.end('Not found')
})

// Live Antigravity-only quota state
let agQuota = {
  ok: false,
  text: '',
  low: false,
  bars: [],
  note: '正在等待查询 Antigravity 额度...',
  ts: 0,
}

let agQuotaInFlight = null

async function refreshAgQuota(force = false) {
  if (!force && agQuotaInFlight) return agQuotaInFlight
  if (!force && Date.now() - agQuota.ts < 3000 && agQuota.ts > 0) return agQuota
  if (agQuotaInFlight) return agQuotaInFlight
  agQuotaInFlight = (async () => {
    try {
      const next = await quotaEngine.readAntigravityQuota()
      if (next) agQuota = next
    } catch {}
    finally {
      agQuotaInFlight = null
    }
    return agQuota
  })()
  return agQuotaInFlight
}

refreshAgQuota(true)
const quotaTimer = setInterval(() => { refreshAgQuota(false) }, 5000)
if (quotaTimer.unref) quotaTimer.unref()

routes.set('/dsh-xiaoke/active-role.json', async (req, res) => {
  if (req.method === 'POST' || req.method === 'PUT') {
    const chunks = []
    for await (const c of req) chunks.push(c)
    try {
      const data = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
      if (data && typeof data.id === 'string' && data.id.trim()) {
        writeActiveRole(data.id)
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: true, id: readActiveRole() }))
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false }))
    }
    return
  }
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify({ ok: true, id: readActiveRole() }))
})

routes.set('/dsh-xiaoke/dialogues.json', async (req, res) => {
  if (req.method === 'POST' || req.method === 'PUT') {
    const chunks = []
    for await (const c of req) chunks.push(c)
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
      const action = String(body.action || '')
      const fam = String(body.family || '')
      if (!DIALOGUE_FAMILIES.includes(fam)) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ ok: false, error: 'invalid family' }))
        return
      }
      const custom = readCustomDialogues()
      const currentList = Array.isArray(custom[fam])
        ? custom[fam].slice()
        : (DEFAULT_DIALOGUE_POOLS[fam] || []).map((item) => ({ ...item }))

      if (action === 'add') {
        const text = String(body.text || '').trim()
        if (!text) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' })
          res.end(JSON.stringify({ ok: false, error: 'empty text' }))
          return
        }
        const w = Math.max(1, Math.min(20, Number(body.weight) || 4))
        const entry = { t: text, w, bold: true }
        if (typeof body.rgb === 'string' && body.rgb.trim()) entry.rgb = body.rgb.trim()
        if (body.italic === true) entry.italic = true
        currentList.push(entry)
        custom[fam] = currentList
        writeCustomDialogues(custom)
      } else if (action === 'delete') {
        const idx = Number(body.index)
        if (!Number.isInteger(idx) || idx < 0 || idx >= currentList.length) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' })
          res.end(JSON.stringify({ ok: false, error: 'invalid index' }))
          return
        }
        currentList.splice(idx, 1)
        custom[fam] = currentList
        writeCustomDialogues(custom)
      } else if (action === 'reset') {
        delete custom[fam]
        writeCustomDialogues(custom)
      } else {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ ok: false, error: 'unknown action' }))
        return
      }

      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({ ok: true, pools: getEffectiveDialogues() }))
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err) }))
    }
    return
  }
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify({ ok: true, pools: getEffectiveDialogues() }))
})

routes.set('/dsh-xiaoke/quota-source.json', async (req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify({ ok: true, source: 'antigravity' }))
})

routes.set('/dsh-xiaoke/all-quotas.json', async (req, res) => {
  const u = new URL(req.url || '/', 'http://127.0.0.1')
  const force = u.searchParams.get('force') === '1'
  const q = await refreshAgQuota(force)
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify({
    ok: true,
    source: 'antigravity',
    antigravity: q,
  }))
})

routes.set('/dsh-xiaoke/antigravity-quota.json', async (req, res) => {
  const u = new URL(req.url || '/', 'http://127.0.0.1')
  const force = u.searchParams.get('force') === '1'
  const q = await refreshAgQuota(force)
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(q))
})

// Disable accounting records (return empty safely)
routes.set('/dsh-xiaoke/usage-records.json', async (_req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify({ ok: true, today: [], week: [], all: [], total: 0 }))
})

let actualBaseUrl = ''

// Serve patched xiaoke-widget.js with absolute localhost baseUrl so it works inside Electron Antigravity window
routes.set('/dsh-xiaoke/widget.js', async (_req, res) => {
  try {
    const widgetPath = path.join(__dirname, 'lib', 'xiaoke-widget.js')
    let code = fs.readFileSync(widgetPath, 'utf8')
    if (actualBaseUrl) {
      code = code
        .replace(/'\/dsh-xiaoke\//g, `'${actualBaseUrl}/dsh-xiaoke/`)
        .replace(/"\/dsh-xiaoke\//g, `"${actualBaseUrl}/dsh-xiaoke/`)
        .replace(/`\/dsh-xiaoke\//g, `\`${actualBaseUrl}/dsh-xiaoke/`)
    }
    const savedRole = readActiveRole()
    let prefix = `window.__XIAOKE_INIT_DIALOGUES__ = ${JSON.stringify(getEffectiveDialogues())};\n`
    if (savedRole) {
      prefix += `window.__XIAOKE_INIT_ROLE__ = ${JSON.stringify(savedRole)};\n`
    }
    code = prefix + code
    res.writeHead(200, {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(code)
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Widget load error: ' + String((err && err.message) || err))
  }
})

const server = http.createServer(async (req, res) => {
  setCors(res)
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }
  try {
    // Allow Antigravity Electron renderer (vscode-file:// / file://) to pass xiaoke-index.js loopback origin & Sec-Fetch-Site checks
    if (isLoopbackReq(req) && actualBaseUrl) {
      if (req.headers.origin) req.headers.origin = actualBaseUrl
      if (req.headers.referer) req.headers.referer = actualBaseUrl + '/'
      if (req.headers['sec-fetch-site']) req.headers['sec-fetch-site'] = 'same-origin'
    }
    const u = new URL(req.url || '/', 'http://127.0.0.1')
    const handler = routes.get(u.pathname)
    if (handler) {
      await handler(req, res)
      return
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Not found: ' + u.pathname)
  } catch (err) {
    try {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Internal error: ' + String((err && err.message) || err))
    } catch {}
  }
})

const port = Number(process.env.AGY_4IN1_PET_PORT || 0)
server.listen(port, '127.0.0.1', () => {
  const addr = server.address()
  const actualPort = addr && typeof addr === 'object' ? addr.port : port
  actualBaseUrl = `http://127.0.0.1:${actualPort}`
  try {
    const ptrPath = path.join(PLUGIN_ROOT, 'runtime_server.json')
    fs.writeFileSync(ptrPath, JSON.stringify({ pid: process.pid, port: actualPort, baseUrl: actualBaseUrl, updatedAt: Date.now() }, null, 2), 'utf8')
  } catch {}
  process.stdout.write(`READY ${actualBaseUrl}\n`)
})

function shutdown() {
  clearInterval(quotaTimer)
  for (const d of disposers) { try { d() } catch {} }
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 500)
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
