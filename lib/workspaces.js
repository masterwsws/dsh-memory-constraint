import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { homedir } from 'node:os'

const IS_WIN = process.platform === 'win32'

/**
 * 由工作区路径生成 sessions 目录名（与 DSH 编码规则一致）。
 * @param dirPath - 绝对路径。
 * @returns Windows 形如 --D-Apps-work--，POSIX 形如 --home-user-work--。
 */
export function encodeSessionDir(dirPath) {
  if (typeof dirPath !== 'string' || dirPath.length === 0) return '----'
  let readable = ''
  let separatorRun = false
  for (let i = 0; i < dirPath.length; i += 1) {
    const code = dirPath.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch === '/' || ch === '\\' || ch === ':') {
      if (!separatorRun) readable += '-'
      separatorRun = true
    } else if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) {
      readable += ch
      separatorRun = false
    } else {
      readable += '~' + code.toString(16).toUpperCase().padStart(4, '0')
      separatorRun = false
    }
  }
  const slug = readable.replace(/^-+/, '') || 'root'
  return '--' + slug.slice(0, 251) + '--'
}

/**
 * 读取 DSH 的工作区注册表（storages/workspace.json 的 tables.workspaces）。
 * 它是左栏工作区/会话列表的权威来源；读不到返回空数组（回退到目录扫描）。
 */
export function readWorkspaceRegistry() {
  try {
    const raw = JSON.parse(readFileSync(join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'storages', 'workspace.json'), 'utf8'))
    const table = raw?.tables?.workspaces
    if (!table || typeof table !== 'object') return []
    const order = Array.isArray(raw?.global?.workspaceIds)
      ? raw.global.workspaceIds.filter((id) => typeof id === 'string')
      : []
    const ids = order.filter((id) => table[id] != null)
    // 注册表里存在但不在 global.workspaceIds 的记录也保留在末尾（不丢数据）。
    for (const id of Object.keys(table)) if (!ids.includes(id)) ids.push(id)
    return ids
      .map((id) => ({ id, entry: table[id] }))
      .filter(({ entry }) => entry && typeof entry.path === 'string' && entry.path !== '')
      .map(({ id, entry }) => ({
        id,
        path: entry.path,
        title: typeof entry.title === 'string' ? entry.title : null,
        sessionIds: Array.isArray(entry.sessionIds) ? entry.sessionIds.filter((sid) => typeof sid === 'string') : [],
        createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : null,
        updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : null,
      }))
  } catch {
    return []
  }
}

/** 读取注册表全局状态：归档 / 置顶会话 id 集合（与左栏一致）。 */
export function readWorkspaceGlobal() {
  try {
    const raw = JSON.parse(readFileSync(join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'storages', 'workspace.json'), 'utf8'))
    const g = raw?.global ?? {}
    const list = (value) => (Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [])
    return { archivedSessionIds: list(g.archivedSessionIds), pinnedSessionIds: list(g.pinnedSessionIds) }
  } catch {
    return { archivedSessionIds: [], pinnedSessionIds: [] }
  }
}

/** sessions 根目录：每个子目录名是一个工作区编码。 */
export function sessionsRoot() {
  return join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'sessions')
}

