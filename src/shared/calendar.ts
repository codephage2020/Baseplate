// The Chinese date the clock sets beside its greeting: the one fact a phone's
// calendar will not give. Nothing is fetched and nothing is made up — it comes
// from the runtime's own Chinese calendar, and a runtime that cannot say it
// gets no line rather than a guess at one.

const CHINESE = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' })

/** The day's own name in the Chinese calendar: 初一 … 二十 … 三十. */
const LUNAR_DAYS = [
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
]

/**
 * The lunar date, without the 农历 word in front of it: "九月十九". Null when
 * this runtime cannot say it, or says something that is not a month and a day
 * — the clock then shows the day it does know.
 */
export function lunarDate(now: Date): string | null {
  try {
    const parts = CHINESE.formatToParts(now)
    const month = parts.find((part) => part.type === 'month')?.value ?? ''
    const day = (parts.find((part) => part.type === 'day')?.value ?? '').trim()
    if (!month) return null
    const counted = Number(day)
    if (Number.isInteger(counted) && counted >= 1 && counted <= LUNAR_DAYS.length) return `${month}${LUNAR_DAYS[counted - 1]}`
    // A runtime that names the day in Han characters already: take its word.
    return /^[一-龥]{1,3}$/.test(day) ? `${month}${day}` : null
  } catch {
    return null
  }
}
