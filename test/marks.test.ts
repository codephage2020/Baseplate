// The platforms' ASCII marks (src/ui/newtab/marks-art.ts, traced from their
// logos by scripts/dev/ascii-marks.mjs): one for every platform, all the same
// size, so a row of them lines up and none is left blank.
import { describe, expect, it } from 'vitest'
import { SITE_PLATFORM_IDS } from '../src/shared/platforms'
import { isPaper } from '../src/ui/newtab/ascii-art'
import { MARK_ART } from '../src/ui/newtab/marks-art'
import { MARK_COLS, MARK_ROWS, MARK_TINTS, markOf } from '../src/ui/newtab/marks'

describe('the platforms\' marks', () => {
  it('has a mark and a tint for every platform, each the same size', () => {
    for (const id of SITE_PLATFORM_IDS) {
      const rows = MARK_ART[id]
      expect(rows, id).toHaveLength(MARK_ROWS)
      for (const row of rows) expect(row, id).toMatch(new RegExp(`^[ 1-9]{${MARK_COLS}}$`))
      expect(MARK_TINTS[id], id).toHaveLength(3)
    }
  })

  it('draws something for each, and no two alike', () => {
    const drawn = SITE_PLATFORM_IDS.map((id) => MARK_ART[id].join('\n'))
    for (const [i, art] of drawn.entries()) expect(art.replace(/[\s1-4]/g, '').length, SITE_PLATFORM_IDS[i]).toBeGreaterThan(10)
    expect(new Set(drawn).size).toBe(drawn.length)
  })

  it('draws each platform as itself', () => {
    for (const id of SITE_PLATFORM_IDS) expect(markOf(id)).toBe(id)
  })
})

describe('the paper rule for marks made from an icon', () => {
  it('reads a near-white pixel as paper, anything else as the icon', () => {
    expect(isPaper(255, 255, 255)).toBe(true)
    expect(isPaper(240, 240, 245)).toBe(true)
    expect(isPaper(199, 255, 255)).toBe(false)
    // YouTube's red, and the tint a mark would otherwise paint its triangle with.
    expect(isPaper(255, 0, 0)).toBe(false)
  })
})
