// @vitest-environment jsdom
// The appearance setting covers the background too: the ASCII ocean paints
// for dark water, so a light theme inverts its canvas — and a chosen
// picture is never inverted.
import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../src/ui/App'
import type { NewTabPrefs } from '../../src/shared/newtab'
import { fakeNewTab, installFakeApi, shellState } from './fake-api'

let osDark = false

function stubMatchMedia() {
  window.matchMedia = vi.fn((query: string) => ({
    matches: query === '(prefers-color-scheme: dark)' ? osDark : false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

async function waterFilter(prefs: Partial<NewTabPrefs>, background: string | null = null): Promise<string> {
  window.newtab = fakeNewTab(prefs, background)
  const { container, unmount } = render(<App />)
  try {
    // The water's canvas, not the platforms' marks over the box.
    const sel = background ? 'img' : 'canvas:not([data-marks])'
    await waitFor(() => expect(container.querySelector(sel)).toBeTruthy())
    return (container.querySelector(sel)!.parentElement as HTMLElement).style.filter
  } finally {
    unmount()
  }
}

beforeEach(() => {
  installFakeApi({ state: shellState() })
  localStorage.clear()
  stubMatchMedia()
  delete document.documentElement.dataset.page
  delete (window as { newtab?: unknown }).newtab
})

describe('the water follows the appearance setting', () => {
  it('stays dark under 深色', async () => {
    osDark = false
    expect(await waterFilter({ theme: 'dark', backdrop: 'ocean' })).toBe('')
  })

  it('is inverted under 浅色', async () => {
    expect(await waterFilter({ theme: 'light', backdrop: 'ocean' })).toContain('invert')
  })

  it('follows the OS under 跟随系统', async () => {
    osDark = false
    expect(await waterFilter({ theme: 'system', backdrop: 'ocean' })).toContain('invert')
    osDark = true
    expect(await waterFilter({ theme: 'system', backdrop: 'ocean' })).toBe('')
  })

  it('never inverts a chosen picture', async () => {
    expect(await waterFilter({ theme: 'light', backdrop: 'picture' }, 'blob:picture')).toBe('')
  })

  it('纯色 leaves no water at all', async () => {
    window.newtab = fakeNewTab({ backdrop: 'plain' })
    const { container, unmount } = render(<App />)
    await waitFor(() => expect(container.querySelector('textarea')).toBeTruthy())
    expect(container.querySelector('canvas:not([data-marks])')).toBeNull()
    unmount()
  })

  it('inverts the platforms\' marks with it, and not over a picture', async () => {
    const marksFilter = async (prefs: Partial<NewTabPrefs>, background: string | null = null) => {
      window.newtab = fakeNewTab(prefs, background)
      const { container, unmount } = render(<App />)
      await waitFor(() => expect(container.querySelector('canvas[data-marks]')).toBeTruthy())
      const filter = container.querySelector<HTMLCanvasElement>('canvas[data-marks]')!.style.filter
      unmount()
      return filter
    }
    expect(await marksFilter({ theme: 'dark', backdrop: 'ocean' })).toBe('')
    expect(await marksFilter({ theme: 'light', backdrop: 'ocean' })).toContain('invert')
    expect(await marksFilter({ theme: 'light', backdrop: 'picture' }, 'blob:picture')).toBe('')
  })
})
