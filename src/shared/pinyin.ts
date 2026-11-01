// Pinyin in the box: letters typed for a Han title, as 全拼 ("chaoxi"),
// 首字母 ("cx") or both mixed ("chaox", "cxi"), and Han typed for an address
// ("百度" for baidu.com). Only the matching is here; the readings come from
// pinyin-pro, loaded the first time they are wanted (extension/lib/pinyin.ts).

/** A Han character's readings, lowercase and toneless (ü as v and as u); none for anything else. */
export type Readings = (char: string) => readonly string[]

const HAN = /\p{Script=Han}/u
/** Most a Han word typed for an address is spelled, every polyphone's way. */
const SPELLING_LIMIT = 16

export function hasHan(text: string): boolean {
  return HAN.test(text)
}

/** Letters that may be pinyin: two or more of a–z, the spaces between left out. */
export function pinyinOf(text: string): string | null {
  const letters = text.trim().toLowerCase().replace(/\s+/g, '')
  return /^[a-z]{2,}$/.test(letters) ? letters : null
}

/** Han typed for an address: two to eight characters, nothing else. */
function hanWord(text: string): string[] | null {
  const chars = [...text.trim()]
  return chars.length >= 2 && chars.length <= 8 && chars.every((char) => HAN.test(char)) ? chars : null
}

/** Text the readings help with, so they are loaded for it. */
export function wantsReadings(text: string): boolean {
  return pinyinOf(text) !== null || hanWord(text) !== null
}

/** A Han word's spellings ("重庆": zhongqing, chongqing), the commoner readings first. */
export function spellingsOf(text: string, readings: Readings): string[] {
  const chars = hanWord(text)
  if (!chars) return []
  let spellings = ['']
  for (const char of chars) {
    const read = readings(char)
    if (read.length === 0) return []
    spellings = spellings.flatMap((start) => read.map((reading) => start + reading)).slice(0, SPELLING_LIMIT)
  }
  return spellings
}

/**
 * Whether `letters` spell a run of `title`: each Han character by a reading,
 * its first letter or its zh/ch/sh, the last one typed only in part; other
 * characters as themselves, spaces skipped.
 */
export function pinyinMatches(title: string, letters: string, readings: Readings): boolean {
  if (!hasHan(title)) return false
  const chars = [...title.toLowerCase()]
  // Positions already walked and found not to lead anywhere.
  const dead = new Set<number>()
  const walk = (at: number, typed: number): boolean => {
    if (typed === letters.length) return true
    if (at === chars.length) return false
    const key = at * (letters.length + 1) + typed
    if (dead.has(key)) return false
    const char = chars[at]
    const rest = letters.slice(typed)
    let found = false
    if (HAN.test(char)) {
      found = readings(char).some((reading) => {
        if (reading.startsWith(rest)) return true
        const starts = /^[zcs]h/.test(reading) ? [reading, reading.slice(0, 2), reading[0]] : [reading, reading[0]]
        return starts.some((start) => rest.startsWith(start) && walk(at + 1, typed + start.length))
      })
    } else if (/\s/.test(char)) {
      found = walk(at + 1, typed)
    } else {
      found = char === letters[typed] && walk(at + 1, typed + 1)
    }
    if (!found) dead.add(key)
    return found
  }
  return chars.some((_, start) => walk(start, 0))
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ''
  }
}

/**
 * Whether a page answers the typed text: its title or address holding it as
 * written, or, with readings, its title spelled by the letters or its host
 * by the Han typed.
 */
export function pageMatcher(text: string, readings?: Readings | null): (title: string, url: string) => boolean {
  const query = text.trim().toLowerCase()
  const letters = readings ? pinyinOf(query) : null
  const spellings = readings ? spellingsOf(query, readings) : []
  return (title, url) =>
    title.toLowerCase().includes(query) ||
    url.toLowerCase().includes(query) ||
    (letters !== null && pinyinMatches(title, letters, readings!)) ||
    (spellings.length > 0 && spellings.some((spelling) => hostOf(url).includes(spelling)))
}
