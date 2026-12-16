import { createPreviewEvents, type MidiTrack, type PlaybackEvent } from './midi'
import { Sampler } from './sampler'
import type { InstrumentName } from './instruments'
import { PlaybackTransport, type PlaybackState, type PlaybackTransportPorts } from './transport'

export interface KeyboardPlaybackPort {
  noteOn(pitch: number): void
  noteOff(pitch: number): void
  clear(): void
  setPaused(paused: boolean): void
  isDrained(): boolean
}

export interface PlaybackSnapshot {
  locked: boolean
  stage: PlaybackState | 'loading'
  countdown: number
  previewTrack: number | null
  error: string | null
  menuFolded: boolean
}

type AudioPort = Pick<
  Sampler,
  'load' | 'noteOn' | 'noteOff' | 'allNotesOff' | 'isDrained' | 'pause' | 'resume' | 'dispose'
>
type TransportPort = Pick<PlaybackTransport, 'start' | 'stop' | 'pause' | 'resume' | 'dispose'>

interface SessionOptions {
  createSampler?: () => AudioPort
  createTransport?: (options: PlaybackTransportPorts) => TransportPort
}

/** 协调音频、时间轴与键盘；预览仅走音频，正式会话才独占设备和界面。 */
export class PlaybackSession {
  private snapshot: PlaybackSnapshot = {
    locked: false,
    stage: 'idle',
    countdown: 0,
    previewTrack: null,
    error: null,
    menuFolded: false
  }
  private listeners = new Set<() => void>()
  private keyboard: KeyboardPlaybackPort | null = null
  private audio: AudioPort | null = null
  private transport: TransportPort
  private generation = 0
  private resumeOperation = 0

  constructor(private options: SessionOptions = {}) {
    this.transport = (
      options.createTransport ??
      ((ports: PlaybackTransportPorts): TransportPort => new PlaybackTransport(ports))
    )({
      onEvent: (event) => this.dispatchEvent(event),
      onStateChange: (stage, countdown) => this.update({ stage, countdown }),
      isDrained: () =>
        (this.audio?.isDrained() ?? true) &&
        (!this.snapshot.locked || (this.keyboard?.isDrained() ?? true)),
      onFinish: () => this.stop()
    })
  }

  getSnapshot = (): PlaybackSnapshot => this.snapshot
  isLocked = (): boolean => this.snapshot.locked
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  registerKeyboard = (keyboard: KeyboardPlaybackPort): (() => void) => {
    this.keyboard = keyboard
    return () => {
      if (this.keyboard !== keyboard) return
      this.stop()
      this.keyboard = null
    }
  }

  setMenuFolded = (menuFolded: boolean): void => this.update({ menuFolded })

  start = async (events: PlaybackEvent[], instrument: InstrumentName = 'Piano'): Promise<void> => {
    if (this.snapshot.locked || events.length === 0) return
    await this.prepare(events, null, instrument)
  }

  preview = async (track: MidiTrack, instrument: InstrumentName = 'Piano'): Promise<void> => {
    if (this.snapshot.locked) return
    const events = createPreviewEvents(track)
    if (events.length === 0) return
    await this.prepare(events, track.index, instrument)
  }

  stop = (): void => {
    ++this.generation
    ++this.resumeOperation
    const wasLocked = this.snapshot.locked
    this.transport.stop()
    this.audio?.allNotesOff()
    if (wasLocked) {
      this.keyboard?.clear()
      this.keyboard?.setPaused(false)
    }
    this.update({
      locked: false,
      stage: 'idle',
      countdown: 0,
      previewTrack: null,
      ...(wasLocked ? { menuFolded: false } : {})
    })
  }

  /** 窗口失焦时只暂停正式播放；预览、加载和已暂停会话不受影响。 */
  pause = (): void => {
    if (
      !this.snapshot.locked ||
      this.snapshot.stage === 'loading' ||
      this.snapshot.stage === 'idle' ||
      this.snapshot.stage === 'paused'
    )
      return
    ++this.resumeOperation
    this.transport.pause()
    this.audio?.pause()
    this.keyboard?.setPaused(true)
  }

  togglePause = async (): Promise<void> => {
    if (!this.snapshot.locked || this.snapshot.stage === 'loading') return
    if (this.snapshot.stage !== 'paused') {
      this.pause()
      return
    }
    const generation = this.generation
    const operation = ++this.resumeOperation
    try {
      await this.audio?.resume()
      // 恢复音频是异步边界；停止、替换或再次恢复后，不允许旧请求重新启动时间轴。
      if (generation !== this.generation || operation !== this.resumeOperation) return
      this.keyboard?.setPaused(false)
      this.transport.resume()
    } catch (error) {
      if (generation === this.generation) this.fail(error)
    }
  }

  dispose = (): void => {
    this.stop()
    this.transport.dispose()
    this.audio?.dispose()
    this.audio = null
  }

  private async prepare(
    events: PlaybackEvent[],
    previewTrack: number | null,
    instrument: InstrumentName
  ): Promise<void> {
    this.stop()
    const generation = this.generation
    const locked = previewTrack === null
    this.update({ locked, stage: 'loading', previewTrack, error: null })
    if (locked) this.keyboard?.clear()
    try {
      this.audio ??= (this.options.createSampler ?? ((): Sampler => new Sampler()))()
      await this.audio.load(instrument)
      if (generation !== this.generation) return
      await this.audio.resume()
      if (generation !== this.generation) return
      if (locked) this.update({ menuFolded: true })
      this.transport.start(events, locked ? 3 : 0)
    } catch (error) {
      if (generation === this.generation) this.fail(error)
    }
  }

  private dispatchEvent(event: PlaybackEvent): void {
    try {
      if (event.down) {
        if (event.velocity === undefined) this.audio?.noteOn(event.pitch)
        else this.audio?.noteOn(event.pitch, event.velocity)
      } else this.audio?.noteOff(event.pitch)
      if (!this.snapshot.locked) return
      if (event.down) this.keyboard?.noteOn(event.pitch)
      else this.keyboard?.noteOff(event.pitch)
    } catch (error) {
      this.fail(error)
    }
  }

  private fail(error: unknown): void {
    this.stop()
    this.update({ error: `无法播放：${error instanceof Error ? error.message : String(error)}` })
  }

  private update(patch: Partial<PlaybackSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch }
    this.listeners.forEach((listener) => listener())
  }
}
