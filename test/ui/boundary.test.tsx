// @vitest-environment jsdom
// One part's error stays in that part: a widget that throws while drawing
// goes, and the new tab keeps its box; a page that throws says so instead of
// going blank.
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../src/ui/newtab/Sites', () => ({
  Sites: () => {
    throw new Error('sites broke')
  },
}))

const { App } = await import('../../src/ui/App')
const { Boundary, pageCrashed } = await import('../../src/ui/Boundary')
const { installFakeApi, shellState, fakeNewTab } = await import('./fake-api')

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  // React reports a caught error too; the test only wants the boundary's own line.
  logged = vi.spyOn(console, 'error').mockImplementation(() => {})
  installFakeApi({ state: shellState() })
  window.newtab = fakeNewTab({})
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  delete (window as unknown as { newtab?: unknown }).newtab
})

describe('a widget that throws', () => {
  it('goes, and leaves the box and the rest of the page', async () => {
    render(<App />)
    expect(await screen.findByRole('textbox')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '展开抽屉' }))
    // The rest of the page: its box and its clock (nothing floats in the
    // corners; settings opens from the page's right edge).
    expect(document.querySelector('time')).toBeTruthy()
    expect(document.querySelector('time')).toBeTruthy()
    expect(logged).toHaveBeenCalledWith('[sites] crashed:', expect.objectContaining({ message: 'sites broke' }), expect.anything())
  })
})

describe('a page that throws', () => {
  const Broken = (): never => {
    throw new Error('prefs unreadable')
  }

  it('says what failed and offers a reload, not a blank page', () => {
    render(
      <Boundary name="newtab" fallback={pageCrashed}>
        <Broken />
      </Boundary>,
    )
    expect(screen.getByRole('alert').textContent).toContain('prefs unreadable')
    expect(screen.getByRole('button', { name: '重新加载' })).toBeTruthy()
  })

  it('draws its children while nothing has failed', () => {
    render(
      <Boundary name="newtab" fallback={pageCrashed}>
        <p>fine</p>
      </Boundary>,
    )
    expect(screen.getByText('fine')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
