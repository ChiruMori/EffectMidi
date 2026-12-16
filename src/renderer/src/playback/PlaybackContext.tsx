import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode
} from 'react'
import { PlaybackSession, type KeyboardPlaybackPort, type PlaybackSnapshot } from './session'
import type { MidiTrack, PlaybackEvent } from './midi'
import type { InstrumentName } from './instruments'

export type { KeyboardPlaybackPort } from './session'

interface PlaybackContextValue extends PlaybackSnapshot {
  isLocked(): boolean
  registerKeyboard(port: KeyboardPlaybackPort): () => void
  setMenuFolded(folded: boolean): void
  start(events: PlaybackEvent[], instrument?: InstrumentName): Promise<void>
  preview(track: MidiTrack, instrument?: InstrumentName): Promise<void>
  stop(): void
  togglePause(): Promise<void>
}

const PlaybackContext = createContext<PlaybackContextValue | null>(null)

export function PlaybackProvider({ children }: { children: ReactNode }): JSX.Element {
  const [session] = useState(() => new PlaybackSession())
  const lifecycle = useRef(0)
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot)

  useEffect(() => {
    const currentLifecycle = ++lifecycle.current
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.code !== 'Space' || event.repeat || !session.isLocked()) return
      // 空格属于会话级控制，即使焦点仍在折叠菜单的按钮上也不能触发默认点击。
      event.preventDefault()
      void session.togglePause()
    }
    const onBlur = (): void => session.pause()
    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'hidden') session.pause()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return (): void => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      // React StrictMode 会在开发环境立即执行一次模拟卸载；延后一微任务确认是真正卸载。
      queueMicrotask(() => {
        if (lifecycle.current === currentLifecycle) session.dispose()
      })
    }
  }, [session])

  return (
    <PlaybackContext.Provider
      value={{
        ...snapshot,
        isLocked: session.isLocked,
        registerKeyboard: session.registerKeyboard,
        setMenuFolded: session.setMenuFolded,
        start: session.start,
        preview: session.preview,
        stop: session.stop,
        togglePause: session.togglePause
      }}
    >
      {children}
    </PlaybackContext.Provider>
  )
}

export function usePlayback(): PlaybackContextValue {
  const context = useContext(PlaybackContext)
  if (!context) throw new Error('播放组件必须放在 PlaybackProvider 内')
  return context
}
