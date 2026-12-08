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
  const body = IS_WIN
    ? dirPath.replace(/:/g, '').replace(/\\/g, '-')
    : dirPath.replace(/^\/+/, '').replace(/\/+/g, '-')
  return '--' + body + '--'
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
    return Object.values(table)
      .filter((entry) => entry && typeof entry.path === 'string' && entry.path !== '')
      .map((entry) => ({
        path: entry.path,
        title: typeof entry.title === 'string' ? entry.title : null,
        sessionIds: Array.isArray(entry.sessionIds) ? entry.sessionIds.filter((id) => typeof id === 'string') : [],
      }))
  } catch {
    return []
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
    const next = join(cur, name)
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
  const registryDirs = new Set(registry.map((entry) => encodeSessionDir(entry.path)))
  const scanned = scanSessionDirs(root).filter((item) => registryDirs.size === 0 || registryDirs.has(item.dirName))
  const manual = Array.isArray(config?.workspaces) ? config.workspaces : []
  const hiddenDirs = new Set(Array.isArray(config?.hiddenSessionDirs) ? config.hiddenSessionDirs : [])
  const manualByPath = new Map()
  for (const entry of manual) {
    if (entry?.path) manualByPath.set(entry.path.toLowerCase(), entry)
  }

  const out = []
  const seenPaths = new Set()

  for (const item of scanned) {
    const decoded = item.path
    const key = decoded === null ? null : decoded.toLowerCase()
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

  for (const workspace of registry) {
    const dirName = encodeSessionDir(workspace.path)
    if (scanned.some((item) => item.dirName === dirName)) continue
    const status = rulesStatus(workspace.path)
    const exists = isDir(workspace.path)
    out.push({
      id: workspaceId(dirName),
      path: workspace.path,
      dirName,
      displayName: workspace.title || basename(workspace.path),
      exists,
      hasRules: status.hasRules,
      stSize: status.stSize,
      lastActive: mtimeMs(join(root, dirName)),
      source: 'auto',
      hidden: hiddenDirs.has(dirName),
      missing: !exists,
    })
    seenPaths.add(workspace.path.toLowerCase())
  }

  for (const entry of manual) {
    const key = entry.path.toLowerCase()
    if (seenPaths.has(key)) continue
    seenPaths.add(key)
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

  out.sort((a, b) => (b.lastActive ?? 0) - (a.lastActive ?? 0))
  // 工作区层跟随 DSH：目录被删除的工作区直接移除（与左栏一致），不再显示「目录不存在」。
  return out.filter((entry) => entry.exists)
}
