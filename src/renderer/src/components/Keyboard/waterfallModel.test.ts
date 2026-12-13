import { describe, expect, it } from 'vitest'
import { WaterfallModel } from './waterfallModel'

describe('WaterfallModel', () => {
  it('按经过时间移动，60Hz 与 144Hz 一秒后的音符长度和位置一致', () => {
    const models = [60, 144].map((rate) => {
      const model = new WaterfallModel()
      model.begin('A1', 0, 0.02, 600)
      for (let frame = 0; frame < rate; frame++) model.step(1000 / rate, 2)
      return model
    })
    expect(models[0].rects[0].y).toBeCloseTo(models[1].rects[0].y)
    expect(models[0].rects[0].height).toBeCloseTo(models[1].rects[0].height)
    expect(models[0].rects[0].height).toBeCloseTo(125)
  })

  it('暂停保留生长音符、释放尾部和踏板，恢复后继续移动', () => {
    const model = new WaterfallModel()
    model.begin('A1', 0, 0.02, 600)
    model.begin('B1', 0.02, 0.04, 600)
    model.end('B1')
    model.setPedal(true, 600)
    model.setPaused(true)
    const frozen = JSON.stringify([model.rects, model.pedals])
    model.step(10000, 2)
    expect(JSON.stringify([model.rects, model.pedals])).toBe(frozen)
    expect(model.isDrained()).toBe(false)
    model.setPaused(false)
    model.step(1000, 2)
    expect(model.rects[0].y).toBe(475)
    expect(model.rects[1].height).toBe(5)
    expect(model.pedals[0].y).toBe(480)
  })

  it('松键后等待整个矩形离开画布才排空', () => {
    const model = new WaterfallModel()
    model.begin('A1', 0, 0.02, 100)
    model.step(1000, 1)
    model.end('A1')
    model.step(1000, 1)
    expect(model.rects[0].y).toBeLessThan(0)
    expect(model.isDrained()).toBe(false)
    model.step(1000, 1)
    expect(model.isDrained()).toBe(true)
  })

  it('快速重复同音保留已释放尾部，持续按下不会重复创建矩形', () => {
    const model = new WaterfallModel()
    model.begin('A1', 0, 0.02, 100)
    model.begin('A1', 0, 0.02, 100)
    expect(model.rects).toHaveLength(1)
    model.end('A1')
    model.begin('A1', 0, 0.02, 100)
    expect(model.rects).toHaveLength(2)
    expect(model.rects.map((rect) => rect.grow)).toEqual([false, true])
    model.step(10000, 1)
    expect(model.isDrained()).toBe(false)
  })

  it('清空移除暂停中的音符和踏板并恢复默认状态', () => {
    const model = new WaterfallModel()
    model.begin('A1', 0, 0.02, 100)
    model.setPedal(true, 100)
    model.setPedal(false, 100)
    model.setPaused(true)
    model.clear()
    expect(model.isDrained()).toBe(true)
    expect(model.paused).toBe(false)
    model.setPedal(false, 100)
    model.step(3000, 1)
    expect(model.isDrained()).toBe(true)
  })
})
