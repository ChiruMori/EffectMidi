import { describe, expect, it } from 'vitest'
import type { PlaybackEvent } from './midi'
import { PlaybackTransport, type PlaybackState } from './transport'

const events: PlaybackEvent[] = [
  { time: 0, pitch: 60, down: true },
  { time: 1, pitch: 60, down: false }
]

function createClock(): {
  now: () => number
  schedule(callback: () => void): number
  cancel(handle: number): void
  advance(seconds: number): void
  readonly pendingCount: number
} {
  let time = 0
  let nextHandle = 0
  const callbacks = new Map<number, () => void>()
  return {
    now: () => time,
    schedule(callback: () => void): number {
      const handle = ++nextHandle
      callbacks.set(handle, callback)
      return handle
    },
    cancel(handle: number): void {
      callbacks.delete(handle)
    },
    advance(seconds: number): void {
      time += seconds
      const pending = [...callbacks.values()]
      callbacks.clear()
      for (const callback of pending) callback()
    },
    get pendingCount(): number {
      return callbacks.size
    }
  }
}

function createTransport(
  clock: ReturnType<typeof createClock>,
  overrides: {
    onEvent?: (event: PlaybackEvent) => void
    onStateChange?: (state: PlaybackState, countdown: number) => void
    onFinish?: () => void
    isDrained?: () => boolean
  } = {}
): {
  transport: PlaybackTransport
  received: PlaybackEvent[]
  states: Array<[PlaybackState, number]>
  readonly finishCount: number
} {
  const received: PlaybackEvent[] = []
  const states: Array<[PlaybackState, number]> = []
  let finishCount = 0
  const transport = new PlaybackTransport({
    now: clock.now,
    schedule: clock.schedule,
    cancel: clock.cancel,
    onEvent: (event): void => {
      received.push(event)
      overrides.onEvent?.(event)
    },
    onStateChange: (state, countdown): void => {
      states.push([state, countdown])
      overrides.onStateChange?.(state, countdown)
    },
    onFinish: (): void => {
      finishCount += 1
      overrides.onFinish?.()
    },
    isDrained: overrides.isDrained
  })
  return {
    transport,
    received,
    states,
    get finishCount(): number {
      return finishCount
    }
  }
}

describe('PlaybackTransport', () => {
  it('counts down, reports each displayed second, then plays and finishes', () => {
    const clock = createClock()
    let drained = false
    const result = createTransport(clock, { isDrained: () => drained })
    result.transport.start(events)

    expect(result.transport.state).toBe('countdown')
    expect(result.transport.countdown).toBe(3)
    expect(result.received).toEqual([])
    clock.advance(1)
    expect(result.transport.countdown).toBe(2)
    clock.advance(1)
    expect(result.transport.countdown).toBe(1)
    clock.advance(1)

    expect(result.transport.state).toBe('playing')
    expect(result.received).toEqual([events[0]])
    clock.advance(1)
    expect(result.transport.state).toBe('draining')
    expect(result.received).toEqual(events)
    expect(result.finishCount).toBe(0)
    drained = true
    clock.advance(0)
    expect(result.finishCount).toBe(1)
    expect(result.transport.state).toBe('idle')
    expect(result.states).toEqual([
      ['countdown', 3],
      ['countdown', 2],
      ['countdown', 1],
      ['playing', 0],
      ['draining', 0],
      ['idle', 0]
    ])
  })

  it('starts previews immediately when countdown is zero', () => {
    const clock = createClock()
    const result = createTransport(clock)
    result.transport.start(events, 0)

    expect(result.transport.state).toBe('playing')
    expect(result.received).toEqual([events[0]])
    expect(result.transport.elapsed).toBe(0)
    clock.advance(1)

    expect(result.received).toEqual(events)
    expect(result.finishCount).toBe(1)
    expect(result.transport.state).toBe('idle')
  })

  it('freezes countdown and resumes in countdown before playing', () => {
    const clock = createClock()
    const result = createTransport(clock, { isDrained: () => false })
    result.transport.start(events, 3)
    clock.advance(1)
    result.transport.pause()
    clock.advance(10)

    expect(result.transport.state).toBe('paused')
    expect(result.transport.countdown).toBe(2)
    expect(result.received).toEqual([])
    result.transport.resume()
    expect(result.transport.state).toBe('countdown')
    clock.advance(2)
    expect(result.transport.state).toBe('playing')
    clock.advance(1)

    expect(result.transport.state).toBe('draining')
    expect(result.received).toEqual(events)
  })

  it('preserves elapsed time and note position through a playing pause', () => {
    const clock = createClock()
    const result = createTransport(clock, { isDrained: () => false })
    result.transport.start(events, 0)
    clock.advance(0.5)
    result.transport.pause()
    expect(result.transport.elapsed).toBe(0.5)
    clock.advance(10)
    expect(result.transport.elapsed).toBe(0.5)
    result.transport.resume()
    clock.advance(0.5)

    expect(result.received).toEqual(events)
    expect(result.transport.state).toBe('draining')
  })

  it('pauses draining until the waterfall reports that it is drained', () => {
    const clock = createClock()
    let drained = false
    const result = createTransport(clock, { isDrained: () => drained })
    result.transport.start(events, 0)
    clock.advance(1)
    expect(result.transport.state).toBe('draining')
    result.transport.pause()
    clock.advance(5)
    drained = true
    expect(result.finishCount).toBe(0)
    result.transport.resume()
    clock.advance(0)

    expect(result.finishCount).toBe(1)
    expect(result.transport.state).toBe('idle')
  })

  it('cancels pending callbacks on stop and isolates a subsequent start', () => {
    const clock = createClock()
    const result = createTransport(clock, { isDrained: () => false })
    result.transport.start(events, 3)
    const pendingBeforeStop = clock.pendingCount
    result.transport.stop()

    expect(clock.pendingCount).toBe(0)
    expect(pendingBeforeStop).toBe(1)
    expect(result.transport.state).toBe('idle')
    result.transport.start([{ time: 0, pitch: 64, down: true }], 0)
    clock.advance(0)

    expect(result.received).toEqual([{ time: 0, pitch: 64, down: true }])
    expect(result.finishCount).toBe(0)
  })

  it('does not run the old lifecycle after a callback stops and restarts playback', () => {
    const clock = createClock()
    let restarted = false
    const firstEvent = { time: 0, pitch: 60, down: true }
    const secondEvent = { time: 0, pitch: 72, down: true }
    const result = createTransport(clock, {
      isDrained: () => false,
      onEvent(event) {
        if (event.pitch === 60 && !restarted) {
          restarted = true
          result.transport.stop()
          result.transport.start([secondEvent], 0)
        }
      }
    })
    result.transport.start([firstEvent, { time: 0, pitch: 61, down: true }], 0)
    clock.advance(0)

    expect(result.received).toEqual([firstEvent, secondEvent])
    expect(result.transport.state).toBe('draining')
    expect(result.finishCount).toBe(0)
  })

  it('disposes by stopping and ignores later starts', () => {
    const clock = createClock()
    const result = createTransport(clock)
    result.transport.start(events)
    result.transport.dispose()
    result.transport.start(events, 0)

    expect(result.transport.state).toBe('idle')
    expect(clock.pendingCount).toBe(0)
  })
})
