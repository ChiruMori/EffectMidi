import { describe, expect, it, vi } from 'vitest'
import { paintWaterfallNote } from './waterfallPainter'

function context(): CanvasRenderingContext2D {
  const gradient = { addColorStop: vi.fn() } as unknown as CanvasGradient
  return {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    setLineDash: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    createRadialGradient: vi.fn(() => gradient)
  } as unknown as CanvasRenderingContext2D
}

describe('瀑布绘制样式', () => {
  it('冰晶使用透明填充和双层描边，不绘制主题色实心矩形', () => {
    const ctx = context()
    paintWaterfallNote(ctx, { x: 1, y: 2, width: 12, height: 60 }, 'crystal', '#abc', '#def')
    expect(ctx.stroke).toHaveBeenCalledTimes(3)
    expect(ctx.fill).toHaveBeenCalledOnce()
    expect(ctx.fillStyle).toBe('#ffffff07')
  })

  it('连星使用虚线和两个独立柔光端点', () => {
    const ctx = context()
    paintWaterfallNote(
      ctx,
      { x: 1, y: 2, width: 12, height: 60 },
      'constellation',
      '#112233',
      '#aabbcc'
    )
    expect(ctx.setLineDash).toHaveBeenCalledWith([3, 5])
    expect(ctx.arc).toHaveBeenCalledTimes(2)
    expect(ctx.createRadialGradient).toHaveBeenCalledTimes(2)
    expect(ctx.shadowColor).toBe('#5e6f80')
    expect(ctx.shadowBlur).toBe(0)
  })
})
