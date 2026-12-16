import { describe, expect, it } from 'vitest'
import { resizeCanvasToElement } from './canvas'

describe('Canvas 尺寸同步', () => {
  it('将绘图缓冲区设为元素的 CSS 尺寸，确保叠加图层共用坐标', () => {
    const canvas = { clientWidth: 1280, clientHeight: 720, width: 0, height: 0 }
    resizeCanvasToElement(canvas as HTMLCanvasElement)
    expect(canvas).toMatchObject({ width: 1280, height: 720 })
  })
})
