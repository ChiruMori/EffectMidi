// @vitest-environment jsdom
import { createRef } from 'react'
import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WaterfallModel } from './waterfallModel'
import Waterfall, { type WaterfallRef } from './Waterfall'

vi.mock('@renderer/common/store', () => ({ useAppSelector: (): number => 20 }))
vi.mock('@renderer/common/frameScheduler', () => ({
  frameScheduler: { subscribe: vi.fn(() => vi.fn()) }
}))

afterEach(() => vi.restoreAllMocks())
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

describe('Waterfall', () => {
  it('特效关闭时仍处理音符释放，避免重新开启后遗留生长中的音符', () => {
    const end = vi.spyOn(WaterfallModel.prototype, 'end')
    const ref = createRef<WaterfallRef>()
    render(
      <Waterfall
        ref={ref}
        theme={'SKY' as never}
        enabled={false}
        reducedMotion={false}
        effects={{
          waterfallStyle: 'off',
          keyStyle: 'off',
          backgroundStyle: 'off',
          glowStyle: 'off',
          clickStyle: 'off'
        }}
      />
    )

    ref.current?.rectEnd('A1')
    expect(end).toHaveBeenCalledWith('A1')
  })
})
