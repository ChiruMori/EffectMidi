import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { getChecksForFiles, validateCommitMessage } from './checks.mjs'

describe('validateCommitMessage', () => {
  it('accepts scoped and unscoped Chinese summaries', () => {
    assert.deepEqual(validateCommitMessage('feat(keyboard): 增加踏板统计'), { valid: true })
    assert.deepEqual(validateCommitMessage('docs: 更新开发指南'), { valid: true })
  })

  it('accepts breaking change markers', () => {
    assert.deepEqual(validateCommitMessage('feat(api)!: 调整消息协议'), { valid: true })
  })

  it('rejects unknown types, missing summaries, trailing periods, and long titles', () => {
    for (const message of [
      'update: 修改',
      'feat: ',
      'fix: 修复问题。',
      `docs: ${'a'.repeat(70)}`
    ]) {
      assert.equal(validateCommitMessage(message).valid, false, message)
    }
  })
})

describe('getChecksForFiles', () => {
  it('runs formatting and tests for docs but skips source scans', () => {
    assert.deepEqual(getChecksForFiles(['docs/guide.md', 'package.json']), {
      prettier: ['package.json'],
      eslint: [],
      typecheck: false,
      tests: true
    })
  })

  it('selects lint and type checks for staged TypeScript', () => {
    assert.deepEqual(getChecksForFiles(['src/main/index.ts', 'src/view.tsx']), {
      prettier: ['src/main/index.ts', 'src/view.tsx'],
      eslint: ['src/main/index.ts', 'src/view.tsx'],
      typecheck: true,
      tests: true
    })
  })

  it('skips deleted files while retaining type checks for deleted TypeScript', () => {
    assert.deepEqual(
      getChecksForFiles(
        ['src/removed.ts', 'src/changed.js', 'package.json'],
        ['src/removed.ts', 'package.json']
      ),
      {
        prettier: ['src/changed.js'],
        eslint: ['src/changed.js'],
        typecheck: true,
        tests: true
      }
    )
  })
})

describe('findPartiallyStagedFiles', () => {
  it('returns staged files that also contain unstaged changes', async () => {
    const { findPartiallyStagedFiles } = await import('./checks.mjs')
    assert.deepEqual(
      findPartiallyStagedFiles(['src/a.ts', 'docs/a.md'], ['src/a.ts', 'README.md']),
      ['src/a.ts']
    )
  })
})
