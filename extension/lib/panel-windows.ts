// The panel windows: one real popup per platform, tiled, reused by the next
// question. Nothing is embedded: each panel is the site's own page.
import { browser } from 'wxt/browser'
import { platformById, type PlatformId } from '../../src/shared/platforms'
import { tile, within, type Area } from '../../src/shared/panels'
import type { Attachment, AskPanelsRequest, ChatOptions, PanelFailure } from '../../src/shared/ipc'
import type { AdapterHost } from './adapter-host'
import type { Health } from './health'
import { oneAtATime } from './one-at-a-time'
import { askInSite } from './sender'

/** The window each platform's panel is in. storage.session: a suspended worker still finds them. */
const KEY = 'panels'

type Registry = Partial<Record<PlatformId, number>>

/** Where a screen this size would be asked to put its panels, if the browser says nothing. */
const FALLBACK: Area = { left: 0, top: 0, width: 1440, height: 900 }

async function registry(): Promise<Registry> {
  return ((await browser.storage.session.get(KEY))[KEY] as Registry | undefined) ?? {}
}

/** The work area of the screen `windowId` is on, else of the first screen there is. */
export async function areaOf(windowId?: number): Promise<Area> {
  const displays = await browser.system.display.getInfo().catch(() => [])
  if (!displays.length) return FALLBACK
  const window = windowId === undefined ? undefined : await browser.windows.get(windowId).catch(() => undefined)
  const middle =
    window?.left !== undefined && window.width !== undefined
      ? { x: window.left + window.width / 2, y: (window.top ?? 0) + (window.height ?? 0) / 2 }
      : undefined
  const display = (middle && displays.find((d) => within(d.bounds, middle))) || displays.find((d) => d.isPrimary) || displays[0]
  return display.workArea
}

/** A panel window's one tab. */
async function tabOf(windowId: number): Promise<number | undefined> {
  const tabs = await browser.tabs.query({ windowId })
  return tabs.find((t) => t.id !== undefined)?.id
}

/** The same page, whatever the hash, the query or a trailing slash. */
function samePage(a: string | undefined, b: string): boolean {
  if (!a) return false
  const bare = (url: string) => url.replace(/[#?].*$/, '').replace(/\/+$/, '')
  return bare(a) === bare(b)
}

/**
 * Sends a tab to `url`, waiting until it has left the page it was on: the old
 * document answers a ping for a moment after the navigation starts. A panel
 * already on its new chat stays there — the question goes into the page it is
 * showing, and nothing the user did in it is thrown away.
 */
async function loadInto(host: AdapterHost, tabId: number, url: string): Promise<void> {
  const before = (await browser.tabs.get(tabId).catch(() => undefined))?.url
  if (!samePage(before, url)) {
    await browser.tabs.update(tabId, { url, active: true })
    const deadline = Date.now() + 5_000
    while (Date.now() < deadline) {
      const tab = await browser.tabs.get(tabId).catch(() => undefined)
      if (!tab || tab.url !== before) break
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  await host.ready(tabId)
}

/**
 * Each platform's panel, in the order asked: the window the platform already
 * has, sent to its new chat and put back in its place, or a popup made there.
 * A window the user closed is made again; one whose platform was not asked
 * for this time is left alone.
 */
async function showPanels(
  host: AdapterHost,
  platforms: readonly PlatformId[],
  area: Area,
): Promise<{ platform: PlatformId; tabId: number }[]> {
  const bounds = tile(platforms.length, area)
  const known = await registry()
  const next: Registry = { ...known }
  const panels: { platform: PlatformId; tabId: number }[] = []

  for (const [index, platform] of platforms.entries()) {
    const place = bounds[index]
    const url = platformById(platform).newChatUrl
    const windowId = next[platform]
    const open = windowId === undefined ? undefined : await browser.windows.get(windowId).catch(() => undefined)
    const tabId = open && windowId !== undefined ? await tabOf(windowId) : undefined
    if (open && windowId !== undefined && tabId !== undefined) {
      await browser.windows.update(windowId, place).catch(() => {})
      await loadInto(host, tabId, url)
      panels.push({ platform, tabId })
      continue
    }
    const created = await browser.windows.create({ type: 'popup', url, focused: true, ...place })
    const id = created?.id
    const tab = id === undefined ? undefined : await tabOf(id)
    if (id === undefined || tab === undefined) throw new Error('窗口没有打开')
    next[platform] = id
    await host.ready(tab)
    panels.push({ platform, tabId: tab })
  }

  await browser.storage.session.set({ [KEY]: next }).catch(() => {})
  return panels
}

/**
 * One question, several platforms: a tiled window each, its new chat open,
 * the question typed into its own composer and sent. Answers stay on the
 * sites. What each platform did with it is reported, so a page that would not
 * take it is named rather than silently missed.
 */
export async function askInPanels(
  host: AdapterHost,
  {
    windowId,
    platforms,
    text,
    options,
    attachments = [],
  }: AskPanelsRequest & { attachments?: Attachment[] },
  health?: Health,
): Promise<PanelFailure[]> {
  // Two questions in quick succession would each see the same windows and
  // make a set of their own; the second waits for the first to settle.
  return oneAtATime('panels', async () => {
    const panels = await showPanels(host, platforms, await areaOf(windowId))
    const failed: PanelFailure[] = []
    let firstFailed: number | undefined
    for (const { platform, tabId } of panels) {
      try {
        const tab = await browser.tabs.get(tabId)
        if (tab.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true }).catch(() => {})
        await askInSite(host, platform, text, { options: options?.[platform] as ChatOptions | undefined, attachments, tabId, health })
      } catch (err) {
        failed.push({ platform, error: err instanceof Error ? err.message : String(err) })
        // The panels after this one are about to be brought forward: the one
        // that would not take the question comes back in front, so the user
        // sees what to fix rather than a page that worked.
        const failedWindow = await browser.tabs.get(tabId).then((t) => t.windowId).catch(() => undefined)
        if (firstFailed === undefined) firstFailed = failedWindow
      }
    }
    if (firstFailed !== undefined) await browser.windows.update(firstFailed, { focused: true }).catch(() => {})
    return failed
  })
}
