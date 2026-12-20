// window.newtab: what the new tab page asks of the browser itself, apart
// from the chats. Context reads go through the worker shared with the page bar.
import Dexie, { type Table } from 'dexie'
import { browser } from 'wxt/browser'
import { call } from './api'
import { backupOf, parseBackup, settingsFrom } from './backup'
import { loadReadings, pinyinPlaces } from './pinyin'
import { learnedEngine, searchStarted } from './search-engine'
import { readSettings, updateSettings } from './settings'
import { base64 } from '../../src/shared/files'
import { FAVICON_SERVICES } from '../../src/shared/favicon-services'
import type { ContextBlock, ContextSource, PanelFailure } from '../../src/shared/ipc'
import { recordPick, sourcesOf, suggestable, type BoxPicks } from '../../src/shared/box-query'
import { engineById } from '../../src/shared/search-engines'
import { wantsReadings } from '../../src/shared/pinyin'
import { readClockPrefs } from '../../src/shared/clock'
import { readLocalPrefs, savePrefs } from './synced-prefs'
import { isThemeChoice } from '../../src/shared/appearance'
import {
  DEFAULT_PREFS,
  isBackdropChoice,
  isBookmarksView,
  readSiteRow,
  readRows,
  isLayoutId,
  readBlobPalette,
  readOceanPrefs,
  readSearchEngine,
  type BookmarkNode,
  type PictureChoice,
  type EngineSuggestions,
  type NewTabApi,
  type PanelReply,
  type NewTabPrefs,
  type OpenTab,
  type Places,
  type Site,
} from '../../src/shared/newtab'
import { bingPictureUrl, dayKey, readPictureChoice } from '../../src/shared/pictures'

/** Enough of each for the box's eight rows, after open tabs take their share. */
const PLACE_LIMIT = 8

// Site editors require focus to submit. Bring the initiating extension tab
// back once the real pages have accepted the question.
async function returnToStage() {
  const tab = await browser.tabs.getCurrent().catch(() => undefined)
  if (tab?.id === undefined) return
  await browser.tabs.update(tab.id, { active: true }).catch(() => {})
  await browser.windows.update(tab.windowId, { focused: true }).catch(() => {})
}

/** A page the box can open, once each: not a folder, a bookmarklet or a browser page. */
function webPages(items: readonly { title?: string; url?: string }[]): Site[] {
  const seen = new Set<string>()
  return items
    .flatMap((item) => {
      if (!item.url || !/^https?:/i.test(item.url) || seen.has(item.url)) return []
      seen.add(item.url)
      return [{ title: item.title || item.url, url: item.url }]
    })
    .slice(0, PLACE_LIMIT)
}

/**
 * The new tab's pictures: too big for storage.local, so IndexedDB. `background`
 * is the one shown, and the library keeps the ones the user kept, by id.
 */
class Pictures extends Dexie {
  files!: Table<{ id: string; blob: Blob }, string>
  constructor() {
    super('baseplate-newtab')
    this.version(1).stores({ files: 'id' })
  }
}

/** Bing answers its picture of the day here, with a JSON whose first image's url is it. */
const BING = 'https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN'
/** Of the library, this many kept pictures: a few megabytes each, all in IndexedDB. */
const LIBRARY_LIMIT = 12

/** What the favicon services answered for a host, remembered for the rest of
 *  the browser session: a data URL, or null when none of them had it. */
const sessionFavicons = new Map<string, string | null>()
/** A host already being asked, so a second tile waits for the first's answer. */
const askingFavicons = new Map<string, Promise<string | null>>()

/** The services' icon for a page, once per session per size: the answer is
 *  remembered in this page and in storage.session, so a service is asked
 *  once however many tiles show the host — and a host none of them had is
 *  not asked again this session. */
