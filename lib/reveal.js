import { spawn } from 'node:child_process'

/**
 * 在系统文件管理器中定位文件/文件夹。
 * 只应传入调用方已校验过的路径（见 index.js 的白名单）。
 * @param targetPath - 绝对路径。
 */
export function revealPath(targetPath) {
  if (process.platform === 'win32') {
    spawn('explorer.exe', ['/select,' + targetPath], { detached: true, stdio: 'ignore' }).unref()
    return
  }
  if (process.platform === 'darwin') {
    spawn('open', ['-R', targetPath], { detached: true, stdio: 'ignore' }).unref()
    return
  }
  spawn('xdg-open', [targetPath], { detached: true, stdio: 'ignore' }).unref()
}
