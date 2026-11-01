// The selectors each site's page is driven with, in the extension: the set
// bundled with the build, the latest selectors.json downloaded from GitHub
// (kept in storage.local), and per platform a fallback to an earlier
// revision once the newest is found broken on the live site (kept in
// storage.session: the worker is suspended when idle and forgets).
import { browser } from 'wxt/browser'
import type { PlatformId, SitePlatformId } from '../../src/shared/platforms'
import { SelectorRevisions } from '../../src/shared/selector-revisions'
import { parseSelectorSet, type Selectors } from '../../src/shared/selectors'

/** The latest selectors.json on GitHub; a fix pushed there reaches the extension. */
export const REMOTE_SELECTORS_URL = 'https://raw.githubusercontent.com/codephage2020/Baseplate/main/selectors.json'
const FETCH_TIMEOUT_MS = 10_000

export class SelectorStore {
  private readonly revisions = new SelectorRevisions()
  private readonly loaded: Promise<void>

  constructor() {
    this.loaded = this.load()
  }

  private async load(): Promise<void> {
    try {
      const { selectors } = await browser.storage.local.get('selectors')
      if (typeof selectors === 'string') this.revisions.adopt(parseSelectorSet(JSON.parse(selectors)))
      const { selectorFallbacks } = await browser.storage.session.get('selectorFallbacks')
      if (selectorFallbacks && typeof selectorFallbacks === 'object') {
        this.revisions.restoreFallbacks(selectorFallbacks as Partial<Record<PlatformId, number>>)
      }
    } catch (err) {
      console.warn('[selectors] could not read the saved set:', err instanceof Error ? err.message : err)
    }
  }

  async forPlatform(id: PlatformId): Promise<Selectors> {
    await this.loaded
    // A page's selectors: every platform has a site of its own.
    return this.revisions.current.platforms[id as SitePlatformId]
  }

  async revisionOf(id: PlatformId): Promise<number> {
    await this.loaded
    return this.revisions.revisionOf(id)
  }

  /** The newest earlier revision that differs for this platform, now in use; null when none. */
  async fallBack(id: PlatformId): Promise<number | null> {
    await this.loaded
    const from = this.revisions.revisionOf(id)
    const to = this.revisions.fallBack(id)
    if (to !== null) {
      console.warn(`[selectors] ${id}: revision ${from} failed, using ${to}`)
      await this.saveFallbacks()
    }
    return to
  }

  /** Downloads the latest set; a failure (offline, the repo private) keeps what we have. */
  async refresh(): Promise<void> {
    await this.loaded
    try {
      const response = await fetch(REMOTE_SELECTORS_URL, { cache: 'no-cache', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      await this.adopt(await response.text())
    } catch (err) {
      console.warn('[selectors] remote update unavailable:', err instanceof Error ? err.message : err)
    }
  }

  /** Takes a selectors.json text if it is newer than all known, and keeps it. Returns whether it did. */
  async adopt(text: string): Promise<boolean> {
    await this.loaded
    if (!this.revisions.adopt(parseSelectorSet(JSON.parse(text)))) return false
    await browser.storage.local.set({ selectors: text })
    await this.saveFallbacks()
    return true
  }

  private async saveFallbacks(): Promise<void> {
    await browser.storage.session.set({ selectorFallbacks: this.revisions.fallbacks })
  }
}
