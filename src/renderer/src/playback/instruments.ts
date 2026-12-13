export interface InstrumentSample {
  pitch: number
  url: string
}

export interface InstrumentDefinition {
  name: string
  samples: readonly InstrumentSample[]
}

// 文件夹名是音色名；文件名用 MIDI 科学音高（例如 C4.wav 对应 MIDI 60）。
const sampleFiles = import.meta.glob('../assets/instruments/*/*.wav', {
  eager: true,
  query: '?url',
  import: 'default'
}) as Record<string, string>

const NATURAL_PITCH: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11
}

export function pitchFromFileName(fileName: string): number | null {
  const match = /^([A-G])([#b]?)(-?\d+)\.wav$/iu.exec(fileName)
  if (!match) return null
  const [, letter, accidental, octaveText] = match
  const pitchClass =
    NATURAL_PITCH[letter.toUpperCase()] + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0)
  return (Number(octaveText) + 1) * 12 + pitchClass
}

export function discoverInstruments(
  files: Record<string, string>
): Record<string, InstrumentDefinition> {
  const instruments: Record<string, InstrumentDefinition> = {}
  for (const [path, url] of Object.entries(files)) {
    const match = /^\.\.\/assets\/instruments\/([^/]+)\/([^/]+)$/u.exec(path)
    if (!match) continue
    const [, folder, fileName] = match
    const pitch = pitchFromFileName(fileName)
    if (pitch === null) continue
    const name = folder[0].toUpperCase() + folder.slice(1)
    const instrument = (instruments[name] ??= { name, samples: [] })
    ;(instrument.samples as InstrumentSample[]).push({ pitch, url })
  }
  for (const instrument of Object.values(instruments)) {
    ;(instrument.samples as InstrumentSample[]).sort((left, right) => left.pitch - right.pitch)
  }
  return instruments
}

export const INSTRUMENTS = discoverInstruments(sampleFiles)
export type InstrumentName = string

export function getInstrumentOptions(): { label: string; val: InstrumentName }[] {
  return Object.keys(INSTRUMENTS)
    .sort()
    .map((name) => ({ label: name, val: name }))
}
