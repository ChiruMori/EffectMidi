export type FrameCallback = (deltaMs: number, now: number) => void

export interface FrameSchedulerOptions {
  schedule?: (callback: (now: number) => void) => number
  cancel?: (handle: number) => void
  maxDeltaMs?: number
}

const defaultSchedule = (callback: (now: number) => void): number => requestAnimationFrame(callback)
const defaultCancel = (handle: number): void => cancelAnimationFrame(handle)

/**
 * 为背景光斑、点击粒子、瀑布和尾部粒子共享一个 RAF。
 * 统一调度只能减少重复唤醒；每个效果仍拥有自己的 Canvas 和绘制模型，避免跨效果耦合。
 */
export class FrameScheduler {
  private readonly schedule: (callback: (now: number) => void) => number
  private readonly cancel: (handle: number) => void
  private readonly maxDeltaMs: number
  private readonly callbacks = new Set<FrameCallback>()
  private pending: number | null = null
  private lastNow: number | null = null

  constructor(options: FrameSchedulerOptions = {}) {
    this.schedule = options.schedule ?? defaultSchedule
    this.cancel = options.cancel ?? defaultCancel
    this.maxDeltaMs = options.maxDeltaMs ?? 100
  }

  subscribe(callback: FrameCallback): () => void {
    this.callbacks.add(callback)
    if (this.pending === null) this.requestNextFrame()
    return (): void => {
      this.callbacks.delete(callback)
      if (this.callbacks.size === 0) {
        if (this.pending !== null) this.cancel(this.pending)
        this.pending = null
        this.lastNow = null
      }
    }
  }

  private requestNextFrame(): void {
    if (this.pending !== null || this.callbacks.size === 0) return
    this.pending = this.schedule((now) => {
      this.pending = null
      const deltaMs =
        this.lastNow === null ? 0 : Math.min(Math.max(0, now - this.lastNow), this.maxDeltaMs)
      this.lastNow = now
      this.requestNextFrame()
      for (const callback of [...this.callbacks]) callback(deltaMs, now)
    })
  }
}

export const frameScheduler = new FrameScheduler()
