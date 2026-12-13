// 向上的音符瀑布
import React, { useEffect, useImperativeHandle, useRef, useState } from 'react'
import C, { ThemeTypeEnum } from '@renderer/common/colors'
import timer from '@renderer/components/effects/timer'
import paddelUp from '@renderer/assets/pedalup.svg'
import paddelDown from '@renderer/assets/pedaldown.svg'
import Hanabi, { HanabiRef } from './Hanabi'
import { useAppSelector } from '@renderer/common/store'
import { particleSelector } from '@renderer/config'
import { WaterfallModel } from './waterfallModel'

export interface WaterfallProps {
  theme: ThemeTypeEnum
  isLocked?: () => boolean
}

export interface WaterfallRef {
  rectBegin: (key: string, from: number, to: number) => void
  rectEnd: (key: string) => void
  setPadel: (padel: boolean) => void
  clear: () => void
  setPaused: (paused: boolean) => void
  isDrained: () => boolean
}

const padelPadding = 10
const globalAlpha = 0.8

const Waterfall = React.forwardRef(
  (props: WaterfallProps, ref: React.Ref<WaterfallRef>): JSX.Element => {
    const { theme } = props
    const [active, setActive] = useState<boolean>(true)
    const canvasRef = useRef<HTMLCanvasElement | null>(null)
    const hanabiRef = useRef<HanabiRef>(null)
    const model = useRef(new WaterfallModel())
    const lastFrame = useRef<number | null>(null)
    const isLockedRef = useRef(props.isLocked)
    isLockedRef.current = props.isLocked
    const baseSpeed = useAppSelector(particleSelector).waterfallSpeed / 10

    function step(deltaMs: number): void {
      model.current.step(deltaMs, baseSpeed)
      if (model.current.paused) return
      model.current.rects.forEach((rect) => {
        if (!rect.grow) return
        const fromX = canvasRef.current!.width * rect.from
        const toX = canvasRef.current!.width * rect.to
        hanabiRef.current?.emitParticles(fromX, toX - fromX, deltaMs)
      })
    }

    function draw(ctx: CanvasRenderingContext2D): void {
      ctx.clearRect(0, 0, canvasRef.current!.width, canvasRef.current!.height)
      ctx.globalAlpha = globalAlpha
      // 渐变色填充
      const gradient = ctx.createLinearGradient(0, 0, 0, canvasRef.current!.height)
      gradient.addColorStop(0, C(theme).main)
      gradient.addColorStop(1, C(theme).sub)
      ctx.fillStyle = gradient
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      // 绘制矩形（圆角矩形，白色描边）
      model.current.rects.forEach((rect) => {
        const fromX = canvasRef.current!.width * rect.from
        const toX = canvasRef.current!.width * rect.to
        ctx.beginPath()
        ctx.roundRect(fromX, rect.y!, toX - fromX, rect.height!, 5)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      })
      // 绘制踏板符号（SVG 文件）
      ctx.strokeStyle = C(theme)?.main ?? '#fff'
      model.current.pedals.forEach((padel) => {
        const img = new Image()
        ctx.beginPath()
        ctx.globalAlpha = globalAlpha
        if (padel.type === 'down') {
          // 踩下踏板符号，先绘制符号，再绘制踏板分割线
          img.src = paddelDown
          ctx.drawImage(img, padelPadding, padel.y - 13 - padelPadding, 20, 13)
          ctx.moveTo(0, padel.y)
          ctx.lineTo(canvasRef.current!.width, padel.y)
        } else {
          // 抬起踏板符号，先绘制踏板分割线，再绘制符号
          img.src = paddelUp
          ctx.moveTo(0, padel.y)
          ctx.lineTo(canvasRef.current!.width, padel.y)
          ctx.drawImage(img, padelPadding, padel.y + padelPadding, 12, 13)
        }
        ctx.closePath()
        ctx.stroke()
      })
    }

    const handleResize = (): void => {
      const canvas = canvasRef.current
      if (canvas) {
        // 重置为父容器（DIV）大小
        canvas!.height = canvas!.clientHeight
        canvas!.width = canvas!.clientWidth
      }
    }

    useEffect(() => {
      const handleVisibilityChange = (): void => {
        const visible = document.visibilityState === 'visible'
        const locked = isLockedRef.current?.() ?? false
        setActive(visible || locked)
        if (!visible && !locked) {
          model.current.clear()
          hanabiRef.current?.clear()
        }
      }
      document.addEventListener('visibilitychange', handleVisibilityChange)
      return (): void => document.removeEventListener('visibilitychange', handleVisibilityChange)
    }, [])

    useEffect(() => {
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      let unmounted = false

      let frameId = 0
      lastFrame.current = null
      const animate = (now: number): void => {
        if (unmounted || !active) {
          return
        }
        timer('Waterfall')
        const deltaMs = lastFrame.current === null ? 0 : now - lastFrame.current
        lastFrame.current = now
        step(deltaMs)
        draw(ctx!)
        frameId = requestAnimationFrame(animate)
      }

      if (ctx) {
        canvas!.width = window.innerWidth
        canvas!.height = window.innerHeight
        frameId = requestAnimationFrame(animate)
        window.addEventListener('resize', handleResize)
      }

      return (): void => {
        window.removeEventListener('resize', handleResize)
        unmounted = true
        cancelAnimationFrame(frameId)
      }
    }, [theme, baseSpeed, active])

    // 对外暴露的方法
    useImperativeHandle(
      ref,
      () => ({
        rectBegin: (key: string, from: number, to: number): void => {
          // 页面不可见时，忽略新音符
          if (!active && !isLockedRef.current?.()) {
            return
          }
          model.current.begin(key, from, to, canvasRef.current!.height)
        },
        rectEnd: (key: string): void => {
          // 页面不可见时，仍处理音符的释放，防止恢复可见后，音符不自动释放
          model.current.end(key)
        },
        setPadel: (down: boolean): void => {
          // 页面不可见时，忽略踏板事件
          if (!active && !isLockedRef.current?.()) {
            return
          }
          if (canvasRef.current === null) return
          model.current.setPedal(down, canvasRef.current.height)
        },
        clear: (): void => {
          model.current.clear()
          lastFrame.current = null
          hanabiRef.current?.clear()
          const canvas = canvasRef.current
          canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
        },
        setPaused: (paused: boolean): void => {
          model.current.setPaused(paused)
          lastFrame.current = null
          hanabiRef.current?.setPaused(paused)
        },
        isDrained: (): boolean =>
          model.current.isDrained() && (hanabiRef.current?.isDrained() ?? true)
      }),
      [active]
    )

    return (
      <div className="absolute w-full h-5/6 top-0 left-0 pointer-events-none z-0">
        <Hanabi ref={hanabiRef} theme={theme} />
        <canvas className="size-full" ref={canvasRef} />
      </div>
    )
  }
)

Waterfall.displayName = 'Waterfall'

export default Waterfall
