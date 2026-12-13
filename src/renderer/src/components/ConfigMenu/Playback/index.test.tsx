// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MidiTrack, PlaybackEvent } from '@renderer/playback/midi'
import Playback from './index'

globalThis.ResizeObserver ??= class {
  observe(): void {
    void 0
  }
  unobserve(): void {
    void 0
  }
  disconnect(): void {
    void 0
  }
}

const mocks = vi.hoisted(() => ({
  playback: {
    locked: false,
    isLocked: () => mocks.playback.locked,
    stage: 'idle' as 'idle' | 'loading' | 'countdown' | 'playing' | 'paused' | 'draining',
    countdown: 0,
    previewTrack: null as number | null,
    error: null as string | null,
    menuFolded: false,
    setMenuFolded: vi.fn(),
    start: vi.fn<(events: PlaybackEvent[], instrument?: string) => Promise<void>>(),
    preview: vi.fn<(track: MidiTrack, instrument?: string) => Promise<void>>(),
    stop: vi.fn(),
    togglePause: vi.fn()
  },
  parse: vi.fn(),
  events: vi.fn()
}))

vi.mock('@renderer/lang', () => ({ default: () => (key: string) => key }))
vi.mock('@renderer/playback/PlaybackContext', () => ({ usePlayback: () => mocks.playback }))
vi.mock('@renderer/playback/midi', () => ({
  parseMidiFile: mocks.parse,
  createPlaybackEvents: mocks.events
}))

const tracks: MidiTrack[] = [
  { index: 0, name: 'Tempo', notes: [] },
  { index: 1, name: 'Melody', notes: [{ pitch: 60, start: 0, end: 1, track: 1 }] },
  {
    index: 2,
    name: 'Bass',
    notes: [
      { pitch: 48, start: 0, end: 1, track: 2 },
      { pitch: 50, start: 1, end: 2, track: 2 }
    ]
  }
]
const events: PlaybackEvent[] = [
  { pitch: 60, time: 0, down: true },
  { pitch: 60, time: 1, down: false }
]

function deferred<T>(): {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (cause: Error) => void
} {
  let resolve!: (value: T) => void
  let reject!: (cause: Error) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

function selectFile(
  name = 'song.mid',
  read: Promise<ArrayBuffer> = Promise.resolve(new ArrayBuffer(4))
): void {
  fireEvent.change(screen.getByLabelText('playback.file'), {
    target: { files: [{ name, arrayBuffer: () => read }] }
  })
}

async function loadTracks(): Promise<void> {
  selectFile()
  await screen.findByText('Melody')
}

beforeEach(() => {
  vi.resetAllMocks()
  Object.assign(mocks.playback, {
    locked: false,
    stage: 'idle',
    countdown: 0,
    previewTrack: null,
    error: null,
    menuFolded: false
  })
  mocks.playback.start.mockResolvedValue(undefined)
  mocks.playback.preview.mockResolvedValue(undefined)
  mocks.parse.mockReturnValue({ tracks, duration: 2 })
  mocks.events.mockReturnValue(events)
})

afterEach(cleanup)

describe('播放文件与轨道选择', () => {
  it('接受 MIDI 文件并显示轨名、音符数和唯一 Piano 音色', async () => {
    render(<Playback hidden={false} />)
    expect(screen.getByLabelText('playback.file').getAttribute('accept')).toBe('.mid,.midi')
    fireEvent.click(screen.getByRole('button', { name: 'playback.instrument' }))
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Piano'])
    fireEvent.click(screen.getByRole('option', { name: 'Piano' }))
    expect(
      (screen.getByRole('button', { name: 'playback.start' }) as HTMLButtonElement).disabled
    ).toBe(true)
    await loadTracks()
    expect(mocks.parse).toHaveBeenCalledWith(new Uint8Array(4))
    expect(screen.getByText('song.mid')).toBeTruthy()
    expect(screen.getByText('0 playback.notes')).toBeTruthy()
    expect(screen.getByText('1 playback.notes')).toBeTruthy()
    expect(screen.getByText('2 playback.notes')).toBeTruthy()
    expect(
      (screen.getByRole('checkbox', { name: 'Tempo 0 playback.notes' }) as HTMLInputElement)
        .disabled
    ).toBe(true)
    expect(
      (screen.getByRole('button', { name: 'playback.preview Tempo' }) as HTMLButtonElement).disabled
    ).toBe(true)
    expect(
      (screen.getByRole('checkbox', { name: 'Melody 1 playback.notes' }) as HTMLInputElement)
        .checked
    ).toBe(true)
  })

  it('仅为空轨的文件无法开始', async () => {
    mocks.parse.mockReturnValue({ tracks: [tracks[0]], duration: 0 })
    render(<Playback hidden={false} />)
    selectFile()
    await screen.findByText('Tempo')
    expect(
      (screen.getByRole('button', { name: 'playback.start' }) as HTMLButtonElement).disabled
    ).toBe(true)
  })

  it('把多选结果交给事件构建器并开始正式会话', async () => {
    render(<Playback hidden={false} />)
    await loadTracks()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bass 2 playback.notes' }))
    fireEvent.click(screen.getByRole('button', { name: 'playback.start' }))
    await waitFor(() => expect(mocks.playback.start).toHaveBeenCalledWith(events, 'Piano'))
    expect(mocks.events).toHaveBeenCalledWith(tracks, [1])
    expect(mocks.playback.setMenuFolded).not.toHaveBeenCalled()
  })

  it('取消所有轨道时禁用开始，重新选中后恢复', async () => {
    render(<Playback hidden={false} />)
    await loadTracks()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Melody 1 playback.notes' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bass 2 playback.notes' }))
    expect(
      (screen.getByRole('button', { name: 'playback.start' }) as HTMLButtonElement).disabled
    ).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Melody 1 playback.notes' }))
    fireEvent.click(screen.getByRole('button', { name: 'playback.start' }))
    expect(mocks.events).toHaveBeenCalledWith(tracks, [1])
  })

  it('解析失败显示错误，重新选文件可恢复', async () => {
    mocks.parse.mockImplementationOnce(() => {
      throw new Error('Invalid header')
    })
    render(<Playback hidden={false} />)
    selectFile('invalid.midi')
    expect((await screen.findByRole('alert')).textContent).toContain('Invalid header')
    expect(screen.getByRole('alert').textContent).toContain('playback.file-error')
    await loadTracks()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('文件读取失败显示可恢复错误', async () => {
    render(<Playback hidden={false} />)
    selectFile('unreadable.mid', Promise.reject(new Error('Read failed')))
    expect((await screen.findByRole('alert')).textContent).toContain('Read failed')
    expect(mocks.parse).not.toHaveBeenCalled()
  })

  it('取消文件选择保留当前文件与轨道', async () => {
    render(<Playback hidden={false} />)
    await loadTracks()
    fireEvent.change(screen.getByLabelText('playback.file'), { target: { files: [] } })
    expect(screen.getByText('song.mid')).toBeTruthy()
    expect(screen.getByText('Melody')).toBeTruthy()
  })
})

