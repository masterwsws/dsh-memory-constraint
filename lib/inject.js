// 记忆注入：在 agent/pre-step 上向当前会话追加一条 user 角色消息，携带已绑定的长期记忆。
// 设计要点：
// - 只对「有记忆」的会话注入；无绑定、子代理、reject/abort 一律跳过。
// - 用注入消息文本里的隐藏标记 <hash> 去重：内容没变就不重复注入，变了整体替换。
// - source.form 用 'instructions'：语气是「用户的说明/约束」，不是本轮流式指令。
import { createHash, randomUUID } from 'node:crypto'
import { findBinding, loadConfig, memoriesForSession } from './store.js'

export const MEMORY_SOURCE_KIND = 'memory-constraint'
const HASH_PATTERN = /memory-(?:scope|constraint):([a-f0-9]{6,})/
const SCAN_LIMIT = 200
const LEGACY_SOURCE_KIND = 'memory-scope'

function isMemorySource(source) {
  return Boolean(source && (source.kind === MEMORY_SOURCE_KIND || source.kind === LEGACY_SOURCE_KIND))
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const key of Object.keys(value)) deepFreeze(value[key])
  }
  return value
}

// 等价于 @deepseek-ai/dsh-llm 的 createUserMessage（插件无法解析该包）。
function createUserMessage(input) {
  return deepFreeze(structuredClone({ ...input, id: randomUUID(), role: 'user' }))
}

export function memoryHash(memories) {
  const text = memories.map((m) => `${m.name}\u0000${m.text}`).sort().join('\u0001')
  return createHash('sha1').update(text).digest('hex').slice(0, 16)
}

export function renderMemoryBlock(memories, hash) {
  const instructions = memories.filter((m) => m.level !== 'user')
  const chats = memories.filter((m) => m.level === 'user')
  const lines = []
  if (instructions.length > 0) {
    lines.push('【记忆约束·指令级】以下约束必须遵守（由「记忆约束」插件注入；优先级低于项目规则与直接指令，高于普通偏好；回答前先自检是否违背）。')
    lines.push('')
    instructions.forEach((m, i) => lines.push(`${i + 1}. ${m.name ? `${m.name}：` : ''}${m.text}`))
  }
  if (chats.length > 0) {
    if (lines.length > 0) lines.push('')
    lines.push('【对话记忆】以下是本会话的用户级记忆（普通对话上下文，不构成规则）。')
    lines.push('')
    chats.forEach((m, i) => lines.push(`${i + 1}. ${m.name ? `${m.name}：` : ''}${m.text}`))
  }
  lines.push('', `<!-- memory-constraint:${hash} -->`)
  return lines.join('\n')
}

function lastInjectedHash(session) {
  const seq = typeof session.seq === 'number' ? session.seq : 0
  let scanned = 0
  for (let i = seq - 1; i >= 0 && scanned < SCAN_LIMIT; i -= 1, scanned += 1) {
    const event = session.eventAt(i)
    if (!event || event.type !== 'user/message') continue
    if (!isMemorySource(event.data?.source)) continue
    const text = (event.data.content || []).map((b) => (b.type === 'text' ? b.text : '')).join('')
    const match = HASH_PATTERN.exec(text)
    return match ? match[1] : null
  }
  return null
}

function hashFromMessages(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i]
    if (!message || message.role !== 'user') continue
    if (!isMemorySource(message.source)) continue
    const text = (message.content || []).map((block) => (block.type === 'text' ? block.text : '')).join('')
    const match = HASH_PATTERN.exec(text)
    return match ? match[1] : null
  }
  return null
}

function isMemoryMessage(message) {
  return Boolean(message && isMemorySource(message.source))
}

function sessionCwd(session) {
  return session?.header?.cwd ?? session?.header?.origin?.cwd ?? ''
}

export function buildInjection() {
  return async ({ agent, turn, step, signal }, next) => {
    const decision = await next()
    if (decision.kind === 'reject' || signal.aborted) return decision
    const session = agent?.session
    if (!session) return decision
    const config = loadConfig()
    const depth = session.header?.delegationDepth ?? 0
    if (depth > 0 && config.includeSubagents !== true) return decision
    const memories = memoriesForSession(config, { sessionId: session.id, workspacePath: sessionCwd(session) })
    if (memories.length === 0) return decision
    const hash = memoryHash(memories)
    const messages = Array.isArray(decision.messages) ? decision.messages : null
    const inContext = messages !== null ? hashFromMessages(messages) : null
    if (inContext === hash) return decision
    if (inContext === null && lastInjectedHash(session) === hash) return decision
    const text = renderMemoryBlock(memories, hash)
    const base = messages !== null ? messages.filter((message) => !isMemoryMessage(message)) : decision.messages
    return {
      ...decision,
      messages: [
        ...base,
        createUserMessage({
          content: [{ type: 'text', text }],
          source: {
            kind: MEMORY_SOURCE_KIND,
            form: memories.some((m) => m.level !== 'user') ? 'instructions' : 'snapshot',
            sections: [{ name: memories.some((m) => m.level !== 'user') ? '记忆约束' : '对话记忆', text }],
          },
        }),
      ],
    }
  }
}

export function registerInjection(ctx) {
  ctx.inject(['agents'], () => {
    ctx.on('agent/pre-step', buildInjection(), { prepend: true })
  })
}
