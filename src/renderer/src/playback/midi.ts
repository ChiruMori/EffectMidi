import { parseMidi, type MidiData, type MidiEvent } from 'midi-file'

export interface MidiNote {
  pitch: number
  start: number
  end: number
  track: number
}

export interface MidiTrack {
  index: number
  name: string
  notes: MidiNote[]
}

export interface MidiArrangement {
  tracks: MidiTrack[]
  duration: number
}

type TimedEvent = MidiEvent & { tick: number; track: number }

interface TempoSegment {
  tick: number
  seconds: number
  microsecondsPerBeat: number
}

function readUInt16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1]
}

function readUInt32(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] * 0x1000000 +
    bytes[offset + 1] * 0x10000 +
    bytes[offset + 2] * 0x100 +
    bytes[offset + 3]
  )
}

function validateTrackChunk(bytes: Uint8Array, start: number, end: number): void {
  let offset = start
  let runningStatus = 0
  let ended = false

  while (offset < end) {
    let deltaBytes = 0
    let deltaEnded = false
    while (offset < end && deltaBytes < 4) {
      deltaEnded = (bytes[offset++] & 0x80) === 0
      deltaBytes++
      if (deltaEnded) break
    }
    if (!deltaEnded) throw new Error('deltaTime 不完整或超过 MIDI 限制')
    if (offset >= end) throw new Error('MIDI 轨道事件不完整')

    let status = bytes[offset++]
    let firstDataByte = -1
    if (status < 0x80) {
      if (runningStatus < 0x80 || runningStatus >= 0xf0) {
        throw new Error('MIDI 轨道缺少有效的 running status')
      }
      firstDataByte = status
      status = runningStatus
    } else if (status < 0xf0) {
      runningStatus = status
    }

    if (status === 0xff) {
      if (offset >= end) throw new Error('MIDI 元事件不完整')
      const metaType = bytes[offset++]
      const length = readVariableLength(
        bytes,
        end,
        () => offset,
        (next) => {
          offset = next
        }
      )
      if (length > end - offset) throw new Error('MIDI 元事件内容被截断')
      if (metaType === 0x51 && length !== 3) throw new Error('MIDI 速度事件长度无效')
      if (metaType === 0x2f && length !== 0) throw new Error('MIDI 轨道结束事件长度无效')
      if (metaType === 0x2f) ended = true
      offset += length
      continue
    }

    if (status === 0xf0 || status === 0xf7) {
      const length = readVariableLength(
        bytes,
        end,
        () => offset,
        (next) => {
          offset = next
        }
      )
      if (length > end - offset) throw new Error('MIDI SysEx 事件内容被截断')
      offset += length
      continue
    }

    if (status >= 0xf0) throw new Error('MIDI 系统事件状态无效')
    const eventType = status >> 4
    const dataLength = eventType === 0xc || eventType === 0xd ? 1 : 2
    for (let index = firstDataByte < 0 ? 0 : 1; index < dataLength; index++) {
      if (offset >= end) throw new Error('MIDI 通道事件内容被截断')
      if (bytes[offset] > 0x7f) throw new Error('MIDI 通道事件数据无效')
      offset++
    }
    if (firstDataByte >= 0 && firstDataByte > 0x7f) throw new Error('MIDI 通道事件数据无效')
  }

  if (!ended) throw new Error('MIDI 轨道缺少 endOfTrack 事件')
}

function readVariableLength(
  bytes: Uint8Array,
  end: number,
  getOffset: () => number,
  setOffset: (offset: number) => void
): number {
  let offset = getOffset()
  let value = 0
  for (let count = 0; count < 4; count++) {
    if (offset >= end) throw new Error('MIDI 变长长度字段不完整')
    const byte = bytes[offset++]
    value = (value << 7) | (byte & 0x7f)
    if ((byte & 0x80) === 0) {
      setOffset(offset)
      return value
    }
  }
  throw new Error('MIDI 变长长度字段超过限制')
}

function validateMidiBytes(bytes: Uint8Array): void {
  if (bytes.length < 14 || String.fromCharCode(...bytes.subarray(0, 4)) !== 'MThd') {
    throw new Error('文件头不完整或格式无效')
  }
  const headerLength = readUInt32(bytes, 4)
  if (headerLength < 6 || headerLength > bytes.length - 8) throw new Error('文件头长度无效')
  const format = readUInt16(bytes, 8)
  const trackCount = readUInt16(bytes, 10)
  if (format > 2) throw new Error('SMF 格式无效')
  if (trackCount === 0) throw new Error('MIDI 文件没有轨道')
  if (format === 0 && trackCount !== 1) throw new Error('SMF 格式 0 只能包含一个轨道')
  if (headerLength !== 6) throw new Error('MIDI 文件头长度无效')

  let offset = 8 + headerLength
  for (let index = 0; index < trackCount; index++) {
    if (offset + 8 > bytes.length) throw new Error('MIDI 轨道头被截断')
    if (String.fromCharCode(...bytes.subarray(offset, offset + 4)) !== 'MTrk') {
      throw new Error('MIDI 轨道标识无效')
    }
    const length = readUInt32(bytes, offset + 4)
    const start = offset + 8
    const end = start + length
    if (end > bytes.length) throw new Error('MIDI 轨道内容被截断')
    validateTrackChunk(bytes, start, end)
    offset = end
  }
  if (offset !== bytes.length) throw new Error('MIDI 文件包含无效的尾随数据')
}

