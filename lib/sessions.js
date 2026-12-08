// 会话目录扫描：读取每个 session 的标题与创建时间。
// 数据源：<DSH_HOME>/sessions/<工作区编码>/session-<uuid>/session.v4.jsonl.zstd
// Node 26 自带 zstd 解压，不引第三方依赖。
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { zstdDecompressSync } from 'node:zlib'
import { sessionsRoot, decodeSessionDir, encodeSessionDir, readWorkspaceRegistry } from './workspaces.js'
import { dshHome } from './store.js'

const FILE_NAME = 'session.v4.jsonl.zstd'
// 超过该大小的会话不读标题（只保留短 id），避免列表页解压几百 MB。
const MAX_READ_BYTES = 48 * 1024 * 1024
const CACHE_LIMIT = 2000
const cache = new Map()

/** DSH 归档会话标记（storages/workspace.json 的 global.archivedSessionIds）。 */
export function readArchivedSessionIds() {
  try {
    const raw = JSON.parse(readFileSync(join(dshHome(), 'storages', 'workspace.json'), 'utf8'))
    const ids = raw?.global?.archivedSessionIds
    return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

function statOrNull(file) {
  try {
    return statSync(file)
  } catch {
    return null
  }
}

/**
 * 从解压后的会话文本里取 header 与最后一条标题。
 * 标题事件形如 {"type":"session/title","data":{"title":"..."}}，用户改名会追加新事件。
 */
export function parseSessionText(text) {
  const lines = text.split('\n')
  let header = null
  let title = null
  for (const line of lines) {
    if (!line) continue
    if (!header) {
      try {
        const value = JSON.parse(line)
        if (value && value.type === 'session') header = value
      } catch {
        // 忽略损坏行
      }
      continue
    }
    if (line.includes('"type":"session/title"')) {
      try {
        const value = JSON.parse(line)
        const next = value?.data?.title
        if (typeof next === 'string' && next.trim()) title = next.trim()
      } catch {
        // 忽略损坏行
      }
    }
  }
  return { header, title }
}

function cachedMeta(file, stat, force) {
  if (!force) {
    const hit = cache.get(file)
    if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) return hit.meta
  }
  let meta = { header: null, title: null }
  if (stat.size <= MAX_READ_BYTES) {
    try {
      meta = parseSessionText(zstdDecompressSync(readFileSync(file)).toString('utf8'))
    } catch {
      // 损坏或未写完的会话文件：降级为短 id
    }
  }
  cache.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, meta })
  if (cache.size > CACHE_LIMIT) cache.clear()
  return meta
}

/** 扫描全部会话，按最近活动降序返回。 */
function scanAllSessions(root, force) {
  const out = []
  let workspaceEntries = []
  try {
    workspaceEntries = readdirSync(root, { withFileTypes: true })
  } catch {
    return out
  }
  for (const workspaceEntry of workspaceEntries) {
    if (!workspaceEntry.isDirectory()) continue
    if (!workspaceEntry.name.startsWith('--') || !workspaceEntry.name.endsWith('--')) continue
    const workspaceDir = join(root, workspaceEntry.name)
    const workspacePath = decodeSessionDir(workspaceEntry.name)
    let sessionEntries = []
    try {
      sessionEntries = readdirSync(workspaceDir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const sessionEntry of sessionEntries) {
      if (!sessionEntry.isDirectory() || !sessionEntry.name.startsWith('session-')) continue
      const file = join(workspaceDir, sessionEntry.name, FILE_NAME)
      const stat = statOrNull(file)
      if (!stat || !stat.isFile()) continue
      const meta = cachedMeta(file, stat, force)
      out.push({
        id: sessionEntry.name,
        title: meta.title || '',
        workspace: workspacePath,
        workspaceDir: workspaceEntry.name,
        createdAt: meta.header?.createdAt ?? null,
        lastActive: stat.mtimeMs,
        size: stat.size,
      })
    }
  }
  return out
}

export function listSessions({ root = sessionsRoot(), force = false, includeArchived = false } = {}) {
  // 传入自定义 root（测试/边界）时走目录扫描；默认根目录按 registry 驱动，与左栏一致。
  const registry = root === sessionsRoot() ? readWorkspaceRegistry() : []
  let out = []
  if (registry.length > 0) {
    for (const workspace of registry) {
      const dirName = encodeSessionDir(workspace.path)
      for (const id of workspace.sessionIds) {
        const file = join(root, dirName, id, FILE_NAME)
        const stat = statOrNull(file)
        if (!stat || !stat.isFile()) continue
        const meta = cachedMeta(file, stat, force)
        out.push({
          id,
          title: meta.title || '',
          workspace: workspace.path,
          workspaceDir: dirName,
          createdAt: meta.header?.createdAt ?? null,
          lastActive: stat.mtimeMs,
          size: stat.size,
        })
      }
    }
  } else {
    out = scanAllSessions(root, force)
  }
  out.sort((a, b) => (b.lastActive ?? 0) - (a.lastActive ?? 0))
  const archived = readArchivedSessionIds()
  if (includeArchived) {
    for (const entry of out) entry.archived = archived.has(entry.id)
    return out
  }
  if (archived.size === 0) return out
  return out.filter((entry) => !archived.has(entry.id))
}
