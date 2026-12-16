import { describe, expect, it, vi } from 'vitest'
import { particleSelector, particleSlice } from './index'
import { defaultVisualEffects, resolveVisualEffects, visualEffectOptions } from './visualEffects'
import type { RootState } from '@renderer/common/store'

vi.mock('@renderer/lang', () => ({ Lang: { zh_cn: 'zh_cn' } }))

describe('分区特效配置', () => {
  it('旧配置补齐默认值并保留关闭的开关与速度', () => {
    const state = {
      particle: { enableWaterfall: false, waterfallSpeed: 37, enableFirefiles: false }
    } as RootState
    expect(particleSelector(state)).toMatchObject({
      ...defaultVisualEffects,
      waterfallStyle: 'off',
      keyStyle: 'off',
      glowStyle: 'off',
      backgroundStyle: 'off',
      enableWaterfall: false,
      waterfallSpeed: 37,
      enableFirefiles: false
    })
    expect(particleSelector(state)).toBe(particleSelector(state))
    expect(particleSelector({} as RootState)).toMatchObject(defaultVisualEffects)
  })

  it('每个区域都有对应选项，切换互不覆盖并可从保存值恢复', () => {
    let state = particleSlice.getInitialState()
    for (const [region, options] of Object.entries(visualEffectOptions)) {
      for (const effect of options) {
        state = particleSlice.reducer(state, {
          type: particleSlice.actions.setVisualEffect.type,
          payload: { region, effect }
        })
        expect(state).toMatchObject({ [region]: effect })
      }
    }
    expect(
      resolveVisualEffects({
        waterfallStyle: 'trail',
        keyStyle: 'burst',
        backgroundStyle: 'aurora',
        glowStyle: 'aurora'
      })
    ).toEqual({
      waterfallStyle: 'gradient',
      keyStyle: 'mist',
      backgroundStyle: 'fireflies',
      glowStyle: 'halo',
      clickStyle: 'click'
    })
    expect(resolveVisualEffects({ keyStyle: 'dream' }).keyStyle).toBe('mist')
  })

  it('未知选项不会污染配置；读取未知保存值时回退经典效果', () => {
    const state = particleSlice.getInitialState()
    expect(
      particleSlice.reducer(
        state,
        particleSlice.actions.setVisualEffect({
          region: 'waterfallStyle',
          effect: 'invalid'
        })
      )
    ).toEqual(state)
    expect(resolveVisualEffects({ waterfallStyle: 'invalid' } as never)).toEqual(
      defaultVisualEffects
    )
  })

  it('新配置关闭一个区域不会关闭其他动画区域', () => {
    const state = particleSlice.reducer(
      particleSlice.getInitialState(),
      particleSlice.actions.setVisualEffect({
        region: 'waterfallStyle',
        effect: 'off'
      })
    )
    expect(state.enableWaterfall).toBe(false)
    expect(state.enableFirefiles).toBe(true)
    expect(resolveVisualEffects(state).glowStyle).toBe('halo')
  })
})
