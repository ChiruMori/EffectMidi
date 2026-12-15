import { afterEach, describe, expect, it, vi } from 'vitest'
import { INSTRUMENTS, type InstrumentName } from './instruments'
import { Sampler, type SampleFetch, type SamplerAudioContext } from './sampler'

interface MockSource {
  buffer: AudioBuffer | null
  playbackRate: { value: number }
  loop: boolean
  loopStart: number
  loopEnd: number
  onended: (() => void) | null
  connect: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
  start: ReturnType<typeof vi.fn>
  stop: ReturnType<typeof vi.fn>
}

interface MockGain {
  gain: { value: number }
  connect: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
}

function deferred<T>(): {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
} {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

function createAudioMock(): {
  context: Omit<SamplerAudioContext, 'currentTime'> & { currentTime: number } & {
    createBufferSource: ReturnType<typeof vi.fn>
    decodeAudioData: ReturnType<typeof vi.fn>
    resume: ReturnType<typeof vi.fn>
    close: ReturnType<typeof vi.fn>
  }
  fetchSample: ReturnType<typeof vi.fn<SampleFetch>>
  sources: MockSource[]
  gains: MockGain[]
  buffers: AudioBuffer[]
} {
  const sources: MockSource[] = []
  const gains: MockGain[] = []
  const buffers = Array.from({ length: 8 }, () => ({ duration: 10 })) as AudioBuffer[]
  const context = {
    currentTime: 0,
    destination: {} as AudioDestinationNode,
    createBufferSource: vi.fn(() => {
      const source: MockSource = {
        buffer: null,
        playbackRate: { value: 1 },
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        onended: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn()
      }
      sources.push(source)
      return source as unknown as AudioBufferSourceNode
    }),
    createGain: vi.fn(() => {
      const gain: MockGain = { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() }
      gains.push(gain)
      return gain as unknown as GainNode
    }),
    decodeAudioData: vi.fn(async () => buffers[0]),
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {})
  } satisfies SamplerAudioContext
  const fetchSample = vi.fn<SampleFetch>(async (url) => ({
    ok: true,
    status: 200,
    arrayBuffer: async (): Promise<ArrayBuffer> =>
      new Uint8Array([INSTRUMENTS.Piano.samples.findIndex((sample) => sample.url === url)]).buffer
  }))
  context.decodeAudioData.mockImplementation(async (...args: ArrayBuffer[]) => {
    return buffers[new Uint8Array(args[0])[0]]
  })
  return { context, fetchSample, sources, gains, buffers }
}

function createSampler(): ReturnType<typeof createAudioMock> & { sampler: Sampler } {
  const audio = createAudioMock()
  const sampler = new Sampler({ audioContext: audio.context, fetch: audio.fetchSample })
  return { ...audio, sampler }
}

async function createReadySampler(): Promise<ReturnType<typeof createSampler>> {
  const fixture = createSampler()
  await fixture.sampler.load()
  await fixture.sampler.resume()
  return fixture
}

afterEach(() => vi.unstubAllGlobals())

