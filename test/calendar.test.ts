import { describe, expect, it, vi } from 'vitest'
import { lunarDate } from '../src/shared/calendar'

/** Local noon: a date that is neither today nor tomorrow at any timezone's edge. */
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12)
const today = at(2026, 10, 28)

describe('lunarDate', () => {
  it('says the day in the Chinese calendar', () => {
    // Anchored on two days everyone knows: Spring Festival's first, Mid-Autumn's.
    expect(lunarDate(at(2026, 2, 17))).toBe('正月初一')
    expect(lunarDate(at(2026, 9, 25))).toBe('八月十五')
    expect(lunarDate(at(2026, 10, 28))).toBe('九月十九')
  })

  it('says nothing rather than guessing, when the runtime has no Chinese calendar', async () => {
    // The formatter is made when the module loads, so the module is loaded again
    // with a stand-in runtime: the Chinese calendar gives it nothing to read.
    vi.resetModules()
    const real = Intl.DateTimeFormat
    let loaded: typeof import('../src/shared/calendar')
    try {
      // A function (not an arrow): the module calls `new Intl.DateTimeFormat`.
      Intl.DateTimeFormat = function (locale?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
        if (String(locale).includes('chinese')) return { formatToParts: () => [] } as unknown as Intl.DateTimeFormat
        return new real(locale, options)
      } as Intl.DateTimeFormatConstructor
      loaded = await import('../src/shared/calendar')
    } finally {
      Intl.DateTimeFormat = real
    }
    // The clock has then no lunar line to set beside its greeting, and the day
    // it does know — the greeting's own date — stands alone.
    expect(loaded.lunarDate(today)).toBeNull()
  })
})
