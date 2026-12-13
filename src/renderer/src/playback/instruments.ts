import pianoLow from '../assets/instruments/piano/A-sharp2.wav?url'
import pianoHigh from '../assets/instruments/piano/A-sharp5.wav?url'

export interface InstrumentSample {
  pitch: number
  url: string
}

export interface InstrumentDefinition {
  name: string
  samples: readonly InstrumentSample[]
}

export const INSTRUMENTS = {
  Piano: {
    name: 'Piano',
    samples: [
      { pitch: 46, url: pianoLow },
      { pitch: 82, url: pianoHigh }
    ]
  }
} as const satisfies Record<string, InstrumentDefinition>

export type InstrumentName = keyof typeof INSTRUMENTS