describe('采样加载与缓存', () => {
  it('默认加载 Piano，合并并发请求并复用已解码缓存', async () => {
    const { sampler, fetchSample, context } = createSampler()
    await Promise.all([sampler.load(), sampler.load('Piano')])
    await sampler.load()
    expect(fetchSample).toHaveBeenCalledTimes(8)
    expect(context.decodeAudioData).toHaveBeenCalledTimes(8)
    expect(context.resume).not.toHaveBeenCalled()
    for (const sample of INSTRUMENTS.Piano.samples) {
      expect(fetchSample).toHaveBeenCalledWith(sample.url, { signal: expect.any(AbortSignal) })
    }
  })

  it('可使用默认浏览器依赖，销毁仅关闭自己创建的 context', async () => {
    const { context, fetchSample } = createAudioMock()
    const AudioContextMock = vi.fn(function (): ReturnType<typeof createAudioMock>['context'] {
      return context
    })
    vi.stubGlobal('AudioContext', AudioContextMock)
    vi.stubGlobal('fetch', fetchSample)
    const sampler = new Sampler()
    await sampler.load()
    await sampler.resume()
    await sampler.dispose()
    await sampler.dispose()
    expect(AudioContextMock).toHaveBeenCalledOnce()
    expect(context.close).toHaveBeenCalledOnce()
    expect(fetchSample).toHaveBeenCalledTimes(8)
  })

  it('加载期间不能使用未就绪的音色', async () => {
    const { sampler, fetchSample } = createSampler()
    const response = deferred<Awaited<ReturnType<SampleFetch>>>()
    fetchSample.mockReturnValueOnce(response.promise)
    const loading = sampler.load()
    expect(() => sampler.noteOn(46)).toThrow('请先加载音色')
    response.resolve({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(1) })
    await loading
  })

  it('拒绝未知音色且不发起请求', async () => {
    const { sampler, fetchSample } = createSampler()
    await expect(sampler.load('Missing' as InstrumentName)).rejects.toThrow('没有可用采样')
    expect(fetchSample).not.toHaveBeenCalled()
  })

  it.each(['HTTP', '网络', '解码', '读取'] as const)(
    '%s 错误会透出且允许重新加载',
    async (failure) => {
      const { sampler, fetchSample, context } = createSampler()
      if (failure === 'HTTP') {
        fetchSample.mockResolvedValueOnce({
          ok: false,
          status: 404,
          arrayBuffer: async () => new ArrayBuffer(1)
        })
      } else if (failure === '网络') {
        fetchSample.mockRejectedValueOnce(new Error('网络失败'))
      } else if (failure === '解码') {
        context.decodeAudioData.mockRejectedValueOnce(new Error('解码失败'))
      } else {
        fetchSample.mockResolvedValueOnce({
          ok: true,
          status: 200,
          arrayBuffer: async () => {
            throw new Error('读取失败')
          }
        })
      }
      await expect(sampler.load()).rejects.toThrow(failure === 'HTTP' ? /HTTP 404/u : /失败/u)
      await sampler.load()
      expect(fetchSample).toHaveBeenCalledTimes(9)
      await sampler.resume()
      sampler.noteOn(46)
    }
  )
})

describe('音域、半音变调与停止', () => {
  it('全部 88 键自动选择最近采样，中点使用较低采样', async () => {
    const { sampler, sources, buffers } = await createReadySampler()
    for (let pitch = 21; pitch <= 108; pitch++) {
      sampler.noteOn(pitch)
      const source = sources[sources.length - 1]
      const root = INSTRUMENTS.Piano.samples.reduce((nearest, sample) =>
        Math.abs(pitch - sample.pitch) < Math.abs(pitch - nearest.pitch) ? sample : nearest
      ).pitch
      expect(source.buffer).toBe(
        buffers[INSTRUMENTS.Piano.samples.findIndex((sample) => sample.pitch === root)]
      )
      expect(source.playbackRate.value).toBeCloseTo(2 ** ((pitch - root) / 12))
      expect(source.loop).toBe(true)
      expect(source.loopStart).toBe(8)
      expect(source.loopEnd).toBe(10)
      expect(source.start).toHaveBeenCalledWith(0, 0)
    }
  })

  it.each([20, 109, 46.5, NaN, Infinity])('忽略无效或音域外音高 %s', async (pitch) => {
    const { sampler, sources } = await createReadySampler()
    sampler.noteOn(pitch)
    expect(sources).toHaveLength(0)
  })

  it('重复 noteOn 重新触发同音高，noteOff 只停止循环并保留采样尾音', async () => {
    const { sampler, sources, gains, context } = await createReadySampler()
    sampler.noteOn(46)
    sampler.noteOn(46)
    sampler.noteOn(82)
    expect(sources[0].stop).toHaveBeenCalledOnce()
    expect(sources[0].disconnect).toHaveBeenCalledOnce()
    expect(sources[1].connect).toHaveBeenCalledWith(gains[1])
    expect(gains[1].connect).toHaveBeenCalledWith(context.destination)
    sampler.noteOff(46)
    sampler.noteOff(46)
    expect(sources[1].loop).toBe(false)
    expect(sources[1].stop).not.toHaveBeenCalled()
    expect(sources[2].stop).not.toHaveBeenCalled()
    sampler.allNotesOff()
    sampler.allNotesOff()
    expect(sources[2].stop).toHaveBeenCalledOnce()
    expect(sources[2].disconnect).toHaveBeenCalledOnce()
  })

  it('重新加载已缓存音色保留当前声部', async () => {
    const { sampler, sources } = await createReadySampler()
    sampler.noteOn(46)
    await sampler.load()
    expect(sources[0].stop).not.toHaveBeenCalled()
  })

  it('重击停止旧声部，自然结束清理连接且旧 ended 不会删除新声部', async () => {
    const { sampler, sources } = await createReadySampler()
    sampler.noteOn(46)
    const ended = sources[0].onended!
    sampler.noteOff(46)
    sampler.noteOn(46)
    expect(sources[0].stop).toHaveBeenCalledOnce()
    ended()
    sampler.noteOff(46)
    expect(sources[1].loop).toBe(false)
    expect(sources[1].stop).not.toHaveBeenCalled()
    sampler.noteOn(82)
    sources[2].onended!()
    sampler.noteOff(82)
    expect(sources[2].disconnect).toHaveBeenCalledOnce()
    expect(sources[2].stop).not.toHaveBeenCalled()
  })
})

