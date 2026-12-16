// @vitest-environment jsdom
import { createRef } from 'react'
import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Hanabi, { type HanabiRef } from './Hanabi'

const scheduler = vi.hoisted(() => ({
  callbacks: [] as Array<(deltaMs: number) => void>,
  subscribe: vi.fn((callback: (deltaMs: number) => void) => {
    scheduler.callbacks.push(callback)
    return vi.fn()
  })
}))

vi.mock('@renderer/common/frameScheduler', () => ({
  frameScheduler: { subscribe: scheduler.subscribe }
}))

const context = { clearRect: vi.fn() }

beforeEach(() => {
  scheduler.callbacks = []
  scheduler.subscribe.mockClear()
  context.clearRect.mockClear()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
})

afterEach(() => vi.restoreAllMocks())

describe('Hanabi', () => {
  it('空闲时不订阅逐帧动画，音符活动后启动并在粒子耗尽时停止', () => {
    const ref = createRef<HanabiRef>()
    const view = render(<Hanabi ref={ref} theme={'SKY' as never} />)
    expect(scheduler.subscribe).not.toHaveBeenCalled()

    act(() => ref.current?.noteOn('C5', 0.4, 0.5))
    expect(scheduler.subscribe).toHaveBeenCalledTimes(1)
    act(() => ref.current?.noteOff('C5'))

    act(() => scheduler.callbacks[0](16))
    expect(context.clearRect).toHaveBeenCalled()
    expect(scheduler.subscribe.mock.results[0].value).toHaveBeenCalledOnce()

    act(() => ref.current?.noteOn('D5', 0.5, 0.6))
    expect(scheduler.subscribe).toHaveBeenCalledTimes(2)
    view.unmount()
  })
})
