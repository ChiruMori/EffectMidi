export interface WaterfallRect {
  key: string
  from: number
  to: number
  y: number
  height: number
  grow: boolean
}

export const minHeight = 5
export const pedalAreaHeight = 20

export class WaterfallModel {
  rects: WaterfallRect[] = []
  pedals: { y: number; type: 'down' | 'up' }[] = []
  paused = false

  begin(key: string, from: number, to: number, canvasHeight: number): void {
    if (this.rects.some((rect) => rect.key === key && rect.grow)) return
    this.rects.push({ key, from, to, y: canvasHeight - minHeight, height: minHeight, grow: true })
  }

  end(key: string): void {
    this.rects.forEach((rect) => {
      if (rect.key === key) rect.grow = false
    })
  }

  setPedal(down: boolean, canvasHeight: number): void {
    this.pedals.push({ y: canvasHeight, type: down ? 'down' : 'up' })
  }

  setPaused(paused: boolean): void {
    this.paused = paused
  }

  step(deltaMs: number, speed: number): void {
    if (this.paused) return
    // 配置速度沿用原来的每帧单位，以 60Hz 换算为实际经过的时间。
    const distance = (speed * deltaMs * 60) / 1000
    this.rects.forEach((rect) => {
      if (rect.grow) rect.height += distance
      rect.y -= distance
    })
    this.rects = this.rects.filter((rect) => rect.grow || rect.y + rect.height >= 0)
    this.pedals.forEach((pedal) => {
      pedal.y -= distance
    })
    this.pedals = this.pedals.filter((pedal) => pedal.y > -pedalAreaHeight)
  }

  clear(): void {
    this.rects = []
    this.pedals = []
    this.paused = false
  }

  isDrained(): boolean {
    return this.rects.length === 0 && this.pedals.length === 0
  }
}