describe('异步文件读取', () => {
  it('读取期间清除旧轨道并禁用开始，读取完成后恢复', async () => {
    render(<Playback hidden={false} />)
    await loadTracks()
    const read = deferred<ArrayBuffer>()
    selectFile('next.midi', read.promise)
    expect(screen.getByRole('status').textContent).toBe('playback.reading')
    expect(screen.queryByText('Melody')).toBeNull()
    expect(
      (screen.getByRole('button', { name: 'playback.start' }) as HTMLButtonElement).disabled
    ).toBe(true)
    await act(async () => read.resolve(new ArrayBuffer(2)))
    expect(screen.queryByRole('status')).toBeNull()
    expect(
      (screen.getByRole('button', { name: 'playback.start' }) as HTMLButtonElement).disabled
    ).toBe(false)
  })

  it('旧文件后完成时不覆盖新文件', async () => {
    render(<Playback hidden={false} />)
    const old = deferred<ArrayBuffer>()
    selectFile('old.mid', old.promise)
    await loadTracks()
    await act(async () => old.resolve(new ArrayBuffer(8)))
    expect(screen.getByText('song.mid')).toBeTruthy()
    expect(screen.getByText('Melody')).toBeTruthy()
    expect(mocks.parse).toHaveBeenCalledTimes(1)
    expect(mocks.parse).toHaveBeenCalledWith(new Uint8Array(4))
  })

  it('旧文件失败不覆盖新结果，也不提前解除新文件读取状态', async () => {
    render(<Playback hidden={false} />)
    const old = deferred<ArrayBuffer>()
    const current = deferred<ArrayBuffer>()
    selectFile('old.mid', old.promise)
    selectFile('current.mid', current.promise)
    await act(async () => old.reject(new Error('Old failure')))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('status')).toBeTruthy()
    await act(async () => current.resolve(new ArrayBuffer(2)))
    expect(screen.getByText('current.mid')).toBeTruthy()
    expect(screen.getByText('Melody')).toBeTruthy()
  })

  it('卸载后丢弃尚未完成的读取', async () => {
    const view = render(<Playback hidden={false} />)
    const read = deferred<ArrayBuffer>()
    selectFile('song.mid', read.promise)
    view.unmount()
    await act(async () => read.resolve(new ArrayBuffer(2)))
    expect(mocks.parse).not.toHaveBeenCalled()
  })
})

