// 记忆注入通道单测：用 mock agent/session，验证注入、去重、变更重注入、子代理跳过、
// 未绑定跳过、会话+工作区绑定并集。测试前后备份并恢复真实配置。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildInjection, memoryHash, MEMORY_SOURCE_KIND } from '../lib/inject.js'
import { configPath, loadConfig, setBinding, updateConfig, upsertMemory } from '../lib/store.js'

const cfgPath = configPath()
const backup = cfgPath + '.inject-test.bak'
if (existsSync(cfgPath)) copyFileSync(cfgPath, backup)

function restore() {
  if (existsSync(backup)) copyFileSync(backup, cfgPath)
}

function makeSession(id, cwd, depth, events = []) {
  return {
    id,
    header: { cwd, delegationDepth: depth },
    seq: events.length,
    eventAt: (i) => events[i],
  }
}

const CWD = join(tmpdir(), 'dsh-memory-constraint-cwd')

function decision() {
  return { kind: 'proceed', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] }
}

async function preStep(session) {
  const handler = buildInjection()
  const agent = { session }
  return handler({ agent, turn: 1, step: 1, signal: { aborted: false } }, async () => decision())
}

test('无记忆时原样返回', async () => {
  const session = makeSession('session-none', CWD, 0)
  const out = await preStep(session)
  assert.equal(out.messages.length, 1)
})

test('全局绑定后注入记忆并在历史中可去重', async () => {
  let memoryId = null
  updateConfig((cfg) => {
    memoryId = upsertMemory(cfg, { name: '主偏好', text: '回复时先给结论' }).id
    setBinding(cfg, 'global', [memoryId])
  })
  try {
    const session = makeSession('session-a', CWD, 0)
    const out = await preStep(session)
    assert.equal(out.messages.length, 2)
    const injected = out.messages[1]
    assert.equal(injected.role, 'user')
    assert.equal(injected.source.kind, MEMORY_SOURCE_KIND)
    assert.equal(injected.source.form, 'instructions')
    assert.match(injected.content[0].text, /主偏好/)
    // 把注入记录进历史，模拟后续步骤
    session.seq = 1
    session.eventAt = () => ({ type: 'user/message', data: injected })
    const again = await preStep(session)
    assert.equal(again.messages.length, 1, '内容未变不应重复注入')
  } finally {
    restore()
  }
})

test('记忆内容变化后重新注入', async () => {
  let memoryId = null
  const base = loadConfig()
  updateConfig((cfg) => {
    memoryId = upsertMemory(cfg, { name: '规则A', text: '旧内容' }).id
    setBinding(cfg, 'global', [memoryId])
  })
  try {
    const session = makeSession('session-b', CWD, 0)
    const first = await preStep(session)
    assert.equal(first.messages.length, 2)
    const oldMsg = first.messages[1]
    updateConfig((cfg) => {
      upsertMemory(cfg, { id: memoryId, name: '规则A', text: '新内容' })
    })
    session.seq = 1
    session.eventAt = () => ({ type: 'user/message', data: oldMsg })
    const second = await preStep(session)
    assert.equal(second.messages.length, 2, '内容变化应重新注入')
    assert.match(second.messages[1].content[0].text, /新内容/)
  } finally {
    restore()
    void base
  }
})

test('子代理默认不注入，开启 includeSubagents 后注入', async () => {
  updateConfig((cfg) => {
    const m = upsertMemory(cfg, { name: '子', text: 'x' }).id
    setBinding(cfg, 'global', [m])
  })
  try {
    const session = makeSession('session-child', CWD, 1)
    assert.equal((await preStep(session)).messages.length, 1, '默认跳过子代理')
    updateConfig((cfg) => {
      cfg.includeSubagents = true
    })
    assert.equal((await preStep(session)).messages.length, 2, '开启后子代理也注入')
  } finally {
    restore()
  }
})

test('未绑定会话不注入；会话绑定与工作区绑定取并集', async () => {
  let a = null
  let b = null
  updateConfig((cfg) => {
    a = upsertMemory(cfg, { name: '会话记忆', text: 'A' }).id
    b = upsertMemory(cfg, { name: '工作区记忆', text: 'B' }).id
    setBinding(cfg, 'session:session-c', [a])
    setBinding(cfg, 'workspace:' + CWD.toLowerCase(), [b])
  })
  try {
    const other = makeSession('session-d', 'D:\\Other\\Path', 0)
    assert.equal((await preStep(other)).messages.length, 1, '未绑定会话不注入')

    const bound = makeSession('session-c', CWD, 0)
    const out = await preStep(bound)
    assert.equal(out.messages.length, 2)
    const text = out.messages[1].content[0].text
    assert.match(text, /会话记忆/)
    assert.match(text, /工作区记忆/)
  } finally {
    restore()
  }
})

test('hash 稳定且区分内容', () => {
  const a = memoryHash([{ name: 'n', text: 'x' }])
  const b = memoryHash([{ name: 'n', text: 'x' }])
  const c = memoryHash([{ name: 'n', text: 'y' }])
  assert.equal(a, b)
  assert.notEqual(a, c)
})

async function preStepWith(session, nextDecision) {
  const handler = buildInjection()
  return handler({ agent: { session }, turn: 1, step: 2, signal: { aborted: false } }, async () => nextDecision)
}

test('上下文里已有旧注入时整体替换，不累积第二条', async () => {
  let memoryId = null
  updateConfig((cfg) => {
    memoryId = upsertMemory(cfg, { name: '规则X', text: '旧版本' }).id
    setBinding(cfg, 'global', [memoryId])
  })
  try {
    const session = makeSession('session-replace', CWD, 0)
    const first = await preStep(session)
    const oldInjected = first.messages[1]
    updateConfig((cfg) => { upsertMemory(cfg, { id: memoryId, name: '规则X', text: '新版本' }) })
    const decisionWithOld = { kind: 'proceed', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }, oldInjected] }
    const out = await preStepWith(session, decisionWithOld)
    const injected = out.messages.filter((m) => m && m.source && m.source.kind === MEMORY_SOURCE_KIND)
    assert.equal(injected.length, 1, '旧注入应被替换而不是追加')
    assert.match(injected[0].content[0].text, /新版本/)
    assert.doesNotMatch(injected[0].content[0].text, /旧版本/)
  } finally { restore() }
})

test('上下文里已有同内容注入时跳过', async () => {
  let memoryId = null
  updateConfig((cfg) => {
    memoryId = upsertMemory(cfg, { name: '规则Y', text: '保持不变' }).id
    setBinding(cfg, 'global', [memoryId])
  })
  try {
    const session = makeSession('session-same', CWD, 0)
    const first = await preStep(session)
    const injected = first.messages[1]
    const decisionWithOld = { kind: 'proceed', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }, injected] }
    const out = await preStepWith(session, decisionWithOld)
    assert.equal(out.messages.length, 2, '内容未变不应重复注入')
    assert.equal(out.messages[1], injected, '应原样返回')
  } finally { restore() }
})
