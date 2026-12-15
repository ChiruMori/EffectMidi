import { describe, expect, it } from 'vitest'
import { writeMidi, type MidiData, type MidiEvent } from 'midi-file'
import {
  createPlaybackEvents,
  createPreviewEvents,
  decodeTrackName,
  parseMidiFile,
  type MidiTrack
} from './midi'

describe('MIDI 轨道名称编码', () => {
  it('恢复 UTF-8 编码名称，并回退解码 GB18030 名称', () => {
    const asSingleByteText = (value: string): string =>
      Array.from(new TextEncoder().encode(value), (byte) => String.fromCharCode(byte)).join('')
    expect(decodeTrackName(asSingleByteText('旋律'))).toBe('旋律')
    const gbBytes = new Uint8Array([0xd0, 0xfd, 0xc2, 0xc9])
    const gbName = Array.from(gbBytes, (byte) => String.fromCharCode(byte)).join('')
    expect(decodeTrackName(gbName)).toBe('旋律')
  })
})

function makeMidi(
  tracks: MidiData['tracks'],
  header: Partial<MidiData['header']> = {}
): Uint8Array {
  const completeTracks = tracks.map((track) =>
    track[track.length - 1]?.type === 'endOfTrack' ? track : [...track, endOfTrack()]
  )
  return new Uint8Array(
    writeMidi({
      header: { format: 1, numTracks: completeTracks.length, ticksPerBeat: 480, ...header },
      tracks: completeTracks
    })
  )
}

function rawTrack(events: number[]): Uint8Array {
  const bytes = new Uint8Array(22 + events.length)
  bytes.set(makeMidi([[]]).subarray(0, 14))
  bytes.set([0x4d, 0x54, 0x72, 0x6b], 14)
  new DataView(bytes.buffer).setUint32(18, events.length)
  bytes.set(events, 22)
  return bytes
}

function noteOn(deltaTime: number, noteNumber = 60, channel = 0, velocity = 80): MidiEvent {
  return { deltaTime, type: 'noteOn', channel, noteNumber, velocity }
}

function noteOff(deltaTime: number, noteNumber = 60, channel = 0): MidiEvent {
  return { deltaTime, type: 'noteOff', channel, noteNumber, velocity: 0 }
}

const endOfTrack = (deltaTime = 0): MidiEvent => ({ deltaTime, type: 'endOfTrack' })
const tempo = (deltaTime: number, microsecondsPerBeat: number): MidiEvent => ({
  deltaTime,
  type: 'setTempo',
  microsecondsPerBeat
})