describe('预览与会话锁定', () => {
  it('预览不改变轨道选择，可以停止当前预览或替换为其他轨道', async () => {
    const view = render(<Playback hidden={false} />)
    await loadTracks()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Melody 1 playback.notes' }))
    fireEvent.click(screen.getByRole('button', { name: 'playback.preview Melody' }))
    expect(mocks.playback.preview).toHaveBeenCalledWith(tracks[1], 'Piano')
    expect(
      (screen.getByRole('checkbox', { name: 'Melody 1 playback.notes' }) as HTMLInputElement)
        .checked
    ).toBe(false)
    mocks.playback.previewTrack = 1
    view.rerender(<Playback hidden={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'playback.stop-preview Melody' }))
    expect(mocks.playback.stop).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'playback.preview Bass' }))
    expect(mocks.playback.preview).toHaveBeenLastCalledWith(tracks[2], 'Piano')
  })

  it('更换文件时停止当前预览', async () => {
    const view = render(<Playback hidden={false} />)
    await loadTracks()
    mocks.playback.previewTrack = 1
    view.rerender(<Playback hidden={false} />)
    selectFile('next.mid')
    expect(mocks.playback.stop).toHaveBeenCalledTimes(1)
    await screen.findByText('next.mid')
  })

  it('隐藏或卸载页面停止预览', () => {
    mocks.playback.previewTrack = 1
    const view = render(<Playback hidden={false} />)
    view.rerender(<Playback hidden />)
    expect(mocks.playback.stop).toHaveBeenCalledTimes(1)
    view.unmount()
    expect(mocks.playback.stop).toHaveBeenCalledTimes(2)
  })

  it('隐藏或卸载页面保留正式会话', () => {
    mocks.playback.locked = true
    mocks.playback.stage = 'playing'
    const view = render(<Playback hidden={false} />)
    view.rerender(<Playback hidden />)
    view.unmount()
    expect(mocks.playback.stop).not.toHaveBeenCalled()
  })

  it.each(['loading', 'countdown', 'playing', 'paused', 'draining'] as const)(
    '%s 阶段禁用文件、音色、轨道、预览与开始，停止保持可用',
    async (stage) => {
      const view = render(<Playback hidden={false} />)
      await loadTracks()
      mocks.playback.locked = true
      mocks.playback.stage = stage
      view.rerender(<Playback hidden={false} />)
      for (const control of [
        screen.getByLabelText('playback.file'),
        screen.getByRole('button', { name: 'playback.instrument' }),
        ...screen.getAllByRole('checkbox'),
        screen.getByRole('button', { name: 'playback.preview Melody' }),
        screen.getByRole('button', { name: 'playback.preview Bass' }),
        screen.getByRole('button', { name: 'playback.start' })
      ]) {
        expect((control as HTMLInputElement).disabled).toBe(true)
      }
      fireEvent.click(screen.getByRole('button', { name: 'playback.preview Melody' }))
      fireEvent.click(screen.getByRole('button', { name: 'playback.start' }))
      fireEvent.change(screen.getByLabelText('playback.file'), {
        target: { files: [{ name: 'locked.mid', arrayBuffer: vi.fn() }] }
      })
      expect(mocks.playback.preview).not.toHaveBeenCalled()
      expect(mocks.playback.start).not.toHaveBeenCalled()
      expect(screen.queryByText('locked.mid')).toBeNull()
      const stop = screen.getByRole('button', { name: 'playback.stop' }) as HTMLButtonElement
      expect(stop.disabled).toBe(false)
      fireEvent.click(stop)
      expect(mocks.playback.stop).toHaveBeenCalledTimes(1)
    }
  )

  it.each(['start', 'preview'] as const)('%s 失败显示音频错误', async (operation) => {
    mocks.playback[operation].mockRejectedValueOnce(new Error('Audio unavailable'))
    render(<Playback hidden={false} />)
    await loadTracks()
    const name = operation === 'start' ? 'playback.start' : 'playback.preview Melody'
    fireEvent.click(screen.getByRole('button', { name }))
    expect((await screen.findByRole('alert')).textContent).toBe('playback.audio-error')
  })

  it('显示上下文报告的错误', () => {
    mocks.playback.error = 'Sampler failed'
    render(<Playback hidden={false} />)
    expect(screen.getByRole('alert').textContent).toBe('Sampler failed')
  })
})
