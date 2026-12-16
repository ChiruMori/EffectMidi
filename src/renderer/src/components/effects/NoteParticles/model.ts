export interface NoteParticle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  duration: number
  size: number
  mode: ParticleMode
  phase: number
  bend: number
  history: { x: number; y: number }[]
  historyTime: number
  color: string
}

export type ParticleMode = 'spark' | 'mist' | 'firefly'

/** 粒子只保存视觉数据，不读取播放时间轴；总量与单次发射均有预算。 */
export class NoteParticleModel {
  readonly particles: NoteParticle[] = []
  paused = false
  private remainder = 0
  mode: ParticleMode = 'spark'
  palette = ['#ffffff']

  constructor(
    readonly limit = 768,
    private readonly random: () => number = Math.random
  ) {}

  burst(x: number, y: number, width: number): void {
    this.emit(x, y, width, this.mode === 'firefly' ? 3 : this.mode === 'mist' ? 12 : 8, true)
  }

  trail(x: number, y: number, width: number, deltaMs: number): void {
    if (this.paused) return
    const rate = this.mode === 'firefly' ? 0.0007 : this.mode === 'mist' ? 0.0012 : 0.004
    const count = Math.max(0, width) * Math.min(Math.max(deltaMs, 0), 100) * rate + this.remainder
    this.remainder = count % 1
    this.emit(x, y, width, Math.floor(count), false)
  }

  private emit(x: number, y: number, width: number, count: number, burst: boolean): void {
    if (this.paused) return
    const available = Math.min(count, this.limit - this.particles.length)
    // 同一批萤火共享弯曲相位和主方向，个体只作微扰，避免无规律的四散喷射。
    const phase = this.random() * Math.PI * 2
    const drift = (this.random() - 0.5) * 24
    for (let index = 0; index < available; index++) {
      const firefly = this.mode === 'firefly'
      const mist = this.mode === 'mist'
      const duration = (firefly ? 2600 : mist ? 1100 : burst ? 420 : 650) + this.random() * 300
      this.particles.push({
        x: x + this.random() * width,
        y,
        vx: firefly
          ? drift + (this.random() - 0.5) * 5
          : (this.random() - 0.5) * (burst ? 180 : 50),
        vy: firefly ? -(42 + this.random() * 34) : -(50 + this.random() * (burst ? 170 : 100)),
        life: duration,
        duration,
        size: mist
          ? 5 + this.random() * 5
          : firefly
            ? 1.3 + this.random() * 0.7
            : 1 + this.random() * 1.3,
        mode: this.mode,
        phase: phase + (firefly ? index * 0.08 : this.random()),
        bend: firefly ? 16 : 0,
        history: [],
        historyTime: 0,
        color: this.palette[Math.floor(this.random() * this.palette.length)]
      })
    }
  }

  step(deltaMs: number): void {
    if (this.paused) return
    const elapsed = Math.min(Math.max(deltaMs, 0), 100)
    // 原地压缩，避免每帧为存活粒子重新分配数组。
    let alive = 0
    for (const particle of this.particles) {
      particle.life -= elapsed
      if (particle.life <= 0) continue
      particle.historyTime += elapsed
      if (particle.historyTime >= 45) {
        particle.history.push({ x: particle.x, y: particle.y })
        if (particle.history.length > 12) particle.history.shift()
        particle.historyTime %= 45
      }
      const age = (particle.duration - particle.life) / 1000
      particle.x +=
        ((particle.vx + Math.sin(age * 2.2 + particle.phase) * particle.bend) * elapsed) / 1000
      particle.y += (particle.vy * elapsed) / 1000
      if (particle.mode === 'spark') particle.vy += (36 * elapsed) / 1000
      this.particles[alive++] = particle
    }
    this.particles.length = alive
  }

  clear(): void {
    this.particles.length = 0
    this.remainder = 0
  }
}
