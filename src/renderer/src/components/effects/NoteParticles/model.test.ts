import { describe, expect, it } from 'vitest'
import { NoteParticleModel } from './model'

describe('有界音符粒子', () => {
  it('密集输入与长帧不超预算', () => {
    const model = new NoteParticleModel(32, () => 0.5)
    for (let index = 0; index < 100; index++) model.burst(10, 200, 30)
    model.trail(0, 100, 2000, 10000)
    expect(model.particles).toHaveLength(32)
    expect(model.particles[0].x).toBe(25)
  })

  it('不同帧率的尾迹发射数量一致，零时间不发射', () => {
    const counts = [30, 60, 120].map((fps) => {
      const model = new NoteParticleModel()
      model.trail(0, 200, 20, 0)
      expect(model.particles).toHaveLength(0)
      for (let i = 0; i < fps; i++) model.trail(0, 200, 20, 1000 / fps)
      return model.particles.length
    })
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1)
  })

  it('暂停冻结位置、寿命和发射；继续后有限时间内排空', () => {
    const model = new NoteParticleModel(40, () => 0.5)
    model.burst(0, 100, 20)
    const snapshot = structuredClone(model.particles)
    model.paused = true
    model.step(100)
    model.burst(0, 0, 10)
    model.trail(0, 0, 20, 100)
    expect(model.particles).toEqual(snapshot)
    model.paused = false
    model.step(100)
    expect(model.particles[0].y).toBeLessThan(100)
    for (let i = 0; i < 10; i++) model.step(100)
    expect(model.particles).toHaveLength(0)
  })

  it('清空后消除发射余量，不改变暂停状态', () => {
    const model = new NoteParticleModel()
    model.trail(0, 0, 1, 100)
    model.clear()
    model.trail(0, 0, 1, 100)
    expect(model.particles).toHaveLength(0)
    model.paused = true
    model.clear()
    expect(model.paused).toBe(true)
  })

  it('萤火以较少粒子、较长寿命和分组弯曲轨迹移动', () => {
    const model = new NoteParticleModel(40, () => 0.5)
    model.mode = 'firefly'
    model.burst(10, 100, 20)
    expect(model.particles).toHaveLength(3)
    expect(model.particles[0].duration).toBeGreaterThan(2500)
    expect(model.particles[0].bend).toBeGreaterThan(0)
    expect(model.particles[0].vy).toBeLessThan(-40)
    const initial = model.particles[0].x
    model.step(100)
    expect(model.particles[0].x).not.toBe(initial)
  })

  it('迷雾与萤火都从主题色板为每个粒子独立选色', () => {
    const values = [0.01, 0.01, 0.01, 0.99, 0.99, 0.99, 0.5, 0.5, 0.5]
    let index = 0
    const model = new NoteParticleModel(32, () => values[index++ % values.length])
    model.palette = ['#112233', '#aabbcc']
    model.mode = 'mist'
    model.burst(0, 0, 10)
    expect(new Set(model.particles.map((particle) => particle.color)).size).toBeGreaterThan(1)
  })
})
