/** 标识独立于渲染后端；旧版已删除效果在读取时迁移。 */
export const visualEffectOptions = {
  waterfallStyle: ['off', 'gradient', 'crystal', 'constellation'],
  keyStyle: ['off', 'spark', 'mist', 'firefly'],
  backgroundStyle: ['off', 'fireflies', 'starfield', 'snow'],
  glowStyle: ['off', 'halo', 'electric'],
  clickStyle: ['off', 'click']
} as const

export interface VisualEffects {
  waterfallStyle: 'off' | 'gradient' | 'crystal' | 'constellation'
  keyStyle: 'off' | 'spark' | 'mist' | 'firefly'
  backgroundStyle: 'off' | 'fireflies' | 'starfield' | 'snow'
  glowStyle: 'off' | 'halo' | 'electric'
  clickStyle: 'off' | 'click'
}
export type EffectRegion = keyof VisualEffects

export const defaultVisualEffects: VisualEffects = {
  waterfallStyle: 'gradient',
  keyStyle: 'spark',
  backgroundStyle: 'fireflies',
  glowStyle: 'halo',
  clickStyle: 'click'
}

export function isVisualEffect(region: EffectRegion, effect: string): boolean {
  return (visualEffectOptions[region] as readonly string[]).includes(effect)
}

const legacyStyles: Record<string, Record<string, string>> = {
  waterfallStyle: { classic: 'gradient', neon: 'gradient', trail: 'gradient' },
  keyStyle: { classic: 'spark', ripple: 'spark', burst: 'mist', dream: 'mist' },
  backgroundStyle: { aurora: 'fireflies' },
  glowStyle: { classic: 'halo', aurora: 'halo' }
}

export function resolveVisualEffects(saved: Record<string, unknown> = {}): VisualEffects {
  const resolved = { ...defaultVisualEffects }
  for (const region of Object.keys(visualEffectOptions) as EffectRegion[]) {
    const value = saved[region]
    if (typeof value !== 'string') continue
    const effect = legacyStyles[region]?.[value] ?? value
    if (isVisualEffect(region, effect)) Object.assign(resolved, { [region]: effect })
  }
  // 旧关闭状态不能因迁移而重新开启；新下拉会同步这些兼容字段。
  if (saved.enableFirefiles === false) resolved.backgroundStyle = 'off'
  if (saved.enableClickGranule === false) resolved.clickStyle = 'off'
  if (saved.enableWaterfall === false) {
    resolved.waterfallStyle = 'off'
    if (!saved.keyStyle || saved.keyStyle === 'classic') resolved.keyStyle = 'off'
    if (!saved.glowStyle || saved.glowStyle === 'classic') resolved.glowStyle = 'off'
  }
  return resolved
}
