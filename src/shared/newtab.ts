// The new tab page's own features (the browser extension): frequent sites,
// the clock, a background picture. The page reaches the browser through
// window.newtab (extension/lib/newtab-api.ts).
import type { ThemeChoice } from './appearance'
import type { BoxPicks } from './box-query'
import type { ContextApi, AskPanelsRequest, Attachment, ChatOptions, PanelFailure } from './ipc'
import type { Readings } from './pinyin'
import type { PlatformId } from './platforms'
import { CLOCK_DEFAULT, type ClockPrefs } from './clock'
import { PICTURE_DEFAULT, type PictureChoice } from './pictures'
export type { PictureChoice } from './pictures'
import type { SearchSource } from './search-scopes'
import { engineById, type EngineId } from './search-engines'

export interface Site {
  title: string
  url: string
}

/** A tab the browser has open, as the new tab's box matches it. */
export interface OpenTab {
  id: number
  title: string
  url: string
}

/** Bookmarks and visited pages that match what the box has typed. */
export interface Places {
  bookmarks: Site[]
  history: Site[]
}

/** What the browser's search engine suggests for the box's text. */
export interface EngineSuggestions {
  /** The engine's name; empty until a search has shown which engine it is. */
  engine: string
  queries: string[]
}

/** How the sites row is drawn: how many, in how many columns, how large,
 *  how round a tile's icon, and whether the names show under it. */
export interface SiteRow {
  /** How many tiles at most (the browser's most visited fill the rest). */
  count: number
  /** Columns the row wraps to. */
  columns: number
  /** A tile's size, as a name. */
  size: 'small' | 'medium' | 'large'
  /** How round the icon's ground is, as a name. */
  radius: 'sharp' | 'soft' | 'round'
  /** Whether the site's name shows under its icon. */
  showNames: boolean
}

export const SITE_ROW_DEFAULT: SiteRow = { count: 8, columns: 8, size: 'medium', radius: 'soft', showNames: true }
export const SITE_COUNTS = [4, 6, 8, 10, 12, 16, 20] as const
export const SITE_COLUMNS = [4, 5, 6, 8] as const
export const SITE_SIZES: { id: SiteRow['size']; label: string; tile: number; icon: number }[] = [
  { id: 'small', label: '小', tile: 36, icon: 20 },
  { id: 'medium', label: '中', tile: 44, icon: 24 },
  { id: 'large', label: '大', tile: 56, icon: 30 },
]
/** The icon ground's corner, by name: the style test refuses a literal radius. */
export const SITE_RADII: { id: SiteRow['radius']; label: string }[] = [
  { id: 'sharp', label: '方角' },
  { id: 'soft', label: '圆角' },
  { id: 'round', label: '圆形' },
]

/** What the sites row starts from: a short list of the everyday ones, the
 *  same in every browser. Not the most visited — those are the history row's
 *  below, and the browser's own count of them is not this row's business. */
export const DEFAULT_SITES: (Site & { icon: string })[] = [
  { title: 'GitHub', url: 'https://github.com/', icon: 'gh' },
  { title: '知乎', url: 'https://www.zhihu.com/', icon: 'zh' },
  { title: '哔哩哔哩', url: 'https://www.bilibili.com/', icon: 'bili' },
  { title: '少数派', url: 'https://sspai.com/', icon: 'sspai' },
  { title: 'MDN', url: 'https://developer.mozilla.org/', icon: 'mdn' },
  { title: '掘金', url: 'https://juejin.cn/', icon: 'juejin' },
  { title: 'V2EX', url: 'https://v2ex.com/', icon: 'v2' },
  { title: '淘宝', url: 'https://www.taobao.com/', icon: 'tb' },
]

/** A saved row, each setting that is missing or broken as made. */
export function readSiteRow(value: unknown): SiteRow {
  const saved = (value ?? {}) as Partial<Record<keyof SiteRow, unknown>>
  const size = SITE_SIZES.find((option) => option.id === saved.size)?.id ?? SITE_ROW_DEFAULT.size
  const radius = SITE_RADII.find((option) => option.id === saved.radius)?.id ?? SITE_ROW_DEFAULT.radius
  return {
    count: (SITE_COUNTS as readonly number[]).includes(saved.count as number) ? (saved.count as number) : SITE_ROW_DEFAULT.count,
    columns: (SITE_COLUMNS as readonly number[]).includes(saved.columns as number)
      ? (saved.columns as number)
      : SITE_ROW_DEFAULT.columns,
    size,
    radius,
    showNames: saved.showNames === undefined ? SITE_ROW_DEFAULT.showNames : saved.showNames === true,
  }
}

