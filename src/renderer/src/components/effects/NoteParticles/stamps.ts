import type { NoteParticle } from './model'

export interface ParticleStamp {
  x: number
  y: number
  size: number
  alpha: number
  color: string
}

/** 两个后端共享有界尾迹采样，降级后不丢失柔光、大小与萤火长尾。 */
export function eachParticleStamp(
  particles: readonly NoteParticle[],
  draw: (stamp: ParticleStamp) => void
): void {
  for (const p of particles) {
    const fade = Math.min(1, p.life / Math.min(500, p.duration))
    if (p.mode !== 'mist') {
      const history = p.mode === 'firefly' ? p.history : p.history.slice(-3)
      history.forEach((point, index) => {
        const ratio = (index + 1) / (history.length + 1)
        draw({
          ...point,
          size: p.size * (0.4 + ratio * 0.4),
          alpha: fade * ratio * 0.38,
          color: p.color
        })
      })
    }
    draw({
      x: p.x,
      y: p.y,
      size: p.size,
      alpha: fade * (p.mode === 'mist' ? 0.48 : 1),
      color: p.color
    })
  }
}
