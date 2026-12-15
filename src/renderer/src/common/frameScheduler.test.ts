import { describe, expect, it } from 'vitest'
import { FrameScheduler } from './frameScheduler'

function createFrames(): {
  schedule: (callback: (now: number) => void) => number
  cancel: (handle: number) => void
  flush: (now: number) => void
  readonly scheduled: number
} {
  const callbacks = new Map<number, (now: number) => void>()
  let nextHandle = 0
  return {
    schedule(callback): number {
      const handle = ++nextHandle
      callbacks.set(handle, callback)
      return handle
    },
    cancel(handle): void {
      callbacks.delete(handle)
    },
    flush(now): void {
      const pending = [...callbacks.values()]
      callbacks.clear()
      pending.forEach((callback) => callback(now))
    },
    get scheduled(): number {
      return callbacks.size
    }
  }
}

describe('FrameScheduler', () => {
  it('多个效果共享一个帧回调，并以经过时间通知所有订阅者', () => {
    const frames = createFrames()
    const scheduler = new FrameScheduler(frames)
    const first: number[] = []
    const second: number[] = []
    const stopFirst = scheduler.subscribe((deltaMs) => first.push(deltaMs))
    scheduler.subscribe((deltaMs) => second.push(deltaMs))

    expect(frames.scheduled).toBe(1)
    frames.flush(100)
    frames.flush(116)
    expect(first).toEqual([0, 16])
    expect(second).toEqual([0, 16])
    stopFirst()
    expect(frames.scheduled).toBe(1)
  })

  it('没有订阅者时取消待处理帧，长时间挂起时限制单步时间', () => {
    const frames = createFrames()
    const scheduler = new FrameScheduler({ ...frames, maxDeltaMs: 50 })
    const deltas: number[] = []
    const unsubscribe = scheduler.subscribe((deltaMs) => deltas.push(deltaMs))
    frames.flush(0)
    frames.flush(1000)
    expect(deltas).toEqual([0, 50])
    unsubscribe()
    expect(frames.scheduled).toBe(0)
  })
})
