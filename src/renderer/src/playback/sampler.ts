import { INSTRUMENTS, type InstrumentName, type InstrumentSample } from './instruments'

export type SamplerAudioContext = Pick<
  AudioContext,
  'currentTime' | 'destination' | 'createBufferSource' | 'decodeAudioData' | 'resume' | 'close'
>

export type SampleFetch = (
  url: string,
  init?: RequestInit
) => Promise<Pick<Response, 'ok' | 'status' | 'arrayBuffer'>>

export interface SamplerOptions {
  audioContext?: SamplerAudioContext
  fetch?: SampleFetch
}

interface LoadedSample extends InstrumentSample {
  buffer: AudioBuffer
}

interface Voice {
  buffer: AudioBuffer
  rate: number
  offset: number
  startedAt: number
  source?: AudioBufferSourceNode
}

const LOOP_START_RATIO = 0.8

export class Sampler {
  private readonly context: SamplerAudioContext
  private readonly fetchSample: SampleFetch
  private readonly ownsContext: boolean
  private readonly abortController = new AbortController()
  private readonly cache = new Map<string, Promise<AudioBuffer>>()
  private readonly voices = new Map<number, Voice>()
  private samples: LoadedSample[] = []
  private instrument?: InstrumentName
  private paused = true
  private disposed = false
  private loadVersion = 0
  private pauseVersion = 0
  private disposal?: Promise<void>

  constructor(options: SamplerOptions = {}) {
    this.context = options.audioContext ?? new AudioContext()
    this.ownsContext = !options.audioContext
    this.fetchSample =
      options.fetch ?? ((url, init): Promise<Response> => globalThis.fetch(url, init))
  }

  async load(instrument: InstrumentName = 'Piano'): Promise<void> {
    this.assertUsable()
    const definition = INSTRUMENTS[instrument]
    if (!definition?.samples.length) throw new Error(`音色“${instrument}”没有可用采样`)
    const version = ++this.loadVersion
    const samples = await Promise.all(
      definition.samples.map(async (sample) => ({
        ...sample,
        buffer: await this.loadBuffer(sample.url)
      }))
    )
    this.assertUsable()
    if (version !== this.loadVersion) return
    if (this.instrument !== instrument) this.allNotesOff()
    this.instrument = instrument
    // 排序后等距音高优先使用较低采样，新增采样会自动改变分区。
    this.samples = samples.sort((left, right) => left.pitch - right.pitch)
  }

  noteOn(pitch: number): void {
    this.assertUsable()
    if (!Number.isInteger(pitch) || pitch < 21 || pitch > 108) return
    if (this.samples.length === 0) throw new Error('请先加载音色')
    const sample = this.samples.reduce((nearest, candidate) =>
      Math.abs(pitch - candidate.pitch) < Math.abs(pitch - nearest.pitch) ? candidate : nearest
    )
    this.noteOff(pitch)
    const voice: Voice = {
      buffer: sample.buffer,
      rate: 2 ** ((pitch - sample.pitch) / 12),
      offset: 0,
      startedAt: 0
    }
    this.voices.set(pitch, voice)
    if (this.paused) return
    try {
      this.startVoice(pitch, voice)
    } catch (error) {
      this.voices.delete(pitch)
      throw error
    }
  }

  noteOff(pitch: number): void {
    const voice = this.voices.get(pitch)
    if (!voice) return
    this.voices.delete(pitch)
    this.stopVoice(voice)
  }

  allNotesOff(): void {
    for (const pitch of this.voices.keys()) this.noteOff(pitch)
  }

  pause(): void {
    // 版本号使尚未完成的 resume 失效，避免暂停或销毁后重新发声。
    ++this.pauseVersion
    if (this.paused || this.disposed) return
    this.paused = true
    const now = this.context.currentTime
    for (const voice of this.voices.values()) {
      if (!voice.source) continue
      // offset 使用采样秒数，需要乘变调倍率，并折回尾部循环区间。
      voice.offset += (now - voice.startedAt) * voice.rate
      const loopStart = voice.buffer.duration * LOOP_START_RATIO
      if (voice.offset >= voice.buffer.duration) {
        voice.offset =
          loopStart + ((voice.offset - loopStart) % (voice.buffer.duration - loopStart))
      }
      this.stopVoice(voice)
    }
  }

  async resume(): Promise<void> {
    this.assertUsable()
    const version = this.pauseVersion
    await this.context.resume()
    if (this.disposed || version !== this.pauseVersion) return
    this.paused = false
    try {
      for (const [pitch, voice] of this.voices) {
        if (!voice.source) this.startVoice(pitch, voice)
      }
    } catch (error) {
      this.pause()
      throw error
    }
  }

  dispose(): Promise<void> {
    if (this.disposal) return this.disposal
    this.disposed = true
    this.abortController.abort()
    this.allNotesOff()
    this.samples = []
    this.cache.clear()
    this.disposal = this.ownsContext ? this.context.close() : Promise.resolve()
    return this.disposal
  }

  private assertUsable(): void {
    if (this.disposed) throw new Error('采样器已销毁')
  }

  private loadBuffer(url: string): Promise<AudioBuffer> {
    const cached = this.cache.get(url)
    if (cached) return cached
    const pending = this.decodeSample(url).catch((error: unknown) => {
      this.cache.delete(url)
      throw error
    })
    this.cache.set(url, pending)
    return pending
  }

  private async decodeSample(url: string): Promise<AudioBuffer> {
    const response = await this.fetchSample(url, { signal: this.abortController.signal })
    this.assertUsable()
    if (!response.ok) throw new Error(`采样加载失败（HTTP ${response.status}）${url}`)
    const bytes = await response.arrayBuffer()
    this.assertUsable()
    return this.context.decodeAudioData(bytes)
  }

  private startVoice(pitch: number, voice: Voice): void {
    const source = this.context.createBufferSource()
    source.buffer = voice.buffer
    source.playbackRate.value = voice.rate
    source.loop = true
    source.loopStart = voice.buffer.duration * LOOP_START_RATIO
    source.loopEnd = voice.buffer.duration
    source.onended = (): void => {
      if (voice.source !== source) return
      this.voices.delete(pitch)
      source.disconnect()
    }
    try {
      source.connect(this.context.destination)
      voice.startedAt = this.context.currentTime
      source.start(0, voice.offset)
      voice.source = source
    } catch (error) {
      source.onended = null
      source.disconnect()
      throw error
    }
  }

  private stopVoice(voice: Voice): void {
    const source = voice.source
    if (!source) return
    voice.source = undefined
    source.onended = null
    try {
      source.stop()
    } finally {
      source.disconnect()
    }
  }
}