describe('激活、暂停与恢复', () => {
  it('等待 context 激活后才 start，重复 resume 不会重建已播放声部', async () => {
    const { sampler, context, sources } = createSampler()
    await sampler.load()
    sampler.noteOn(46)
    const activation = deferred<void>()
    context.resume.mockReturnValueOnce(activation.promise)
    const resuming = sampler.resume()
    expect(sources).toHaveLength(0)
    activation.resolve()
    await resuming
    await sampler.resume()
    expect(sources).toHaveLength(1)
  })

  it('暂停保存变调后的采样 offset，多次暂停恢复排除暂停期间经过的时间', async () => {
    const { sampler, context, sources } = await createReadySampler()
    sampler.noteOn(60)
    context.currentTime = 1.5
    sampler.pause()
    sampler.pause()
    expect(sources[0].stop).toHaveBeenCalledOnce()
    context.currentTime = 100
    await sampler.resume()
    expect(sources[1].start).toHaveBeenCalledWith(0, 1.5)
    context.currentTime = 101
    sampler.pause()
    context.currentTime = 200
    await sampler.resume()
    expect(sources[2].start).toHaveBeenCalledWith(0, 2.5)
  })

  it('MIDI 力度映射到每个声部的 gain，缺失值按满力度处理', async () => {
    const { sampler, gains } = await createReadySampler()
    sampler.noteOn(46, 64)
    sampler.noteOn(48, 127)
    sampler.noteOn(50, 0)
    sampler.noteOn(52)
    expect(gains.map(({ gain }) => gain.value)).toEqual([(64 / 127) ** 2, 1, 0, 1])
  })

  it('allNotesOff 是立即静音，用于停止播放而非自然释音', async () => {
    const { sampler, sources } = await createReadySampler()
    sampler.noteOn(46)
    sampler.noteOff(46)
    sampler.noteOn(48)
    sampler.allNotesOff()
    expect(sources[0].stop).toHaveBeenCalledOnce()
    expect(sources[1].stop).toHaveBeenCalledOnce()
  })

  it.each([
    [4.5, 4.5],
    [5, 5],
    [12.25, 8.25]
  ])('播放 %s 秒后暂停，offset 正确落在起音或循环区间 %s', async (elapsed, offset) => {
    const { sampler, context, sources } = await createReadySampler()
    sampler.noteOn(60)
    context.currentTime = elapsed
    sampler.pause()
    await sampler.resume()
    expect(sources[1].start).toHaveBeenCalledWith(0, offset)
  })

  it('暂停时可以添加音符并释放音符，allNotesOff 清空待恢复声部', async () => {
    const { sampler, sources } = await createReadySampler()
    sampler.noteOn(46)
    sampler.pause()
    sampler.noteOff(46)
    sampler.noteOn(82)
    await sampler.resume()
    expect(sources).toHaveLength(3)
    expect(sources[1].start).toHaveBeenCalledWith(0, 0)
    expect(sources[2].start).toHaveBeenCalledWith(0, 0)
    sampler.pause()
    sampler.allNotesOff()
    await sampler.resume()
    expect(sources).toHaveLength(3)
  })

  it('pause 取消未完成的 resume，之后可以正常恢复', async () => {
    const { sampler, context, sources } = await createReadySampler()
    sampler.noteOn(46)
    sampler.pause()
    const activation = deferred<void>()
    context.resume.mockReturnValueOnce(activation.promise)
    const resuming = sampler.resume()
    sampler.pause()
    activation.resolve()
    await resuming
    expect(sources).toHaveLength(1)
    await sampler.resume()
    expect(sources).toHaveLength(2)
  })

  it('激活失败保留暂停声部以便重试', async () => {
    const { sampler, context, sources } = await createReadySampler()
    sampler.noteOn(46)
    sampler.pause()
    context.resume.mockRejectedValueOnce(new Error('激活失败'))
    await expect(sampler.resume()).rejects.toThrow('激活失败')
    expect(sources).toHaveLength(1)
    await sampler.resume()
    expect(sources).toHaveLength(2)
  })

  it('start 失败断开连接，后续 noteOn 可以正常播放', async () => {
    const { sampler, context, sources } = await createReadySampler()
    const createSource = context.createBufferSource.getMockImplementation()!
    context.createBufferSource.mockImplementationOnce(() => {
      const source = createSource()
      sources[0].start.mockImplementationOnce(() => {
        throw new Error('start 失败')
      })
      return source
    })
    expect(() => sampler.noteOn(46)).toThrow('start 失败')
    expect(sources[0].disconnect).toHaveBeenCalledOnce()
    sampler.noteOn(46)
    expect(sources[1].start).toHaveBeenCalledOnce()
  })

  it('恢复中部分声部启动失败时重新暂停，重试保留各自 offset', async () => {
    const { sampler, context, sources } = await createReadySampler()
    sampler.noteOn(60)
    sampler.noteOn(72)
    context.currentTime = 2
    sampler.pause()
    const createSource = context.createBufferSource.getMockImplementation()!
    context.createBufferSource.mockImplementationOnce(createSource).mockImplementationOnce(() => {
      const source = createSource()
      sources[3].start.mockImplementationOnce(() => {
        throw new Error('恢复失败')
      })
      return source
    })
    await expect(sampler.resume()).rejects.toThrow('恢复失败')
    expect(sources[2].stop).toHaveBeenCalledOnce()
    await sampler.resume()
    expect(sources[4].start).toHaveBeenCalledWith(0, 2)
    expect(sources[5].start).toHaveBeenCalledWith(0, 2)
  })
})

