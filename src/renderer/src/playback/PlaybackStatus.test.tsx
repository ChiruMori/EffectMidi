// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlaybackSnapshot } from './session'
import PlaybackStatus from './PlaybackStatus'

const mocks = vi.hoisted(() => ({
  snapshot: {
    locked: true,
    menuFolded: true,
    stage: 'countdown',
    countdown: 3
  } as Pick<PlaybackSnapshot, 'locked' | 'menuFolded' | 'stage' | 'countdown'>
}))

vi.mock('./PlaybackContext', () => ({ usePlayback: (): typeof mocks.snapshot => mocks.snapshot }))
vi.mock('@renderer/lang', () => ({
  default:
    () =>
    (key: string): string =>
      key
}))

beforeEach(() => {
  Object.assign(mocks.snapshot, {
    locked: true,
    menuFolded: true,
    stage: 'countdown',
    countdown: 3
  })
})
afterEach(cleanup)

describe('录屏时的播放提示', () => {
  it.each(['playing', 'draining'] as const)('%s 阶段不显示任何状态或操作提示', (stage) => {
    mocks.snapshot.stage = stage
    const { container } = render(<PlaybackStatus />)
    expect(container.childElementCount).toBe(0)
  })

  it('倒计时只显示剩余秒数', () => {
    render(<PlaybackStatus />)
    expect(screen.getByRole('status').textContent).toBe('3')
    expect(screen.queryByText('playback.space-hint')).toBeNull()
  })

  it.each(['playing', 'draining'] as const)('%s 暂停后显示提示，继续后重新隐藏', (stage) => {
    mocks.snapshot.stage = stage
    const view = render(<PlaybackStatus />)
    mocks.snapshot.stage = 'paused'
    view.rerender(<PlaybackStatus />)
    expect(screen.getByText('playback.status-paused')).toBeTruthy()
    expect(screen.getByText('playback.space-hint')).toBeTruthy()
    mocks.snapshot.stage = stage
    view.rerender(<PlaybackStatus />)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it.each([{ locked: false }, { menuFolded: false }])('不满足展示条件 %j 时隐藏提示', (patch) => {
    Object.assign(mocks.snapshot, patch)
    render(<PlaybackStatus />)
    expect(screen.queryByRole('status')).toBeNull()
  })
})
