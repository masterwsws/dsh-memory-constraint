// 会话扫描单测：标题解析、排序、缓存失效、损坏文件降级。
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { listSessions, parseSessionText } from '../lib/sessions.js'

function makeSession(root, workspaceDir, id, lines, mtimeSeconds) {
  const dir = join(root, workspaceDir, id)
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'session.v4.jsonl.zstd')
  writeFileSync(file, zstdCompressSync(Buffer.from(lines.join('\n') + '\n')))
  if (mtimeSeconds) utimesSync(file, mtimeSeconds, mtimeSeconds)
  return file
}

function headerLine(id, createdAt) {
  return JSON.stringify({
    type: 'session',
    version: 4,
    id,
    createdAt,
    cwd: 'C:\\Users\\x\\proj',
    isSeeded: false,
    delegationDepth: 0,
    agentPreset: 'standard',
  })
}

function titleLine(title, seq = 1) {
  return JSON.stringify({ type: 'session/title', seq, data: { title, messageSeqs: [], source: { kind: 'user' } } })
}

test('parseSessionText 取 header 与最后一条标题', () => {
  const text = [
    headerLine('session-a', 1000),
    '{"type":"permission/preset","seq":0}',
    titleLine('旧标题', 1),
    '{"type":"step/start","seq":2}',
    titleLine('新标题', 3),
  ].join('\n')
  const meta = parseSessionText(text)
  assert.equal(meta.header.id, 'session-a')
  assert.equal(meta.header.createdAt, 1000)
  assert.equal(meta.title, '新标题')
})

test('parseSessionText 对损坏行容错', () => {
  const text = 'not-json\n' + headerLine('session-b', 2) + '\nnot-json-either'
  const meta = parseSessionText(text)
  assert.equal(meta.title, null)
  assert.equal(meta.header.id, 'session-b')
})

test('listSessions 列出会话并按最近活动降序', () => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-mem-scope-'))
  try {
    const ws = '--C-Users-x-proj--'
    makeSession(root, ws, 'session-old', [headerLine('session-old', 1), titleLine('旧会话')], 1000)
    makeSession(root, ws, 'session-new', [headerLine('session-new', 2), titleLine('新会话')], 2000)
    const list = listSessions({ root })
    assert.equal(list.length, 2)
    assert.equal(list[0].id, 'session-new')
    assert.equal(list[0].title, '新会话')
    assert.equal(list[1].id, 'session-old')
    assert.equal(list[0].createdAt, 2)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('listSessions 在文件变化后重读标题', () => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-mem-scope-'))
  try {
    const ws = '--C-Users-x-proj--'
    const file = makeSession(root, ws, 'session-a', [headerLine('session-a', 1), titleLine('第一版')])
    assert.equal(listSessions({ root })[0].title, '第一版')
    // 覆盖为新内容并刷新 mtime
    writeFileSync(file, zstdCompressSync(Buffer.from([headerLine('session-a', 1), titleLine('第二版', 2)].join('\n') + '\n')))
    const later = Math.floor(Date.now() / 1000) + 10
    utimesSync(file, later, later)
    assert.equal(listSessions({ root })[0].title, '第二版')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('listSessions 对损坏的会话文件降级不抛错', () => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-mem-scope-'))
  try {
    const ws = '--C-Users-x-proj--'
    const dir = join(root, ws, 'session-broken')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'session.v4.jsonl.zstd'), Buffer.from('not-zstd'))
    const list = listSessions({ root })
    assert.equal(list.length, 1)
    assert.equal(list[0].title, '')
    assert.equal(list[0].id, 'session-broken')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
