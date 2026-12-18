/**
 * dsh-memory-constraint host plugin.
 *
 * Registers a same-origin HTTP route under /dsh-memory-constraint that reads and
 * writes AGENTS.md files (global + per workspace) and keeps the workspace
 * registry in ~/.dsh/memory-constraint/config.json.
 *
 * The route is served by the DSH web server, so the client panel can call it
 * with plain same-origin fetch — no Typert remote, no extra auth handshake.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'

import { buildWorkspaceList, pathId, workspaceId } from './workspaces.js'
import { configPath, dshHome, findBinding, loadConfig, removeMemory, saveConfig, sessionMemoriesOf, setBinding, updateConfig, upsertMemory, upsertSessionMemory, removeSessionMemory, pruneSessionState } from './store.js'
import { listSessions } from './sessions.js'
import { registerInjection } from './inject.js'
import { revealPath } from './reveal.js'
import { ensureMemoryFiles, memoryFile, memoriesDir, removeMemoryFile, syncMemoryFile } from './memories.js'

const ROUTE_PREFIX = '/dsh-memory-constraint'
const MAX_BODY_BYTES = 2 * 1024 * 1024

const DIAG_DIR = join(homedir(), '.dsh', 'memory-constraint')
const DIAG_FILE = 'plugin-load.json'

function mark(data) {
  try {
    mkdirSync(DIAG_DIR, { recursive: true })
    writeFileSync(join(DIAG_DIR, DIAG_FILE), JSON.stringify({ at: new Date().toISOString(), ...data }, null, 2))
  } catch {
    /* 诊断失败不影响功能 */
  }
}

function globalRulesPath() {
  return join(dshHome(), 'AGENTS.md')
}

function sendJson(res, code, payload) {
  const body = JSON.stringify(payload)
  res.statusCode = code
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(body)
}