/** A bookmark folder, as the new tab shows it: its name and its children (folders and pages). */
export interface BookmarkNode {
  /** Chrome's own id for it; a folder and a page may share nothing else. */
  id: string
  title: string
  /** A folder's children; a page's address. */
  url?: string
  children?: BookmarkNode[]
}

/** How bookmarks are drawn on the new tab: not at all, a bar under the box, or a grid of plates. */
export type BookmarksView = 'off' | 'bar' | 'grid'

export const BOOKMARK_VIEWS: { id: BookmarksView; label: string }[] = [
  { id: 'off', label: '不显示' },
  { id: 'bar', label: '书签栏' },
  { id: 'grid', label: '书签格' },
]

export function isBookmarksView(value: unknown): value is BookmarksView {
  return value === 'off' || value === 'bar' || value === 'grid'
}

export interface Widgets {
  clock: boolean
}

/** The resident things under the box: their order and which are on, set in Settings. */
export type NewTabRowId = 'sites' | 'history' | 'bookmarks'

export interface NewTabRow {
  id: NewTabRowId
  on: boolean
}

export const NEW_TAB_ROWS: [NewTabRowId, string][] = [
  ['sites', '常用网址'],
  ['history', '历史网址'],
  ['bookmarks', '书签'],
]

const ROW_IDS: readonly string[] = NEW_TAB_ROWS.map(([id]) => id)

export const DEFAULT_ROWS: NewTabRow[] = [
  { id: 'sites', on: true },
  { id: 'history', on: true },
  { id: 'bookmarks', on: false },
]

/**
 * Saved rows, each once, in the saved order (a name that isn't a row is
 * dropped, a row never saved keeps the default's switch). `sites` and
 * `bookmarks` were switches elsewhere before the rows were (显示什么 and
 * 书签's 不显示): an older save without rows is read through them.
 */
export function readRows(value: unknown, was = {} as { sites?: boolean; bookmarks?: boolean }): NewTabRow[] {
  const defaults: NewTabRow[] = [
    { id: 'sites', on: was.sites !== false },
    { id: 'history', on: DEFAULT_ROWS.find((row) => row.id === 'history')!.on },
    { id: 'bookmarks', on: was.bookmarks ?? DEFAULT_ROWS.find((row) => row.id === 'bookmarks')!.on },
  ]
  if (!Array.isArray(value)) return defaults
  const saved = value.flatMap((row): NewTabRow[] =>
    row && typeof row === 'object' && ROW_IDS.includes((row as NewTabRow).id)
      ? [{ id: (row as NewTabRow).id, on: (row as NewTabRow).on === true }]
      : [],
  )
  const seen = new Set(saved.map((row) => row.id))
  return [...saved, ...defaults.filter((row) => !seen.has(row.id))]
}

/** Where the rows under the box come from; one turned off is never read. */
export interface BoxRows {
  tabs: boolean
  bookmarks: boolean
  history: boolean
  sites: boolean
  /** The default search engine's suggestions: the typed text goes to it. */
  engine: boolean
  /** A page picked for some text ranks first when that text is typed again. */
  learn: boolean
}

export const BOX_ROWS: [keyof BoxRows, string][] = [
  ['tabs', '打开的标签页'],
  ['bookmarks', '书签'],
  ['history', '历史记录'],
  ['sites', '常用网站'],
  ['engine', '搜索引擎联想'],
]

/** What fills the new tab behind the clock: the alpine lake, drifting colour blobs, the
 * ASCII water, the plain theme colour, or the uploaded picture. */
export type BackdropChoice = 'wave' | 'alpine' | 'blobs' | 'ocean' | 'plain' | 'picture'

export function isBackdropChoice(value: unknown): value is BackdropChoice {
  return value === 'wave' || value === 'alpine' || value === 'blobs' || value === 'ocean' || value === 'plain' || value === 'picture'
}

