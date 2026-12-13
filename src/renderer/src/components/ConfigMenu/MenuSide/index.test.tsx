// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import MenuSide from './index'

vi.mock('@renderer/lang', () => ({ default: () => (key: string) => key }))
vi.mock('./MenuItem', () => ({
  default: ({ children }: { children: string }) => <button>{children}</button>
}))

afterEach(cleanup)

describe('菜单导航顺序', () => {
  it('将播放入口放在外观与外设之间', () => {
    render(<MenuSide />)
    const navigation = within(screen.getByRole('navigation'))
    expect(navigation.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'menu.appearance',
      'menu.playback',
      'menu.devices',
      'menu.led',
      'menu.about'
    ])
  })
})
