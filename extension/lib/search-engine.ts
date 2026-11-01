// Learning the browser's default search engine (src/shared/search-engines.ts):
// the new tab marks its tab before it searches with chrome.search, and the
// worker, seeing that tab's next address, keeps the engine it belongs to.
import { browser } from 'wxt/browser'
import { engineById, engineOfResult, type SearchEngine } from '../../src/shared/search-engines'

/** A search's landing counts this long after it started; later, the tab is the user's again. */
const PENDING_MS = 10_000

interface Pending {
  tabId: number
  at: number
}

/** The new tab, about to search in its own tab. */
export async function searchStarted(tabId: number, now = Date.now()): Promise<void> {
  await browser.storage.session.set({ searchPending: { tabId, at: now } satisfies Pending })
}

/** The worker, on a tab's new address: the engine, when this is the search just started. */
export async function learnEngine(tabId: number, url: string, now = Date.now()): Promise<void> {
  const { searchPending } = (await browser.storage.session.get('searchPending')) as { searchPending?: Pending }
  if (!searchPending || searchPending.tabId !== tabId) return
  if (now - searchPending.at > PENDING_MS) return void (await browser.storage.session.remove('searchPending'))
  // A redirect on the way (a consent page, a regional host): wait for the next address.
  const engine = engineOfResult(url)
  if (!engine) return
  await browser.storage.local.set({ searchEngine: engine.id })
  await browser.storage.session.remove('searchPending')
}

/** The engine learned so far; null until the first search lands. */
export async function learnedEngine(): Promise<SearchEngine | null> {
  const { searchEngine } = await browser.storage.local.get('searchEngine')
  return engineById(searchEngine)
}
