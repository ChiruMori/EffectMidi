import { describe, expect, it } from 'vitest'
import { AmbientModel } from './model'

describe('背景粒子运动模型', () => {
  it('星海粒子整体向右上运动，且大星体速度更快', () => {
    let seed = 1
    const random = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    const model = new AmbientModel('starfield', 800, 600, random)
    const [small, large] = [...model.points]
      .sort((left, right) => left.size - right.size)
      .filter((_, index, all) => index === 0 || index === all.length - 1)
    expect(small.vx).toBeGreaterThan(0)
    expect(small.vy).toBeLessThan(0)
    expect(Math.hypot(large.vx, large.vy)).toBeGreaterThan(Math.hypot(small.vx, small.vy))
    const y = small.y
    model.step(100)
    expect(small.y).toBeLessThan(y)
  })

  it('雪点缓慢向下，并限制最大粒子数量', () => {
    const model = new AmbientModel('snow', 4000, 3000, () => 0.5)
    const first = model.points[0]
    const y = first.y
    model.step(100)
    expect(first.vy).toBeGreaterThan(0)
    expect(first.y).toBeGreaterThan(y)
    expect(model.points.length).toBeLessThanOrEqual(260)
    expect(model.points.some((point) => point.flake)).toBe(true)
    expect(model.points.filter((point) => point.flake)).toHaveLength(
      Math.ceil((model.points.length * 2) / 13)
    )
  })

  it('星海密度提升到原方案约 1.75 倍', () => {
    const random = (): number => 0.5
    const area = 1300 * 900
    const originalCount = Math.min(260, Math.max(70, Math.round(area / 6500)))
    const updated = new AmbientModel('starfield', 1300, 900, random)
    expect(updated.points.length / originalCount).toBeGreaterThanOrEqual(1.5)
    expect(updated.points.length / originalCount).toBeLessThanOrEqual(2)
  })
})
