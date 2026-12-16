import React, { useEffect, useImperativeHandle, useRef, useState } from 'react'
import C, { ThemeTypeEnum } from '@renderer/common/colors'
import { frameScheduler } from '@renderer/common/frameScheduler'
import { resizeCanvasToElement } from '@renderer/common/canvas'

export interface ParticlesProps {
  theme: ThemeTypeEnum
  enabled?: boolean
  reducedMotion?: boolean
}

export interface HanabiRef {
  noteOn: (key: string, from: number, to: number) => void
  noteOff: (key: string) => void
  emitParticles: (x: number, width: number, deltaMs?: number) => void
  clear: () => void
  setPaused: (paused: boolean) => void
  isDrained: () => boolean
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
}

// 粒子初始速度范围（横向）
const speedShakeX = 3
// 粒子基础速度（纵向）
const baseSpeedY = -3
// 粒子数量因子
const particleCountFactor = 0.15
// 神说要有重力
const gravityY = 0.01
// 神说要有风
const gravityXBase = 0.05
// 风向的变化阈值
const xGravityChangeThreshold = 100
// 粒子生命值衰减速度
const lifeDecay = 0.01
// 粒子生命值基础
const lifeBase = 1.4
// 生命值随机范围
const lifeRange = 0.6
// 粒子长度
const particleLength = 4
// 粒子渐变色位置
const gradientPosition = 0.85

const Hanabi = React.forwardRef((props: ParticlesProps, ref: React.Ref<HanabiRef>): JSX.Element => {
  const { theme, enabled = true, reducedMotion = false } = props
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [hasActivity, setHasActivity] = useState(false)
  const particles = useRef<Particle[]>([])
  const paused = useRef(false)
  const emissionRemainder = useRef(0)
  const wind = useRef({ counter: 0, gravity: gravityXBase })
  const heldNotes = useRef(new Map<string, { from: number; to: number }>())

  function createParticle(x: number): Particle {
    return {
      x,
      y: canvasRef.current!.height * (5 / 6),
      vx: (Math.random() - 0.5) * speedShakeX,
      vy: (-Math.random() * baseSpeedY) / 2 + baseSpeedY,
      life: 1,
      maxLife: lifeBase + Math.random() * lifeRange
    }
  }

  function step(deltaMs: number): void {
    const frames = (deltaMs * 60) / 1000
    wind.current.counter += frames
    if (wind.current.counter > xGravityChangeThreshold) {
      wind.current.gravity = (Math.random() - 0.5) * gravityXBase
      wind.current.counter = 0
    }
    particles.current = particles.current.filter((particle) => {
      // 更新粒子位置
      particle.x += particle.vx * frames
      particle.y += particle.vy * frames
      particle.vy += gravityY * frames
      particle.vx += wind.current.gravity * frames
      particle.life -= lifeDecay * frames
      return particle.life > 0
    })
  }

  function draw(ctx: CanvasRenderingContext2D): void {
    ctx.clearRect(0, 0, canvasRef.current!.width, canvasRef.current!.height)

    // 创建渐变色
    const gradient = ctx.createLinearGradient(
      0,
      canvasRef.current!.height * gradientPosition,
      0,
      canvasRef.current!.height
    )
    gradient.addColorStop(0, C(theme).main)
    gradient.addColorStop(1, C(theme).sub)

    particles.current.forEach((particle) => {
      ctx.beginPath()
      ctx.strokeStyle = gradient
      ctx.globalAlpha = particle.life
      ctx.moveTo(particle.x, particle.y)
      ctx.lineTo(
        particle.x - particle.vx * particleLength,
        particle.y - particle.vy * particleLength
      )
      ctx.stroke()
      ctx.closePath()
    })
  }

  useEffect(() => {
    if (!enabled || reducedMotion) {
      particles.current = []
      emissionRemainder.current = 0
      heldNotes.current.clear()
      setHasActivity(false)
    }
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    let unmounted = false

    const resize = (): void => {
      const canvas = canvasRef.current
      if (canvas) {
        // 重置为父容器（DIV）大小
        resizeCanvasToElement(canvas)
      }
    }

    if (ctx && enabled && !reducedMotion) {
      resize()
      window.addEventListener('resize', resize)
    }
    const unsubscribe =
      enabled && !reducedMotion && hasActivity && ctx
        ? frameScheduler.subscribe((deltaMs) => {
            if (unmounted || !ctx) return
            if (heldNotes.current.size === 0 && particles.current.length === 0) {
              ctx.clearRect(0, 0, canvas?.width ?? 0, canvas?.height ?? 0)
              setHasActivity(false)
              return
            }
            if (!paused.current) {
              const width = canvas?.clientWidth ?? 0
              for (const note of heldNotes.current.values()) {
                const count =
                  (width * (note.to - note.from) * particleCountFactor * deltaMs * 60) / 1000 +
                  emissionRemainder.current
                const particleCount = Math.floor(count)
                emissionRemainder.current = count - particleCount
                for (let index = 0; index < particleCount; index++) {
                  particles.current.push(
                    createParticle(
                      width * note.from + Math.random() * width * (note.to - note.from)
                    )
                  )
                }
              }
              step(deltaMs)
            }
            draw(ctx)
          })
        : (): void => undefined

    return (): void => {
      unmounted = true
      unsubscribe()
      window.removeEventListener('resize', resize)
    }
  }, [theme, enabled, reducedMotion, hasActivity])

  useImperativeHandle(
    ref,
    () => ({
      noteOn: (key, from, to): void => {
        if (!paused.current && enabled && !reducedMotion) {
          heldNotes.current.set(key, { from, to })
          setHasActivity(true)
        }
      },
      noteOff: (key): void => {
        heldNotes.current.delete(key)
      },
      emitParticles: (x: number, width: number, deltaMs = 1000 / 60): void => {
        if (paused.current || reducedMotion) return
        // 在底部随机位置生成粒子
        const count =
          (width * particleCountFactor * deltaMs * 60) / 1000 + emissionRemainder.current
        const particleCount = Math.floor(count)
        emissionRemainder.current = count - particleCount
        for (let i = 0; i < particleCount; i++) {
          const particleX = x + Math.random() * width
          particles.current.push(createParticle(particleX))
        }
        if (particleCount > 0) setHasActivity(true)
      },
      clear: (): void => {
        particles.current = []
        heldNotes.current.clear()
        paused.current = false
        emissionRemainder.current = 0
        setHasActivity(false)
        const canvas = canvasRef.current
        canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
      },
      setPaused: (value: boolean): void => {
        paused.current = value
      },
      isDrained: (): boolean => particles.current.length === 0
    }),
    [enabled, reducedMotion]
  )

  return (
    <div className="absolute size-full top-0 left-0 pointer-events-none z-10">
      <canvas className="size-full" ref={canvasRef} />
    </div>
  )
})

Hanabi.displayName = 'Hanabi'

export default Hanabi
