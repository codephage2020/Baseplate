import { describe, expect, it } from 'vitest'
import { LINES, lineLabel, lineOfDay } from '../src/shared/lines'

describe('the line for the day', () => {
  it('is the same all day, and another tomorrow', () => {
    const today = lineOfDay(LINES, '2026-10-23')
    expect(lineOfDay(LINES, '2026-10-23')).toBe(today)
    expect(lineOfDay(LINES, '2026-10-24')).not.toBe(today)
  })

  it('goes round the list rather than running off its end', () => {
    // Any list length picks one of its own lines, whatever the date.
    for (const size of [1, 3, 7, LINES.length]) {
      const lines = LINES.slice(0, size)
      for (const day of ['2026-01-01', '2026-06-30', '2026-12-31']) {
        expect(lines).toContain(lineOfDay(lines, day))
      }
    }
    // A list of one is the same sentence every day.
    expect(lineOfDay(LINES.slice(0, 1), '2026-01-01')).toBe(lineOfDay(LINES.slice(0, 1), '2027-05-05'))
    // Every day over a year is one of the lines, never nothing.
    for (let d = 0; d < 366; d++) {
      const day = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10)
      expect(lineOfDay(LINES, day)).not.toBeNull()
    }
    expect(lineOfDay([], '2026-10-23')).toBeNull()
  })

  it('reads the sentence, then who said it', () => {
    expect(lineLabel(LINES[0])).toBe('吾生也有涯，而知也无涯。 ——庄子')
    expect(lineLabel({ text: '没有出处的一句' })).toBe('没有出处的一句')
  })

  it('keeps every line short enough to read at a glance, with a source', () => {
    expect(LINES.length).toBeGreaterThanOrEqual(30)
    for (const line of LINES) {
      expect(line.text.length, line.text).toBeLessThan(60)
      expect(line.by, line.text).toBeTruthy()
    }
  })
})