/** The blob backdrop's palettes, in the order the top bar cycles them (the mockup's WALLPAPERS). */
export const BLOB_PALETTES: [string, string, string, string][] = [
  ['#b7c8ff', '#ffd9e8', '#c8f2e4', '#e6dcff'],
  ['#ffd6a5', '#ffadad', '#caffbf', '#9bf6ff'],
  ['#a0c4ff', '#bdb2ff', '#ffc6ff', '#fdffb6'],
  ['#89f7fe', '#c3aef0', '#fbc2eb', '#a6c1ee'],
]

/** A saved palette number, or the first one when it is missing or broken. */
export function readBlobPalette(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < BLOB_PALETTES.length
    ? value
    : DEFAULT_PREFS.blobPalette
}

/**
 * Which engine a plain Enter searches: the browser's own, or one named here.
 * Chrome never says which engine is the default, so the browser's own is
 * learned from where the first search lands (extension/lib/search-engine.ts).
 */
export type SearchEngineChoice = 'browser' | EngineId

/** A saved engine choice, or the browser's own when it is missing or broken. */
export function readSearchEngine(value: unknown): SearchEngineChoice {
  return engineById(value)?.id ?? 'browser'
}

/** One of the ASCII water's settings, by level: 0 is off, 2 is the water as made. */
export type OceanLevel = 0 | 1 | 2 | 3

/** The ASCII water: how many fish, how much the surface ripples, how hard a click splashes. */
export interface OceanPrefs {
  fish: OceanLevel
  surface: OceanLevel
  splash: OceanLevel
}

/** What a level multiplies the water's own amount by. */
export const OCEAN_SCALES: Record<OceanLevel, number> = { 0: 0, 1: 0.5, 2: 1, 3: 1.7 }

function isOceanLevel(value: unknown): value is OceanLevel {
  return value === 0 || value === 1 || value === 2 || value === 3
}

/** Saved water settings, each one that is missing or broken as made. */
export function readOceanPrefs(value: unknown): OceanPrefs {
  const saved = (value ?? {}) as Partial<Record<keyof OceanPrefs, unknown>>
  const level = (key: keyof OceanPrefs) => (isOceanLevel(saved[key]) ? saved[key] : DEFAULT_PREFS.ocean[key])
  return { fish: level('fish'), surface: level('surface'), splash: level('splash') }
}

/**
 * How the new tab is arranged: everything centred (the default), along the
 * left edge, or in two columns (the time on one side, the box and the sites
 * on the other). Hiding what a layout would hide is 显示什么's job, once.
 */
export type LayoutId = 'center' | 'start' | 'split'

export const LAYOUTS: { id: LayoutId; name: string; hint: string }[] = [
  { id: 'center', name: '居中', hint: '问候、搜索框和常用网站整体居中' },
  { id: 'start', name: '靠左', hint: '内容靠左排列，右侧留白' },
  { id: 'split', name: '分栏', hint: '宽屏下左侧显示问候，右侧显示搜索框和网站' },
]

export function isLayoutId(value: unknown): value is LayoutId {
  return LAYOUTS.some((layout) => layout.id === value)
}

export interface NewTabPrefs {
  widgets: Widgets
  /** The things under the box: their order and which are on. */
  rows: NewTabRow[]
  /** Frequent sites the user took off the row, by URL. */
  hiddenSites: string[]
  /** The sidebar's width, in pixels, as the user dragged it. */
  sidebarWidth: number
  /** Light, dark, or the system setting. */
  theme: ThemeChoice
  /** Behind the new tab: the blobs, the ASCII water, plain theme colour, or the picture. */
  backdrop: BackdropChoice
  /** Which blob palette is drawn, when the backdrop is the blobs. */
  blobPalette: number
  /** How the ASCII water behaves. */
  ocean: OceanPrefs
  /** How the new tab is laid out. */
  layout: LayoutId
  /** How the clock reads: hours, seconds, face, size. */
  clock: ClockPrefs
  /** Sites the user added, before the browser's most visited ones. */
  customSites: Site[]
  /** How many sites, in how many columns, how large. */
  siteRow: SiteRow
  /** Bookmarks on the new tab: off, a bar or a grid. */
  bookmarks: BookmarksView
  aiTools: boolean
  /** A line for the day under the clock: off unless chosen. */
  dayLine: boolean
  /** Where the backdrop's picture comes from, when the backdrop is a picture. */
  picture: PictureChoice
  /** Which rows the box lists as the user types. */
  box: BoxRows
  /** Which engine a plain Enter searches: the browser's own, or one named here. */
  searchEngine: SearchEngineChoice
  /** Search sites of the user's own, each with its prefix (the ones as made need no entry). */
  scopes: SearchSource[]
}

