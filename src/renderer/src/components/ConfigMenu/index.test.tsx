// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ConfigMenu from './index'

const mocks = vi.hoisted(() => ({
  fold: false,
  setFold: vi.fn(),
  menu: 'appearance'
}))

vi.mock('@renderer/common/store', () => ({
  useAppSelector: (selector: (state: object) => unknown) =>
    selector({ bg: { bgImg: '', bgDataUrl: '', bgMaskOpacity: 80 }, menu: { menu: mocks.menu } })
}))
vi.mock('@renderer/config', () => ({
  bgImgSelector: (state: { bg: object }) => state.bg,
  menuSelector: (state: { menu: { menu: string } }) => state.menu.menu
}))
vi.mock('@renderer/lang', () => ({ default: () => (key: string) => key }))
vi.mock('@renderer/playback/PlaybackContext', () => ({
  usePlayback: () => ({ menuFolded: mocks.fold, setMenuFolded: mocks.setFold })
}))
vi.mock('./MenuSide', () => ({ default: () => <nav>Menu</nav> }))
vi.mock('./Appearance', () => ({
  default: ({ hidden }: { hidden: boolean }) => <div hidden={hidden}>Appearance</div>
}))
vi.mock('./Playback', () => ({
  default: ({ hidden }: { hidden: boolean }) => <div hidden={hidden}>Playback</div>
}))
vi.mock('./Devices', () => ({
  Devices: ({ hidden }: { hidden: boolean }) => <div hidden={hidden}>Devices</div>
}))
vi.mock('./Lights', () => ({
  default: ({ hidden }: { hidden: boolean }) => <div hidden={hidden}>Lights</div>
}))
vi.mock('./About', () => ({
  default: ({ hidden }: { hidden: boolean }) => <div hidden={hidden}>About</div>
}))

beforeEach(() => {
  mocks.fold = false
  mocks.setFold.mockClear()
  mocks.menu = 'appearance'
})

afterEach(cleanup)

describe('配置菜单播放入口', () => {
  it('使用播放上下文控制折叠按钮并提供无障碍名称', () => {
    const view = render(<ConfigMenu />)
    const fold = screen.getByRole('button', { name: 'menu.fold' })
    expect(fold.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(fold)
    expect(mocks.setFold).toHaveBeenCalledWith(true)
    mocks.fold = true
    view.rerender(<ConfigMenu />)
    expect(screen.getByRole('button', { name: 'menu.expand' }).getAttribute('aria-expanded')).toBe(
      'false'
    )
  })

  it('播放页仅在播放菜单激活且菜单展开时显示', () => {
    const view = render(<ConfigMenu />)
    expect(screen.getByText('Playback').hasAttribute('hidden')).toBe(true)
    mocks.menu = 'playback'
    view.rerender(<ConfigMenu />)
    expect(screen.getByText('Playback').hasAttribute('hidden')).toBe(false)
    mocks.fold = true
    view.rerender(<ConfigMenu />)
    expect(screen.getByText('Playback').hasAttribute('hidden')).toBe(true)
  })
})
