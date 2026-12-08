import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { homedir } from 'node:os'

export function dshHome() {
  return process.env.DSH_HOME ?? join(homedir(), '.dsh')
}

let legacyMigrated = false

/** 旧包名 dsh-memory-scope 的数据目录迁移到新名，保留原目录。 */
function migrateLegacyDir() {
  if (legacyMigrated) return
  legacyMigrated = true
  try {
    const legacy = join(dshHome(), 'memory-scope')
    const target = join(dshHome(), 'memory-constraint')
    if (!existsSync(join(target, 'config.json')) && existsSync(join(legacy, 'config.json'))) {
      cpSync(legacy, target, { recursive: true, force: false })
    }
  } catch { /* 迁移失败时按新目录继续，不阻塞面板 */ }
}

export function configDir() {
  migrateLegacyDir()
  return join(dshHome(), 'memory-constraint')
}

export function configPath() {
  return join(configDir(), 'config.json')
}

export function emptyConfig() {
  return { version: 2, workspaces: [], hiddenSessionDirs: [], memories: [], bindings: [], sessionMemories: {}, includeSubagents: false }
}

/** 读取配置；文件缺失或损坏时回退到空配置。 */
export function loadConfig() {
  try {
    const raw = JSON.parse(readFileSync(configPath(), 'utf8'))
    return normalizeConfig(raw)
  } catch {
    return emptyConfig()
  }
}

/**
 * v1 -> v2：v1 只有 workspaces / hiddenSessionDirs。
 * 缺失的 memories / bindings 置空，不破坏既有配置。
 */
export function normalizeConfig(raw) {
  const workspaces = Array.isArray(raw?.workspaces)
    ? raw.workspaces
      .filter((entry) => entry && typeof entry.path === 'string' && entry.path !== '')
      .map((entry) => ({
        id: typeof entry.id === 'string' ? entry.id : null,
        path: entry.path,
        source: entry.source === 'manual' ? 'manual' : 'auto',
        hidden: Boolean(entry.hidden),
        addedAt: typeof entry.addedAt === 'string' ? entry.addedAt : null,
      }))
    : []
  const hiddenSessionDirs = Array.isArray(raw?.hiddenSessionDirs)
    ? raw.hiddenSessionDirs.filter((name) => typeof name === 'string')
    : []
  const memories = Array.isArray(raw?.memories)
    ? raw.memories
      .filter((entry) => entry && typeof entry.text === 'string')
      .map((entry) => ({
        id: typeof entry.id === 'string' && entry.id !== '' ? entry.id : memoryId(),
        name: typeof entry.name === 'string' && entry.name.trim() !== '' ? entry.name.trim() : '未命名记忆',
        text: entry.text,
        createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : new Date().toISOString(),
        level: entry.level === 'user' ? 'user' : 'instruction',
        ...(typeof entry.mirroredAt === 'string' ? { mirroredAt: entry.mirroredAt } : {}),
      }))
    : []
  const sessionMemories = {}
  if (raw?.sessionMemories && typeof raw.sessionMemories === 'object') {
    for (const [key, list] of Object.entries(raw.sessionMemories)) {
      if (!key.startsWith('session:') || !Array.isArray(list)) continue
      const cleaned = list
        .filter((entry) => entry && typeof entry.text === 'string')
        .map((entry) => ({
          id: typeof entry.id === 'string' && entry.id !== '' ? entry.id : memoryId(),
          name: typeof entry.name === 'string' && entry.name.trim() !== '' ? entry.name.trim() : '未命名记忆',
          text: entry.text,
          createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : new Date().toISOString(),
          level: entry.level === 'user' ? 'user' : 'instruction',
        }))
      if (cleaned.length > 0) sessionMemories[key] = cleaned
    }
  }
  const known = new Set(memories.map((entry) => entry.id))
  const bindings = Array.isArray(raw?.bindings)
    ? raw.bindings
      .filter((entry) => entry && typeof entry.target === 'string' && entry.target !== '')
      .map((entry) => {
        const binding = {
          target: entry.target,
          memoryIds: Array.isArray(entry.memoryIds)
            ? [...new Set(entry.memoryIds.filter((id) => typeof id === 'string' && known.has(id)))]
            : [],
        }
        if (entry.subagents === true) binding.subagents = true
        return binding
      })
    : []
  return { version: 2, workspaces, hiddenSessionDirs, memories, bindings, sessionMemories, includeSubagents: raw?.includeSubagents === true }
}

export function saveConfig(config) {
  mkdirSync(configDir(), { recursive: true })
  const normalized = normalizeConfig(config)
  writeFileSync(configPath(), `${JSON.stringify(normalized, null, 2)}\n`, 'utf8')
  return normalized
}

/** 更新配置的原子读改写。 */
export function updateConfig(mutate) {
  const config = loadConfig()
  const next = mutate(config) ?? config
  return saveConfig(next)
}

export function memoryId() {
  return `mem-${randomBytes(3).toString('hex')}`
}

/** 新增或更新一条记忆；返回写入后的记忆。 */
export function upsertMemory(config, { id, name, text, level = 'instruction' }) {
  const existing = id ? config.memories.find((entry) => entry.id === id) : null
  if (existing) {
    existing.name = name
    existing.text = text
    existing.level = level === 'user' ? 'user' : 'instruction'
    return existing
  }
  const memory = {
    id: memoryId(),
    name,
    text,
    level: level === 'user' ? 'user' : 'instruction',
    createdAt: new Date().toISOString(),
  }
  config.memories.push(memory)
  return memory
}

