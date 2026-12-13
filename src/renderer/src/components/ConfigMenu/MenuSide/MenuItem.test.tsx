// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MenuItem from './MenuItem'

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  notify: vi.fn(),
  locked: false,
  activeMenu: 'appearance',
  enableEmbedded: true
}))

vi.mock('@renderer/common/store', () => ({
  useAppDispatch: () => mocks.dispatch,
  useAppSelector: (selector: (state: object) => unknown) =>
    selector({
      menu: { menu: mocks.activeMenu },
      theme: { theme: 'SKY' },
      enableEmbedded: { enableEmbedded: mocks.enableEmbedded }
    })
}))
vi.mock('@renderer/config', () => ({
  enableEmbeddedSelector: (state: { enableEmbedded: { enableEmbedded: boolean } }) =>
    state.enableEmbedded.enableEmbedded,
  menuSelector: (state: { menu: { menu: string } }) => state.menu.menu,
  menuSlice: { actions: { setMenu: (menu: string) => ({ type: 'menu/setMenu', payload: menu }) } },
  themeSelector: () => 'SKY'
}))
vi.mock('@renderer/components/basic/EmNotifacation', () => ({
  useNotification: () => ({ notify: mocks.notify })
}))
vi.mock('@renderer/lang', () => ({ default: () => (key: string) => key }))
vi.mock('@renderer/playback/PlaybackContext', () => ({
  usePlayback: () => ({ locked: mocks.locked, isLocked: () => mocks.locked })
}))
vi.mock('@renderer/common/colors', () => ({
  default: () => ({ ingredient: () => 'linear-gradient(white, black)' })
}))

beforeEach(() => {
  mocks.dispatch.mockClear()
  mocks.notify.mockClear()
  mocks.locked = false
  mocks.activeMenu = 'appearance'
  mocks.enableEmbedded = true
})

afterEach(cleanup)

describe('菜单导航', () => {
  it('锁定期间禁用导航并阻止点击分发', () => {
    mocks.locked = true
    render(<MenuItem menuKey="playback">Playback</MenuItem>)
    const item = screen.getByRole('button', { name: 'Playback' })
    expect((item as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(item)
    expect(mocks.dispatch).not.toHaveBeenCalled()
  })

  it('解锁时切换菜单', () => {
    render(<MenuItem menuKey="playback">Playback</MenuItem>)
    fireEvent.click(screen.getByRole('button', { name: 'Playback' }))
    expect(mocks.dispatch).toHaveBeenCalledWith({ type: 'menu/setMenu', payload: 'playback' })
  })

  it('渲染后播放锁生效时也阻止菜单切换', () => {
    render(<MenuItem menuKey="devices">Devices</MenuItem>)
    mocks.locked = true
    fireEvent.click(screen.getByRole('button', { name: 'Devices' }))
    expect(mocks.dispatch).not.toHaveBeenCalled()
  })

  it('显式禁用的导航仍然不可切换', () => {
    render(
      <MenuItem menuKey="devices" disabled>
        Devices
      </MenuItem>
    )
    const item = screen.getByRole('button', { name: 'Devices' })
    expect((item as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(item)
    expect(mocks.dispatch).not.toHaveBeenCalled()
  })

  it('未激活灯光页时沿用设备回退与提示', () => {
    mocks.enableEmbedded = false
    render(<MenuItem menuKey="led">Lights</MenuItem>)
    fireEvent.click(screen.getByRole('button', { name: 'Lights' }))
    expect(mocks.dispatch).toHaveBeenCalledWith({ type: 'menu/setMenu', payload: 'devices' })
    expect(mocks.notify).toHaveBeenCalledOnce()
  })
})
