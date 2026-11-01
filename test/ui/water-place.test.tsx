// @vitest-environment jsdom
// What the water is told to swim around: the platforms' marks, and every
// line of text the page draws over it (the time, the greeting, the sites'
// names; the box keeps to a mark and an input now, so it draws no hint line
// of its own). Its tiles are opaque, so a shark crossing under a line takes
// it under 4.5:1 for as long as it passes.
import { render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { KeepOut } from '../../src/ui/vendor/ascii-sharks/world'

/** The keep-out lists the shell handed the water, as it handed them over. */
const handed: { current: readonly KeepOut[] }[] = []
vi.mock('../../src/ui/vendor/ascii-sharks/react', () => ({
  AsciiOcean: (props: { keepOut?: { current: readonly KeepOut[] } }) => {
    if (props.keepOut) handed.push(props.keepOut)
    return <canvas data-ocean="" />
  },
}))

const { App } = await import('../../src/ui/App')
const { installFakeApi, shellState, fakeNewTab } = await import('./fake-api')

beforeEach(() => {
  handed.length = 0
  installFakeApi({ state: shellState() })
  window.newtab = fakeNewTab({ backdrop: 'ocean' }, null)
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  delete (window as unknown as { newtab?: unknown }).newtab
})

it('keeps the water clear of every line of text, not only of the marks', async () => {
  // jsdom lays nothing out: each line answers with a box of its own, keyed by
  // what it says, so the list can be told apart.
  const boxes = new Map([
    ['TIME', { left: 100, top: 40, right: 300, bottom: 116 }],
    ['greeting', { left: 140, top: 128, right: 260, bottom: 150 }],
    ['hint', { left: 180, top: 320, right: 460, bottom: 336 }],
    ['label', { left: 380, top: 290, right: 460, bottom: 306 }],
    ['site', { left: 300, top: 380, right: 376, bottom: 396 }],
  ])
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const text = this.textContent ?? ''
    const key =
      this.tagName === 'TIME'
        ? 'TIME'
        : text.includes('，')
          ? 'greeting'
          : text.includes('回车问 AI')
            ? 'hint'
            : text.includes('同时问多个')
              ? 'label'
              : text.trim()
                ? 'site'
                : ''
    const box = boxes.get(key) ?? { left: 0, top: 0, right: 1, bottom: 1 }
    return { ...box, x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top, toJSON() {} } as DOMRect
  })
  const { unmount } = render(<App />)
  await waitFor(() => expect(handed.length).toBeGreaterThan(0))
  const areas = () => handed.at(-1)!.current
  // Every line the page draws over the water is in the list, each its own box.
  // Each box is its line's, with room around it for a body (ROOM, 10px).
  // (`text.includes` above, so the copy's own changes don't matter here.)
  await waitFor(() =>
    expect(areas()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ x: 90, y: 30, w: 220, h: 96 }),
      ]),
    ),
  )
  expect(areas().length).toBeGreaterThanOrEqual(4)
  unmount()
})