function assertDivision(header: MidiData['header'], rawDivision: number): number {
  if (header.format === 2) throw new Error('暂不支持 SMF 格式 2 的独立序列')
  if ((rawDivision & 0x8000) === 0) {
    if (!header.ticksPerBeat || header.ticksPerBeat <= 0) {
      throw new Error('MIDI 文件缺少有效的 ticksPerBeat 时间分辨率')
    }
    return header.ticksPerBeat
  }

  const frameCode = (rawDivision >> 8) & 0xff
  const framesPerSecond =
    frameCode === 0xe8
      ? 24
      : frameCode === 0xe7
        ? 25
        : frameCode === 0xe3
          ? 29
          : frameCode === 0xe2
            ? 30
            : 0
  const ticksPerFrame = rawDivision & 0xff
  if (framesPerSecond === 0 || ticksPerFrame === 0) {
    throw new Error('MIDI 文件包含无效的 SMPTE 时间分辨率')
  }
  return -(framesPerSecond * ticksPerFrame)
}

function collectTimedEvents(data: MidiData): { events: TimedEvent[]; trackEnds: number[] } {
  const events: TimedEvent[] = []
  const trackEnds: number[] = []
  data.tracks.forEach((track, trackIndex) => {
    let tick = 0
    for (const event of track) {
      tick += event.deltaTime
      if (tick < 0 || !Number.isSafeInteger(tick)) throw new Error('MIDI 轨道时间超出有效范围')
      events.push({ ...event, tick, track: trackIndex })
      if (event.type === 'endOfTrack') break
    }
    trackEnds.push(tick)
  })
  return { events, trackEnds }
}

/** midi-file 将元事件文本按单字节映射为字符；还原原始字节后再尝试常见编码。 */
export function decodeTrackName(text: string): string {
  const bytes = new Uint8Array(Array.from(text, (character) => character.charCodeAt(0) & 0xff))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    try {
      return new TextDecoder('gb18030', { fatal: true }).decode(bytes)
    } catch {
      return text
    }
  }
}

function createTickToSeconds(events: TimedEvent[], division: number, header: MidiData['header']) {
  if (division < 0) {
    const framesPerSecond = header.framesPerSecond === 29 ? 30000 / 1001 : header.framesPerSecond
    const ticksPerSecond = framesPerSecond! * header.ticksPerFrame!
    return (tick: number): number => tick / ticksPerSecond
  }

  const tempos = events.filter((event) => event.type === 'setTempo').sort((a, b) => a.tick - b.tick)
  const segments: TempoSegment[] = [{ tick: 0, seconds: 0, microsecondsPerBeat: 500_000 }]
  for (const event of tempos) {
    if (event.type !== 'setTempo' || event.microsecondsPerBeat <= 0) {
      throw new Error('MIDI 文件包含无效的速度事件')
    }
    const previous = segments[segments.length - 1]
    if (event.tick === previous.tick) {
      previous.microsecondsPerBeat = event.microsecondsPerBeat
      continue
    }
    segments.push({
      tick: event.tick,
      seconds:
        previous.seconds +
        ((event.tick - previous.tick) * previous.microsecondsPerBeat) / division / 1_000_000,
      microsecondsPerBeat: event.microsecondsPerBeat
    })
  }

  return (targetTick: number): number => {
    let low = 0
    let high = segments.length
    while (low < high) {
      const middle = (low + high) >>> 1
      if (segments[middle].tick <= targetTick) low = middle + 1
      else high = middle
    }
    const segment = segments[low - 1]
    return (
      segment.seconds +
      ((targetTick - segment.tick) * segment.microsecondsPerBeat) / division / 1_000_000
    )
  }
}

function closeTrackNotes(
  notesByKey: Map<string, MidiNote[]>,
  tracks: MidiTrack[],
  trackIndex: number,
  endTime: number
): void {
  for (const [key, notes] of notesByKey) {
    if (!key.startsWith(`${trackIndex}:`)) continue
    for (const note of notes) {
      if (endTime > note.start) tracks[note.track].notes.push({ ...note, end: endTime })
    }
    notesByKey.delete(key)
  }
}

