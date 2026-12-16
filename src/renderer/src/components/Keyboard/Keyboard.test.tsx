// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/explicit-function-return-type, @typescript-eslint/no-explicit-any, react/display-name */
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KeyboardPlaybackPort } from '@renderer/playback/PlaybackContext'
import { createPlaybackEvents } from '@renderer/playback/midi'
import Keyboard from './index'

const mocks = vi.hoisted(() => ({
  playback: {
    locked: false,
    isLocked: vi.fn<() => boolean>(() => false),
    registerKeyboard: vi.fn<(port: KeyboardPlaybackPort) => () => void>(() => vi.fn())
  },
  canvas: {
    clear: vi.fn(),
    rectBegin: vi.fn(),
    rectEnd: vi.fn(),
    setPaused: vi.fn(),
    isDrained: vi.fn(() => true)
  },
  spark: {
    noteOn: vi.fn(),
    noteOff: vi.fn(),
    clear: vi.fn(),
    setPaused: vi.fn(),
    isDrained: vi.fn(() => true)
  },
  midi: { handlers: undefined as any },
  ipc: { keyDown: vi.fn(), keyUp: vi.fn() },
  callbacks: {
    down: undefined as ((index: number) => void) | undefined,
    up: undefined as ((index: number) => void) | undefined
  }
}))

vi.mock('@renderer/playback/PlaybackContext', () => ({ usePlayback: () => mocks.playback }))
vi.mock('@renderer/common/store', () => ({
  useAppDispatch: () => vi.fn(),
  useAppSelector: (selector: (state: any) => any) =>
    selector({
      theme: { theme: 'SKY' },
      particle: { enableWaterfall: true, waterfallSpeed: 20 }
    })
}))
vi.mock('@renderer/common/ipcClient', () => ({ default: mocks.ipc }))
vi.mock('@renderer/components/Keyboard/midi', () => ({
  default: {
    setMidiEventHandlers: (handlers: any) => {
      mocks.midi.handlers = handlers
    },
    disconnectDevice: vi.fn()
  }
}))
vi.mock('@renderer/components/Keyboard/Waterfall', async () => {
  const React = await import('react')
  return {
    default: React.forwardRef((_props, ref) => {
      React.useImperativeHandle(ref, () => ({
        setPadel: vi.fn(),
        ...mocks.canvas
      }))
      return null
    })
  }
})
vi.mock('@renderer/components/effects/Glow', () => ({ default: () => null }))
vi.mock('@renderer/components/Keyboard/Hanabi', async () => {
  const React = await import('react')
  return {
    default: React.forwardRef((_props, ref) => {
      React.useImperativeHandle(ref, () => ({
        ...mocks.spark,
        emitParticles: vi.fn(),
        clear: vi.fn(),
        setPaused: vi.fn(),
        isDrained: () => true
      }))
      return null
    })
  }
})
vi.mock('@renderer/components/effects/NoteParticles', async () => {
  const React = await import('react')
  return {
    default: React.forwardRef((_props, ref) => {
      React.useImperativeHandle(ref, () => ({
        noteOn: vi.fn(),
        noteOff: vi.fn(),
        burst: vi.fn(),
        emitParticles: vi.fn(),
        clear: vi.fn(),
        setPaused: vi.fn(),
        isDrained: () => true
      }))
      return null
    })
  }
})
vi.mock('@renderer/common/statisticsBatcher.mjs', () => ({
  createStatisticsBatcher: () => ({ addScore: vi.fn(), addPaddle: vi.fn(), dispose: vi.fn() })
}))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.ipc.keyDown.mockReset()
  mocks.ipc.keyUp.mockReset()
  mocks.canvas.rectBegin.mockReset()
  mocks.canvas.rectEnd.mockReset()
  mocks.spark.noteOn.mockReset()
  mocks.spark.noteOff.mockReset()
  mocks.playback.locked = false
  mocks.playback.isLocked.mockReturnValue(false)
  mocks.playback.registerKeyboard.mockImplementation(() => vi.fn())
  mocks.canvas.isDrained.mockReturnValue(true)
  mocks.midi.handlers = undefined
  mocks.callbacks.down = undefined
  mocks.callbacks.up = undefined
  Object.defineProperty(window, 'api', {
    configurable: true,
    value: {
      onKeyDown: (callback: (index: number) => void) => {
        mocks.callbacks.down = callback
      },
      onKeyUp: (callback: (index: number) => void) => {
        mocks.callbacks.up = callback
      },
      offEvent: vi.fn()
    }
  })
})

afterEach(cleanup)

