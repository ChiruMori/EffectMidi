/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { execFileSync } from 'node:child_process'

function readConfiguredHooksPath(scope) {
  try {
    return execFileSync('git', ['config', ...scope, '--get', 'core.hooksPath'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim()
  } catch {
    return ''
  }
}

const localPath = readConfiguredHooksPath(['--local'])
const effectivePath = readConfiguredHooksPath([])
const existingPath = localPath || effectivePath

if (existingPath && existingPath !== '.githooks') {
  console.error(`检测到已有 core.hooksPath 配置：${existingPath}`)
  console.error('为避免覆盖自定义 Git 钩子，安装已终止。请手动检查后再操作。')
  process.exit(1)
}

try {
  execFileSync('git', ['config', '--local', 'core.hooksPath', '.githooks'], { stdio: 'inherit' })
  console.log('已启用项目 Git 钩子（core.hooksPath=.githooks）。')
} catch (error) {
  console.error(`安装 Git 钩子失败：${error.message}`)
  process.exit(1)
}
