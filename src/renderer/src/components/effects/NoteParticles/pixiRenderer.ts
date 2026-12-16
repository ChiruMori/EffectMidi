import { createSoftTexture } from '../softTexture'
import { eachParticleStamp } from './stamps'
import { Particle, ParticleContainer, Texture, WebGLRenderer } from 'pixi.js'
import type { ParticleRenderer } from './renderer'

/** 固定精灵池 + 单纹理批处理；只由共享 RAF 调用 render，不创建 Pixi ticker。 */
export async function createPixiRenderer(): Promise<ParticleRenderer> {
  const canvas = document.createElement('canvas')
  const renderer = new WebGLRenderer()
  let container: ParticleContainer | undefined
  let texture: Texture | undefined
  try {
    await renderer.init({
      canvas,
      width: 1,
      height: 1,
      backgroundAlpha: 0,
      antialias: false,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true
    })
    texture = Texture.from(createSoftTexture('#ffffff'))
    const particleTexture = texture
    container = new ParticleContainer({
      texture: particleTexture,
      blendMode: 'add',
      dynamicProperties: { position: true, color: true, vertex: true }
    })
    const pool: Particle[] = []
    const layer = container
    return {
      canvas,
      resize: (width: number, height: number): void => renderer.resize(width, height),
      draw: (particles: readonly import('./model').NoteParticle[]): void => {
        // 仅在峰值增长时分配精灵，空闲精灵透明隐藏以复用缓冲。
        let used = 0
        eachParticleStamp(particles, (stamp) => {
          let sprite = pool[used]
          if (!sprite) {
            sprite = new Particle({ texture: particleTexture, anchorX: 0.5, anchorY: 0.5 })
            pool.push(sprite)
            layer.addParticle(sprite)
          }
          used++
          sprite.alpha = stamp.alpha
          sprite.tint = stamp.color
          sprite.x = stamp.x
          sprite.y = stamp.y
          sprite.scaleX = sprite.scaleY = stamp.size / 16
        })
        for (let i = used; i < pool.length; i++) pool[i].alpha = 0
        renderer.render(layer)
      },
      destroy: (): void => {
        layer.destroy()
        texture?.destroy(true)
        renderer.destroy()
        canvas.remove()
      }
    }
  } catch (error) {
    container?.destroy()
    texture?.destroy(true)
    // Pixi 初始化失败时部分系统尚不存在，清理错误不能遮蔽原始失败。
    try {
      renderer.destroy()
    } catch {
      /* 交由 Canvas 接管 */
    }
    canvas.remove()
    throw error
  }
}
