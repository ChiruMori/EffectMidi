import { useEffect, useRef } from 'react'
import C, { getMidColor, type ThemeTypeEnum } from '@renderer/common/colors'
import { frameScheduler } from '@renderer/common/frameScheduler'
import { AmbientModel, type AmbientStyle } from './model'
import { createSoftTexture } from '../softTexture'

/** 少量雪花复用一张离屏纹理，不为每个雪片创建 DOM/SVG 或每帧重绘路径。 */
function snowTexture(color: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.translate(32, 32)
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.shadowColor = color
  ctx.shadowBlur = 4
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(0, -23)
    ctx.moveTo(-7, -11)
    ctx.lineTo(0, -17)
    ctx.lineTo(7, -11)
    ctx.stroke()
  }
  return canvas
}

export default function Ambient({
  theme,
  style,
  reducedMotion
}: {
  theme: ThemeTypeEnum
  style: AmbientStyle
  reducedMotion: boolean
}): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const colors = C(theme)
    const textures = [createSoftTexture(colors.main), createSoftTexture(colors.sub)]
    const flake = snowTexture(getMidColor(0.65, colors.main, '#ffffff'))
    let model: AmbientModel
    let elapsed = 0
    const draw = (): void => {
      ctx.clearRect(0, 0, model.width, model.height)
      ctx.globalCompositeOperation = 'lighter'
      model.points.forEach((p, i) => {
        const radius = p.flake ? p.size * 3.5 : p.size * 2.8
        ctx.globalAlpha = p.flake ? 0.6 : 0.45 + p.size * 0.1
        ctx.drawImage(
          p.flake ? flake : textures[i % 2],
          p.x - radius,
          p.y - radius,
          radius * 2,
          radius * 2
        )
      })
    }
    const resize = (): void => {
      const { width, height } = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      model = new AmbientModel(style, width, height)
      draw()
    }
    resize()
    window.addEventListener('resize', resize)
    const unsubscribe = reducedMotion
      ? (): void => undefined
      : frameScheduler.subscribe((deltaMs) => {
          elapsed += deltaMs
          if (elapsed < 1000 / 30) return
          model.step(elapsed)
          elapsed = 0
          draw()
        })
    return (): void => {
      unsubscribe()
      window.removeEventListener('resize', resize)
    }
  }, [theme, style, reducedMotion])
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="absolute inset-0 size-full pointer-events-none z-0"
    />
  )
}
