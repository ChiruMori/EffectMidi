/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { describe, expect, it, vi } from 'vitest'
import { PlaybackSession } from './session'
import { createPlaybackEvents, type MidiTrack, type PlaybackEvent } from './midi'

function createHarness() {
  let finish: (() => void) | undefined
  let changeState:
    | ((state: 'idle' | 'countdown' | 'playing' | 'paused' | 'draining', countdown: number) => void)
    | undefined
  let sendEvent: ((event: PlaybackEvent) => void) | undefined
  let isDrained: (() => boolean) | undefined
  const audio = {
    load: vi.fn<() => Promise<void>>(async () => undefined),
    noteOn: vi.fn(),
    noteOff: vi.fn(),
    allNotesOff: vi.fn(),
    isDrained: vi.fn(() => true),
    pause: vi.fn(),
    resume: vi.fn<() => Promise<void>>(async () => undefined),
    dispose: vi.fn(async () => undefined)
  }
  const transport = {
    start: vi.fn((_events: PlaybackEvent[], countdown: number) =>
      changeState?.(countdown > 0 ? 'countdown' : 'playing', countdown)
    ),
    stop: vi.fn(() => changeState?.('idle', 0)),
    pause: vi.fn(() => changeState?.('paused', 0)),
    resume: vi.fn(() => changeState?.('playing', 0)),
    dispose: vi.fn()
  }
  const keyboard = {
    noteOn: vi.fn(),
    noteOff: vi.fn(),
    clear: vi.fn(),
    setPaused: vi.fn(),
    isDrained: vi.fn(() => false)
  }
  const session = new PlaybackSession({
    createSampler: () => audio,
    createTransport: (ports) => {
      finish = ports.onFinish
      changeState = ports.onStateChange
      sendEvent = ports.onEvent
      isDrained = ports.isDrained
      return transport
    }
  })
  session.registerKeyboard(keyboard)
  return {
    session,
    audio,
    transport,
    keyboard,
    finish: () => finish?.(),
    sendEvent: (event: PlaybackEvent) => sendEvent?.(event),
    isDrained: () => isDrained?.() ?? true
  }
}

const events: PlaybackEvent[] = [
  { time: 0, pitch: 60, down: true },
  { time: 1, pitch: 60, down: false }
]
const track: MidiTrack = {
  index: 2,
  name: '钢琴',
  notes: [{ track: 2, pitch: 60, start: 5, end: 6 }]
}

