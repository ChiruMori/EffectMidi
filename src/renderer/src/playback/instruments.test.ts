import { describe, expect, it } from 'vitest'
import { discoverInstruments, INSTRUMENTS, pitchFromFileName } from './instruments'

describe('音色采样目录发现', () => {
  it('按音高文件名解析 MIDI 音高，忽略不支持的文件名', () => {
    expect(pitchFromFileName('C4.wav')).toBe(60)
    expect(pitchFromFileName('A#2.wav')).toBe(46)
    expect(pitchFromFileName('Db3.wav')).toBe(49)
    expect(pitchFromFileName('readme.txt')).toBeNull()
  })

  it('按音色目录自动发现并按音高排序采样', () => {
    expect(
      discoverInstruments({
        '../assets/instruments/piano/C5.wav': '/C5.wav',
        '../assets/instruments/piano/C2.wav': '/C2.wav',
        '../assets/instruments/organ/G3.wav': '/G3.wav',
        '../assets/instruments/organ/notes.txt': '/ignored'
      })
    ).toEqual({
      Piano: {
        name: 'Piano',
        samples: [
          { pitch: 36, url: '/C2.wav' },
          { pitch: 72, url: '/C5.wav' }
        ]
      },
      Organ: { name: 'Organ', samples: [{ pitch: 55, url: '/G3.wav' }] }
    })
  })

  it('当前 Piano 自动包含新的八个基准采样', () => {
    expect(INSTRUMENTS.Piano.samples.map(({ pitch }) => pitch)).toEqual([
      12, 24, 36, 48, 60, 72, 84, 96
    ])
  })
})