describe('MIDI 解析', () => {
  it.each([0, 1] as const)('使用 ticksPerBeat 解析格式 %i 和默认速度', (format) => {
    const arrangement = parseMidiFile(
      makeMidi([[noteOn(960), noteOff(960), endOfTrack()]], { format, ticksPerBeat: 960 })
    )
    expect(arrangement).toMatchObject({
      tracks: [{ index: 0, name: '轨道 1', notes: [{ pitch: 60, start: 0.5, end: 1, track: 0 }] }],
      duration: 1
    })
  })

  it('应用跨轨全局速度变化并保留轨道名和文件尾部休止', () => {
    const arrangement = parseMidiFile(
      makeMidi([
        [
          { deltaTime: 0, type: 'trackName', text: ' Piano ' },
          noteOn(480),
          noteOff(480),
          endOfTrack()
        ],
        [tempo(480, 1_000_000), tempo(480, 250_000), endOfTrack(480)]
      ])
    )
    expect(arrangement.tracks[0].name).toBe('Piano')
    expect(arrangement.tracks[0].notes).toMatchObject([
      { pitch: 60, velocity: 80, start: 0.5, end: 1.5, track: 0 }
    ])
    expect(arrangement.duration).toBe(1.75)
  })

  it('解析并传播 Note On 力度到播放事件', () => {
    const arrangement = parseMidiFile(makeMidi([[noteOn(0, 60, 0, 43), noteOff(480)]]))
    expect(arrangement.tracks[0].notes[0].velocity).toBe(43)
    expect(createPlaybackEvents(arrangement.tracks, [0])).toEqual([
      { time: 0, pitch: 60, velocity: 43, down: true },
      { time: 0.5, pitch: 60, down: false }
    ])
  })

  it('同 tick 的速度按文件顺序以最后一项为准，覆盖起点与分段边界', () => {
    const arrangement = parseMidiFile(
      makeMidi([
        [tempo(0, 250_000), noteOn(0), noteOff(480), noteOn(0), noteOff(480)],
        [tempo(0, 1_000_000), tempo(480, 500_000), tempo(0, 250_000)]
      ])
    )
    expect(arrangement.tracks[0].notes).toMatchObject([
      { pitch: 60, start: 0, end: 1, track: 0 },
      { pitch: 60, start: 1, end: 1.25, track: 0 }
    ])
  })

  it('未配对音符在自身轨道末尾释放，保留空轨并使用默认轨道名', () => {
    const arrangement = parseMidiFile(
      makeMidi([
        [],
        [{ deltaTime: 0, type: 'trackName', text: '   ' }, noteOn(0), endOfTrack(480)],
        [{ deltaTime: 0, type: 'trackName', text: 'Empty' }, endOfTrack(1920)]
      ])
    )
    expect(arrangement.tracks).toMatchObject([
      { index: 0, name: '轨道 1', notes: [] },
      { index: 1, name: '轨道 2', notes: [{ pitch: 60, start: 0, end: 0.5, track: 1 }] },
      { index: 2, name: 'Empty', notes: [] }
    ])
    expect(arrangement.duration).toBe(2)
  })

  it('缺少 endOfTrack 时以最后事件关闭未配对音符', () => {
    const arrangement = parseMidiFile(
      makeMidi([
        [noteOn(0), { deltaTime: 480, type: 'text', text: 'tail' }, endOfTrack()],
        [endOfTrack(1920)]
      ])
    )
    expect(arrangement.tracks[0].notes).toMatchObject([{ pitch: 60, start: 0, end: 0.5, track: 0 }])
  })

  it('显式轨道结尾之后的音符和速度不参与时间轴', () => {
    const arrangement = parseMidiFile(
      makeMidi([[noteOn(0), endOfTrack(480), tempo(0, 1_000_000), noteOff(480)]])
    )
    expect(arrangement.tracks[0].notes).toMatchObject([{ pitch: 60, start: 0, end: 0.5, track: 0 }])
    expect(arrangement.duration).toBe(0.5)
  })

  it('零 velocity 的 noteOn 释放音符，孤立 noteOff 不影响配对', () => {
    const arrangement = parseMidiFile(
      makeMidi([[noteOff(0), noteOn(0), noteOn(480, 60, 0, 0), noteOff(0)]])
    )
    expect(arrangement.tracks[0].notes).toMatchObject([{ pitch: 60, start: 0, end: 0.5, track: 0 }])
  })

  it('按轨道和 channel 独立配对，重复 pitch 按先入先出释放', () => {
    const arrangement = parseMidiFile(
      makeMidi([
        [
          noteOn(0),
          noteOn(120),
          noteOn(120, 60, 1),
          noteOff(240),
          noteOff(240, 60, 1),
          noteOff(240)
        ],
        [noteOn(0), noteOff(240), endOfTrack(1920)]
      ])
    )
    expect(arrangement.tracks[0].notes).toMatchObject([
      { pitch: 60, start: 0, end: 0.5, track: 0 },
      { pitch: 60, start: 0.25, end: 0.75, track: 0 },
      { pitch: 60, start: 0.125, end: 1, track: 0 }
    ])
    expect(arrangement.tracks[1].notes).toMatchObject([
      { pitch: 60, start: 0, end: 0.25, track: 1 }
    ])
  })

  it('过滤零时长配对和轨道结尾的零时长未配对音符', () => {
    const arrangement = parseMidiFile(
      makeMidi([[noteOn(0), noteOff(0), noteOn(480), noteOff(480), noteOn(0), endOfTrack()]])
    )
    expect(arrangement.tracks[0].notes).toMatchObject([{ pitch: 60, start: 0.5, end: 1, track: 0 }])
  })

  it('保留 88 键边界，过滤范围外的音符', () => {
    const arrangement = parseMidiFile(
      makeMidi([
        [
          noteOn(0, 20),
          noteOn(0, 21),
          noteOn(0, 108),
          noteOn(0, 109),
          noteOff(480, 20),
          noteOff(0, 21),
          noteOff(0, 108),
          noteOff(0, 109)
        ]
      ])
    )
    expect(arrangement.tracks[0].notes.map((note) => note.pitch)).toMatchObject([21, 108])
    expect(arrangement.duration).toBe(0.5)
  })

  it.each([24, 25, 30])('SMPTE %i fps 按帧计时并忽略速度事件', (framesPerSecond) => {
    const ticksPerFrame = 80
    const oneSecond = framesPerSecond * ticksPerFrame
    const arrangement = parseMidiFile(
      makeMidi([[tempo(0, 1_000_000), noteOn(oneSecond), noteOff(oneSecond)]], {
        framesPerSecond,
        ticksPerFrame
      })
    )
    expect(arrangement.tracks[0].notes).toMatchObject([{ pitch: 60, start: 1, end: 2, track: 0 }])
    expect(arrangement.duration).toBe(2)
  })

  it('SMPTE 29 使用 30000/1001 fps', () => {
    const arrangement = parseMidiFile(
      makeMidi([[noteOn(2400), noteOff(2400)]], { framesPerSecond: 29, ticksPerFrame: 80 })
    )
    expect(arrangement.tracks[0].notes[0].start).toBeCloseTo(1.001, 10)
    expect(arrangement.duration).toBeCloseTo(2.002, 10)
  })

  it('接受 running status 和长 deltaTime', () => {
    const bytes = rawTrack([0, 0x90, 60, 80, 0x83, 0x60, 60, 0, 0, 0xff, 0x2f, 0])
    expect(parseMidiFile(bytes).tracks[0].notes).toMatchObject([
      { pitch: 60, start: 0, end: 0.5, track: 0 }
    ])
  })

  it('正确解析 Uint8Array 子视图', () => {
    const bytes = makeMidi([[noteOn(0), noteOff(480)]])
    const padded = new Uint8Array(bytes.length + 12)
    padded.set(bytes, 7)
    expect(parseMidiFile(padded.subarray(7, 7 + bytes.length)).duration).toBe(0.5)
  })

  it('大量事件计算 duration 和预览不会触发展开参数栈溢出', () => {
    const events: MidiEvent[] = []
    const count = 140_000
    for (let index = 0; index < count; index++) {
      events.push(noteOn(0), noteOff(1))
    }
    const arrangement = parseMidiFile(makeMidi([events]))
    expect(arrangement.tracks[0].notes).toHaveLength(count)
    expect(arrangement.duration).toBeCloseTo(count / 960, 8)
    const preview = createPreviewEvents(arrangement.tracks[0])
    expect(preview).toHaveLength(count * 2)
    expect(preview[0]).toMatchObject({ time: 0, pitch: 60, velocity: 80, down: true })
    expect(preview[preview.length - 1].down).toBe(false)
  })

  it('大量速度变化转换为累计秒数', () => {
    const tempos: MidiEvent[] = []
    const notes: MidiEvent[] = []
    const count = 2_000
    let expectedDuration = 0
    for (let index = 0; index < count; index++) {
      const microsecondsPerBeat = index % 2 === 0 ? 500_000 : 1_000_000
      tempos.push(tempo(index === 0 ? 0 : 480, microsecondsPerBeat))
      notes.push(noteOn(0), noteOff(480))
      expectedDuration += microsecondsPerBeat / 1_000_000
    }
    const arrangement = parseMidiFile(makeMidi([tempos, notes]))
    expect(arrangement.duration).toBe(expectedDuration)
    expect(arrangement.tracks[1].notes[count - 1].end).toBe(expectedDuration)
  })
})

