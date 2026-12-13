import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import lang from '@renderer/lang'
import { usePlayback } from '@renderer/playback/PlaybackContext'
import { createPlaybackEvents, parseMidiFile, type MidiTrack } from '@renderer/playback/midi'
import { getInstrumentOptions } from '@renderer/playback/instruments'
import EmSelect from '@renderer/components/basic/EmSelect'

const buttonClass =
  'rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40'

export default function Playback({ hidden }: { hidden: boolean }): JSX.Element {
  const txt = lang()
  const playback = usePlayback()
  const [tracks, setTracks] = useState<MidiTrack[]>([])
  const [selectedTracks, setSelectedTracks] = useState<number[]>([])
  const [fileName, setFileName] = useState('')
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [instrument, setInstrument] = useState('Piano')
  const readSequence = useRef(0)
  const playbackRef = useRef(playback)
  playbackRef.current = playback

  useEffect(() => {
    if (hidden && playback.previewTrack !== null) playback.stop()
  }, [hidden, playback.previewTrack, playback.stop])

  useEffect((): (() => void) => {
    return () => {
      // 取消旧读取回写，卸载只清理预览，正式会话由上下文继续管理。
      readSequence.current += 1
      if (playbackRef.current.previewTrack !== null) playbackRef.current.stop()
    }
  }, [])

  const selectFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || playback.isLocked()) return
    const sequence = ++readSequence.current
    if (playback.previewTrack !== null) playback.stop()
    setFileName(file.name)
    setTracks([])
    setSelectedTracks([])
    setError(null)
    setReading(true)
    try {
      const buffer = await file.arrayBuffer()
      if (sequence !== readSequence.current) return
      const arrangement = parseMidiFile(new Uint8Array(buffer))
      setTracks(arrangement.tracks)
      setSelectedTracks(
        arrangement.tracks.filter((track) => track.notes.length > 0).map((track) => track.index)
      )
    } catch (cause) {
      if (sequence === readSequence.current) {
        const detail = cause instanceof Error ? cause.message : String(cause)
        setError(`${txt('playback.file-error')} ${detail}`)
      }
    } finally {
      if (sequence === readSequence.current) setReading(false)
    }
  }

  const start = async (): Promise<void> => {
    if (playback.locked || reading || selectedTracks.length === 0) return
    setError(null)
    try {
      await playback.start(createPlaybackEvents(tracks, selectedTracks), instrument)
    } catch {
      setError(txt('playback.audio-error'))
    }
  }

  const preview = async (track: MidiTrack): Promise<void> => {
    if (playback.locked || reading || track.notes.length === 0) return
    if (playback.previewTrack === track.index) {
      playback.stop()
      return
    }
    setError(null)
    try {
      await playback.preview(track, instrument)
    } catch {
      setError(txt('playback.audio-error'))
    }
  }

  return (
    <div
      hidden={hidden}
      className={`space-y-4 text-white animate__animated animate__faster${hidden ? '' : ' animate__lightSpeedInRight'}`}
    >
      <label className="block space-y-2 py-2">
        <span className="block text-lg font-medium">{txt('playback.file')}</span>
        <input
          type="file"
          aria-label={txt('playback.file')}
          accept=".mid,.midi"
          disabled={playback.locked}
          onChange={(event) => void selectFile(event)}
          className="mt-3 block w-full cursor-pointer rounded-lg border-none bg-white/5 py-1.5 pl-3 pr-2 text-sm/6 text-white file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-sm file:text-white/80 hover:file:bg-white/20 focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white/25 disabled:cursor-not-allowed disabled:opacity-40"
        />
        {fileName && <span className="block break-all text-sm text-white/60">{fileName}</span>}
      </label>
      <EmSelect
        label={txt('playback.instrument')}
        description={txt('playback.instrument-desc')}
        options={getInstrumentOptions()}
        initValue={instrument}
        disabled={playback.locked}
        onChange={(value) => setInstrument(value)}
      />
      {reading && <p role="status">{txt('playback.reading')}</p>}
      {(error || playback.error) && <p role="alert">{error || playback.error}</p>}
      {tracks.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-lg font-medium">{txt('playback.tracks')}</legend>
          {tracks.map((track) => (
            <div
              key={track.index}
              className="flex items-center gap-3 rounded-lg bg-white/5 px-3 py-2"
            >
              <label className="flex min-w-0 flex-1 items-center gap-3">
                <input
                  type="checkbox"
                  checked={selectedTracks.includes(track.index)}
                  disabled={playback.locked || track.notes.length === 0}
                  onChange={(event) => {
                    const checked = event.target.checked
                    if (playback.isLocked()) return
                    setSelectedTracks((selected) =>
                      checked
                        ? [...selected, track.index]
                        : selected.filter((index) => index !== track.index)
                    )
                  }}
                />
                <span className="min-w-0 break-words">{track.name}</span>
                <span className="shrink-0 text-sm text-white/50">
                  {track.notes.length} {txt('playback.notes')}
                </span>
              </label>
              <button
                type="button"
                className={buttonClass}
                disabled={playback.locked || reading || track.notes.length === 0}
                aria-label={`${txt(playback.previewTrack === track.index ? 'playback.stop-preview' : 'playback.preview')} ${track.name}`}
                onClick={() => void preview(track)}
              >
                {txt(
                  playback.previewTrack === track.index
                    ? 'playback.stop-preview'
                    : 'playback.preview'
                )}
              </button>
            </div>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap gap-3 py-2">
        <button
          type="button"
          className={buttonClass}
          disabled={playback.locked || reading || selectedTracks.length === 0}
          onClick={() => void start()}
        >
          {txt('playback.start')}
        </button>
        <button
          type="button"
          className={buttonClass}
          disabled={playback.stage === 'idle' && playback.previewTrack === null}
          onClick={playback.stop}
        >
          {txt('playback.stop')}
        </button>
      </div>
    </div>
  )
}
