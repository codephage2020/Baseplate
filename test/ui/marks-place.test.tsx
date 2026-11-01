// @vitest-environment jsdom
// The marks line up from one end of their canvas, the right (over the box,
// left of the time) or the left (right of the time), growing away from it,
// and say where they are drawn for the water to swim around.
import { render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AsciiMarks } from '../../src/ui/newtab/AsciiMarks'
import type { KeepOut } from '../../src/ui/vendor/ascii-sharks/world'

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(
    { left: 100, top: 50, width: 720, height: 64, right: 820, bottom: 114, x: 100, y: 50, toJSON() {} } as DOMRect,
  )
})
afterEach(() => vi.restoreAllMocks())

it('grows leftward from the right end, and clears its area when gone', async () => {
  const area = { current: [] as KeepOut[] }
  const { rerender, unmount } = render(<AsciiMarks ids={['claude']} invert={false} keepOut={area} />)
  await waitFor(() => expect(area.current).toHaveLength(1))
  const one = area.current[0]
  expect(one.x + one.w).toBeCloseTo(820)
  expect(one.w).toBeGreaterThan(30)
  expect(one.w).toBeLessThan(90)

  rerender(<AsciiMarks ids={['claude', 'deepseek']} invert={false} keepOut={area} />)
  await waitFor(() => expect(area.current[0].x).toBeLessThan(one.x - one.w))
  const two = area.current[0]
  expect(two.x + two.w).toBeCloseTo(820)

  rerender(<AsciiMarks ids={[]} invert={false} keepOut={area} />)
  await waitFor(() => expect(area.current).toEqual([]))
  rerender(<AsciiMarks ids={['kimi']} invert={false} keepOut={area} />)
  await waitFor(() => expect(area.current).toHaveLength(1))
  unmount()
  expect(area.current).toEqual([])
})

it('grows rightward from the left end when lined up at the start', async () => {
  const area = { current: [] as KeepOut[] }
  const { rerender, unmount } = render(<AsciiMarks ids={['claude']} invert={false} keepOut={area} align="start" />)
  await waitFor(() => expect(area.current).toHaveLength(1))
  const one = area.current[0]
  expect(one.x).toBeCloseTo(100)
  rerender(<AsciiMarks ids={['claude', 'deepseek']} invert={false} keepOut={area} align="start" />)
  await waitFor(() => expect(area.current[0].w).toBeGreaterThan(one.w * 2))
  expect(area.current[0].x).toBeCloseTo(100)
  unmount()
})
