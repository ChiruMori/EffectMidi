import type { PlaybackEvent } from './midi'

export type PlaybackState = 'idle' | 'countdown' | 'playing' | 'paused' | 'draining'

export interface PlaybackTransportPorts {
  onEvent(event: PlaybackEvent): void
  /** 状态或倒计时整数变化时通知，countdown 为向上取整的剩余秒数。 */
  onStateChange(state: PlaybackState, countdown: number): void
  /** 自然完成时先停止，再通知。主动停止不会触发此回调。 */
  onFinish(): void
  isDrained?(): boolean
  /** 单调时钟，单位为秒。 */
  now?(): number
  /** 异步安排下一帧，每次安排只调用一次 callback。 */
  schedule?(callback: () => void): number
  cancel?(handle: number): void
}

type RunningState = Exclude<PlaybackState, 'idle' | 'paused'>

export class PlaybackTransport {
  private readonly now: () => number
  private readonly schedule: (callback: () => void) => number
  private readonly cancel: (handle: number) => void
  private currentState: PlaybackState = 'idle'
  private pausedState: RunningState = 'playing'
  private events: PlaybackEvent[] = []
  private eventIndex = 0
  private countdownSeconds = 0
  private reportedCountdown = 0
  private frozenTime = 0
  private resumedAt = 0
  private pending: number | null = null
  private revision = 0
  private disposed = false

  constructor(private readonly ports: PlaybackTransportPorts) {
    this.now = ports.now ?? ((): number => performance.now() / 1000)
    this.schedule = ports.schedule ?? ((callback): number => requestAnimationFrame(callback))
    this.cancel = ports.cancel ?? ((handle): void => cancelAnimationFrame(handle))
  }

  get state(): PlaybackState {
    return this.currentState
  }

  /** 不含倒计时的播放秒数，draining 期间继续增长，暂停期间冻结。 */
  get elapsed(): number {
    return Math.max(0, this.sessionTime - this.countdownSeconds)
  }

  get countdown(): number {
    return Math.ceil(Math.max(0, this.countdownSeconds - this.sessionTime))
  }

  start(events: readonly PlaybackEvent[], countdownSeconds = 3): void {
    if (this.disposed) return
    if (!Number.isFinite(countdownSeconds) || countdownSeconds < 0) {
      throw new RangeError('倒计时必须为有限的非负秒数')
    }

    const revision = this.revision + 1
    this.stop()
    if (this.revision !== revision || this.disposed) return

    this.events = events.map((event) => ({ ...event })).sort((a, b) => a.time - b.time)
    this.countdownSeconds = countdownSeconds
    this.resumedAt = this.now()
    this.setState(countdownSeconds > 0 ? 'countdown' : 'playing')
    this.tick(revision)
  }

  pause(): void {
    if (!this.isRunning) return
    this.frozenTime = this.sessionTime
    this.pausedState = this.currentState as RunningState
    this.invalidate()
    this.setState('paused')
  }

  resume(): void {
    if (this.currentState !== 'paused' || this.disposed) return
    this.invalidate()
    const revision = this.revision
    this.resumedAt = this.now()
    this.setState(this.pausedState)
    this.tick(revision)
  }

  stop(): void {
    this.invalidate()
    this.events = []
    this.eventIndex = 0
    this.countdownSeconds = 0
    this.frozenTime = 0
    this.resumedAt = 0
    this.setState('idle')
  }

  /** 释放后 start/pause/resume 均不再启动调度。 */
  dispose(): void {
    this.disposed = true
    this.stop()
  }

  private get isRunning(): boolean {
    return this.currentState !== 'idle' && this.currentState !== 'paused'
  }

  private get sessionTime(): number {
    if (!this.isRunning) return this.frozenTime
    return this.frozenTime + Math.max(0, this.now() - this.resumedAt)
  }

  private setState(state: PlaybackState): void {
    const previousState = this.currentState
    this.currentState = state
    const countdown = this.countdown
    if (state === previousState && countdown === this.reportedCountdown) return
    this.reportedCountdown = countdown
    this.ports.onStateChange(state, countdown)
  }

  private invalidate(): void {
    // 同时作废已进入任务队列的回调，以及外部回调重入前的执行流程。
    this.revision += 1
    const pending = this.pending
    this.pending = null
    if (pending !== null) this.cancel(pending)
  }

  private isCurrent(revision: number): boolean {
    return revision === this.revision && !this.disposed && this.isRunning
  }

  private tick(revision: number): void {
    if (!this.isCurrent(revision)) return
    if (this.currentState === 'countdown') {
      this.setState(this.countdown > 0 ? 'countdown' : 'playing')
    }
    if (!this.isCurrent(revision)) return
    if (this.currentState === 'countdown') {
      this.queue(revision)
      return
    }

    // 直接使用会话时钟，晚到的帧会补发到期事件并保留越过倒计时的时间。
    while (this.eventIndex < this.events.length) {
      const event = this.events[this.eventIndex]
      if (event.time > this.elapsed) break
      this.eventIndex += 1
      this.ports.onEvent(event)
      if (!this.isCurrent(revision)) return
    }

    if (this.eventIndex === this.events.length && this.currentState === 'playing') {
      this.setState('draining')
    }
    if (!this.isCurrent(revision)) return
    if (this.currentState === 'draining') {
      const drained = this.ports.isDrained?.() ?? true
      if (!this.isCurrent(revision)) return
      if (drained) {
        this.stop()
        if (this.revision === revision + 1 && !this.disposed) this.ports.onFinish()
        return
      }
    }
    this.queue(revision)
  }

  private queue(revision: number): void {
    this.pending = this.schedule(() => {
      if (!this.isCurrent(revision)) return
      this.pending = null
      this.tick(revision)
    })
  }
}