describe('销毁与异步取消', () => {
  it('销毁释放声部与缓存，外部 context 由调用方关闭', async () => {
    const { sampler, sources, context } = await createReadySampler()
    sampler.noteOn(46)
    await sampler.dispose()
    await sampler.dispose()
    sampler.pause()
    sampler.noteOff(46)
    sampler.allNotesOff()
    expect(sources[0].stop).toHaveBeenCalledOnce()
    expect(context.close).not.toHaveBeenCalled()
    expect(() => sampler.noteOn(46)).toThrow('采样器已销毁')
    await expect(sampler.load()).rejects.toThrow('采样器已销毁')
    await expect(sampler.resume()).rejects.toThrow('采样器已销毁')
  })

  it('销毁中止加载请求，迟到的响应不能重新装载音色', async () => {
    const { sampler, fetchSample, context } = createSampler()
    const response = deferred<Awaited<ReturnType<SampleFetch>>>()
    fetchSample.mockReturnValue(response.promise)
    const loading = sampler.load()
    const signal = fetchSample.mock.calls[0][1]!.signal!
    await sampler.dispose()
    expect(signal.aborted).toBe(true)
    response.resolve({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(1) })
    await expect(loading).rejects.toThrow('采样器已销毁')
    expect(context.decodeAudioData).not.toHaveBeenCalled()
  })

  it('解码期间销毁后，迟到的解码结果不能恢复采样器', async () => {
    const { sampler, context, buffers } = createSampler()
    const decoded = deferred<AudioBuffer>()
    context.decodeAudioData.mockReturnValue(decoded.promise)
    const loading = sampler.load()
    await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledTimes(8))
    await sampler.dispose()
    decoded.resolve(buffers[0])
    await expect(loading).rejects.toThrow('采样器已销毁')
  })

  it('销毁取消未完成的恢复，迟到的 context 激活不会重建声部', async () => {
    const { sampler, context, sources } = await createReadySampler()
    sampler.noteOn(46)
    sampler.pause()
    const activation = deferred<void>()
    context.resume.mockReturnValueOnce(activation.promise)
    const resuming = sampler.resume()
    await sampler.dispose()
    activation.resolve()
    await resuming
    expect(sources).toHaveLength(1)
  })
})
