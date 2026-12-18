// 会话目录扫描：读取每个 session 的标题、活动时间与左栏可见性元数据。
// 数据源：<DSH_HOME>/sessions/<工作区编码>/session-<uuid>/session.v4.jsonl.zstd
// 规则镜像 DSH：sessionListMetadata（blank / lastPromptAt）与 session-list 的 updatedAt。
// Node 26 自带 zstd 解压，不引第三方依赖。
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { zstdDecompressSync } from 'node:zlib'
import { sessionsRoot, decodeSessionDir, encodeSessionDir, readWorkspaceRegistry } from './workspaces.js'
import { dshHome } from './store.js'

const FILE_NAME = 'session.v4.jsonl.zstd'
// 超过该大小的会话不读元数据（与 DSH cold cache miss 一致：blank 视为未知=false，仍可见）。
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

function emptyMeta() {
  return { header: null, title: null, blank: false, lastPromptAt: null }
}

/**
 * 从解压后的会话文本里取 header / 最后一条标题 / sessionListMetadata 投影。
 * 规则（dsh-session-query/src/list-metadata.ts）：
 *   init { blank: true, lastPromptAt: null }
 *   blank = state.blank && event.type !== 'turn/start'（遇到任意非 turn/start 事件即 false）
 *   lastPromptAt = event.type === 'user/message' && data.source.kind === 'user' ? event.time : 旧值
 * 标题事件形如 {"type":"session/title","data":{"title":"..."}}，用户改名会追加新事件。
 */
export function parseSessionText(text) {
  const lines = text.split('\n')
  let header = null
  let title = null
  let blank = true
  let lastPromptAt = null
  for (const line of lines) {
    if (!line) continue
    if (!header) {
      try {
        const value = JSON.parse(line)
        if (value && value.type === 'session') {
          header = value
          continue
        }
      } catch {
        // 忽略损坏行
      }
    }
    const typeMatch = /^\{"type":"([^"]+)"/.exec(line) || /"type":"([^"]+)"/.exec(line)
    if (!typeMatch) {
      if (line.includes('"type":"session/title"')) {
        try {
          const value = JSON.parse(line)
          const next = value?.data?.title
          if (typeof next === 'string' && next.trim()) title = next.trim()
        } catch {
          // 忽略损坏行
        }
      }
      continue
    }
    const type = typeMatch[1]
    if (type !== 'turn/start') blank = false
    if (type === 'session/title') {
      try {
        const value = JSON.parse(line)
        const next = value?.data?.title
        if (typeof next === 'string' && next.trim()) title = next.trim()
      } catch {
        // 忽略损坏行
      }
    } else if (type === 'user/message') {
      try {
        const value = JSON.parse(line)
        const source = value?.data?.source
        if (source && source.kind === 'user' && typeof value.time === 'number') {
          lastPromptAt = value.time
        }
      } catch {
        // 忽略损坏行
      }
    }
  }
  if (header === null) return emptyMeta()
  return { header, title, blank, lastPromptAt }
}

function cachedMeta(file, stat, force) {
  if (!force) {
    const hit = cache.get(file)
    if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) return hit.meta
  }
  let meta = emptyMeta()
  if (stat.size <= MAX_READ_BYTES) {
    try {
      meta = parseSessionText(zstdDecompressSync(readFileSync(file)).toString('utf8'))
    } catch {
      // 损坏或未写完的会话文件：与 DSH cold cache miss 一致，blank=false 仍可见。
    }
  }
  cache.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, meta })
  if (cache.size > CACHE_LIMIT) cache.clear()
  return meta
}

/** 把 header/projection 元数据折算为列表行（updatedAt 规则与 DSH 一致）。 */
function summarize(id, meta, stat, workspace, dirName, inWorkspace) {
  const createdAt = typeof meta.header?.createdAt === 'number' && Number.isFinite(meta.header.createdAt)
    ? meta.header.createdAt
    : null
  const lastPromptAt = typeof meta.lastPromptAt === 'number' && Number.isFinite(meta.lastPromptAt)
    ? meta.lastPromptAt
    : null
  const updatedAt = Math.max(createdAt ?? 0, lastPromptAt ?? 0)
  return {
    id,
    title: meta.title || '',
    workspace: workspace ? workspace.path : null,
    workspaceDir: dirName,
    workspaceId: workspace ? workspace.id ?? null : null,
    workspaceTitle: workspace ? workspace.title || '' : '',
    inWorkspace,
    createdAt,
    updatedAt,
    lastActive: updatedAt,
    size: stat.size,
    blank: meta.blank === true,
    origin: typeof meta.header?.origin === 'string' ? meta.header.origin : undefined,
    parentSessionId: typeof meta.header?.parentSession === 'string' ? meta.header.parentSession : undefined,
    cwd: typeof meta.header?.cwd === 'string' ? meta.header.cwd : undefined,
  }
}

/** 扫描全部会话（磁盘目录视角），按 DSH 编码目录还原工作区路径。 */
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
      const workspace = workspacePath === null ? null : { id: null, path: workspacePath, title: '' }
      out.push(summarize(sessionEntry.name, meta, stat, workspace, workspaceEntry.name, false))
    }
  }
  return out
}

/**
 * 左栏同源会话列表：
 * - 注册表工作区按 workspace.sessionIds 取成员（成员顺序即归属，最终按 recency 排序由调用方处理）；
 * - 磁盘上未入册的会话（strays）保留为未分组行（workspace=null），交由客户端放入未分组；
 * - 元数据：blank / lastPromptAt / origin / cwd，updatedAt = max(createdAt, lastPromptAt)。
 * @param root - 会话根目录，默认 DSH_HOME/sessions。
 * @param force - 忽略元数据缓存。
 * @param includeArchived - true 时返回全部并带 archived 标记；false 时过滤已归档。
 */
export function listSessions({ root = sessionsRoot(), force = false, includeArchived = false } = {}) {
  let out = []
  const seen = new Set()
  // 传入自定义 root（测试/边界）时走目录扫描；默认根目录按 registry 驱动，与左栏一致。
  const registry = root === sessionsRoot() ? readWorkspaceRegistry() : []
  if (registry.length > 0) {
    for (const ws of registry) {
      const dirName = encodeSessionDir(ws.path)
      const workspace = { id: ws.id, path: ws.path, title: ws.title }
      for (const id of ws.sessionIds) {
        if (seen.has(id)) continue
        const file = join(root, dirName, id, FILE_NAME)
        const stat = statOrNull(file)
        if (!stat || !stat.isFile()) continue
        seen.add(id)
        const meta = cachedMeta(file, stat, force)
        out.push(summarize(id, meta, stat, workspace, dirName, true))
      }
    }
    // 磁盘上未入册的会话（strays）保留，客户端按左栏归入 Ungrouped；blank 的仍会被隐藏。
    for (const entry of scanAllSessions(root, force)) {
      if (seen.has(entry.id)) continue
      seen.add(entry.id)
      out.push(entry)
    }
  } else {
    out = scanAllSessions(root, force)
  }
  out.sort((a, b) => {
    if (b.updatedAt !== a.updatedAt) return b.updatedAt - a.updatedAt
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
  const archived = readArchivedSessionIds()
  if (includeArchived) {
    for (const entry of out) entry.archived = archived.has(entry.id)
    return out
  }
  if (archived.size === 0) return out
  return out.filter((entry) => !archived.has(entry.id))
}
