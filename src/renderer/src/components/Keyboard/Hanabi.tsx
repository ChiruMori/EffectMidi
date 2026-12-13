import React, { useEffect, useImperativeHandle, useRef } from 'react'
import C, { ThemeTypeEnum } from '@renderer/common/colors'

export interface ParticlesProps {
  theme: ThemeTypeEnum
}

export interface HanabiRef {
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
  const { theme } = props
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const particles = useRef<Particle[]>([])
  const paused = useRef(false)
  const lastFrame = useRef<number | null>(null)
  const emissionRemainder = useRef(0)
  const wind = useRef({ counter: 0, gravity: gravityXBase })

  function createParticle(x: number): Particle {
    return {
      x,
      y: canvasRef.current!.height,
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
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    let unmounted = false
    let frameId = 0
    lastFrame.current = null

    const animate = (now: number): void => {
      if (unmounted) return
      const deltaMs = lastFrame.current === null ? 0 : now - lastFrame.current
      lastFrame.current = now
      if (!paused.current) step(deltaMs)
      draw(ctx!)
      frameId = requestAnimationFrame(animate)
    }

    const resize = (): void => {
      const canvas = canvasRef.current
      if (canvas) {
        // 重置为父容器（DIV）大小
        canvas!.height = canvas!.clientHeight
        canvas!.width = canvas!.clientWidth
      }
    }

    if (ctx) {
      canvas!.width = window.innerWidth
      canvas!.height = window.innerHeight
      window.addEventListener('resize', resize)
      frameId = requestAnimationFrame(animate)
    }

    return (): void => {
      unmounted = true
      cancelAnimationFrame(frameId)
      window.removeEventListener('resize', resize)
    }
  }, [theme])

  useImperativeHandle(
    ref,
    () => ({
      emitParticles: (x: number, width: number, deltaMs = 1000 / 60): void => {
        if (paused.current) return
        // 在底部随机位置生成粒子
        const count =
          (width * particleCountFactor * deltaMs * 60) / 1000 + emissionRemainder.current
        const particleCount = Math.floor(count)
        emissionRemainder.current = count - particleCount
        for (let i = 0; i < particleCount; i++) {
          const particleX = x + Math.random() * width
          particles.current.push(createParticle(particleX))
        }
      },
      clear: (): void => {
        particles.current = []
        paused.current = false
        lastFrame.current = null
        emissionRemainder.current = 0
        const canvas = canvasRef.current
        canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
      },
      setPaused: (value: boolean): void => {
        paused.current = value
        lastFrame.current = null
      },
      isDrained: (): boolean => particles.current.length === 0
    }),
    []
  )

  return (
    <div className="absolute size-full top-0 left-0 pointer-events-none z-10">
      <canvas className="size-full" ref={canvasRef} />
    </div>
  )
})

Hanabi.displayName = 'Hanabi'

export default Hanabi