function isDir(p) {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

function mtimeMs(p) {
  try {
    return statSync(p).mtimeMs
  } catch {
    return null
  }
}

/**
 * DFS 分词回溯：编码是有损的（目录名自带 '-'），只能靠 stat 验证。
 * segments[i..] 尝试切成 1..N 段拼成真实目录名，命中目录才继续。
 */
/** 还原 DSH projectKey 的 ~XXXX 转义（UTF-16 码元十六进制，4 位）。 */
function unescapeSegment(name) {
  return name.replace(/~([0-9A-Fa-f]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
}

function backtrack(segments, i, cur, out, budget) {
  if (budget.n <= 0) return
  if (i >= segments.length) {
    if (isDir(cur)) out.push(cur)
    return
  }
  for (let j = i + 1; j <= segments.length; j += 1) {
    budget.n -= 1
    if (budget.n <= 0) return
    const name = segments.slice(i, j).join('-')
    const next = join(cur, unescapeSegment(name))
    if (isDir(next)) backtrack(segments, j, next, out, budget)
  }
}

/**
 * 把 session 目录名还原成工作区绝对路径。
 * 失败（目录已被删/编码不合法）返回 null，绝不返回猜测路径。
 */
export function decodeSessionDir(dirName, budget = { n: 4000 }) {
  if (typeof dirName !== 'string' || !dirName.startsWith('--') || !dirName.endsWith('--')) return null
  const body = dirName.slice(2, -2)
  if (body === '') return null
  const segments = body.split('-').filter((part) => part !== '')
  if (segments.length < (IS_WIN ? 2 : 1)) return null
  const out = []
  if (IS_WIN) {
    const drive = segments[0]
    if (!/^[A-Za-z]$/.test(drive)) return null
    backtrack(segments, 1, `${drive.toUpperCase()}:\\`, out, budget)
  } else {
    backtrack(segments, 0, '/', out, budget)
  }
  return out.length > 0 ? out[0] : null
}

/** 扫描 sessions 目录，返回按目录 mtime 降序排列的条目。 */
export function scanSessionDirs(root = sessionsRoot()) {
  let entries = []
  try {
    entries = readdirSync(root, { withFileTypes: true })
  } catch {
    return []
  }
  const items = []
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    if (!entry.name.startsWith('--') || !entry.name.endsWith('--')) continue
    const dirPath = join(root, entry.name)
    items.push({
      dirName: entry.name,
      dirPath,
      mtime: mtimeMs(dirPath),
      path: decodeSessionDir(entry.name),
    })
  }
  items.sort((a, b) => (b.mtime ?? 0) - (a.mtime ?? 0))
  return items
}

/** 由 session 目录名派生稳定 id，形如 ws-3f2a。 */
export function workspaceId(dirName) {
  return `ws-${createHash('sha1').update(dirName).digest('hex').slice(0, 4)}`
}

/** 工作区 AGENTS.md 的状态。 */
export function pathId(targetPath) {
  return `ws-${createHash('sha1').update(String(targetPath).toLowerCase()).digest('hex').slice(0, 4)}`
}

export function rulesStatus(workspacePath) {
  const file = join(workspacePath, 'AGENTS.md')
  try {
    const info = statSync(file)
    if (!info.isFile()) return { hasRules: false, stSize: 0 }
    return { hasRules: true, stSize: info.size }
  } catch {
    return { hasRules: false, stSize: 0 }
  }
}

/**
 * 合并 sessions 扫描结果与持久化配置，生成 API 需要的列表。
 * - 扫描到的目录按编码还原路径；还原失败标记 missing 并保留 dirName 供展示。
 * - 配置里手动添加、但 sessions 里没有的路径同样列出。
 */
export function buildWorkspaceList(config, root = sessionsRoot()) {
  const registry = readWorkspaceRegistry()
  const manual = Array.isArray(config?.workspaces) ? config.workspaces : []
  const hiddenDirs = new Set(Array.isArray(config?.hiddenSessionDirs) ? config.hiddenSessionDirs : [])
  const manualByPath = new Map()
  for (const entry of manual) {
    if (entry?.path) manualByPath.set(entry.path.toLowerCase(), entry)
  }

  const out = []
  const seenPaths = new Set()

  // 1) 注册表条目：严格按 DSH 的 global.workspaceIds 顺序展示。
  for (const workspace of registry) {
    const dirName = encodeSessionDir(workspace.path)
    const stored = manualByPath.get(workspace.path.toLowerCase())
    const status = rulesStatus(workspace.path)
    const exists = isDir(workspace.path)
    const members = workspace.sessionIds
    // 目录已不存在、且没有任何会话的空壳登记（如已删除的「测试」）：左栏已不再展示，
    // 插件也跳过，避免留下无法打开、也无法编辑规则的幽灵条目。
    if (!exists && members.length === 0) continue
    const lastActive = mtimeMs(join(root, dirName))
      ?? (members.length > 0 ? maxSessionUpdatedAt(root, dirName, workspace.sessionIds) : null)
      ?? (workspace.updatedAt ? Date.parse(workspace.updatedAt) || null : null)
      ?? (workspace.createdAt ? Date.parse(workspace.createdAt) || null : null)
    out.push({
      id: workspace.id ?? workspaceId(dirName),
      workspaceId: workspace.id ?? null,
      path: workspace.path,
      dirName,
      displayName: workspace.title || basename(workspace.path),
      exists,
      hasRules: status.hasRules,
      stSize: status.stSize,
      lastActive,
      source: 'auto',
      hidden: hiddenDirs.has(dirName) || Boolean(stored?.hidden),
      missing: !exists,
      sessionCount: members.length,
    })
    seenPaths.add(workspace.path.toLowerCase())
  }

  // 2) 手动添加、但不在注册表中的附加条目（排注册表条目之后）。
  if (registry.length === 0) {
    // 读不到注册表时退回目录扫描（保持容错）。
    for (const item of scanSessionDirs(root)) {
      const decoded = item.path
      const key = decoded === null ? null : decoded.toLowerCase()
      if (key !== null && seenPaths.has(key)) continue
      const stored = key === null ? undefined : manualByPath.get(key)
      const status = decoded === null ? { hasRules: false, stSize: 0 } : rulesStatus(decoded)
      out.push({
        id: stored?.id ?? workspaceId(item.dirName),
        path: decoded,
        dirName: item.dirName,
        displayName: decoded === null ? item.dirName : basename(decoded),
        exists: decoded !== null,
        hasRules: status.hasRules,
        stSize: status.stSize,
        lastActive: item.mtime,
        source: stored?.source ?? 'auto',
        hidden: hiddenDirs.has(item.dirName) || Boolean(stored?.hidden),
        missing: decoded === null,
      })
      if (key !== null) seenPaths.add(key)
    }
  }

  for (const entry of manual) {
    const key = entry.path.toLowerCase()
    if (seenPaths.has(key)) continue
    seenPaths.add(key)
    // 旧版本自动登记、但目录已不存在的残留条目（如早期写入的 .../DeepSeek/work）不再展示；
    // 用户显式手动添加的条目仍保留并标记 missing，便于察觉目录被移动/删除。
    if ((entry.source ?? 'auto') !== 'manual' && !isDir(entry.path)) continue
    const status = rulesStatus(entry.path)
    out.push({
      id: entry.id ?? workspaceId(entry.path),
      path: entry.path,
      dirName: null,
      displayName: basename(entry.path),
      exists: isDir(entry.path),
      hasRules: status.hasRules,
      stSize: status.stSize,
      lastActive: mtimeMs(entry.path),
      source: 'manual',
      hidden: Boolean(entry.hidden),
      missing: !isDir(entry.path),
    })
  }

  return out
}

function maxSessionUpdatedAt(root, dirName, ids) {
  let max = null
  for (const id of ids) {
    const file = join(root, dirName, id, 'session.v4.jsonl.zstd')
    const info = statOrNull(file)
    if (info) max = max === null ? info.mtimeMs : Math.max(max, info.mtimeMs)
  }
  return max
}

function statOrNull(file) {
  try {
    return statSync(file)
  } catch {
    return null
  }
}
