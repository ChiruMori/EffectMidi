import { Score } from '@renderer/common/score'
import { useAppDispatch, useAppSelector } from '@renderer/common/store'
import C from '@renderer/common/colors'
import { particleSelector, statisticsSlice, themeSelector } from '@renderer/config'
import { useEffect, useLayoutEffect, useState, useCallback, useRef, useMemo } from 'react'
import ipcClient from '@renderer/common/ipcClient'
import { createStatisticsBatcher } from '@renderer/common/statisticsBatcher.mjs'
import midi from './midi'
import Waterfall, { WaterfallRef } from './Waterfall'
import './index.styl'
import GlowEffect from '../effects/Glow'
import { usePlayback } from '@renderer/playback/PlaybackContext'
import { useReducedMotion } from '@renderer/components/effects/useReducedMotion'
import NoteParticles, { NoteParticlesRef } from '@renderer/components/effects/NoteParticles'
import Hanabi, { HanabiRef } from './Hanabi'

const whiteKeyCnt = 52
const startScore = 'A1'

export default function Keyboard(): JSX.Element {
  const keyboards = [] as Score[][]
  const [activeKeys, setActiveKeys] = useState<Set<string>>(new Set())
  const activeKeysRef = useRef(new Set<string>())
  const playback = usePlayback()
  const playbackRef = useRef(playback)
  playbackRef.current = playback
  const colorType = useAppSelector(themeSelector)
  const waterfallRef = useRef<WaterfallRef>(null)
  const keyParticlesRef = useRef<NoteParticlesRef>(null)
  const sparkRef = useRef<HanabiRef>(null)
  const particle = useAppSelector(particleSelector)
  const reducedMotion = useReducedMotion()
  const dispatch = useAppDispatch()

  // 初始化键盘
  let nextScore = Score.fromString(startScore)
  while (keyboards.length < whiteKeyCnt) {
    if (nextScore.sharp !== null) {
      keyboards[keyboards.length - 1].push(nextScore)
    } else {
      keyboards.push([nextScore])
    }
    nextScore = nextScore.nextHalfTone()
  }

  // 每秒最多更新一次统计信息
  const statisticsBatcher = useRef(
    createStatisticsBatcher({
      addScores: (count) => dispatch(statisticsSlice.actions.incrScore(count)),
      addPaddles: (count) => dispatch(statisticsSlice.actions.incrPaddle(count))
    })
  )

  const pressKey = useCallback((index: number): void => {
    const targetScore = Score.fromMidi(index)
    const key = targetScore.toString()
    if (activeKeysRef.current.has(key)) {
      waterfallRef.current?.rectEnd(key)
      activeKeysRef.current.delete(key)
    }
    activeKeysRef.current.add(key)
    setActiveKeys(new Set(activeKeysRef.current))
    ipcClient.keyDown(index)
    const [beginPerct, endPerct] = targetScore.getPerct(1 / whiteKeyCnt, (1 / whiteKeyCnt) * 0.6)
    waterfallRef.current?.rectBegin(key, beginPerct, endPerct)
    keyParticlesRef.current?.noteOn(key, beginPerct, endPerct)
    sparkRef.current?.noteOn(key, beginPerct, endPerct)
  }, [])

  const releaseKey = useCallback((index: number): void => {
    const targetScore = Score.fromMidi(index)
    const key = targetScore.toString()
    if (activeKeysRef.current.has(key)) {
      activeKeysRef.current.delete(key)
      setActiveKeys(new Set(activeKeysRef.current))
      ipcClient.keyUp(index)
    }
    waterfallRef.current?.rectEnd(key)
    keyParticlesRef.current?.noteOff(key)
    sparkRef.current?.noteOff(key)
  }, [])

  const clear = useCallback((): void => {
    // 清理全部硬件键位，覆盖准备播放前仍被物理输入按住的键。
    for (let index = 0; index < 88; index++) ipcClient.keyUp(index)
    activeKeysRef.current.clear()
    setActiveKeys(new Set())
    waterfallRef.current?.clear()
    keyParticlesRef.current?.clear()
    sparkRef.current?.clear()
  }, [])

  const port = useMemo(
    () => ({
      noteOn: (pitch: number): void => pressKey(pitch - 21),
      noteOff: (pitch: number): void => releaseKey(pitch - 21),
      clear,
      setPaused: (paused: boolean): void => {
        waterfallRef.current?.setPaused(paused)
        keyParticlesRef.current?.setPaused(paused)
        sparkRef.current?.setPaused(paused)
      },
      isDrained: (): boolean =>
        (waterfallRef.current?.isDrained() ?? true) &&
        (keyParticlesRef.current?.isDrained() ?? true) &&
        (sparkRef.current?.isDrained() ?? true)
    }),
    [pressKey, releaseKey, clear]
  )

  useLayoutEffect(() => playback.registerKeyboard(port), [playback.registerKeyboard, port])

  const isLocked = useCallback((): boolean => playbackRef.current.isLocked(), [])

  useEffect(() => {
    const handleKeyDown = (index: number): void => {
      if (isLocked()) return
      pressKey(index)
      statisticsBatcher.current.addScore()
    }
    const handleKeyUp = (index: number): void => {
      if (isLocked()) return
      releaseKey(index)
    }
    window.api.onKeyDown(handleKeyDown)
    window.api.onKeyUp(handleKeyUp)
    midi.setMidiEventHandlers({
      keyDown: handleKeyDown,
      keyUp: handleKeyUp,
      paddleToggle: (down) => {
        if (isLocked()) return
        if (down) {
          statisticsBatcher.current.addPaddle()
        }
        waterfallRef.current?.setPadel(down)
      }
    })
    return (): void => {
      window.api.offEvent('midi-keydown')
      window.api.offEvent('midi-keyup')
      midi.disconnectDevice()
      statisticsBatcher.current.dispose()
    }
  }, [pressKey, releaseKey, isLocked])

  return (
    <>
      <div>
        <Waterfall
          ref={waterfallRef}
          theme={colorType}
          isLocked={isLocked}
          enabled={particle.waterfallStyle !== 'off'}
          effects={particle}
          reducedMotion={reducedMotion}
        />
        {particle.glowStyle !== 'off' && (
          <GlowEffect
            theme={colorType}
            height={30}
            style={particle.glowStyle}
            reducedMotion={reducedMotion}
          />
        )}
      </div>
      <NoteParticles
        ref={keyParticlesRef}
        theme={colorType}
        enabled={
          (particle.keyStyle === 'mist' || particle.keyStyle === 'firefly') && !reducedMotion
        }
        mode={particle.keyStyle === 'firefly' ? 'firefly' : 'mist'}
      />
      <Hanabi
        ref={sparkRef}
        theme={colorType}
        enabled={particle.keyStyle === 'spark'}
        reducedMotion={reducedMotion}
      />
      <div className="absolute w-full h-1/6 bg-white bottom-0 z-40">
        <div className="flex flex-nowrap size-full kb-container">
          {keyboards.map((scoreTuple, idx) => (
            <div
              className={`kb kb-w ${activeKeys.has(scoreTuple[0].toString()) ? '' : 'bg-white'}`}
              style={
                activeKeys.has(scoreTuple[0].toString())
                  ? { backgroundImage: C(colorType).ingredient(0) }
                  : {}
              }
              key={idx}
              id={scoreTuple[0].toString()}
            >
              {scoreTuple.length === 2 && (
                <div
                  className={`kb kb-b ${activeKeys.has(scoreTuple[1].toString()) ? '' : 'bg-black'}`}
                  style={
                    activeKeys.has(scoreTuple[1].toString())
                      ? { backgroundImage: C(colorType).ingredient(0) }
                      : {}
                  }
                  id={scoreTuple[1].toString()}
                ></div>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
