// Which selectors each platform uses: the highest revision known, unless
// that revision was found broken on the live site, in which case the
// platform falls back to the newest earlier one that differs. Storage and
// downloading are extension/lib/selector-store.ts's.
import type { PlatformId, SitePlatformId } from './platforms'
import { BUNDLED_SELECTORS, type SelectorSet } from './selectors'

/** The id as a site platform's: every platform has a site of its own. */
const site = (id: PlatformId) => id as SitePlatformId

export class SelectorRevisions {
  /** Every valid set known, newest first. */
  private known: SelectorSet[] = [BUNDLED_SELECTORS]
  /** A platform's fallback: the revision it uses instead of the newest. */
  private readonly choice = new Map<PlatformId, number>()

  get current(): SelectorSet {
    const newest = this.known[0]
    const platforms = { ...newest.platforms }
    for (const id of this.choice.keys()) platforms[site(id)] = this.setOf(id).platforms[site(id)]
    return { revision: newest.revision, platforms }
  }

  /** The revision a platform's selectors come from now. */
  revisionOf(id: PlatformId): number {
    return this.setOf(id).revision
  }

  /** Each fallen-back platform's revision, to keep across restarts. */
  get fallbacks(): Partial<Record<PlatformId, number>> {
    return Object.fromEntries(this.choice)
  }

  /** Restores fallbacks saved earlier; revisions no longer known are ignored. */
  restoreFallbacks(saved: Partial<Record<PlatformId, number>>): void {
    for (const [id, revision] of Object.entries(saved) as [PlatformId, number][]) {
      if (this.known.some((s) => s.revision === revision)) this.choice.set(id, revision)
    }
  }

  /**
   * The platform's selectors don't match its site: use the newest earlier
   * revision whose selectors for it differ. Returns that revision, or null
   * when there is nothing older to try.
   */
  fallBack(id: PlatformId): number | null {
    const from = this.known.indexOf(this.setOf(id))
    const now = JSON.stringify(this.known[from].platforms[site(id)])
    for (let i = from + 1; i < this.known.length; i++) {
      if (JSON.stringify(this.known[i].platforms[site(id)]) !== now) {
        this.choice.set(id, this.known[i].revision)
        return this.known[i].revision
      }
    }
    return null
  }

  /** Takes `next` if it is newer than all known. Returns whether it did. */
  adopt(next: SelectorSet | null): boolean {
    if (!next || next.revision <= this.known[0].revision) return false
    this.known = [next, ...this.known]
    // A new revision is a new attempt at every platform.
    this.choice.clear()
    return true
  }

  private setOf(id: PlatformId): SelectorSet {
    const revision = this.choice.get(id)
    return (revision !== undefined && this.known.find((s) => s.revision === revision)) || this.known[0]
  }
}
