/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import prettier from 'prettier'
import { ESLint } from 'eslint'
import { findPartiallyStagedFiles, getChecksForFiles } from './checks.mjs'

function git(args, options = {}) {
  return execFileSync('git', args, { encoding: 'utf8', ...options })
}

function runPnpm(args) {
  const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  const result = spawnSync(command, args, { stdio: 'inherit', shell: process.platform === 'win32' })
  return result.status === 0
}

const stagedFiles = git(['diff', '--cached', '--name-only', '-z']).split('\0').filter(Boolean)

if (stagedFiles.length === 0) {
  console.log('暂存区没有文件，跳过提交前检查。')
  process.exit(0)
}

const unstagedFiles = git(['diff', '--name-only', '-z']).split('\0').filter(Boolean)
const partiallyStaged = findPartiallyStagedFiles(stagedFiles, unstagedFiles)
if (partiallyStaged.length > 0) {
  console.error(
    '以下文件同时含有暂存和未暂存修改。为确保检查对应提交内容，请先完整暂存或拆分修改：'
  )
  partiallyStaged.forEach((file) => console.error(`  ${file}`))
  process.exit(1)
}

const deletedFiles = git(['diff', '--cached', '--diff-filter=D', '--name-only', '-z'])
  .split('\0')
  .filter(Boolean)
const checks = getChecksForFiles(stagedFiles, deletedFiles)
const formatFailures = []
for (const file of checks.prettier) {
  let options
  try {
    options = await prettier.resolveConfig(file)
    const source = readFileSync(file, 'utf8')
    if (!(await prettier.check(source, { ...options, filepath: file }))) formatFailures.push(file)
  } catch (error) {
    console.error(`Prettier 无法检查 ${file}: ${error.message}`)
    process.exit(1)
  }
}
if (formatFailures.length > 0) {
  console.error('以下暂存文件未通过 Prettier 检查（钩子不会自动修改文件）：')
  formatFailures.forEach((file) => console.error(`  ${file}`))
  process.exit(1)
}

if (checks.eslint.length > 0) {
  const eslint = new ESLint({ fix: false })
  const results = await eslint.lintFiles(checks.eslint)
  const formatter = await eslint.loadFormatter('stylish')
  const report = formatter.format(results)
  if (report) process.stdout.write(report)
  if (results.some((result) => result.errorCount > 0 || result.warningCount > 0)) process.exit(1)
}

if (checks.typecheck && !runPnpm(['typecheck'])) process.exit(1)
if (!runPnpm(['test'])) process.exit(1)
console.log('提交前检查通过。')
