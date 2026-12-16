import React, { useEffect, useRef } from 'react'
import C, { getMidColor, ThemeTypeEnum } from '@renderer/common/colors'
import { frameScheduler } from '@renderer/common/frameScheduler'
import { resizeCanvasToElement } from '@renderer/common/canvas'

interface GlowEffectProps {
  theme: ThemeTypeEnum
  height?: number
  style?: 'off' | 'halo' | 'electric'
  reducedMotion?: boolean
}

const GlowEffect: React.FC<GlowEffectProps> = ({
  theme,
  height = 150,
  style = 'halo',
  reducedMotion = false
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cacheCanvas = useRef<HTMLCanvasElement | null>(null)
  const lastRenderTime = useRef<number>(0)

  // 光晕参数配置
  const GLOW_CONFIG = {
    frequency: 0.0005, // 波动频率
    amplitude: 200, // 波动幅度
    baseBlur: 10, // 基础模糊半径
    blurRange: 5, // 模糊范围
    layers: 15, // 光晕层数
    opacity: 0.7, // 基础透明度
    renderInterval: 32, // 渲染间隔（约30fps）
    cacheWidth: 1024, // 缓存Canvas宽度
    colorOffset: 80 // 颜色偏移量
  }

  // 初始化离屏Canvas
  useEffect(() => {
    if (style !== 'halo') return
    const cache = document.createElement('canvas')
    cache.width = GLOW_CONFIG.cacheWidth
    cache.height = height
    cacheCanvas.current = cache
    const ctx = cache.getContext('2d')
    if (!ctx) {
      cacheCanvas.current = null
      return
    }

    const layerWidth = GLOW_CONFIG.cacheWidth / GLOW_CONFIG.layers
    for (let index = 0; index < GLOW_CONFIG.layers; index++) {
      ctx.beginPath()
      ctx.ellipse(
        index * layerWidth + layerWidth / 2,
        height,
        layerWidth / 2 + 20,
        height,
        0,
        0,
        Math.PI * 2
      )
      ctx.fillStyle = C(theme).random(GLOW_CONFIG.colorOffset)
      ctx.fill()
    }
    return (): void => {
      cacheCanvas.current = null
    }
  }, [theme, height, style])

  // 主绘制循环
  const draw = (timestamp: number): void => {
    const canvas = canvasRef.current
    if (!canvas || !cacheCanvas.current) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // 控制渲染频率
    if (timestamp - lastRenderTime.current < GLOW_CONFIG.renderInterval) return
    lastRenderTime.current = timestamp

    // 计算动态参数
    const phase = timestamp * GLOW_CONFIG.frequency
    const offset = Math.sin(phase) * GLOW_CONFIG.amplitude
    const blur = GLOW_CONFIG.baseBlur + Math.abs(Math.sin(phase)) * GLOW_CONFIG.blurRange

    // 绘制逻辑
    ctx.clearRect(0, 0, canvas.clientWidth, height)
    ctx.save()
    ctx.filter = `blur(${blur}px)`
    ctx.globalAlpha = GLOW_CONFIG.opacity
    ctx.drawImage(
      cacheCanvas.current,
      0, // 源X
      0, // 源Y
      1024, // 源宽度
      height, // 源高度
      offset - GLOW_CONFIG.amplitude, // 目标X
      0, // 目标Y
      canvas.clientWidth + (GLOW_CONFIG.amplitude << 1), // 目标宽度
      height // 目标高度
    )
    ctx.restore()
  }

  // 初始化Canvas尺寸
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const updateSize = (): void => {
      const dpr = window.devicePixelRatio || 1
      const width = Math.round(canvas.clientWidth * dpr)
      const heightInPixels = Math.round(height * dpr)
      if (canvas.width !== width || canvas.height !== heightInPixels) {
        canvas.width = width
        canvas.height = heightInPixels
      }
      canvas.style.height = `${height}px`
      if (style === 'electric') resizeCanvasToElement(canvas)
      else canvas.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    // 初始尺寸设置
    updateSize()
    if (reducedMotion && style === 'halo') draw(performance.now())

    const unsubscribe =
      reducedMotion || style !== 'halo'
        ? (): void => undefined
        : frameScheduler.subscribe((_deltaMs, now) => draw(now))

    // 响应式处理
    const resizeObserver = new ResizeObserver(updateSize)
    resizeObserver.observe(canvas.parentElement!)

    // 清理函数
    return (): void => {
      resizeObserver.disconnect()
      unsubscribe()
    }
  }, [theme, height, reducedMotion, style])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || style !== 'electric') return
    let phase = 0
    let elapsed = 0
    const pointCount = Math.max(16, Math.min(40, Math.floor(canvas.clientWidth / 28)))
    const curves = Array.from({ length: 3 }, (_, curve) =>
      Array.from({ length: pointCount }, (_, index) => ({
        x: index / (pointCount - 1),
        y: 0.58 + curve * 0.08 + Math.random() * 0.12
      }))
    )
    const resize = (): void => resizeCanvasToElement(canvas)
    resize()
    const unsubscribe = reducedMotion
      ? (): void => undefined
      : frameScheduler.subscribe((delta) => {
          elapsed += delta
          if (elapsed < 50) return
          phase += elapsed * 0.018
          elapsed = 0
          const width = canvas.clientWidth
          ctx.clearRect(0, 0, width, height)
          ctx.globalCompositeOperation = 'lighter'
          curves.forEach((points, curve) => {
            const gradient = ctx.createLinearGradient(0, 0, width, 0)
            gradient.addColorStop(0, C(theme).main)
            gradient.addColorStop(0.5, getMidColor(0.5, C(theme).main, C(theme).sub))
            gradient.addColorStop(1, C(theme).sub)
            ctx.beginPath()
            points.forEach((point, index) => {
              const x = point.x * width
              const wave =
                curve === 0
                  ? Math.sin(phase + index * 0.55) * 0.18
                  : curve === 1
                    ? Math.sin(phase * 1.4 - index * 0.38) * 0.18
                    : Math.sin(phase * 0.65 + index * 0.95) * 0.24
              const y = height * (point.y + wave)
              if (index === 0) ctx.moveTo(x, y)
              else ctx.quadraticCurveTo((points[index - 1].x * width + x) / 2, y, x, y)
            })
            ctx.globalAlpha = 0.95
            ctx.strokeStyle = gradient
            ctx.lineWidth = 3
            ctx.shadowColor = getMidColor(0.5, C(theme).main, C(theme).sub)
            ctx.shadowBlur = 30
            ctx.stroke()
            ctx.globalAlpha = 1
            ctx.lineWidth = 2
            ctx.shadowColor = C(theme).main
            ctx.shadowBlur = 18
            ctx.stroke()
            ctx.shadowBlur = 0
            ctx.globalAlpha = 0.95
            ctx.lineWidth = 0.425
            ctx.strokeStyle = '#ffffff'
            ctx.stroke()
          })
        })
    const observer = new ResizeObserver(resize)
    observer.observe(canvas.parentElement!)
    return (): void => {
      unsubscribe()
      observer.disconnect()
    }
  }, [theme, height, style, reducedMotion])

  return (
    <div
      className="absolute bottom-[16%] left-0 w-full pointer-events-none"
      style={{
        height: `${height}px`,
        maskImage: 'linear-gradient(to top, rgba(0,0,0,1) 10%, rgba(0,0,0,0.6) 30%, rgba(0,0,0,0))',
        WebkitMaskImage:
          '-webkit-linear-gradient(to top, rgba(0,0,0,1) 10%, rgba(0,0,0,0.6) 30%, rgba(0,0,0,0))'
      }}
    >
      {style !== 'off' ? (
        <canvas
          ref={canvasRef}
          className="w-full h-full"
          style={{ mixBlendMode: 'plus-lighter' }}
        />
      ) : null}
    </div>
  )
}

export default GlowEffect