async function serviceFavicon(url: string, size: number): Promise<string | null> {
  let host: string
  try {
    host = new URL(url).hostname
  } catch {
    return null
  }
  const key = `favicon:${host}:${size}`
  const cache = await browser.storage.session.get(key)
  const cached = key in cache ? ((cache[key] as string | null) ?? null) : sessionFavicons.get(key)
  if (cached !== undefined) return cached
  const asking = askingFavicons.get(key)
  if (asking) return asking
  const ask = (async () => {
    for (const service of FAVICON_SERVICES) {
      try {
        // Nothing of the user's goes with it: no cookies, no referrer.
        const reply = await fetch(service.icon(host, size), { credentials: 'omit', referrerPolicy: 'no-referrer' })
        if (!reply.ok) continue
        const blob = await reply.blob()
        if (!blob.type.startsWith('image/') || !blob.size) continue
        return `data:${blob.type};base64,${base64(new Uint8Array(await blob.arrayBuffer()))}`
      } catch {
        // The next service may answer.
      }
    }
    return null
  })()
  askingFavicons.set(key, ask)
  const answered = await ask.finally(() => askingFavicons.delete(key))
  sessionFavicons.set(key, answered)
  await browser.storage.session.set({ [key]: answered }).catch(() => {})
  return answered
}

/** Fetches a picture's bytes, without cookies or a referrer. */
/**
 * What fetched the picture in `background`: `bing:<day>` or `link:<url>`. An
 * upload or a library pick put there clears it, so going back to Bing or a
 * link fetches again rather than showing what the user put there instead.
 */
const PICTURE_FROM = 'pictureFrom'

async function fetchedPicture(url: string): Promise<Blob> {
  const reply = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (!reply.ok) throw new Error(`取图片失败：${reply.status}`)
  const blob = await reply.blob()
  if (!blob.type.startsWith('image/')) throw new Error('这个地址给的不是图片')
  return blob
}

async function readPrefs(pictures: Pictures): Promise<NewTabPrefs> {
  // This machine's copy, with the browser account's filling in what is new here.
  const saved = await readLocalPrefs()
  // Before backdrop existed, an uploaded picture always won; keep it so.
  const backdrop = isBackdropChoice(saved.backdrop)
    ? saved.backdrop
    : (await pictures.files.get('background'))
      ? 'picture'
      : DEFAULT_PREFS.backdrop
  return {
    // Named rather than spread: a switch an older version saved is not read
    // back into the prefs the page gets.
    widgets: {
      clock: saved.widgets?.clock !== false,
    },
    // The rows under the box: an older save has switches instead (显示什么's
    // 常用网站, 书签's 不显示), and they are read through.
    rows: readRows(saved.rows, {
      sites: (saved as { widgets?: { sites?: boolean } }).widgets?.sites === false ? false : undefined,
      bookmarks: isBookmarksView(saved.bookmarks) ? saved.bookmarks !== 'off' : undefined,
    }),
    box: { ...DEFAULT_PREFS.box, ...saved.box },
    searchEngine: readSearchEngine(saved.searchEngine),
    hiddenSites: Array.isArray(saved.hiddenSites) ? saved.hiddenSites : [],
    sidebarWidth: typeof saved.sidebarWidth === 'number' ? saved.sidebarWidth : DEFAULT_PREFS.sidebarWidth,
    theme: isThemeChoice(saved.theme) ? saved.theme : DEFAULT_PREFS.theme,
    backdrop,
    blobPalette: readBlobPalette(saved.blobPalette),
    ocean: readOceanPrefs(saved.ocean),
    layout: isLayoutId(saved.layout) ? saved.layout : DEFAULT_PREFS.layout,
    clock: readClockPrefs(saved.clock),
    siteRow: readSiteRow(saved.siteRow),
    bookmarks: isBookmarksView(saved.bookmarks) ? saved.bookmarks : DEFAULT_PREFS.bookmarks,
    picture: readPictureChoice(saved.picture),
    aiTools: saved.aiTools !== false,
    dayLine: saved.dayLine === true,
    scopes: Array.isArray(saved.scopes) ? saved.scopes.filter((source) => source && typeof source.key === 'string') : [],
    customSites: (Array.isArray(saved.customSites) ? saved.customSites : []).filter(
      (site): site is Site => typeof site?.url === 'string' && typeof site?.title === 'string',
    ),
  }
}

