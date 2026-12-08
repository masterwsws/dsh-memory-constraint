import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { decodeSessionDir, encodeSessionDir, scanSessionDirs, sessionsRoot } from '../lib/workspaces.js'

function encode(absPath) {
  return encodeSessionDir(absPath)
}

test('真实 session 目录还原后路径必须存在', (t) => {
  if (!existsSync(sessionsRoot())) {
    t.skip('本机没有 sessions 目录')
    return
  }
  for (const item of scanSessionDirs()) {
    const decoded = decodeSessionDir(item.dirName)
    if (decoded === null) {
      // 工作区已被删除属于预期分支；编码本身必须仍以 -- 开头
      assert.ok(item.dirName.startsWith('--'), item.dirName)
      continue
    }
    assert.ok(existsSync(decoded), `还原出的路径必须真实存在：${decoded}`)
  }
})

test('目录名自带连字符时有损编码也能还原', () => {
  const base = mkdtempSync(join(tmpdir(), 'memscope-'))
  const nested = join(base, 'deepseek-harness', 'default-workspace')
  mkdirSync(nested, { recursive: true })
  try {
    const decoded = decodeSessionDir(encode(nested))
    assert.equal(decoded, nested)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('路径不存在的编码返回 null，不猜路径', () => {
  assert.equal(decodeSessionDir('--C-No-Such-Deep-Dir-XYZ--'), null)
  assert.equal(decodeSessionDir('--Z-Nowhere--'), null)
  assert.equal(decodeSessionDir('--C-'), null)
  assert.equal(decodeSessionDir('garbage'), null)
})

test('POSIX 路径编码与解码', (t) => {
  if (process.platform === 'win32') {
    t.skip('Windows 上跳过 POSIX 分支')
    return
  }
  const base = mkdtempSync(join(tmpdir(), 'memscope-posix-'))
  const nested = join(base, 'work', 'my-project')
  mkdirSync(nested, { recursive: true })
  try {
    const dirName = encodeSessionDir(nested)
    assert.equal(dirName, `--${nested.replace(/^\/+/, '').replace(/\//g, '-')}--`)
    assert.equal(decodeSessionDir(dirName), nested)
    assert.equal(decodeSessionDir('--no-such-home-user-xyz--'), null)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('扫描结果按 mtime 降序且字段齐全', () => {
  if (!existsSync(sessionsRoot())) return
  const items = scanSessionDirs()
  assert.ok(Array.isArray(items))
  for (const item of items) {
    assert.ok(typeof item.dirName === 'string')
    assert.ok(item.dirPath)
    assert.ok(item.mtime === null || typeof item.mtime === 'number')
  }
  for (let i = 1; i < items.length; i += 1) {
    assert.ok((items[i - 1].mtime ?? 0) >= (items[i].mtime ?? 0), 'mtime 降序')
  }
})
