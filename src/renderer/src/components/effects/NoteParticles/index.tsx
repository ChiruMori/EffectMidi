import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import C, { getMidColor, ThemeTypeEnum } from '@renderer/common/colors'
import { frameScheduler } from '@renderer/common/frameScheduler'
import { NoteParticleModel, type ParticleMode } from './model'
import { mountParticleRenderer } from './renderer'

export interface NoteParticlesRef {
  noteOn: (key: string, from: number, to: number) => void
  noteOff: (key: string) => void
  burst: (from: number, to: number, yRatio?: number) => void
  emitParticles: (x: number, width: number, deltaMs?: number) => void
  clear: () => void
  setPaused: (paused: boolean) => void
  isDrained: () => boolean
}

const NoteParticles = forwardRef<
  NoteParticlesRef,
  { theme: ThemeTypeEnum; enabled: boolean; mode?: ParticleMode }
>(({ theme, enabled, mode = 'spark' }, ref): JSX.Element => {
  const hostRef = useRef<HTMLDivElement>(null)
  const model = useRef(new NoteParticleModel(512))
  const held = useRef(new Map<string, { from: number; to: number }>())
  const wake = useRef<() => void>(() => undefined)
  const sleepRef = useRef<() => void>(() => undefined)
  const renderNow = useRef<() => void>(() => undefined)
  model.current.palette = Array.from({ length: 8 }, (_, index) =>
    getMidColor(index / 7, C(theme).main, C(theme).sub)
  )

  useEffect(() => {
    model.current.clear()
    model.current.mode = mode
    if (!enabled) {
      held.current.clear()
      return
    }
    const renderer = mountParticleRenderer(hostRef.current!, C(theme).sub)
    let unsubscribe: (() => void) | undefined
    const sleep = (): void => {
      unsubscribe?.()
      unsubscribe = undefined
    }
    sleepRef.current = sleep
    renderNow.current = (): void => renderer.draw(model.current.particles)
    wake.current = (): void => {
      if (
        unsubscribe ||
        model.current.paused ||
        (!model.current.particles.length && !held.current.size)
      )
        return
      unsubscribe = frameScheduler.subscribe((deltaMs): void => {
        model.current.step(deltaMs)
        const { width, height } = hostRef.current!.getBoundingClientRect()
        for (const { from, to } of held.current.values()) {
          model.current.trail(from * width, (height * 5) / 6, (to - from) * width, deltaMs)
        }
        renderNow.current()
        if (!model.current.particles.length && !held.current.size) sleep()
      })
    }
    const resize = (): void => {
      renderer.resize()
      renderNow.current()
    }
    window.addEventListener('resize', resize)
    wake.current()
    return (): void => {
      sleep()
      wake.current = (): void => undefined
      sleepRef.current = (): void => undefined
      renderNow.current = (): void => undefined
      window.removeEventListener('resize', resize)
      renderer.destroy()
    }
  }, [enabled, theme, mode])

  useImperativeHandle(
    ref,
    () => ({
      noteOn: (key: string, from: number, to: number): void => {
        if (!enabled || model.current.paused) return
        held.current.set(key, { from, to })
        const { width, height } = hostRef.current!.getBoundingClientRect()
        model.current.burst(from * width, (height * 5) / 6, (to - from) * width)
        wake.current()
      },
      noteOff: (key: string): void => {
        held.current.delete(key)
      },
      burst: (from: number, to: number, yRatio = 1): void => {
        if (!enabled) return
        const { width, height } = hostRef.current!.getBoundingClientRect()
        model.current.burst(from * width, height * yRatio, (to - from) * width)
        wake.current()
      },
      emitParticles: (x: number, width: number, deltaMs = 1000 / 60): void => {
        if (!enabled) return
        model.current.trail(x, hostRef.current!.clientHeight, width, deltaMs)
        wake.current()
      },
      clear: (): void => {
        model.current.clear()
        held.current.clear()
        model.current.paused = false
        sleepRef.current()
        renderNow.current()
      },
      setPaused: (paused: boolean): void => {
        model.current.paused = paused
        if (paused) sleepRef.current()
        else wake.current()
      },
      isDrained: (): boolean =>
        !enabled || (held.current.size === 0 && model.current.particles.length === 0)
    }),
    [enabled]
  )

  return (
    <div ref={hostRef} aria-hidden="true" className="absolute inset-0 pointer-events-none z-10" />
  )
})
NoteParticles.displayName = 'NoteParticles'
export default NoteParticles
