// The readings src/shared/pinyin.ts matches with, from pinyin-pro (MIT,
// ~300 KB): imported the first time pinyin or a Han word is typed, not with
// every new tab. And the pages to match them against: the browser's own
// search reads only what is written, so "cx" never finds 潮汐 there.
import { browser } from 'wxt/browser'
import { hasHan, pageMatcher, pinyinOf, type Readings } from '../../src/shared/pinyin'

let loading: Promise<Readings> | null = null

export function loadReadings(): Promise<Readings> {
  loading ??= import('pinyin-pro').then(
    ({ polyphonic }) => {
      const known = new Map<string, readonly string[]>()
      return (char) => {
        let readings = known.get(char)
        if (!readings) {
          const [found = []] = hasHan(char) ? polyphonic(char, { toneType: 'none', type: 'array', v: true }) : []
          // ü is typed as v by most, as u by some ("lv", "lu" for 绿).
          const spelled = found.map((reading) => reading.toLowerCase()).filter((reading) => /^[a-z]+$/.test(reading))
          readings = [...new Set(spelled.flatMap((reading) => (reading.includes('v') ? [reading, reading.replace(/v/g, 'u')] : [reading])))]
          known.set(char, readings)
        }
        return readings
      }
    },
    (err) => {
      loading = null
      throw err
    },
  )
  return loading
}

/** The recent history scanned, as Lumno does: older pages are rarely what is meant. */
const HISTORY_SCAN = 5000
/** The pages are read again after this long: a new tab can stay open. */
const POOL_TTL_MS = 60_000

interface Page {
  title: string
  url: string
}

let pools: { bookmarks?: { at: number; pages: Promise<Page[]> }; history?: { at: number; pages: Promise<Page[]> } } = {}

function flatten(nodes: readonly { title?: string; url?: string; children?: unknown[] }[]): Page[] {
  return nodes.flatMap((node) => [
    ...(node.url ? [{ title: node.title ?? '', url: node.url }] : []),
    ...flatten((node.children ?? []) as typeof nodes),
  ])
}

function pool(kind: 'bookmarks' | 'history', now: number): Promise<Page[]> {
  const kept = pools[kind]
  if (kept && now - kept.at < POOL_TTL_MS) return kept.pages
  const pages =
    kind === 'bookmarks'
      ? browser.bookmarks.getTree().then(flatten)
      : browser.history
          .search({ text: '', startTime: 0, maxResults: HISTORY_SCAN })
          .then((items) => items.flatMap((item) => (item.url ? [{ title: item.title ?? '', url: item.url }] : [])))
  pools[kind] = { at: now, pages: pages.catch(() => []) }
  return pools[kind].pages
}

/** Bookmarks and history that pinyin or a Han word finds, and the browser's own search doesn't. */
export async function pinyinPlaces(
  text: string,
  want: { bookmarks: boolean; history: boolean },
  now = Date.now(),
): Promise<{ bookmarks: Page[]; history: Page[] }> {
  const readings = await loadReadings()
  const matches = pageMatcher(text, readings)
  // Letters can only spell a title with Han in it; a Han word, any host.
  const letters = pinyinOf(text) !== null
  const found = async (kind: 'bookmarks' | 'history') =>
    (await pool(kind, now)).filter((page) => (!letters || hasHan(page.title)) && matches(page.title, page.url))
  const [bookmarks, history] = await Promise.all([
    want.bookmarks ? found('bookmarks') : [],
    want.history ? found('history') : [],
  ])
  return { bookmarks, history }
}

/** For tests: forget the pages read. */
export function forgetPools(): void {
  pools = {}
}
