/* eslint-disable @typescript-eslint/explicit-function-return-type */
export const COMMIT_TYPES = [
  'feat',
  'fix',
  'docs',
  'refactor',
  'perf',
  'test',
  'build',
  'ci',
  'chore'
]

const COMMIT_SUBJECT = new RegExp(`^(${COMMIT_TYPES.join('|')})(\\([^)]+\\))?!?: .+[^.。]$`, 'u')

export function validateCommitMessage(message) {
  const subject = message.split(/\r?\n/u, 1)[0].trim()
  if (!COMMIT_SUBJECT.test(subject)) {
    return {
      valid: false,
      reason: '提交标题须符合 <type>(<scope>): <summary>，scope 可省略，且摘要末尾不得使用句号。'
    }
  }
  if (subject.length > 72) {
    return { valid: false, reason: '提交标题长度不得超过 72 个字符。' }
  }
  return { valid: true }
}

export function findPartiallyStagedFiles(stagedFiles, unstagedFiles) {
  const unstaged = new Set(unstagedFiles)
  return stagedFiles.filter((file) => unstaged.has(file))
}

export function getChecksForFiles(files, deletedFiles = []) {
  const deleted = new Set(deletedFiles)
  const existingFiles = files.filter((file) => !deleted.has(file))
  const sourceFiles = existingFiles.filter((file) => /\.(?:[cm]?[jt]sx?)$/iu.test(file))
  const hasTypeScript =
    files.some((file) => deleted.has(file) && /\.tsx?$/iu.test(file)) ||
    sourceFiles.some((file) => /\.tsx?$/iu.test(file))

  return {
    prettier: existingFiles.filter((file) =>
      /\.(?:[cm]?[jt]sx?|json|ya?ml|css|styl|html)$/iu.test(file)
    ),
    eslint: sourceFiles,
    typecheck: hasTypeScript,
    tests: true
  }
}
