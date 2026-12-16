// 向上的音符瀑布
import React, { useEffect, useImperativeHandle, useRef, useState } from 'react'
import C, { ThemeTypeEnum } from '@renderer/common/colors'
import paddelUp from '@renderer/assets/pedalup.svg'
import paddelDown from '@renderer/assets/pedaldown.svg'
import type { VisualEffects } from '@renderer/config/visualEffects'
import { useAppSelector } from '@renderer/common/store'
import { particleSelector } from '@renderer/config'
import { WaterfallModel } from './waterfallModel'
import { paintWaterfallNote } from './waterfallPainter'
import { frameScheduler } from '@renderer/common/frameScheduler'
import { resizeCanvasToElement } from '@renderer/common/canvas'

export interface WaterfallProps {
  theme: ThemeTypeEnum
  isLocked?: () => boolean
  enabled?: boolean
  effects: VisualEffects
  reducedMotion: boolean
}

export interface WaterfallRef {
  rectBegin: (key: string, from: number, to: number) => void
  rectEnd: (key: string) => void
  setPadel: (padel: boolean) => void
  clear: () => void
  setPaused: (paused: boolean) => void
  isDrained: () => boolean
}

const pedalImages = [paddelDown, paddelUp].map((src) => {
  const image = new Image()
  image.src = src
  return image
})
const padelPadding = 10
const globalAlpha = 0.8

const Waterfall = React.forwardRef(
  (props: WaterfallProps, ref: React.Ref<WaterfallRef>): JSX.Element => {
    const { theme, enabled = true, effects } = props
    const [active, setActive] = useState<boolean>(true)
    const canvasRef = useRef<HTMLCanvasElement | null>(null)
    const model = useRef(new WaterfallModel())
    const isLockedRef = useRef(props.isLocked)
    isLockedRef.current = props.isLocked
    const baseSpeed = useAppSelector(particleSelector).waterfallSpeed / 10

    function step(deltaMs: number): void {
      model.current.step(deltaMs, baseSpeed)
    }

    function draw(ctx: CanvasRenderingContext2D): void {
      ctx.clearRect(0, 0, canvasRef.current!.width, canvasRef.current!.height)
      ctx.globalAlpha = 1
      model.current.rects.forEach((rect) => {
        const width = canvasRef.current!.width
        if (rect.y > canvasRef.current!.height || rect.y + rect.height < 0) return
        paintWaterfallNote(
          ctx,
          {
            x: width * rect.from,
            y: rect.y,
            width: width * (rect.to - rect.from),
            height: rect.height
          },
          effects.waterfallStyle,
          C(theme).main,
          C(theme).sub
        )
      })
      // 绘制踏板符号（SVG 文件）
      ctx.strokeStyle = C(theme)?.main ?? '#fff'
      model.current.pedals.forEach((padel) => {
        const img = pedalImages[padel.type === 'down' ? 0 : 1]
        ctx.beginPath()
        ctx.globalAlpha = globalAlpha
        if (padel.type === 'down') {
          // 踩下踏板符号，先绘制符号，再绘制踏板分割线
          if (img.complete && img.naturalWidth)
            ctx.drawImage(img, padelPadding, padel.y - 13 - padelPadding, 20, 13)
          ctx.moveTo(0, padel.y)
          ctx.lineTo(canvasRef.current!.width, padel.y)
        } else {
          // 抬起踏板符号，先绘制踏板分割线，再绘制符号
          ctx.moveTo(0, padel.y)
          ctx.lineTo(canvasRef.current!.width, padel.y)
          if (img.complete && img.naturalWidth)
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
        resizeCanvasToElement(canvas)
      }
    }

    useEffect(() => {
      const handleVisibilityChange = (): void => {
        const visible = document.visibilityState === 'visible'
        const locked = isLockedRef.current?.() ?? false
        setActive(visible || locked)
        if (!visible && !locked) {
          model.current.clear()
        }
      }
      document.addEventListener('visibilitychange', handleVisibilityChange)
      return (): void => document.removeEventListener('visibilitychange', handleVisibilityChange)
    }, [])

    useEffect(() => {
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      let unmounted = false

      if (!enabled) return

      if (ctx) {
        // 统一瀑布与粒子层使用的坐标空间，避免首次播放时粒子尾迹偏离瀑布底边。
        handleResize()
        window.addEventListener('resize', handleResize)
      }
      const unsubscribe = frameScheduler.subscribe((deltaMs) => {
        if (unmounted || !active || !ctx) return
        step(deltaMs)
        draw(ctx)
      })

      return (): void => {
        if (ctx) window.removeEventListener('resize', handleResize)
        unmounted = true
        unsubscribe()
      }
    }, [theme, baseSpeed, active, enabled, effects.waterfallStyle])

    // 对外暴露的方法
    useImperativeHandle(
      ref,
      () => ({
        rectBegin: (key: string, from: number, to: number): void => {
          // 页面不可见时，忽略新音符
          if (!enabled || (!active && !isLockedRef.current?.())) {
            return
          }
          model.current.begin(key, from, to, canvasRef.current!.height)
        },
        rectEnd: (key: string): void => {
          // 页面不可见时，仍处理音符的释放，防止恢复可见后，音符不自动释放
          if (enabled) model.current.end(key)
        },
        setPadel: (down: boolean): void => {
          // 页面不可见时，忽略踏板事件
          if (!enabled || (!active && !isLockedRef.current?.())) {
            return
          }
          if (canvasRef.current === null) return
          model.current.setPedal(down, canvasRef.current.height)
        },
        clear: (): void => {
          model.current.clear()
          const canvas = canvasRef.current
          canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height)
        },
        setPaused: (paused: boolean): void => {
          model.current.setPaused(paused)
        },
        isDrained: (): boolean => !enabled || model.current.isDrained()
      }),
      [active, enabled, effects.waterfallStyle]
    )

    return (
      <div className="absolute w-full h-5/6 top-0 left-0 pointer-events-none z-0">
        <canvas className="size-full" ref={canvasRef} />
      </div>
    )
  }
)

Waterfall.displayName = 'Waterfall'

export default Waterfall