/** 删除记忆，同时清理所有绑定里的引用。 */
export function removeMemory(config, id) {
  config.memories = config.memories.filter((entry) => entry.id !== id)
  for (const binding of config.bindings) {
    binding.memoryIds = binding.memoryIds.filter((memoryIdValue) => memoryIdValue !== id)
  }
}

/** 设置一个 target 绑定的记忆（空数组即解绑）。 */
export function setBinding(config, target, memoryIds, subagents) {
  const known = new Set(config.memories.map((entry) => entry.id))
  const ids = [...new Set(memoryIds.filter((id) => known.has(id)))]
  config.bindings = config.bindings.filter((entry) => entry.target !== target)
  if (ids.length === 0 && subagents !== true) return
  const binding = { target, memoryIds: ids }
  if (subagents === true) binding.subagents = true
  config.bindings.push(binding)
}

/** 查找某目标的绑定；不存在返回 null。 */
export function findBinding(config, target) {
  return config.bindings.find((entry) => entry.target === target) || null
}

function targetKey(target) {
  return target.startsWith('workspace:') ? `workspace:${target.slice('workspace:'.length).toLowerCase()}` : target
}

/**
 * 解析一个会话实际注入的记忆（显式绑定并集，不回退）：
 * session:<id> ∪ workspace:<当前工作区> ∪ global，去重保序。
 */
export function resolveMemoryIds(config, { sessionId, workspacePath }) {
  const targets = new Set(['global'])
  if (sessionId) targets.add(`session:${sessionId}`)
  if (workspacePath) targets.add(`workspace:${workspacePath.toLowerCase()}`)
  const ids = []
  const seen = new Set()
  for (const binding of config.bindings) {
    if (!targets.has(targetKey(binding.target))) continue
    for (const id of binding.memoryIds) {
      if (seen.has(id)) continue
      seen.add(id)
      ids.push(id)
    }
  }
  return ids
}

export function boundMemories(config, { sessionId, workspacePath }) {
  const ids = resolveMemoryIds(config, { sessionId, workspacePath })
  const byId = new Map(config.memories.map((entry) => [entry.id, entry]))
  return ids.map((id) => byId.get(id)).filter(Boolean)
}

/** 读取某会话的私有记忆（对话中新建的记忆）。 */
export function sessionMemoriesOf(config, sessionKey) {
  const list = config.sessionMemories?.[sessionKey]
  return Array.isArray(list) ? list : []
}

/** 新增或更新一条会话私有记忆；返回写入后的记忆。 */
export function upsertSessionMemory(config, sessionKey, { id, name, text, level = 'instruction' }) {
  if (!config.sessionMemories || typeof config.sessionMemories !== 'object') config.sessionMemories = {}
  if (!Array.isArray(config.sessionMemories[sessionKey])) config.sessionMemories[sessionKey] = []
  const list = config.sessionMemories[sessionKey]
  const existing = id ? list.find((entry) => entry.id === id) : null
  if (existing) {
    existing.name = name
    existing.text = text
    existing.level = level === 'user' ? 'user' : 'instruction'
    return existing
  }
  const memory = { id: memoryId(), name, text, level: level === 'user' ? 'user' : 'instruction', createdAt: new Date().toISOString() }
  list.push(memory)
  return memory
}

/** 删除一条会话私有记忆；该会话空了就移除键。 */
export function removeSessionMemory(config, sessionKey, id) {
  const list = config.sessionMemories?.[sessionKey]
  if (!Array.isArray(list)) return
  config.sessionMemories[sessionKey] = list.filter((entry) => entry.id !== id)
  if (config.sessionMemories[sessionKey].length === 0) delete config.sessionMemories[sessionKey]
}

/**
 * 一个会话实际注入的记忆：会话私有记忆（总是）+ 绑定到它的库记忆（显式并集）。
 * 私有记忆排在前，便于用户先看到自己写的东西。
 */
export function memoriesForSession(config, { sessionId, workspacePath }) {
  const own = sessionId ? sessionMemoriesOf(config, `session:${sessionId}`) : []
  const library = boundMemories(config, { sessionId, workspacePath })
  return [...own, ...library]
}

/**
 * 清理已不存在（删除/归档）会话留下的绑定与私有记忆。
 * @returns 被清理掉的私有记忆 id（供调用方删除镜像文件）。
 */
export function pruneSessionState(config, validSessionIds) {
  const valid = new Set(validSessionIds)
  const removedIds = []
  config.bindings = config.bindings.filter((binding) => {
    if (!binding.target.startsWith('session:')) return true
    return valid.has(binding.target.slice('session:'.length))
  })
  if (config.sessionMemories && typeof config.sessionMemories === 'object') {
    for (const key of Object.keys(config.sessionMemories)) {
      const id = key.slice('session:'.length)
      if (valid.has(id)) continue
      const list = config.sessionMemories[key]
      if (Array.isArray(list)) for (const memory of list) if (memory && memory.id) removedIds.push(memory.id)
      delete config.sessionMemories[key]
    }
  }
  return removedIds
}
