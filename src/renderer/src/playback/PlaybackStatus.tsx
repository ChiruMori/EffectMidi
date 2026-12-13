import { usePlayback } from './PlaybackContext'
import lang from '@renderer/lang'

export default function PlaybackStatus(): JSX.Element | null {
  const { locked, stage, countdown, menuFolded } = usePlayback()
  const txt = lang()
  if (!locked || !menuFolded || stage === 'playing' || stage === 'draining') return null
  const status = stage === 'countdown' ? String(countdown) : txt(`playback.status-${stage}`)
  return (
    <div
      role="status"
      className="absolute top-8 inset-x-0 text-center text-gray-200 pointer-events-none z-40"
    >
      <p className={stage === 'countdown' ? 'text-6xl' : 'text-xl'}>{status}</p>
      {stage !== 'countdown' && (
        <p className="text-sm mt-2 text-gray-400">{txt('playback.space-hint')}</p>
      )}
    </div>
  )
}
