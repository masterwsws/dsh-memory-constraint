import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { dshHome } from './store.js'

/** 记忆镜像文件目录：每条记忆一个 .md，便于从文件管理器直接打开编辑。 */
export function memoriesDir() {
  return join(dshHome(), 'memory-constraint', 'memories')
}

/** 某条记忆对应的文件路径。 */
export function memoryFile(id) {
  return join(memoriesDir(), id + '.md')
}

/** 把一条记忆写入镜像文件（覆盖写）。 */
export function syncMemoryFile(memory) {
  mkdirSync(memoriesDir(), { recursive: true })
  writeFileSync(memoryFile(memory.id), `# ${memory.name}\n\n${memory.text}\n`, 'utf8')
}

/** 删除某条记忆的镜像文件（不存在则忽略）。 */
export function removeMemoryFile(id) {
  rmSync(memoryFile(id), { force: true })
}

/** 补齐缺失的镜像文件（历史记忆首次展示时落盘）。 */
export function ensureMemoryFiles(memories) {
  for (const memory of memories) {
    if (!existsSync(memoryFile(memory.id))) syncMemoryFile(memory)
  }
}