describe('MIDI 错误处理', () => {
  it('明确拒绝格式 2 独立序列', () => {
    expect(() => parseMidiFile(makeMidi([[]], { format: 2 }))).toThrow(/格式 2/u)
  })

  it('拒绝未知格式和格式 0 的多轨文件', () => {
    const bytes = makeMidi([[]])
    bytes[9] = 3
    expect(() => parseMidiFile(bytes)).toThrow(/格式/u)
    expect(() => parseMidiFile(makeMidi([[], []], { format: 0 }))).toThrow(/格式 0/u)
  })

  it.each([0, 0x8000, 0xe600, 0xe650])('拒绝无效时间分辨率 %i', (division) => {
    const bytes = makeMidi([[]])
    new DataView(bytes.buffer).setUint16(12, division)
    expect(() => parseMidiFile(bytes)).toThrow(/时间分辨率/u)
  })

  it('拒绝零速度', () => {
    expect(() => parseMidiFile(makeMidi([[tempo(0, 0), endOfTrack(480)]]))).toThrow(/速度/u)
  })

  it('将 midi-file 抛出的字符串包装为中文 Error', () => {
    expect(() => parseMidiFile(rawTrack([0, 0xff, 0x51, 2, 1, 2]))).toThrowError(
      /MIDI.*损坏|MIDI.*解析/u
    )
  })

  it.each([
    ['空文件', new Uint8Array()],
    ['任意损坏数据', new Uint8Array([1, 2, 3, 4, 5])],
    ['缺少轨道', makeMidi([[]]).subarray(0, 14)],
    ['无轨道头', makeMidi([])],
    ['截断轨道头', makeMidi([[]]).subarray(0, 19)],
    ['截断轨道内容', makeMidi([[noteOn(0), noteOff(480)]]).subarray(0, 25)],
    [
      '错误轨道标识',
      ((): Uint8Array => {
        const bytes = makeMidi([[]])
        bytes[14] = 0
        return bytes
      })()
    ],
    [
      '超长轨道声明',
      ((): Uint8Array => {
        const bytes = makeMidi([[]])
        bytes.fill(255, 18, 22)
        return bytes
      })()
    ],
    [
      '短文件头',
      ((): Uint8Array => {
        const bytes = makeMidi([[]])
        bytes[7] = 5
        return bytes
      })()
    ]
  ])('%s 返回可读 Error', (_name, bytes) => {
    expect(() => parseMidiFile(bytes)).toThrowError(/MIDI/u)
  })

  it.each([
    ['noteOn 缺 velocity', [0, 0x90, 60]],
    ['programChange 缺参数', [0, 0xc0]],
    ['deltaTime 未结束', [0x81]],
    ['deltaTime 超过四字节', [0x81, 0x80, 0x80, 0x80, 0]],
    ['meta 缺类型', [0, 0xff]],
    ['meta 缺长度', [0, 0xff, 1]],
    ['文本内容被截断', [0, 0xff, 1, 5, 65]],
    ['tempo 内容被截断', [0, 0xff, 0x51, 3, 7]],
    ['sysEx 内容被截断', [0, 0xf0, 3, 1]],
    ['无前置状态的 running status', [0, 60, 80]],
    ['非法 channel 数据', [0, 0x90, 60, 0xff]],
    ['非法系统状态', [0, 0xf1, 0]]
  ])('轨道 chunk 长度正确但%s 时仍返回 Error', (_name, events) => {
    expect(() => parseMidiFile(rawTrack(events))).toThrowError(/MIDI/u)
  })

  it('所有有效文件前缀的截断都产生 Error', () => {
    const bytes = makeMidi([[tempo(0, 500_000), noteOn(480), noteOff(480), endOfTrack()]])
    for (let length = 0; length < bytes.length; length++) {
      expect(() => parseMidiFile(bytes.subarray(0, length))).toThrowError(/MIDI/u)
    }
  })
})

