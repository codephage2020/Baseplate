import { describe, expect, it } from 'vitest'
import {
  CLOCK_DEFAULT,
  CLOCK_FACES,
  CLOCK_FONTS,
  CLOCK_FORMATS,
  CLOCK_SIZES,
  CLOCK_WEIGHTS,
  clockText,
  clockTickMs,
  isClockFace,
  isClockFont,
  isClockFormat,
  isClockSize,
  isClockWeight,
  readClockPrefs,
} from '../src/shared/clock'

describe('the clock’s settings', () => {
  it('are read as made when missing or broken', () => {
    expect(readClockPrefs(undefined)).toEqual(CLOCK_DEFAULT)
    expect(readClockPrefs({ format: '13', seconds: 'yes', face: 'dial', size: 'huge', font: 'comic', weight: 'heavy' })).toEqual(CLOCK_DEFAULT)
    expect(readClockPrefs({ format: '12', seconds: true, face: 'stacked', size: 'large', font: 'serif', weight: 'bold' })).toEqual({
      format: '12',
      seconds: true,
      face: 'stacked',
      size: 'large',
      font: 'serif',
      weight: 'bold',
    })
  })

  it('offer 24 and 12 hours, two faces, five sizes, three fonts and three weights', () => {
    expect(CLOCK_FORMATS.map((f) => f.id)).toEqual(['24', '12'])
    expect(CLOCK_FACES.map((f) => f.id)).toEqual(['plain', 'stacked'])
    expect(CLOCK_SIZES.map((s) => s.px)).toEqual([40, 56, 76, 104, 132])
    expect(CLOCK_FONTS.map((f) => f.id)).toEqual(['default', 'serif', 'mono'])
    expect(CLOCK_WEIGHTS.map((w) => w.id)).toEqual(['thin', 'regular', 'bold'])
    expect(CLOCK_DEFAULT).toEqual({ format: '24', seconds: false, face: 'plain', size: 'medium', font: 'default', weight: 'thin' })
    expect(isClockFormat('12')).toBe(true)
    expect(isClockFace('stacked')).toBe(true)
    expect(isClockSize('medium')).toBe(true)
    expect(isClockFont('serif')).toBe(true)
    expect(isClockFont('comic')).toBe(false)
    expect(isClockWeight('bold')).toBe(true)
    expect(isClockWeight('heavy')).toBe(false)
  })
})

describe('clockText', () => {
  const at = (h: number, m: number, s = 0) => new Date(2026, 9, 23, h, m, s)

  it('reads 24 hours with a leading zero, and 12 hours with 上午 or 下午', () => {
    expect(clockText(at(9, 5), CLOCK_DEFAULT)).toEqual({ time: '09:05' })
    expect(clockText(at(21, 5), CLOCK_DEFAULT)).toEqual({ time: '21:05' })
    expect(clockText(at(9, 5), { ...CLOCK_DEFAULT, format: '12' })).toEqual({ time: '9:05', suffix: '上午' })
    expect(clockText(at(21, 5), { ...CLOCK_DEFAULT, format: '12' })).toEqual({ time: '9:05', suffix: '下午' })
    // Midnight and noon are 12, not 0.
    expect(clockText(at(0, 0), { ...CLOCK_DEFAULT, format: '12' })).toEqual({ time: '12:00', suffix: '上午' })
    expect(clockText(at(12, 0), { ...CLOCK_DEFAULT, format: '12' })).toEqual({ time: '12:00', suffix: '下午' })
  })

  it('shows seconds only when asked, and ticks every second then', () => {
    expect(clockText(at(9, 5, 7), CLOCK_DEFAULT)).toEqual({ time: '09:05' })
    expect(clockText(at(9, 5, 7), { ...CLOCK_DEFAULT, seconds: true })).toEqual({ time: '09:05:07' })
    expect(clockTickMs(CLOCK_DEFAULT)).toBe(60_000)
    expect(clockTickMs({ ...CLOCK_DEFAULT, seconds: true })).toBe(1_000)
  })
})