export function createNewTabApi(): NewTabApi {
  const pictures = new Pictures()
  let backgroundUrl: string | null = null

  return {
    prefs: () => readPrefs(pictures),

    async setPrefs(change) {
      // The small choices go to the browser account as well; the rest stay here.
      await savePrefs(change)
      return readPrefs(pictures)
    },

    async topSites(): Promise<Site[]> {
      const sites = await browser.topSites.get()
      return sites.map((s) => ({ title: s.title || new URL(s.url).hostname, url: s.url }))
    },

    /** The history row: the newest pages, one tile per site, web pages only. */
    async recentHistory(): Promise<Site[]> {
      const items = await browser.history.search({ text: '', startTime: 0, maxResults: 60 })
      const seen = new Set<string>()
      const out: Site[] = []
      for (const item of items) {
        if (!item.url || !/^https?:/i.test(item.url) || seen.has(new URL(item.url).origin)) continue
        seen.add(new URL(item.url).origin)
        out.push({ title: item.title || item.url, url: item.url })
        if (out.length >= PLACE_LIMIT) break
      }
      return out
    },

    // The _favicon path isn't one of the extension's own files, which getURL's types list.
    favicon: (url, size = 64) => `${location.origin}/_favicon/?pageUrl=${encodeURIComponent(url)}&size=${size}`,

    // Asked only after the browser's own favicon cache was found without the page.
    faviconOnline: (url, size = 64) => serviceFavicon(url, size),

    search(text) {
      void (async () => {
        // An engine the user named answers directly. The browser's own is not
        // said by Chrome, so the tab is marked first and the engine learned
        // from where this search lands (extension/lib/search-engine.ts).
        const chosen = engineById((await readPrefs(pictures)).searchEngine)
        if (chosen) return location.assign(chosen.search(text))
        const tab = await browser.tabs.getCurrent().catch(() => undefined)
        if (tab?.id !== undefined) await searchStarted(tab.id).catch(() => {})
        await browser.search.query({ text, disposition: 'CURRENT_TAB' })
      })()
    },

    open(url, newTab = false) {
      if (newTab) window.open(url, '_blank', 'noopener,noreferrer')
      else location.assign(url)
    },

    async bookmarkTree() {
      const tree = await browser.bookmarks.getTree()
      // The root holds one "其他书签" and the bar; both are offered as they are,
      // and a page that is not a web page is left out.
      const node = (item: { id: string; title?: string; url?: string; children?: unknown[] }): BookmarkNode | null => {
        if (item.url) return /^https?:/i.test(item.url) ? { id: item.id, title: item.title || item.url, url: item.url } : null
        const children = (item.children ?? []).flatMap((child) => node(child as Parameters<typeof node>[0]) ?? [])
        return children.length ? { id: item.id, title: item.title || '', children } : null
      }
      // The root itself is not a folder to show: its children (the bar's and the
      // "其他书签" tree) are.
      return tree.flatMap((root) => (root.children ?? []).flatMap((child) => node(child) ?? []))
    },

    async readPage(tab) {
      const text = await browser.tabs.sendMessage(tab.id, { kind: 'read-page', url: tab.url }, { frameId: 0 })
      if (typeof text !== 'string' || !text.trim()) throw new Error('没有可读的正文')
      return text
    },

    async openTabs() {
      const tabs = await browser.tabs.query({})
      return tabs.flatMap((tab) =>
        typeof tab.id === 'number' && tab.url ? [{ id: tab.id, title: tab.title || tab.url, url: tab.url }] : [],
      )
    },

    async places(text, want = { bookmarks: true, history: true }): Promise<Places> {
      const query = text.trim()
      if (!query) return { bookmarks: [], history: [] }
      const [bookmarks, history, spelled] = await Promise.all([
        want.bookmarks ? browser.bookmarks.search(query) : [],
        // From the first visit on: left out, the start is a day ago.
        want.history ? browser.history.search({ text: query, startTime: 0, maxResults: PLACE_LIMIT * 2 }) : [],
        // What the browser's search can't find: after what it does.
        wantsReadings(query)
          ? pinyinPlaces(query, want).catch(() => ({ bookmarks: [], history: [] }))
          : { bookmarks: [], history: [] },
      ])
      return { bookmarks: webPages([...bookmarks, ...spelled.bookmarks]), history: webPages([...history, ...spelled.history]) }
    },

    readings: loadReadings,
    context: {
      list: () => call('listContexts') as Promise<ContextSource[]>,
      read: pages => call('harvest', pages) as Promise<ContextBlock[]>,
    },

    async searchSources() {
      return sourcesOf((await readPrefs(pictures)).scopes)
    },

    async boxPicks() {
      const { boxPicks } = await browser.storage.local.get('boxPicks')
      return boxPicks && typeof boxPicks === 'object' ? (boxPicks as BoxPicks) : {}
    },

    async pickRow(text, url) {
      const { boxPicks } = await browser.storage.local.get('boxPicks')
      const picks = boxPicks && typeof boxPicks === 'object' ? (boxPicks as BoxPicks) : {}
      await browser.storage.local.set({ boxPicks: recordPick(picks, text, url) })
    },

    async suggestions(text, signal): Promise<EngineSuggestions> {
      // The engine the user named, else the browser's own as learned.
      const engine = engineById((await readPrefs(pictures)).searchEngine) ?? (await learnedEngine())
      const query = text.trim()
      if (!engine || !suggestable(query)) return { engine: engine?.name ?? '', queries: [] }
      const reply = await fetch(engine.suggest(query), { credentials: 'omit', referrerPolicy: 'no-referrer', signal })
      if (!reply.ok) return { engine: engine.name, queries: [] }
      return { engine: engine.name, queries: engine.read(await reply.json()) }
    },

    async switchTab(id) {
      const tab = await browser.tabs.update(id, { active: true })
      // After the tab is active: focusing the window first drops the activation.
      if (tab?.windowId !== undefined) await browser.windows.update(tab.windowId, { focused: true })
    },

    async background() {
      const row = await pictures.files.get('background')
      if (backgroundUrl) URL.revokeObjectURL(backgroundUrl)
      backgroundUrl = row ? URL.createObjectURL(row.blob) : null
      return backgroundUrl
    },

    async setBackground(file) {
      if (file) await pictures.files.put({ id: 'background', blob: file })
      else await pictures.files.delete('background')
      await browser.storage.local.remove(PICTURE_FROM)
      // Choosing or removing the picture chooses the backdrop with it.
      const { newtab } = await browser.storage.local.get('newtab')
      const prefs = (newtab ?? {}) as Partial<NewTabPrefs>
      const backdrop = file ? 'picture' : prefs.backdrop === 'picture' ? DEFAULT_PREFS.backdrop : undefined
      if (backdrop) await browser.storage.local.set({ newtab: { ...prefs, backdrop } })
    },

    /**
     * The picture the prefs ask for, fetched (once a day for Bing, once for a
     * link) into `background`, which is what the page shows. Returns what was
     * put there, or null when the source has nothing to give.
     */
    async refreshPicture() {
      const choice = readPictureChoice((await readPrefs(pictures)).picture)
      /** Whether `background` already holds what `from` would fetch. */
      const shown = async (from: string) =>
        (await browser.storage.local.get(PICTURE_FROM))[PICTURE_FROM] === from && !!(await pictures.files.get('background'))
      const put = async (blob: Blob, from: string) => {
        await pictures.files.put({ id: 'background', blob })
        await browser.storage.local.set({ [PICTURE_FROM]: from })
      }
      if (choice.source === 'bing') {
        const from = `bing:${dayKey(new Date())}`
        if (await shown(from)) return { ok: true, fetched: false }
        try {
          const reply = await fetch(BING, { credentials: 'omit', referrerPolicy: 'no-referrer' })
          const url = reply.ok ? bingPictureUrl(await reply.json()) : null
          if (!url) throw new Error('必应没有给出今天的图')
          await put(await fetchedPicture(url), from)
          return { ok: true, fetched: true }
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) }
        }
      }
      if (choice.source === 'link') {
        const link = choice.link
        if (!link) return { ok: false, error: '还没有填写图片链接' }
        if (await shown(`link:${link}`)) return { ok: true, fetched: false }
        try {
          await put(await fetchedPicture(link), `link:${link}`)
          return { ok: true, fetched: true }
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) }
        }
      }
      // An upload is already in `background`; the library's is taken from it.
      return { ok: true, fetched: false }
    },

    /** The library: the kept pictures, newest first. */
    async pictureLibrary() {
      const rows = (await pictures.files.toArray()).filter((row) => row.id.startsWith('library:'))
      return rows.flatMap((row) => {
        const [id, at, ...rest] = row.id.split(':')
        if (id !== 'library' || !at) return []
        return [{ id: row.id, at: Number(at), title: rest.join(':') || '背景图片', blob: row.blob }]
      }).sort((a, b) => b.at - a.at)
    },

    /** Keeps the picture shown as one of the library's, and says which. */
    async keepPicture(title) {
      const row = await pictures.files.get('background')
      if (!row) throw new Error('现在没有图片可以留下')
      const at = Date.now()
      const id = `library:${at}:${(title || '图片').replace(/:/g, ' ').slice(0, 40)}`
      await pictures.files.put({ id, blob: row.blob })
      // The oldest go first: the library is a few pictures, not a disk.
      const kept = (await pictures.files.toArray()).filter((item) => item.id.startsWith('library:')).sort()
      for (const old of kept.slice(0, Math.max(0, kept.length - LIBRARY_LIMIT))) await pictures.files.delete(old.id)
      return id
    },

    /** Shows one of the library's pictures, and remembers that it is the one. */
    async usePicture(id) {
      const row = await pictures.files.get(id)
      if (!row) throw new Error('这张图已经不在了')
      await pictures.files.put({ id: 'background', blob: row.blob })
      await browser.storage.local.remove(PICTURE_FROM)
      const { newtab } = await browser.storage.local.get('newtab')
      const prefs = (newtab ?? {}) as Partial<NewTabPrefs>
      await browser.storage.local.set({ newtab: { ...prefs, backdrop: 'picture', picture: { ...readPictureChoice(prefs.picture), source: 'library' } } })
    },

    async removePicture(id) {
      await pictures.files.delete(id)
    },

    async askInSite(start) {
      const sent = await call('askInSite', {
        ...start,
        // Storage and messages hold JSON: the files' bytes go as base64.
        ...(start.attachments ? { attachments: start.attachments.map((a) => ({ ...a, data: base64(a.data) })) } : {}),
      }) as boolean
      if (sent && start.roundId) await returnToStage()
      return sent
    },

    panelReplies: id => call('panelReplies', id) as Promise<PanelReply[]>,
    async reviewPanels(id, judge) {
      const status = await call('reviewPanels', id, judge) as string
      if (status.startsWith('已发送')) await returnToStage()
      return status
    },

    async askInPanels(request) {
      // The screen this window is on is the one the panels are tiled over.
      const window = await browser.windows.getCurrent().catch(() => undefined)
      const failed = await call('askInPanels', {
        ...request,
        ...(window?.id !== undefined ? { windowId: window.id } : {}),
        // Storage and messages hold JSON: the files' bytes go as base64.
        ...(request.attachments ? { attachments: request.attachments.map((a) => ({ ...a, data: base64(a.data) })) } : {}),
      }) as PanelFailure[]
      if (!failed.length && request.roundId) await returnToStage()
      return failed
    },

    answeredOnSite: (platforms) => call('answeredOnSite', platforms) as Promise<boolean>,

    version: async () => browser.runtime.getManifest().version,

    async commandShortcut() {
      const commands = await browser.commands.getAll()
      return commands.find((command) => command.name === 'open-command-bar')?.shortcut || null
    },

    openShortcutsPage() {
      void browser.tabs.create({ url: 'chrome://extensions/shortcuts' })
    },

    openOptionsPage() {
      void browser.runtime.openOptionsPage()
    },

    async platformPrefs() {
      const { order, disabled, relayOnSite } = await readSettings()
      return { order, disabled, relayOnSite }
    },

    async setPlatformPrefs(change) {
      // The last platform on stays on: a new tab with nothing to ask is no use.
      const next = await updateSettings((s) => {
        Object.assign(s, change)
        if (s.order.every((id) => s.disabled.includes(id))) s.disabled = s.disabled.slice(1)
      })
      const { order, disabled, relayOnSite } = next
      return { order, disabled, relayOnSite }
    },

    async exportBackup() {
      const [prefs, settings] = await Promise.all([readPrefs(pictures), readSettings()])
      const backup = backupOf(prefs, settings)
      return new Blob([JSON.stringify(backup)], { type: 'application/json' })
    },

    async importBackup(file) {
      const data = parseBackup(await file.text())
      // The worker hears the new settings and tells every open page.
      await browser.storage.local.set({ settings: settingsFrom(data) })
      await readSettings()
      // The picture isn't in the file: without one here, the backdrop is the default.
      const prefs: Partial<NewTabPrefs> = { ...data.prefs }
      if (prefs.backdrop === 'picture' && !(await pictures.files.get('background'))) delete prefs.backdrop
      // Through the same save the page uses: the small choices go to the account too.
      await savePrefs(prefs)
    },
  }
}
