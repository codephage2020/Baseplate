// A site added from the browser rather than the new tab: 添加到常用网站 on a
// page's right-click menu. It goes where the page keeps its own sites, first,
// once (a second add of the same address changes nothing).
import { browser } from 'wxt/browser'
import type { NewTabPrefs, Site } from '../../src/shared/newtab'

/** The sites the new tab keeps of the user's own, as stored. */
export function sitesOf(newtab: unknown): Site[] {
  const prefs = (newtab ?? {}) as Partial<NewTabPrefs>
  return Array.isArray(prefs.customSites) ? prefs.customSites.filter((site) => site && typeof site.url === 'string') : []
}

/** `sites` with `site` first, unless it is already there (by address). */
export function withSite(sites: readonly Site[], site: Site): Site[] {
  return sites.some((kept) => kept.url === site.url) ? [...sites] : [site, ...sites]
}

/** Adds a site to the new tab's own list; true when it was new. */
export async function addSite(site: Site): Promise<boolean> {
  const { newtab } = await browser.storage.local.get('newtab')
  const sites = sitesOf(newtab)
  if (sites.some((kept) => kept.url === site.url)) return false
  await browser.storage.local.set({ newtab: { ...((newtab ?? {}) as Partial<NewTabPrefs>), customSites: withSite(sites, site) } })
  return true
}

/** The site a right-click means: the link's address, else the page's; null for a browser page. */
export function siteFromMenu(info: { linkUrl?: string; pageUrl?: string }, title: string | undefined): Site | null {
  const url = info.linkUrl ?? info.pageUrl
  if (!url || !/^https?:/i.test(url)) return null
  let name = title?.trim()
  if (!name) {
    try {
      name = new URL(url).hostname.replace(/^www\./, '')
    } catch {
      name = url
    }
  }
  return { title: name, url }
}