export const DEFAULT_PREFS: NewTabPrefs = {
  widgets: { clock: true },
  rows: DEFAULT_ROWS,
  box: { tabs: true, bookmarks: true, history: true, sites: true, engine: true, learn: true },
  searchEngine: 'browser',
  hiddenSites: [],
  sidebarWidth: 360,
  theme: 'system',
  backdrop: 'wave',
  blobPalette: 0,
  ocean: { fish: 2, surface: 2, splash: 2 },
  layout: 'center',
  clock: CLOCK_DEFAULT,
  customSites: [],
  siteRow: SITE_ROW_DEFAULT,
  bookmarks: 'off',
  aiTools: true,
  dayLine: false,
  picture: PICTURE_DEFAULT,
  scopes: [],
}

/** A question asked on the new tab, to be put in a site's own page. */
export interface PanelReply {
  platform: PlatformId
  text: string
  done: boolean
  review?: boolean
  error?: string
}

export interface AnswerStart {
  roundId?: string
  platforms: PlatformId[]
  text: string
  options?: Partial<Record<PlatformId, ChatOptions>>
  attachments?: Attachment[]
}

/** How the user set up the platforms: their order and which are off. */
export interface PlatformPrefs {
  order: PlatformId[]
  disabled: PlatformId[]
  /** The 「换一家问」 row on each site's own page. */
  relayOnSite: boolean
}

export interface NewTabApi {
  context?: ContextApi
  prefs(): Promise<NewTabPrefs>
  /** Merges `change` into the saved prefs; returns the result. */
  setPrefs(change: Partial<NewTabPrefs>): Promise<NewTabPrefs>
  /** The browser's most visited sites, as its own new tab shows them. */
  topSites(): Promise<Site[]>
  /** The most recent pages in the browser's history, one per site, newest first. */
  recentHistory(): Promise<Site[]>
  /** A site's icon from the browser's favicon cache. */
  favicon(url: string, size?: number): string
  /**
   * A site's icon from the favicon services (src/shared/favicon-services.ts),
   * asked only after the browser's own cache had none, as a data URL — or
   * null when none of them had one either.
   */
  faviconOnline(url: string, size?: number): Promise<string | null>
  /** Searches in this tab: with the engine the user named, else the browser's
   *  default (which Chrome does not say, so it is learned from the first landing). */
  search(text: string): void
  /** Opens a page in this tab, or a new one when the box's transition asks for it. */
  open(url: string, newTab?: boolean): void
  /** Tabs the browser has open, for the box's suggestions. */
  openTabs(): Promise<OpenTab[]>
  readPage?(tab: OpenTab): Promise<string>
  /** Every bookmark, as folders of pages (the new tab's bar and grid). */
  bookmarkTree(): Promise<BookmarkNode[]>
  /** Bookmarks and history matching `text`, for the box's suggestions; web pages only. Either can be left unread. */
  places(text: string, want?: { bookmarks: boolean; history: boolean }): Promise<Places>
  /** Han characters' readings, for the box to match pinyin with; loaded on the first call. */
  readings(): Promise<Readings>
  /** The pages picked from the box's rows, by the text they were picked for. */
  boxPicks(): Promise<BoxPicks>
  /** Remembers that `url` was picked from the rows for `text`. */
  pickRow(text: string, url: string): Promise<void>
  /**
   * The engine's suggestions for `text` — the one the user named, else the
   * browser's default as learned — fetched without cookies; nothing is sent
   * for text `suggestable` (box-query.ts) refuses.
   */
  suggestions(text: string, signal?: AbortSignal): Promise<EngineSuggestions>
  /** Brings a tab the browser already has to the front. */
  switchTab(id: number): Promise<void>
  /** The background picture as an object URL, or null for the brand tint. */
  background(): Promise<string | null>
  /**
   * Fetches the prefs' picture source into the background (Bing's of the day
   * once a day, a link's once), so the page can show it.
   */
  refreshPicture(): Promise<{ ok: boolean; fetched?: boolean; error?: string }>
  /** The kept pictures, newest first. */
  pictureLibrary(): Promise<{ id: string; at: number; title: string; blob?: Blob }[]>
  /** Keeps the picture shown as one of the library's; returns its id. */
  keepPicture(title: string): Promise<string>
  /** Shows one of the library's pictures. */
  usePicture(id: string): Promise<void>
  removePicture(id: string): Promise<void>
  /** Saves (or with null, removes) the background picture. */
  setBackground(file: Blob | null): Promise<void>
  /** The new tab's prefs and the settings, as one JSON file. */
  exportBackup(): Promise<Blob>
  /** Replaces the prefs and settings with the file's. Throws, saying why, for anything that is not a backup. */
  importBackup(file: Blob): Promise<void>
  /**
   * Asks one platform on its own site, in front: the question is typed and
   * sent there and answered there, and Baseplate keeps nothing of it. False
   * when the question is not one for a site (two platforms, or a platform
   * that has none).
   */
  askInSite(start: AnswerStart): Promise<boolean>
  /**
   * Asks several platforms at once: one real site window each, tiled on this
   * window's screen, its new chat open and the question typed and sent there.
   * The same windows are reused by the next question. What a page would not
   * take comes back by platform.
   */
  panelReplies?(id: string): Promise<PanelReply[]>
  reviewPanels?(id: string, judge: PlatformId): Promise<string>
  askInPanels(request: Omit<AskPanelsRequest, 'windowId'>): Promise<PanelFailure[]>
  /** Whether a question for these platforms is answered on the site's page. */
  answeredOnSite(platforms: PlatformId[]): Promise<boolean>
  /** The command bar's shortcut as Chrome binds it now, or null. */
  commandShortcut?(): Promise<string | null>
  /** Opens chrome://extensions/shortcuts, where the keys are changed. */
  openShortcutsPage?(): void
  /** Opens Settings on a tab of its own (options.html). */
  openOptionsPage?(): void
  /** This build's version, as the browser shows it. */
  version(): Promise<string>
  /** The prefixes the box pins: the sites as made and the user's own. */
  searchSources(): Promise<readonly SearchSource[]>
  platformPrefs(): Promise<PlatformPrefs>
  /** Saves a change; every open page hears the new order and the platforms on. */
  setPlatformPrefs(change: Partial<PlatformPrefs>): Promise<PlatformPrefs>
}

