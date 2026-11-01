// @vitest-environment jsdom
// A tile's fallback chain: the browser's own cache first (useIconPresence
// decides), the favicon services next, the host's first letter last — the
// service's answer replaces the letter rather than waiting behind it.
import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NewTabApi } from '../../src/shared/newtab'
import { Favicon } from '../../src/ui/newtab/Favicon'

/** The cache check, made answerable: jsdom has no 2D context, so readIcon
 *  never draws there — a test says whether the browser has the icon. */
const browserHasIcon = vi.hoisted(() => ({ value: false }))
vi.mock('../../src/ui/newtab/favicon-check', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/ui/newtab/favicon-check')>()
  return {
    ...actual,
    readIcon: (src: string, size: number, image: HTMLImageElement) =>
      browserHasIcon.value ? new Uint8ClampedArray(4) : actual.readIcon(src, size, image),
  }
})

/** window.newtab, with only the favicon part the tile asks of it. */
const apiOf = (online: string | null): NewTabApi =>
  ({
    favicon: (url: string, size?: number) =>
      `chrome-extension://id/_favicon/?pageUrl=${encodeURIComponent(url)}&size=${size ?? 64}`,
    faviconOnline: vi.fn(async () => online),
  }) as unknown as NewTabApi

beforeEach(() => {
  delete (window as unknown as { newtab?: NewTabApi }).newtab
  browserHasIcon.value = false
})

describe('a tile without an icon of the browser cache', () => {
  it('shows the services’ answer once it arrives', async () => {
    window.newtab = apiOf('data:image/png;base64,AAA')
    const { container } = render(<Favicon url="https://www.bilibili.com/" size={24} />)
    await waitFor(() => expect(container.querySelector('img')?.getAttribute('src')).toBe('data:image/png;base64,AAA'))
  })

  it('stands the host’s first letter in when the services have nothing either', async () => {
    window.newtab = apiOf(null)
    const { container } = render(<Favicon url="https://www.bilibili.com/" size={24} />)
    await waitFor(() => expect(window.newtab?.faviconOnline).toHaveBeenCalled())
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('B')
  })
})

describe('a tile drawing more than the cache serves', () => {
  it('asks the services even when the browser has an icon, and not at small sizes', async () => {
    browserHasIcon.value = true
    // The browser's cache answers 32 device px at most: asked for more it
    // stretches the 32 it has. A 24px tile draws 48, so the services are
    // asked even though the cache has the icon — their sharper answer
    // replaces the stretched one.
    window.newtab = apiOf('data:image/png;base64,AAA')
    const big = render(<Favicon url="https://www.bilibili.com/" size={24} />)
    await waitFor(() => expect(window.newtab?.faviconOnline).toHaveBeenCalled())
    expect(big.container.querySelector('img')?.getAttribute('src')).toBe('data:image/png;base64,AAA')
    big.unmount()

    // A 16px tile draws 32 device px, within the cache's answer: the browser
    // alone serves it, and no service is asked.
    window.newtab = apiOf(null)
    const small = render(<Favicon url="https://www.zhihu.com/" size={16} />)
    await waitFor(() => expect(small.container.querySelector('img')?.getAttribute('src')).toContain('/_favicon/'))
    expect(window.newtab?.faviconOnline).not.toHaveBeenCalled()
  })
})