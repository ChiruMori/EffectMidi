// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountParticleRenderer, type ParticleRenderer } from './renderer'

const context = {
  setTransform: vi.fn(),
  clearRect: vi.fn(),
  beginPath: vi.fn(),
  arc: vi.fn(),
  fill: vi.fn(),
  createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
  drawImage: vi.fn(),
  fillRect: vi.fn()
} as unknown as CanvasRenderingContext2D

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

function createGpu(): ParticleRenderer {
  const canvas = document.createElement('canvas')
  return { canvas, resize: vi.fn(), draw: vi.fn(), destroy: vi.fn(() => canvas.remove()) }
}

describe('WebGL 绮掑瓙鍚庣鐢熷懡鍛ㄦ湡涓庡洖閫€', () => {
  it('GPU 鍔犺浇澶辫触鏃剁户缁娇鐢ㄥ彲瑙?Canvas锛屼笉褰卞搷缁樺埗', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
    const host = document.createElement('div')
    document.body.append(host)
    const renderer = mountParticleRenderer(host, '#fff', async () => {
      throw new Error('GPU unavailable')
    })
    await renderer.ready
    expect(host.querySelectorAll('canvas')).toHaveLength(1)
    expect((host.querySelector('canvas') as HTMLCanvasElement).hidden).toBe(false)
    renderer.draw([])
    expect(context.clearRect).toHaveBeenCalled()
    renderer.destroy()
    expect(host.querySelectorAll('canvas')).toHaveLength(0)
  })

  it('WebGL 涓婁笅鏂囦涪澶卞悗鏄剧ず Canvas fallback 骞堕攢姣?GPU 璧勬簮', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
    const host = document.createElement('div')
    document.body.append(host)
    const gpu = createGpu()
    const renderer = mountParticleRenderer(host, '#fff', async () => gpu)
    await renderer.ready
    expect(host.querySelectorAll('canvas')).toHaveLength(2)
    const lost = new Event('webglcontextlost', { cancelable: true })
    gpu.canvas.dispatchEvent(lost)
    expect(lost.defaultPrevented).toBe(true)
    expect(gpu.destroy).toHaveBeenCalledOnce()
    expect(host.querySelectorAll('canvas')).toHaveLength(1)
    expect((host.querySelector('canvas') as HTMLCanvasElement).hidden).toBe(false)
    renderer.destroy()
  })

  it('寮傛鍒濆鍖栧湪缁勪欢鍗歌浇鍚庡畬鎴愭椂绔嬪嵆閿€姣侊紝涓嶆寕杞芥柊鐢诲竷', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
    const host = document.createElement('div')
    document.body.append(host)
    let resolve!: (renderer: ParticleRenderer) => void
    const readyRenderer = new Promise<ParticleRenderer>((done) => {
      resolve = done
    })
    const mounted = mountParticleRenderer(host, '#fff', () => readyRenderer)
    mounted.destroy()
    const gpu = createGpu()
    resolve(gpu)
    await mounted.ready
    expect(gpu.destroy).toHaveBeenCalledOnce()
    expect(host.querySelectorAll('canvas')).toHaveLength(0)
  })
})
