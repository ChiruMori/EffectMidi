/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

const installerPath = fileURLToPath(new URL('./install-hooks.mjs', import.meta.url))
const commitMessagePath = fileURLToPath(new URL('./commit-msg.mjs', import.meta.url))

function createIsolatedGitRepo() {
  const directory = mkdtempSync(join(tmpdir(), 'effect-midi-hooks-'))
  const emptyGlobalConfig = join(directory, 'global.gitconfig')
  writeFileSync(emptyGlobalConfig, '')
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: emptyGlobalConfig }
  execFileSync('git', ['init', '-q'], { cwd: directory, env })
  return { directory, env }
}

describe('install-hooks', () => {
  it('installs the project hooks path in a fresh local repository', () => {
    const { directory, env } = createIsolatedGitRepo()
    try {
      const result = spawnSync(process.execPath, [installerPath], {
        cwd: directory,
        env,
        encoding: 'utf8'
      })
      assert.equal(result.status, 0, result.stderr)
      assert.equal(
        execFileSync('git', ['config', '--local', '--get', 'core.hooksPath'], {
          cwd: directory,
          env,
          encoding: 'utf8'
        }).trim(),
        '.githooks'
      )
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it('preserves and refuses to replace a custom hooks path', () => {
    const { directory, env } = createIsolatedGitRepo()
    try {
      execFileSync('git', ['config', '--local', 'core.hooksPath', '.custom-hooks'], {
        cwd: directory,
        env
      })
      const result = spawnSync(process.execPath, [installerPath], {
        cwd: directory,
        env,
        encoding: 'utf8'
      })
      assert.notEqual(result.status, 0)
      assert.match(result.stderr, /避免覆盖自定义 Git 钩子/u)
      assert.equal(
        execFileSync('git', ['config', '--local', '--get', 'core.hooksPath'], {
          cwd: directory,
          env,
          encoding: 'utf8'
        }).trim(),
        '.custom-hooks'
      )
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})

describe('commit-msg hook', () => {
  it('accepts a valid title and rejects an invalid title', () => {
    const { directory, env } = createIsolatedGitRepo()
    const messagePath = join(directory, 'message.txt')
    try {
      writeFileSync(messagePath, 'feat(keyboard): 增加踏板统计\n')
      assert.equal(
        spawnSync(process.execPath, [commitMessagePath, messagePath], { cwd: directory, env })
          .status,
        0
      )
      writeFileSync(messagePath, 'update: 修改踏板统计\n')
      assert.notEqual(
        spawnSync(process.execPath, [commitMessagePath, messagePath], { cwd: directory, env })
          .status,
        0
      )
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})
