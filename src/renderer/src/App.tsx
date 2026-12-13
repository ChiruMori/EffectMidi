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

function App(): JSX.Element {
  const theme = useAppSelector(themeSelector)
  const particleConfig = useAppSelector(particleSelector)

  useEffect(() => {
    window.api.onPing(() => {
      console.log('Pong!')
    })
  }, [])

  return (
    <>
      <NotificationProvider>
        {particleConfig.enableFirefiles && <Filefiles theme={theme} />}
        {particleConfig.enableClickGranule && <ClickGranule theme={theme} />}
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