describe('PlaybackSession', () => {
  it('重叠同音的音频和键盘端口同步收到先释放再重击，旧释放不会透传', async () => {
    const { session, audio, keyboard, sendEvent } = createHarness()
    const retriggerEvents = createPlaybackEvents(
      [
        {
          ...track,
          notes: [
            { track: 2, pitch: 60, start: 0, end: 3 },
            { track: 2, pitch: 60, start: 1, end: 4 }
          ]
        }
      ],
      [2]
    )
    const audioCalls: string[] = []
    const keyboardCalls: string[] = []
    audio.noteOn.mockImplementation((pitch: number) => audioCalls.push(`on:${pitch}`))
    audio.noteOff.mockImplementation((pitch: number) => audioCalls.push(`off:${pitch}`))
    keyboard.noteOn.mockImplementation((pitch: number) => keyboardCalls.push(`on:${pitch}`))
    keyboard.noteOff.mockImplementation((pitch: number) => keyboardCalls.push(`off:${pitch}`))
    await session.start(retriggerEvents)
    for (const event of retriggerEvents) sendEvent(event)
    expect(audioCalls).toEqual(['on:60', 'off:60', 'on:60', 'off:60'])
    expect(keyboardCalls).toEqual(audioCalls)
    expect(retriggerEvents.filter((event) => !event.down).map((event) => event.time)).toEqual([
      1, 4
    ])
  })

  it('locks input before the three-second countdown and routes notes to audio, keys and hardware', async () => {
    const { session, audio, transport, keyboard, sendEvent } = createHarness()
    await session.start(events)
    expect(session.isLocked()).toBe(true)
    expect(transport.start).toHaveBeenCalledWith(events, 3)
    expect(keyboard.clear).toHaveBeenCalledOnce()
    expect(session.getSnapshot().menuFolded).toBe(true)
    sendEvent(events[0])
    sendEvent(events[1])
    expect(audio.noteOn).toHaveBeenCalledWith(60)
    expect(audio.noteOff).toHaveBeenCalledWith(60)
    expect(keyboard.noteOn).toHaveBeenCalledWith(60)
    expect(keyboard.noteOff).toHaveBeenCalledWith(60)

    // The transport can deliver an event only after start; the adapter is verified through pause state.
    await session.togglePause()
    expect(audio.pause).toHaveBeenCalledOnce()
    expect(keyboard.setPaused).toHaveBeenCalledWith(true)
    await session.togglePause()
    expect(transport.resume).toHaveBeenCalledOnce()
    session.stop()
    expect(keyboard.clear).toHaveBeenCalledTimes(2)
    expect(audio.allNotesOff).toHaveBeenCalledOnce()
    expect(session.isLocked()).toBe(false)
    expect(session.getSnapshot().menuFolded).toBe(false)
  })

  it('失焦暂停正式播放且重复失焦安全，重新聚焦不自动恢复', async () => {
    const { session, audio, transport, keyboard } = createHarness()
    await session.start(events)
    session.pause()
    session.pause()
    expect(transport.pause).toHaveBeenCalledOnce()
    expect(audio.pause).toHaveBeenCalledOnce()
    expect(keyboard.setPaused).toHaveBeenCalledOnce()
    expect(keyboard.setPaused).toHaveBeenCalledWith(true)
    // 聚焦本身不触发恢复；仅用户主动切换暂停才恢复。
    expect(transport.resume).not.toHaveBeenCalled()
    expect(session.getSnapshot().stage).toBe('paused')
  })

  it('plays one track from its first note without locking device input', async () => {
    const { session, transport, keyboard, sendEvent } = createHarness()
    await session.preview(track)
    expect(transport.start).toHaveBeenCalledWith(
      [
        { time: 0, pitch: 60, down: true },
        { time: 1, pitch: 60, down: false }
      ],
      0
    )
    expect(session.isLocked()).toBe(false)
    expect(keyboard.clear).not.toHaveBeenCalled()
    sendEvent(events[0])
    expect(keyboard.noteOn).not.toHaveBeenCalled()
  })

  it('等待采样自然尾音与瀑布动画均排空后才结束播放', async () => {
    const { session, audio, keyboard, isDrained } = createHarness()
    audio.isDrained.mockReturnValue(false)
    keyboard.isDrained.mockReturnValue(true)
    await session.start(events)
    expect(isDrained()).toBe(false)
    audio.isDrained.mockReturnValue(true)
    keyboard.isDrained.mockReturnValue(false)
    expect(isDrained()).toBe(false)
    keyboard.isDrained.mockReturnValue(true)
    expect(isDrained()).toBe(true)
  })

  it('ignores stale asynchronous preparation after stop and releases locks on audio failure', async () => {
    const gate = Promise.withResolvers<void>()
    const harness = createHarness()
    harness.audio.load.mockReturnValueOnce(gate.promise)
    const starting = harness.session.start(events)
    expect(harness.session.isLocked()).toBe(true)
    harness.session.stop()
    gate.resolve()
    await starting
    expect(harness.transport.start).not.toHaveBeenCalled()

    harness.audio.load.mockRejectedValueOnce(new Error('decode failed'))
    await harness.session.start(events)
    expect(harness.session.isLocked()).toBe(false)
    expect(harness.session.getSnapshot().error).toContain('decode failed')
  })

  it('naturally finishes by unlocking and expanding the menu', () => {
    const { session, finish, keyboard } = createHarness()
    session.start(events)
    session.setMenuFolded(true)
    finish()
    expect(session.isLocked()).toBe(false)
    expect(session.getSnapshot().menuFolded).toBe(false)
    expect(keyboard.clear).toHaveBeenCalledTimes(2)
  })

  it('invalidates an in-flight asynchronous audio resume after stop', async () => {
    const gate = Promise.withResolvers<void>()
    const { session, audio, transport } = createHarness()
    await session.start(events)
    session.togglePause()
    audio.resume.mockReturnValueOnce(gate.promise)
    const resuming = session.togglePause()
    session.stop()
    gate.resolve()
    await resuming
    expect(transport.resume).not.toHaveBeenCalled()
  })
})
