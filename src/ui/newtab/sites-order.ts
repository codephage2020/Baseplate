// Where a drag on the sites row puts a tile. The user's own sites come first,
// in the order they put them; the browser's most visited follow. So a drag
// either rearranges the user's own, or takes one of the browser's into them —
// dropped on another of the user's, it lands where that one is; dropped on the
// browser's, it joins the end. Kept out of the component so it can be checked.
import { DEFAULT_SITES, type Site } from '../../shared/newtab'

/** The drawer and its preview share the same order and hidden-site rules. */
export function visibleSites(custom: readonly Site[], hidden: readonly string[]): Site[] {
  const customUrls = new Set(custom.map((site) => site.url))
  return [...custom, ...DEFAULT_SITES.filter((site) => !hidden.includes(site.url) && !customUrls.has(site.url))]
}

export function reorderSites(custom: readonly Site[], from: Site, to: Site): Site[] {
  const target = custom.findIndex((site) => site.url === to.url)
  const mine = custom.findIndex((site) => site.url === from.url)
  if (mine !== -1) {
    const next = [...custom]
    const [moved] = next.splice(mine, 1)
    next.splice(target === -1 ? next.length : target, 0, moved)
    return next
  }
  const next = [...custom]
  next.splice(target === -1 ? next.length : target, 0, from)
  return next
}
