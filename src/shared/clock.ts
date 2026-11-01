// How the new tab's clock reads: 24 or 12 hours, seconds or not, one of two
// faces, how large, and in what face and weight of type. The page
// (newtab/Clock.tsx) draws with these; the checks and Settings read them as
// data.

export type ClockFormat = '24' | '12'
/** `plain` is the time as the interface's own type; `stacked` puts the digits
 * one over the other, as a column of numbers. */
export type ClockFace = 'plain' | 'stacked'
export type ClockSize = 'xsmall' | 'small' | 'medium' | 'large' | 'xlarge'
/** Which family the digits are set in: the interface's own sans as made, or a
 *  serif or a mono — the system's stacks, nothing fetched. */
export type ClockFont = 'default' | 'serif' | 'mono'
export type ClockWeight = 'thin' | 'regular' | 'bold'

export interface ClockPrefs {
  format: ClockFormat
  seconds: boolean
  face: ClockFace
  size: ClockSize
  font: ClockFont
  weight: ClockWeight
}

export const CLOCK_DEFAULT: ClockPrefs = { format: '24', seconds: false, face: 'plain', size: 'medium', font: 'default', weight: 'thin' }

export const CLOCK_FORMATS: { id: ClockFormat; label: string }[] = [
  { id: '24', label: '24 小时' },
  { id: '12', label: '12 小时' },
]

export const CLOCK_FACES: { id: ClockFace; label: string; hint: string }[] = [
  { id: 'plain', label: '横排', hint: '12:30 一行' },
  { id: 'stacked', label: '竖排', hint: '时和分上下排开，各占一行' },
]

/**
 * The clock's five sizes, in px: the type scale's clock step is the middle
 * one (76), so the others are that step's neighbours rather than new sizes.
 */
export const CLOCK_SIZES: { id: ClockSize; label: string; px: number }[] = [
  { id: 'xsmall', label: '最小', px: 40 },
  { id: 'small', label: '小', px: 56 },
  { id: 'medium', label: '中', px: 76 },
  { id: 'large', label: '大', px: 104 },
  { id: 'xlarge', label: '最大', px: 132 },
]

export const CLOCK_FONTS: { id: ClockFont; label: string; hint: string }[] = [
  { id: 'default', label: '默认', hint: '界面自己的字体' },
  { id: 'serif', label: '衬线', hint: '衬线数字' },
  { id: 'mono', label: '等宽', hint: '等宽数字' },
]

/** The digits' weight, by name. 细 is the clock as made: at this size a thin
 *  face reads as air, and the water shows through the gaps. */
export const CLOCK_WEIGHTS: { id: ClockWeight; label: string; weight: number }[] = [
  { id: 'thin', label: '细', weight: 200 },
  { id: 'regular', label: '常规', weight: 400 },
  { id: 'bold', label: '粗', weight: 700 },
]

export function isClockFormat(value: unknown): value is ClockFormat {
  return value === '24' || value === '12'
}

export function isClockFace(value: unknown): value is ClockFace {
  return value === 'plain' || value === 'stacked'
}

export function isClockSize(value: unknown): value is ClockSize {
  return ['xsmall', 'small', 'medium', 'large', 'xlarge'].includes(value as ClockSize)
}

export function isClockFont(value: unknown): value is ClockFont {
  return value === 'default' || value === 'serif' || value === 'mono'
}

export function isClockWeight(value: unknown): value is ClockWeight {
  return value === 'thin' || value === 'regular' || value === 'bold'
}

/** Saved clock settings, each one missing or broken as made. */
export function readClockPrefs(value: unknown): ClockPrefs {
  const saved = (value ?? {}) as Partial<Record<keyof ClockPrefs, unknown>>
  return {
    format: isClockFormat(saved.format) ? saved.format : CLOCK_DEFAULT.format,
    seconds: saved.seconds === true,
    face: isClockFace(saved.face) ? saved.face : CLOCK_DEFAULT.face,
    size: isClockSize(saved.size) ? saved.size : CLOCK_DEFAULT.size,
    font: isClockFont(saved.font) ? saved.font : CLOCK_DEFAULT.font,
    weight: isClockWeight(saved.weight) ? saved.weight : CLOCK_DEFAULT.weight,
  }
}

/** The time as the settings read it: "9:05", "09:05", "9:05:07" or "下午 9:05". */
export function clockText(now: Date, prefs: ClockPrefs): { time: string; suffix?: string } {
  const minutes = String(now.getMinutes()).padStart(2, '0')
  const seconds = prefs.seconds ? `:${String(now.getSeconds()).padStart(2, '0')}` : ''
  if (prefs.format === '12') {
    const hour = now.getHours() % 12 || 12
    return { time: `${hour}:${minutes}${seconds}`, suffix: now.getHours() < 12 ? '上午' : '下午' }
  }
  return { time: `${String(now.getHours()).padStart(2, '0')}:${minutes}${seconds}` }
}

/** How often the clock ticks: every second when seconds show, else on the minute. */
export function clockTickMs(prefs: ClockPrefs): number {
  return prefs.seconds ? 1_000 : 60_000
}
