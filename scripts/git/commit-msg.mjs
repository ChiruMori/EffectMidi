import { readFileSync } from 'node:fs'
import { validateCommitMessage } from './checks.mjs'

const messagePath = process.argv[2]
if (!messagePath) {
  console.error('缺少 Git 提供的提交信息文件路径。')
  process.exit(2)
}

const result = validateCommitMessage(readFileSync(messagePath, 'utf8'))
if (!result.valid) {
  console.error(`提交信息格式不符合规范：${result.reason}`)
  console.error('示例：feat(keyboard): 增加踏板统计')
  process.exit(1)
}