function readBody(req) {
  return new Promise((resolvePromise, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolvePromise(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function isLoopbackHostname(hostname) {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]' || hostname === '::1'
}

function trustRejection(req) {
  const host = String(req.headers.host ?? '')
  let hostname = ''
  try {
    hostname = new URL(`http://${host}`).hostname
  } catch {
    hostname = ''
  }
  if (hostname !== '' && !isLoopbackHostname(hostname)) return 'untrusted host'
  const secFetchSite = req.headers['sec-fetch-site']
  if (secFetchSite !== undefined && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return 'cross-site request rejected'
  }
  const origin = req.headers.origin
  if (origin !== undefined && origin !== 'null') {
    let originHost = ''
    try {
      originHost = new URL(origin).hostname
    } catch {
      originHost = ''
    }
    if (!isLoopbackHostname(originHost)) return 'cross-origin request rejected'
  }
  return null
}

function mtimeOf(file) {
  try {
    return statSync(file).mtimeMs
  } catch {
    return null
  }
}

/**
 * 只允许读写「已知工作区」的 AGENTS.md：路径必须来自 sessions 扫描或手动登记。
 * 解析后逐项比较（Windows 大小写不敏感），命中返回规范化路径，否则 null。
 */
function resolveWorkspacePath(rawPath) {
  if (typeof rawPath !== 'string' || rawPath.trim() === '') return null
  let target
  try {
    target = resolve(rawPath.trim())
  } catch {
    return null
  }
  const key = target.toLowerCase()
  for (const item of buildWorkspaceList(loadConfig())) {
    if (item.path !== null && item.path.toLowerCase() === key) return item.path
  }
  return null
}

async function handleRead(res, scope, rawPath) {
  if (scope === 'global') {
    const file = globalRulesPath()
    try {
      const text = readFileSync(file, 'utf8')
      return sendJson(res, 200, { text, mtime: mtimeOf(file), exists: true, path: file })
    } catch (error) {
      if (error?.code === 'ENOENT') return sendJson(res, 200, { text: '', mtime: null, exists: false, path: file })
      throw error
    }
  }
  if (scope === 'workspace') {
    const workspacePath = resolveWorkspacePath(rawPath)
    if (workspacePath === null) return sendJson(res, 403, { error: 'workspace not allowed' })
    const file = join(workspacePath, 'AGENTS.md')
    try {
      const text = readFileSync(file, 'utf8')
      return sendJson(res, 200, { text, mtime: mtimeOf(file), exists: true, path: workspacePath })
    } catch (error) {
      if (error?.code === 'ENOENT') {
        return sendJson(res, 200, { text: '', mtime: null, exists: false, path: workspacePath })
      }
      throw error
    }
  }
  return sendJson(res, 400, { error: 'invalid scope' })
}

async function handleSave(req, res) {
  let payload
  try {
    payload = JSON.parse(await readBody(req))
  } catch {
    return sendJson(res, 400, { error: 'invalid JSON body' })
  }
  if (typeof payload?.text !== 'string') return sendJson(res, 400, { error: 'text must be a string' })

  let file
  if (payload.scope === 'global') {
    file = globalRulesPath()
  } else if (payload.scope === 'workspace') {
    const workspacePath = resolveWorkspacePath(payload.path)
    if (workspacePath === null) return sendJson(res, 403, { error: 'workspace not allowed' })
    file = join(workspacePath, 'AGENTS.md')
  } else {
    return sendJson(res, 400, { error: 'invalid scope' })
  }

  mkdirSync(resolve(file, '..'), { recursive: true })
  writeFileSync(file, payload.text, 'utf8')
  return sendJson(res, 200, {
    ok: true,
    bytes: Buffer.byteLength(payload.text, 'utf8'),
    mtime: mtimeOf(file),
  })
}

function handleList(res) {
  const config = loadConfig()
  const workspaces = buildWorkspaceList(config)
  const globalFile = globalRulesPath()
  return sendJson(res, 200, {
    global: {
      path: globalFile,
      exists: existsSync(globalFile),
      mtime: mtimeOf(globalFile),
      configPath: configPath(),
    },
    workspaces,
  })
}

/**
 * 工作区登记 / 显示隐藏。只改 config.json，从不删除任何目录或 AGENTS.md。
 * - add：路径必须已存在且是目录；重复路径视为取消隐藏。
 * - hide/unhide：能还原路径的按 path 记录；无法还原的（missing）按 session 目录名记录。
 */
async function handleManage(req, res) {
  let payload
  try {
    payload = JSON.parse(await readBody(req))
  } catch {
    return sendJson(res, 400, { error: 'invalid JSON body' })
  }
  const op = payload?.op
  if (op !== 'add' && op !== 'hide' && op !== 'unhide') return sendJson(res, 400, { error: 'invalid op' })
  const rawPath = typeof payload?.path === 'string' ? payload.path.trim() : ''
  const dirName = typeof payload?.dirName === 'string' && payload.dirName !== '' ? payload.dirName : null
  if (rawPath === '') return sendJson(res, 400, { error: 'path required' })

  let target
  try {
    target = resolve(rawPath)
  } catch {
    return sendJson(res, 400, { error: 'invalid path' })
  }

  if (op === 'add') {
    let isDirectory = false
    try {
      isDirectory = statSync(target).isDirectory()
    } catch {
      isDirectory = false
    }
    if (!isDirectory) return sendJson(res, 400, { error: 'directory not found' })
  }

  const now = new Date().toISOString()
  const key = target.toLowerCase()
  updateConfig((cfg) => {
    if (op === 'add') {
      const known = cfg.workspaces.find((entry) => typeof entry?.path === 'string' && entry.path.toLowerCase() === key)
      if (known) {
        known.hidden = false
        if (!known.addedAt) known.addedAt = now
        return
      }
      cfg.workspaces.push({ id: pathId(target), path: target, source: 'manual', hidden: false, addedAt: now })
      return
    }

    const hidden = op === 'hide'
    if (dirName !== null && !existsSync(target)) {
      const dirs = new Set(Array.isArray(cfg.hiddenSessionDirs) ? cfg.hiddenSessionDirs : [])
      if (hidden) dirs.add(dirName)
      else dirs.delete(dirName)
      cfg.hiddenSessionDirs = [...dirs]
      return
    }

    const existing = cfg.workspaces.find((entry) => typeof entry?.path === 'string' && entry.path.toLowerCase() === key)
    if (existing) {
      existing.hidden = hidden
      return
    }
    cfg.workspaces.push({
      id: dirName !== null ? workspaceId(dirName) : pathId(target),
      path: target,
      source: 'auto',
      hidden,
      addedAt: now,
    })
  })

  return sendJson(res, 200, { ok: true, workspaces: buildWorkspaceList(loadConfig()) })
}

/** 会话列表（标题 / 最近活动），供「会话」Tab 使用。 */
let queryService = null

async function sessionTitlesOf(sessions) {
  const out = {}
  const debug = {}
  if (!queryService) return { titles: out, debug: { queryService: false } }
  try {
    if (typeof queryService.readTitleSnapshots === 'function') {
      const observations = await queryService.readTitleSnapshots(sessions.map((s) => s.id))
      debug.obsCount = Array.isArray(observations) ? observations.length : -1
      debug.obsSample = Array.isArray(observations) && observations[0] ? JSON.stringify(observations[0]).slice(0, 600) : null
      for (const item of observations || []) {
        if (!item || item.status !== 'fulfilled') continue
        const id = item.sessionId
        const snapshot = item.value && item.value.title
        const title = snapshot && snapshot.title
        if (id && typeof title === 'string' && title.trim()) out[String(id)] = title
      }
    }
  } catch (err) {
    debug.error = String(err && err.message ? err.message : err)
  }
  return { titles: out, debug }
}

async function handleSessions(res, refresh, includeArchived = false, currentSession = '') {
  const config = loadConfig()
  const sessions = listSessions({ force: refresh, includeArchived })
  // 归档只是隐藏：绑定与私有记忆保留；只有真正不存在的会话（目录/工作区删除）才清理。
  const allSessions = listSessions({ force: refresh, includeArchived: true })
  const live = new Set(allSessions.map((s) => 'session:' + s.id))
  const stale = config.bindings.filter((b) => b.target.startsWith('session:') && !live.has(b.target))
  if (stale.length > 0) {
    updateConfig((cfg) => {
      cfg.bindings = cfg.bindings.filter((b) => !(b.target.startsWith('session:') && !live.has(b.target)))
    })
  }
  const { titles, debug } = await sessionTitlesOf(sessions)
  // 清理已删除会话留下的绑定与私有记忆（镜像文件一并删除）。
  // 与左栏一致：工作区目录缺失（如 D:\测试）时注册表里的会话仍存在，不因目录缺失而清理；
  // 只有会话文件本身不存在（不在 allSessions 中）才清理。
  const snapshot = JSON.stringify({ bindings: config.bindings, sessionMemories: config.sessionMemories })
  const validIds = allSessions.map((s) => s.id)
  const removedIds = pruneSessionState(config, validIds)
  if (JSON.stringify({ bindings: config.bindings, sessionMemories: config.sessionMemories }) !== snapshot) {
    saveConfig(config)
  }
  for (const id of removedIds) removeMemoryFile(id)
  // 左栏可见性（dsh-client-ui-workspace/src/client/tree.ts sessionVisible）：
  // 1) origin 为 subagent / side 的会话不进左栏；
  // 2) blank（空会话：仅含 turn/start 之前的事件或没有任何事件）除当前选中会话外全部隐藏；
  // 3) 归档会话在 includeArchived 时才显示（listSessions 已按参数过滤并带 archived 标记）。
  const visible = sessions.filter((s) => {
    if (s.origin === 'subagent' || s.origin === 'side') return false
    if (s.blank === true && s.id !== currentSession) return false
    return true
  })
  return sendJson(res, 200, {
    sessions: visible.map((s) => {
      const binding = findBinding(config, 'session:' + s.id)
      return {
        ...s,
        title: titles[s.id] || s.title || '',
        archived: includeArchived ? s.archived === true : false,
        subagents: Boolean(binding && binding.subagents === true),
        sessionMemoryCount: sessionMemoriesOf(config, 'session:' + s.id).length,
      }
    }),
    debug: Object.keys(titles).length === 0 ? debug : undefined,
  })
}

function handleMemories(res) {
  const config = loadConfig()
  // 1) 有 mirroredAt 但镜像文件被手动删除 → 视为删除该记忆（清理绑定引用）。
  const missing = config.memories.filter((memory) => memory.mirroredAt && !existsSync(memoryFile(memory.id)))
  if (missing.length > 0) {
    updateConfig((cfg) => {
      for (const memory of missing) removeMemory(cfg, memory.id)
    })
  }
  // 2) 历史记忆（无 mirroredAt）补录镜像文件。
  const needMirror = loadConfig().memories.filter((memory) => !memory.mirroredAt)
  if (needMirror.length > 0) {
    updateConfig((cfg) => {
      for (const memory of cfg.memories) {
        if (memory.mirroredAt) continue
        syncMemoryFile(memory)
        memory.mirroredAt = new Date().toISOString()
      }
    })
  }
  const fresh = loadConfig()
  return sendJson(res, 200, {
    memories: fresh.memories.map((memory) => ({ ...memory, path: memoryFile(memory.id) })),
    bindings: fresh.bindings,
    includeSubagents: fresh.includeSubagents === true,
    sessionMemories: fresh.sessionMemories ?? {},
  })
}

async function handleOptions(req, res) {
  const payload = await readBody(req)
  if (!payload || typeof payload !== 'object') return sendJson(res, 400, { error: 'invalid body' })
  if (typeof payload.includeSubagents !== 'boolean') return sendJson(res, 400, { error: 'includeSubagents must be boolean' })
  updateConfig((cfg) => {
    cfg.includeSubagents = payload.includeSubagents
  })
  return sendJson(res, 200, { ok: true, includeSubagents: payload.includeSubagents })
}

async function readJsonBody(req, res) {
  try {
    return JSON.parse(await readBody(req))
  } catch {
    sendJson(res, 400, { error: 'invalid JSON body' })
    return null
  }
}

async function handleSaveMemory(req, res) {
  const payload = await readJsonBody(req, res)
  if (payload === null) return undefined
  const id = typeof payload?.id === 'string' && payload.id !== '' ? payload.id : null
  const name = typeof payload?.name === 'string' ? payload.name.trim() : ''
  const text = typeof payload?.text === 'string' ? payload.text : ''
  if (name === '') return sendJson(res, 400, { error: 'name required' })
  if (text.trim() === '') return sendJson(res, 400, { error: 'text required' })
  const before = loadConfig()
  if (id !== null && !before.memories.some((entry) => entry.id === id)) {
    return sendJson(res, 404, { error: 'memory not found' })
  }
  let saved = null
  const bindTo = typeof payload?.bindTo === 'string' ? payload.bindTo : ''
  const config = updateConfig((cfg) => {
    saved = upsertMemory(cfg, { id, name, text, level: payload.level === 'user' ? 'user' : 'instruction' })
    if (saved) {
      saved.mirroredAt = new Date().toISOString()
      syncMemoryFile(saved)
    }
    if (bindTo !== '' && id === null && saved && saved.id) {
      const validTarget = bindTo === 'global'
        || (bindTo.startsWith('session:') && bindTo.length > 'session:'.length)
        || (bindTo.startsWith('workspace:') && bindTo.length > 'workspace:'.length)
      if (validTarget) {
        const existing = findBinding(cfg, bindTo)
        const ids = existing ? existing.memoryIds.concat([saved.id]) : [saved.id]
        setBinding(cfg, bindTo, ids, existing ? existing.subagents === true : false)
      }
    }
  })
  if (saved) syncMemoryFile(saved)
  return sendJson(res, 200, { ok: true, memory: { ...saved, path: memoryFile(saved.id) }, memories: config.memories.map((memory) => ({ ...memory, path: memoryFile(memory.id) })), bindings: config.bindings })
}

async function handleDeleteMemory(req, res) {
  const payload = await readJsonBody(req, res)
  if (payload === null) return undefined
  const id = typeof payload?.id === 'string' ? payload.id : ''
  if (id === '') return sendJson(res, 400, { error: 'id required' })
  const before = loadConfig()
  if (!before.memories.some((entry) => entry.id === id)) {
    return sendJson(res, 404, { error: 'memory not found' })
  }
  const config = updateConfig((cfg) => {
    removeMemory(cfg, id)
  })
  removeMemoryFile(id)
  return sendJson(res, 200, { ok: true, memories: config.memories, bindings: config.bindings })
}

/**
 * 白名单校验后打开系统文件管理器定位文件/文件夹。
 * 只允许：全局 AGENTS.md、config.json、记忆镜像文件、已登记工作区目录或其 AGENTS.md。
 */
function revealTargets() {
  const targets = [resolve(globalRulesPath()), resolve(configPath())]
  const config = loadConfig()
  for (const workspace of buildWorkspaceList(config)) {
    if (workspace.path) {
      targets.push(resolve(workspace.path))
      targets.push(resolve(join(workspace.path, 'AGENTS.md')))
    }
  }
  return targets
}

function normalizeTarget(value) {
  const resolved = resolve(value)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

async function handleReveal(req, res) {
  const payload = await readJsonBody(req, res)
  if (payload === null) return undefined
  const scope = typeof payload?.scope === 'string' ? payload.scope.trim() : ''
  let target = typeof payload?.path === 'string' ? payload.path.trim() : ''
  if (scope === 'global') target = globalRulesPath()
  else if (scope === 'config') target = configPath()
  if (target === '') return sendJson(res, 400, { error: 'path required' })
  const expanded = target === '~' ? homedir() : target.replace(/^~(?=[\\/])/, homedir())
  const resolved = normalizeTarget(expanded)
  const allowed = revealTargets().some((entry) => normalizeTarget(entry) === resolved)
  const memoriesRoot = normalizeTarget(memoriesDir())
  const insideMemories = resolved.startsWith(memoriesRoot + (process.platform === 'win32' ? '\\' : '/'))
  if (!allowed && !insideMemories) {
    mark({ revealDenied: { target, expanded, resolved, allowed: revealTargets(), memoriesRoot } })
    return sendJson(res, 403, { error: 'path not allowed' })
  }
  revealPath(expanded)
  return sendJson(res, 200, { ok: true })
}

async function handleSessionMemorySave(req, res) {
  const payload = await readJsonBody(req, res)
  if (payload === null) return undefined
  const sessionId = typeof payload?.sessionId === 'string' ? payload.sessionId : ''
  if (sessionId === '') return sendJson(res, 400, { error: 'sessionId required' })
  const id = typeof payload?.id === 'string' && payload.id !== '' ? payload.id : null
  const name = typeof payload?.name === 'string' ? payload.name.trim() : ''
  const text = typeof payload?.text === 'string' ? payload.text : ''
  if (name === '') return sendJson(res, 400, { error: 'name required' })
  if (text.trim() === '') return sendJson(res, 400, { error: 'text required' })
  const key = 'session:' + sessionId
  const before = loadConfig()
  if (id !== null && !sessionMemoriesOf(before, key).some((entry) => entry.id === id)) {
    return sendJson(res, 404, { error: 'session memory not found' })
  }
  let saved = null
  const config = updateConfig((cfg) => {
    saved = upsertSessionMemory(cfg, key, { id, name, text, level: payload.level === 'user' ? 'user' : 'instruction' })
  })
  if (saved) syncMemoryFile(saved)
  return sendJson(res, 200, { ok: true, memory: saved, sessionMemories: config.sessionMemories })
}

async function handleSessionMemoryDelete(req, res) {
  const payload = await readJsonBody(req, res)
  if (payload === null) return undefined
  const sessionId = typeof payload?.sessionId === 'string' ? payload.sessionId : ''
  const id = typeof payload?.id === 'string' ? payload.id : ''
  if (sessionId === '' || id === '') return sendJson(res, 400, { error: 'sessionId and id required' })
  const key = 'session:' + sessionId
  const before = loadConfig()
  if (!sessionMemoriesOf(before, key).some((entry) => entry.id === id)) {
    return sendJson(res, 404, { error: 'session memory not found' })
  }
  const config = updateConfig((cfg) => {
    removeSessionMemory(cfg, key, id)
  })
  removeMemoryFile(id)
  return sendJson(res, 200, { ok: true, sessionMemories: config.sessionMemories })
}

async function handleBind(req, res) {
  const payload = await readJsonBody(req, res)
  if (payload === null) return undefined
  const target = typeof payload?.target === 'string' ? payload.target : ''
  const validTarget = target === 'global'
    || (target.startsWith('session:') && target.length > 'session:'.length)
    || (target.startsWith('workspace:') && target.length > 'workspace:'.length)
  if (!validTarget) return sendJson(res, 400, { error: 'invalid target' })
  if (!Array.isArray(payload?.memoryIds)) return sendJson(res, 400, { error: 'memoryIds must be an array' })
  const config = updateConfig((cfg) => {
    setBinding(cfg, target, payload.memoryIds, payload.subagents === true)
  })
  return sendJson(res, 200, { ok: true, bindings: config.bindings })
}

async function handler(req, res) {
  try {
    const method = String(req.method ?? 'GET').toUpperCase()
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const pathname = url.pathname
    if (pathname === `${ROUTE_PREFIX}/api/list`) {
      if (method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
      return handleList(res)
    }
    if (pathname === `${ROUTE_PREFIX}/api/read`) {
      if (method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
      return handleRead(res, url.searchParams.get('scope'), url.searchParams.get('path'))
    }
    if (pathname === `${ROUTE_PREFIX}/api/save`) {
      if (method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
      const rejection = trustRejection(req)
      if (rejection !== null) return sendJson(res, 403, { error: rejection })
      return handleSave(req, res)
    }
    if (pathname === `${ROUTE_PREFIX}/api/manage`) {
      if (method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
      const rejection = trustRejection(req)
      if (rejection !== null) return sendJson(res, 403, { error: rejection })
      return handleManage(req, res)
    }
    if (pathname === `${ROUTE_PREFIX}/api/sessions`) {
      if (method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
      return handleSessions(
        res,
        url.searchParams.get('refresh') === '1',
        url.searchParams.get('includeArchived') === '1',
        url.searchParams.get('current') || '',
      )
    }
    if (pathname === `${ROUTE_PREFIX}/api/memories`) {
      if (method !== 'GET') return sendJson(res, 405, { error: 'method not allowed' })
      return handleMemories(res)
    }
    if (pathname === `${ROUTE_PREFIX}/api/memory/save`) {
      if (method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
      const rejection = trustRejection(req)
      if (rejection !== null) return sendJson(res, 403, { error: rejection })
      return handleSaveMemory(req, res)
    }
    if (pathname === `${ROUTE_PREFIX}/api/memory/delete`) {
      if (method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
      const rejection = trustRejection(req)
      if (rejection !== null) return sendJson(res, 403, { error: rejection })
      return handleDeleteMemory(req, res)
    }
    if (pathname === `${ROUTE_PREFIX}/api/bind`) {
      if (method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
      const rejection = trustRejection(req)
      if (rejection !== null) return sendJson(res, 403, { error: rejection })
      return handleBind(req, res)
    }
    if (pathname === `${ROUTE_PREFIX}/api/session-memory/save`) {
      if (method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
      const rejection = trustRejection(req)
      if (rejection !== null) return sendJson(res, 403, { error: rejection })
      return handleSessionMemorySave(req, res)
    }
    if (pathname === `${ROUTE_PREFIX}/api/session-memory/delete`) {
      if (method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
      const rejection = trustRejection(req)
      if (rejection !== null) return sendJson(res, 403, { error: rejection })
      return handleSessionMemoryDelete(req, res)
    }
    if (pathname === `${ROUTE_PREFIX}/api/reveal`) {
      if (method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
      const rejection = trustRejection(req)
      if (rejection !== null) return sendJson(res, 403, { error: rejection })
      return handleReveal(req, res)
    }
    if (pathname === `${ROUTE_PREFIX}/api/options`) {
      if (method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' })
      const rejection = trustRejection(req)
      if (rejection !== null) return sendJson(res, 403, { error: rejection })
      return handleOptions(req, res)
    }
    return sendJson(res, 404, { error: 'not found' })
  } catch (error) {
    try {
      sendJson(res, 500, { error: 'internal error' })
    } catch {
      /* 已断开 */
    }
  }
}

function registerRoutes(webServer) {
  const dispose = webServer.register({
    kind: 'prefix',
    path: ROUTE_PREFIX,
    handler: (req, res) => handler(req, res),
  })
  mark({ registered: true, port: webServer.port ?? null })
  return dispose
}

export function apply(ctx) {
  ctx.inject(['webServer'], (inner) => {
    try {
      const viaGet = typeof inner.get === 'function' ? inner.get('sessionQuery') : undefined
      queryService = viaGet || inner.sessionQuery || null
    } catch {
      queryService = inner.sessionQuery || null
    }
    try {
      const dispose = registerRoutes(inner.webServer)
      inner.effect(() => () => dispose())
    } catch {
      /* 路由注册失败不影响其余插件 */
    }
  })
  try {
    registerInjection(ctx)
  } catch {
    /* 注入通道注册失败不影响面板与路由 */
  }
}