export function parseMidiFile(bytes: Uint8Array): MidiArrangement {
  try {
    validateMidiBytes(bytes)
    const rawDivision = readUInt16(bytes, 12)
    const data = parseMidi(bytes)
    const division = assertDivision(data.header, rawDivision)
    const { events, trackEnds } = collectTimedEvents(data)
    const toSeconds = createTickToSeconds(events, division, data.header)
    const tracks: MidiTrack[] = data.tracks.map((track, index) => {
      const name = track.find((event) => event.type === 'trackName')
      return {
        index,
        name: name ? decodeTrackName(name.text).trim() || `轨道 ${index + 1}` : `轨道 ${index + 1}`,
        notes: []
      }
    })
    const active = new Map<string, MidiNote[]>()

    for (const event of events) {
      if (event.type === 'noteOn' && event.velocity > 0) {
        if (event.noteNumber >= 21 && event.noteNumber <= 108) {
          const key = `${event.track}:${event.channel}:${event.noteNumber}`
          const notes = active.get(key) ?? []
          notes.push({
            pitch: event.noteNumber,
            start: toSeconds(event.tick),
            end: 0,
            track: event.track
          })
          active.set(key, notes)
        }
        continue
      }
      if (event.type !== 'noteOff') continue

      const key = `${event.track}:${event.channel}:${event.noteNumber}`
      const notes = active.get(key)
      const note = notes?.shift()
      if (note && notes && notes.length === 0) active.delete(key)
      if (note) {
        const end = toSeconds(event.tick)
        if (end > note.start) tracks[note.track].notes.push({ ...note, end })
      }
    }

    let durationTicks = 0
    for (const tick of trackEnds) durationTicks = Math.max(durationTicks, tick)
    const duration = toSeconds(durationTicks)
    for (let index = 0; index < tracks.length; index++) {
      closeTrackNotes(active, tracks, index, toSeconds(trackEnds[index]))
    }
    return { tracks, duration }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('暂不支持 SMF 格式')) throw error
    const detail = error instanceof Error ? error.message : String(error)
    throw new Error(`MIDI 文件损坏或无法解析：${detail}`)
  }
}

export interface PlaybackEvent {
  time: number
  pitch: number
  down: boolean
}

interface PlaybackEdge {
  time: number
  pitch: number
  delta: 1 | -1
}

export function createPlaybackEvents(
  tracks: MidiTrack[],
  selectedTrackIndices: number[]
): PlaybackEvent[] {
  const selected = new Set(selectedTrackIndices)
  const uniqueNotes = new Map<string, MidiNote>()
  for (const track of tracks) {
    if (!selected.has(track.index)) continue
    for (const note of track.notes) {
      if (note.end <= note.start) continue
      uniqueNotes.set(`${note.pitch}:${note.start}:${note.end}`, note)
    }
  }

  const edges: PlaybackEdge[] = []
  for (const note of uniqueNotes.values()) {
    edges.push(
      { time: note.start, pitch: note.pitch, delta: 1 },
      { time: note.end, pitch: note.pitch, delta: -1 }
    )
  }
  edges.sort((a, b) => a.time - b.time || a.delta - b.delta)
  const counts = new Map<number, number>()
  const result: PlaybackEvent[] = []
  let index = 0
  while (index < edges.length) {
    const time = edges[index].time
    let end = index + 1
    while (end < edges.length && edges[end].time === time) end++
    for (let edgeIndex = index; edgeIndex < end; edgeIndex++) {
      const edge = edges[edgeIndex]
      if (edge.delta === -1) {
        const before = counts.get(edge.pitch) ?? 0
        if (before > 0) counts.set(edge.pitch, before - 1)
        if (before === 1) result.push({ time, pitch: edge.pitch, down: false })
      }
    }
    for (let edgeIndex = index; edgeIndex < end; edgeIndex++) {
      const edge = edges[edgeIndex]
      if (edge.delta === 1) {
        const before = counts.get(edge.pitch) ?? 0
        counts.set(edge.pitch, before + 1)
        if (before === 0) result.push({ time, pitch: edge.pitch, down: true })
      }
    }
    index = end
  }
  return result
}

export function createPreviewEvents(track: MidiTrack): PlaybackEvent[] {
  let firstNoteTime = Number.POSITIVE_INFINITY
  for (const note of track.notes) {
    if (note.end > note.start) firstNoteTime = Math.min(firstNoteTime, note.start)
  }
  if (!Number.isFinite(firstNoteTime)) return []
  return createPlaybackEvents(
    [
      {
        ...track,
        notes: track.notes.map((note) => ({
          ...note,
          start: note.start - firstNoteTime,
          end: note.end - firstNoteTime
        }))
      }
    ],
    [track.index]
  )
}
