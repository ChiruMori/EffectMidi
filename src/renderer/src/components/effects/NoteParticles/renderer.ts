import { createSoftTexture } from '../softTexture'
import { eachParticleStamp } from './stamps'
import type { NoteParticle } from './model'

export interface ParticleRenderer {
  canvas: HTMLCanvasElement
  resize: (width: number, height: number) => void
  draw: (particles: readonly NoteParticle[]) => void
  destroy: () => void
}

export type GpuLoader = (color: string) => Promise<ParticleRenderer>
const loadGpu: GpuLoader = async () => (await import('./pixiRenderer')).createPixiRenderer()

function createCanvasRenderer(): ParticleRenderer {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const textures = new Map<string, HTMLCanvasElement>()
  const textureFor = (tone: string): HTMLCanvasElement => {
    let texture = textures.get(tone)
    if (!texture) {
      texture = createSoftTexture(tone)
      textures.set(tone, texture)
    }
    return texture
  }
  let width = 0
  let height = 0
  return {
    canvas,
    resize: (nextWidth: number, nextHeight: number): void => {
      width = nextWidth
      height = nextHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
    },
    draw: (particles: readonly NoteParticle[]): void => {
      if (!ctx) return
      ctx.clearRect(0, 0, width, height)
      ctx.globalCompositeOperation = 'lighter'
      eachParticleStamp(particles, (stamp) => {
        ctx.globalAlpha = stamp.alpha
        const radius = stamp.size * 2
        ctx.drawImage(
          textureFor(stamp.color),
          stamp.x - radius,
          stamp.y - radius,
          radius * 2,
          radius * 2
        )
      })
      ctx.globalAlpha = 1
    },
    destroy: (): void => canvas.remove()
  }
}

/** 使用独立画布接管，避免同一 canvas 已申请 2D 上下文后无法创建 WebGL。 */
export function mountParticleRenderer(
  host: HTMLElement,
  color: string,
  gpuLoader: GpuLoader = loadGpu
): {
  ready: Promise<void>
  draw: ParticleRenderer['draw']
  resize: () => void
  destroy: () => void
} {
  const fallback = createCanvasRenderer()
  host.append(fallback.canvas)
  let gpu: ParticleRenderer | null = null
  let destroyed = false
  const resize = (): void => {
    const { width, height } = host.getBoundingClientRect()
    fallback.resize(width, height)
    gpu?.resize(width, height)
  }
  const useFallback = (): void => {
    if (!gpu) return
    const old = gpu
    gpu = null
    old.canvas.removeEventListener('webglcontextlost', onContextLost)
    old.destroy()
    old.canvas.remove()
    fallback.canvas.hidden = false
  }
  const onContextLost = (event: Event): void => {
    event.preventDefault()
    useFallback()
  }
  resize()
  const ready = gpuLoader(color)
    .then((renderer) => {
      if (destroyed) {
        renderer.destroy()
        return
      }
      gpu = renderer
      renderer.canvas.addEventListener('webglcontextlost', onContextLost)
      host.append(renderer.canvas)
      resize()
      fallback.canvas.hidden = true
    })
    .catch(() => {
      // GPU 初始化或尺寸设置失败不影响播放；始终保留已就绪的 Canvas。
      useFallback()
    })

  return {
    ready,
    resize: (): void => {
      try {
        resize()
      } catch {
        useFallback()
      }
    },
    draw: (particles: readonly NoteParticle[]): void => {
      if (destroyed) return
      try {
        gpu?.draw(particles)
      } catch {
        useFallback()
      }
      if (!gpu) fallback.draw(particles)
    },
    destroy: (): void => {
      destroyed = true
      useFallback()
      fallback.destroy()
    }
  }
}