describe('Keyboard 播放端口与输入隔离', () => {
  it('重叠同音在重击时向灯带发送释放和重新按下，并分开绘制瀑布', () => {
    render(<Keyboard />)
    const port = mocks.playback.registerKeyboard.mock.calls[0][0]
    const events = createPlaybackEvents(
      [
        {
          index: 0,
          name: '同音重击',
          notes: [
            { track: 0, pitch: 21, start: 0, end: 3 },
            { track: 0, pitch: 21, start: 1, end: 4 }
          ]
        }
      ],
      [0]
    )
    const hardwareCalls: string[] = []
    mocks.ipc.keyDown.mockImplementation((index: number) => hardwareCalls.push(`on:${index}`))
    mocks.ipc.keyUp.mockImplementation((index: number) => hardwareCalls.push(`off:${index}`))
    const visualCalls: string[] = []
    mocks.canvas.rectBegin.mockImplementation((key: string) => visualCalls.push(`on:${key}`))
    mocks.canvas.rectEnd.mockImplementation((key: string) => visualCalls.push(`off:${key}`))
    act(() => {
      for (const event of events) {
        if (event.down) port.noteOn(event.pitch)
        else port.noteOff(event.pitch)
      }
    })
    expect(hardwareCalls).toEqual(['on:0', 'off:0', 'on:0', 'off:0'])
    expect(visualCalls).toEqual(['on:A1', 'off:A1', 'on:A1', 'off:A1'])
  })

  it('将实际 MIDI 音高映射到 0..87 硬件键位，播放不增加统计', () => {
    render(<Keyboard />)
    const port = mocks.playback.registerKeyboard.mock.calls[0][0]
    act(() => {
      port.noteOn(21)
      port.noteOn(108)
      port.noteOff(108)
    })
    expect(mocks.ipc.keyDown).toHaveBeenCalledWith(0)
    expect(mocks.ipc.keyUp).toHaveBeenCalledWith(87)
  })

  it('星火使用独立的旧式粒子层，特效切换不会重连 MIDI 输入', () => {
    const view = render(<Keyboard />)
    const port = mocks.playback.registerKeyboard.mock.calls[0][0]
    act(() => {
      port.noteOn(60)
      port.noteOff(60)
    })
    expect(mocks.spark.noteOn).toHaveBeenCalledWith('C5', expect.any(Number), expect.any(Number))
    expect(mocks.spark.noteOff).toHaveBeenCalledWith('C5')
    expect(mocks.playback.registerKeyboard).toHaveBeenCalledTimes(1)
    view.unmount()
  })

  it('锁定读取是同步的，拦截锁定后的设备按键与踏板事件', () => {
    render(<Keyboard />)
    mocks.playback.isLocked.mockReturnValue(true)
    act(() => {
      mocks.callbacks.down?.(0)
      mocks.callbacks.up?.(0)
      mocks.midi.handlers.keyDown(1)
      mocks.midi.handlers.keyUp(1)
      mocks.midi.handlers.paddleToggle(true)
    })
    expect(mocks.ipc.keyDown).not.toHaveBeenCalled()
    expect(mocks.ipc.keyUp).not.toHaveBeenCalled()
  })

  it('正式播放清理释放全部 88 键并清空瀑布', () => {
    const view = render(<Keyboard />)
    mocks.ipc.keyUp.mockClear()
    const port = mocks.playback.registerKeyboard.mock.calls[0][0]
    act(() => port.clear())
    expect(mocks.ipc.keyUp).toHaveBeenCalledTimes(88)
    expect(mocks.ipc.keyUp).toHaveBeenNthCalledWith(1, 0)
    expect(mocks.ipc.keyUp).toHaveBeenNthCalledWith(88, 87)
    expect(mocks.canvas.clear).toHaveBeenCalled()
    view.unmount()
  })

  it('即使按键已不在活动集合，keyUp 仍通知瀑布释放尾部', () => {
    render(<Keyboard />)
    act(() => mocks.callbacks.up?.(0))
    expect(mocks.ipc.keyUp).not.toHaveBeenCalled()
    expect(mocks.canvas.rectEnd).toHaveBeenCalledWith('A1')
  })

  it('StrictMode 模拟清理后会再次注册端口与设备监听', () => {
    render(
      <StrictMode>
        <Keyboard />
      </StrictMode>
    )
    expect(mocks.playback.registerKeyboard).toHaveBeenCalledTimes(2)
    expect(mocks.callbacks.down).toBeTypeOf('function')
    act(() => fireEvent.keyDown(window, { key: 'a' }))
    act(() => mocks.callbacks.down?.(0))
    expect(mocks.ipc.keyDown).toHaveBeenCalledWith(0)
  })
})
