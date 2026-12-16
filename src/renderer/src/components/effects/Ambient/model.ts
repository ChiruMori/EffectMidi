export type AmbientStyle = 'starfield' | 'snow'
export interface AmbientPoint {
  x: number
  y: number
  size: number
  vx: number
  vy: number
  phase: number
  flake: boolean
}

/** 与音频无关的装饰模型；密度有上限，速度由深度决定，不随显示器刷新率变化。 */
export class AmbientModel {
  readonly points: AmbientPoint[] = []
  private time = 0
  constructor(
    readonly style: AmbientStyle,
    readonly width: number,
    readonly height: number,
    random = Math.random
  ) {
    const density = style === 'starfield' ? 1.75 : 1
    const limit = style === 'starfield' ? 455 : 260
    const count = Math.min(limit, Math.max(70, Math.round((width * height * density) / 6500)))
    for (let i = 0; i < count; i++) {
      const size = 0.6 + random() * 2
      const speed = style === 'starfield' ? 8 + size * size * 10 : 9 + size * size * 1.8
      const angle = -Math.PI / 4 + (random() - 0.5) * 0.22
      this.points.push({
        x: random() * width,
        y: random() * height,
        size,
        vx: style === 'starfield' ? Math.cos(angle) * speed : (random() - 0.5) * 5,
        vy: style === 'starfield' ? Math.sin(angle) * speed : speed,
        phase: random() * Math.PI * 2,
        flake: style === 'snow' && i % 13 < 2
      })
    }
  }

  step(deltaMs: number): void {
    const seconds = Math.min(100, Math.max(0, deltaMs)) / 1000
    this.time += seconds
    for (const p of this.points) {
      const sway = this.style === 'snow' ? Math.sin(this.time * 0.65 + p.phase) * 7 : 0
      p.x += (p.vx + sway) * seconds
      p.y += p.vy * seconds
      const margin = 16
      const wrap = (value: number, size: number): number =>
        ((((value + margin) % (size + margin * 2)) + size + margin * 2) % (size + margin * 2)) -
        margin
      p.x = wrap(p.x, this.width)
      p.y = wrap(p.y, this.height)
    }
  }
}
