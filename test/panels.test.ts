// Where the platform panels go: every screen, every count.
import { describe, expect, it } from 'vitest'
import { columnsOf, tile, within, type Area } from '../src/shared/panels'

const screen: Area = { left: 0, top: 25, width: 1440, height: 875 }

/** Whether two panels share even one pixel. */
const overlaps = (a: Area, b: Area) =>
  a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height

describe('columnsOf', () => {
  it('puts up to three in a row, and more in a grid two deep', () => {
    expect([1, 2, 3].map(columnsOf)).toEqual([1, 2, 3])
    expect([4, 5, 6].map(columnsOf)).toEqual([2, 3, 3])
    expect([7].map(columnsOf)).toEqual([4])
  })
})

describe('tile', () => {
  it('gives one panel the whole work area', () => {
    expect(tile(1, screen)).toEqual([screen])
  })

  it('gives two panels a half each, full height', () => {
    expect(tile(2, screen)).toEqual([
      { left: 0, top: 25, width: 720, height: 875 },
      { left: 720, top: 25, width: 720, height: 875 },
    ])
  })

  it('puts three side by side', () => {
    const panels = tile(3, { left: 0, top: 0, width: 1500, height: 900 })
    expect(panels.map((p) => p.left)).toEqual([0, 500, 1000])
    expect(panels.every((p) => p.width === 500 && p.height === 900)).toBe(true)
  })

  it('makes a grid of four, five and seven', () => {
    expect(tile(4, screen).map((p) => [p.left, p.top])).toEqual([
      [0, 25],
      [720, 25],
      [0, 463],
      [720, 463],
    ])
    const five = tile(5, { left: 0, top: 0, width: 1200, height: 800 })
    expect(five.map((p) => [p.left, p.top])).toEqual([
      [0, 0],
      [400, 0],
      [800, 0],
      [0, 400],
      [400, 400],
    ])
    expect(tile(7, screen)).toHaveLength(7)
  })

  it('leaves no gap and no overlap, whatever the count and the size', () => {
    const odd: Area = { left: 7, top: 33, width: 1281, height: 803 }
    for (const count of [1, 2, 3, 4, 5, 6, 7]) {
      const panels = tile(count, odd)
      expect(panels).toHaveLength(count)
      for (const panel of panels) {
        expect(Number.isInteger(panel.left) && Number.isInteger(panel.top)).toBe(true)
        expect(Number.isInteger(panel.width) && Number.isInteger(panel.height)).toBe(true)
        // Inside the area it was given, never past its edges.
        expect(panel.left).toBeGreaterThanOrEqual(odd.left)
        expect(panel.top).toBeGreaterThanOrEqual(odd.top)
        expect(panel.left + panel.width).toBeLessThanOrEqual(odd.left + odd.width)
        expect(panel.top + panel.height).toBeLessThanOrEqual(odd.top + odd.height)
      }
      for (let i = 0; i < panels.length; i++) {
        for (let j = i + 1; j < panels.length; j++) expect(overlaps(panels[i], panels[j])).toBe(false)
      }
      // The rows cover their width, and the rows together the height.
      const rows = new Map<number, number>()
      for (const panel of panels) rows.set(panel.top, (rows.get(panel.top) ?? 0) + panel.width)
      expect(Math.max(...rows.values())).toBe(odd.width)
      const byLeft = panels.filter((p) => p.left === odd.left)
      expect(byLeft.reduce((sum, p) => sum + p.height, 0)).toBe(odd.height)
    }
  })
})

describe('within', () => {
  it('tells which screen a window is on', () => {
    expect(within({ left: 0, top: 0, width: 100, height: 100 }, { x: 0, y: 0 })).toBe(true)
    expect(within({ left: 0, top: 0, width: 100, height: 100 }, { x: 100, y: 50 })).toBe(false)
    expect(within({ left: -100, top: 0, width: 100, height: 100 }, { x: -1, y: 50 })).toBe(true)
  })
})