describe('MIDI 播放事件', () => {
  const first: MidiTrack = {
    index: 0,
    name: 'A',
    notes: [{ pitch: 60, start: 2, end: 4, track: 0 }]
  }
  const duplicate: MidiTrack = {
    index: 1,
    name: 'B',
    notes: [{ pitch: 60, start: 2, end: 4, track: 1 }]
  }

  it('同时起音去重，先后重叠的同音先释放再重击，旧释放不影响新音符', () => {
    const overlapping = {
      index: 2,
      name: 'C',
      notes: [
        { pitch: 60, start: 3, end: 5, track: 2 },
        { pitch: 60, start: 3.25, end: 3.5, track: 2 }
      ]
    }
    expect(createPlaybackEvents([first, duplicate, overlapping], [0, 1, 2])).toEqual([
      { time: 2, pitch: 60, down: true },
      { time: 3, pitch: 60, down: false },
      { time: 3, pitch: 60, down: true },
      { time: 3.25, pitch: 60, down: false },
      { time: 3.25, pitch: 60, down: true },
      { time: 3.5, pitch: 60, down: false }
    ])
  })

  it('重复轨道合并后，相邻同音符仍在边界先释放后重击', () => {
    const repeated = {
      ...first,
      notes: [
        { pitch: 60, start: 2, end: 4, track: 0 },
        { pitch: 60, start: 4, end: 6, track: 0 }
      ]
    }
    const repeatedDuplicate = { ...repeated, index: 1 }
    expect(createPlaybackEvents([repeated, repeatedDuplicate], [0, 1])).toEqual([
      { time: 2, pitch: 60, down: true },
      { time: 4, pitch: 60, down: false },
      { time: 4, pitch: 60, down: true },
      { time: 6, pitch: 60, down: false }
    ])
  })

  it('跨轨同音连续或重叠时均保留每次起音', () => {
    const second = { ...duplicate, notes: [{ pitch: 60, start: 4, end: 5, track: 1 }] }
    expect(createPlaybackEvents([first, second], [0, 1])).toEqual([
      { time: 2, pitch: 60, down: true },
      { time: 4, pitch: 60, down: false },
      { time: 4, pitch: 60, down: true },
      { time: 5, pitch: 60, down: false }
    ])
    const bridge = { index: 2, name: 'Bridge', notes: [{ pitch: 60, start: 3, end: 6, track: 2 }] }
    expect(createPlaybackEvents([first, second, bridge], [0, 1, 2])).toEqual([
      { time: 2, pitch: 60, down: true },
      { time: 3, pitch: 60, down: false },
      { time: 3, pitch: 60, down: true },
      { time: 4, pitch: 60, down: false },
      { time: 4, pitch: 60, down: true },
      { time: 5, pitch: 60, down: false }
    ])
  })

  it('同时按下但时长不同的同音只触发一次，并在最长时长结束时释放', () => {
    const longer = { ...duplicate, notes: [{ pitch: 60, start: 2, end: 6, track: 1 }] }
    for (const tracks of [
      [first, longer],
      [longer, first]
    ]) {
      expect(createPlaybackEvents(tracks, [0, 1])).toEqual([
        { time: 2, pitch: 60, down: true },
        { time: 6, pitch: 60, down: false }
      ])
    }
  })

  it('旧音符先结束不会切断新音符；新音符更短时也不会恢复旧音符', () => {
    for (const oldEnd of [3, 6]) {
      const track = {
        ...first,
        notes: [
          { pitch: 60, start: 2.5, end: 4, track: 0 },
          { pitch: 60, start: 2, end: oldEnd, track: 0 }
        ]
      }
      expect(createPlaybackEvents([track], [0])).toEqual([
        { time: 2, pitch: 60, down: true },
        { time: 2.5, pitch: 60, down: false },
        { time: 2.5, pitch: 60, down: true },
        { time: 4, pitch: 60, down: false }
      ])
      expect(track.notes[1].end).toBe(oldEnd)
    }
  })

  it('单轨预览同样重触发重叠同音并跳过前导休止', () => {
    expect(
      createPreviewEvents({
        ...first,
        notes: [...first.notes, { pitch: 60, start: 3, end: 5, track: 0 }]
      })
    ).toEqual([
      { time: 0, pitch: 60, down: true },
      { time: 1, pitch: 60, down: false },
      { time: 1, pitch: 60, down: true },
      { time: 3, pitch: 60, down: false }
    ])
  })

  it('只播放选定的轨道，重复选择不生成重复事件', () => {
    expect(createPlaybackEvents([first, duplicate], [])).toEqual([])
    expect(createPlaybackEvents([first, duplicate], [99])).toEqual([])
    expect(createPlaybackEvents([first, duplicate], [1, 1])).toEqual([
      { time: 2, pitch: 60, down: true },
      { time: 4, pitch: 60, down: false }
    ])
  })

  it('忽略零时长和反向音符，所有输出按键最终释放', () => {
    const track = {
      ...first,
      notes: [
        { pitch: 60, start: 0, end: 0, track: 0 },
        { pitch: 60, start: 1, end: 0, track: 0 },
        ...first.notes,
        { pitch: 61, start: 3, end: 3, track: 0 }
      ]
    }
    expect(createPlaybackEvents([track], [0])).toEqual([
      { time: 2, pitch: 60, down: true },
      { time: 4, pitch: 60, down: false }
    ])
  })

  it('不同 pitch 独立播放，相同时刻先输出释放', () => {
    const track = {
      ...first,
      notes: [...first.notes, { pitch: 62, start: 4, end: 5, track: 0 }]
    }
    expect(createPlaybackEvents([track], [0])).toEqual([
      { time: 2, pitch: 60, down: true },
      { time: 4, pitch: 60, down: false },
      { time: 4, pitch: 62, down: true },
      { time: 5, pitch: 62, down: false }
    ])
  })

  it('预览跳过前导休止与零时长音符，保留内部休止且不修改输入', () => {
    const track = {
      ...first,
      notes: [
        { pitch: 60, start: 8, end: 9, track: 0 },
        { pitch: 61, start: 0, end: 0, track: 0 },
        ...first.notes
      ]
    }
    const original = structuredClone(track)
    expect(createPreviewEvents(track)).toEqual([
      { time: 0, pitch: 60, down: true },
      { time: 2, pitch: 60, down: false },
      { time: 6, pitch: 60, down: true },
      { time: 7, pitch: 60, down: false }
    ])
    expect(track).toEqual(original)
  })

  it('空轨和仅有零时长音符的预览返回空事件', () => {
    expect(createPreviewEvents({ ...first, notes: [] })).toEqual([])
    expect(
      createPreviewEvents({
        ...first,
        notes: [{ pitch: 60, start: 2, end: 2, track: 0 }]
      })
    ).toEqual([])
  })
})
