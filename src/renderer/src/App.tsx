import ConfigMenu from './components/ConfigMenu'
import Keyboard from './components/Keyboard'
import { particleSelector, themeSelector } from '@renderer/config'
import ClickGranule from './components/effects/ClickGranule'
import Filefiles from './components/effects/Firefiles'
import { useAppSelector } from './common/store'
import { useEffect } from 'react'
import { NotificationProvider } from './components/basic/EmNotifacation'
import { PlaybackProvider } from './playback/PlaybackContext'
import PlaybackStatus from './playback/PlaybackStatus'
import Ambient from './components/effects/Ambient'
import { useReducedMotion } from './components/effects/useReducedMotion'

function App(): JSX.Element {
  const theme = useAppSelector(themeSelector)
  const particleConfig = useAppSelector(particleSelector)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    window.api.onPing(() => {
      console.log('Pong!')
    })
  }, [])

  return (
    <>
      <NotificationProvider>
        {particleConfig.backgroundStyle === 'starfield' ||
        particleConfig.backgroundStyle === 'snow' ? (
          <Ambient
            theme={theme}
            style={particleConfig.backgroundStyle}
            reducedMotion={reducedMotion}
          />
        ) : particleConfig.backgroundStyle === 'fireflies' && !reducedMotion ? (
          <Filefiles theme={theme} />
        ) : null}
        {particleConfig.clickStyle === 'click' && !reducedMotion && <ClickGranule theme={theme} />}
        <PlaybackProvider>
          <ConfigMenu />
          <Keyboard />
          <PlaybackStatus />
        </PlaybackProvider>
      </NotificationProvider>
    </>
  )
}

export default App
