// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Appearance from './index'
import { particleSlice } from '@renderer/config'

const mocks = vi.hoisted(() => ({ dispatch: vi.fn() }))

vi.mock('@renderer/lang', () => ({
  Lang: { zh_cn: 'zh_cn', en: 'en' },
  default: () => (key: string) => key
}))
vi.mock('@renderer/common/store', () => ({
  useAppDispatch: () => mocks.dispatch,
  useAppSelector: (selector: (state: object) => unknown) =>
    selector({
      lang: { lang: 'zh_cn' },
      bg: {},
      theme: { theme: 'SKY' },
      particle: {}
    })
}))
vi.mock('../../basic/EmSelect', () => ({
  default: ({
    label,
    options,
    initValue,
    onChange
  }: {
    label: string
    options: { label: string; val: string }[]
    initValue: string
    onChange: (value: string) => void
  }) => (
    <label>
      {label}
      <select
        aria-label={label}
        value={initValue}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.val} value={option.val}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}))
vi.mock('@renderer/components/basic/EmImgPicker', () => ({ default: () => null }))
vi.mock('@renderer/components/basic/EmRangeSlider', () => ({ default: () => null }))
vi.mock('@renderer/components/basic/EmCubeChecker', () => ({ default: () => null }))
vi.mock('@renderer/components/basic/EmSwitch', () => ({ default: () => null }))

afterEach(() => {
  cleanup()
  mocks.dispatch.mockClear()
})

describe('外观页分区特效选择', () => {
  it('展示各区域效果并将即时切换限制到对应配置项', () => {
    render(<Appearance hidden={false} />)
    const selections = [
      ['appearance.particle.waterfall-style-label', 'crystal', 'waterfallStyle'],
      ['appearance.particle.key-style-label', 'firefly', 'keyStyle'],
      ['appearance.particle.background-style-label', 'starfield', 'backgroundStyle'],
      ['appearance.particle.glow-style-label', 'electric', 'glowStyle'],
      ['appearance.particle.granule-label', 'off', 'clickStyle']
    ] as const
    for (const [label, effect] of selections) {
      const control = screen.getByLabelText(label) as HTMLSelectElement
      expect(control.options.length).toBeGreaterThanOrEqual(2)
      fireEvent.change(control, { target: { value: effect } })
    }
    expect(mocks.dispatch.mock.calls).toEqual(
      selections.map(([, effect, region]) => [
        particleSlice.actions.setVisualEffect({ region, effect })
      ])
    )
  })
})