/**
 * The URL a box entry means to open, or null when it is a question. A
 * scheme, or a single word with a dot and a known shape (example.com,
 * localhost:3000), counts; anything with a space is a question.
 */
export function urlOf(text: string): string | null {
  const t = text.trim()
  if (!t || /\s/.test(t)) return null
  if (/^(https?|file|chrome|about):/i.test(t)) return t
  const host = t.split(/[/?#]/)[0]
  const hostname = host.replace(/:\d+$/, '')
  const isHost =
    hostname === 'localhost' ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) ||
    /^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(hostname)
  // "node.js", "readme.md": a file or a name, not a site.
  if (!isHost || FILE_ENDINGS.test(hostname)) return null
  const local = hostname === 'localhost' || /^\d/.test(hostname)
  return `${local ? 'http' : 'https'}://${t}`
}

const FILE_ENDINGS = /\.(js|ts|tsx|jsx|py|rs|go|md|txt|json|yaml|yml|toml|html|css|sh|exe|dmg|zip|png|jpe?g|gif|pdf|docx?|xlsx?)$/i

const FOCUS_BOX = 'baseplate.focusBox'

/**
 * Whether a new tab takes the keyboard into its box (at the cost of the
 * address bar showing the extension's address). Read before anything
 * renders, so it lives in localStorage, not with the other prefs.
 */
export function focusBoxWanted(): boolean {
  try {
    return localStorage.getItem(FOCUS_BOX) !== 'off'
  } catch {
    return true
  }
}

export function setFocusBoxWanted(on: boolean): void {
  try {
    localStorage.setItem(FOCUS_BOX, on ? 'on' : 'off')
  } catch {
    // Can't remember it: the default stands.
  }
}

/**
 * The greeting's line: "下午好，10月28日 星期日". The lunar date is not in it —
 * the clock sets it beside the line, a step quieter (Clock.tsx), so this stays
 * one sentence and the day in the Chinese calendar stays one fact.
 */
export function greetingLine(now: Date, date: string): string {
  return `${greetingFor(now.getHours())}，${date}`
}

/** A greeting for the hour of day. */
export function greetingFor(hour: number): string {
  if (hour < 5) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 13) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}
