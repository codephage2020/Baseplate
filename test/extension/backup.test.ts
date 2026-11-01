// The backup file Settings → 关于 exports and imports: the new tab's prefs and
// the settings; nothing of a conversation, and nothing replaced unless asked.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

let stored: Record<string, unknown> = {}
const local = {
  get: vi.fn(async (key: string) => (key in stored ? { [key]: stored[key] } : {})),
  set: vi.fn(async (items: Record<string, unknown>) => void (stored = { ...stored, ...items })),
  remove: vi.fn(async (key: string) => void (stored = Object.fromEntries(Object.entries(stored).filter(([k]) => k !== key)))),
}
// The account's copy of the small prefs (a fresh profile has none).
let synced: Record<string, unknown> = {}
const sync = {
  get: vi.fn(async (key: string) => (key in synced ? { [key]: synced[key] } : {})),
  set: vi.fn(async (items: Record<string, unknown>) => void (synced = { ...synced, ...items })),
}
vi.mock('wxt/browser', () => ({ browser: { storage: { local, sync } } }))
const call = vi.fn()
vi.mock('../../extension/lib/api', () => ({ call }))

const { createNewTabApi } = await import('../../extension/lib/newtab-api')

const file = (value: unknown) => new Blob([typeof value === 'string' ? value : JSON.stringify(value)])

beforeEach(() => {
  stored = {}
  synced = {}
  vi.clearAllMocks()
  call.mockImplementation(async () => undefined)
})

/** A backup exported from a profile with a dark new tab and a platform turned off. */
async function exported() {
  stored = {
    settings: {
      order: ['kimi'],
      disabled: ['claude'],
      // Providers of the user's own and their keys are gone; a file from an
      // older version may still carry them, so they are dropped here.
      apiKeys: { p_1: 'sk-provider' },
      providers: [{ id: 'p_1', name: '我的', baseUrl: 'https://api.example.com/v1', model: 'm' }],
    },
    newtab: { theme: 'dark', backdrop: 'picture', hiddenSites: ['https://example.com/kept'] },
  }
  const text = await (await createNewTabApi().exportBackup()).text()
  stored = {}
  return text
}

describe('exportBackup', () => {
  it('holds the prefs and the settings, and no key or provider', async () => {
    const text = await exported()
    expect(text).not.toContain('sk-')
    const backup = JSON.parse(text)
    expect(backup.format).toBe('baseplate-backup')
    expect(backup.prefs.theme).toBe('dark')
    expect(backup.settings.disabled).toEqual(['claude'])
    expect(backup.settings).not.toHaveProperty('providers')
    expect(backup.settings).not.toHaveProperty('apiKeys')
    expect(backup.archive).toBeUndefined()
  })
})

describe('importBackup', () => {
  it('refuses a file that is not a backup', async () => {
    const api = createNewTabApi()
    await expect(api.importBackup(file('not json'))).rejects.toThrow('这不是 JSON 文件')
    await expect(api.importBackup(file({ format: 'other' }))).rejects.toThrow('这不是 Baseplate 导出的备份')
  })

  it('replaces the settings and prefs, and brings no key with it', async () => {
    const text = await exported()
    // What this profile had for a provider of its own is gone with the file.
    stored = {
      settings: {
        providers: [{ id: 'p_1', name: '我的', baseUrl: 'https://api.example.com/v1', model: 'm' }],
        apiKeys: { p_1: 'sk-here' },
      },
      newtab: { theme: 'light' },
    }
    const api = createNewTabApi()
    await api.importBackup(file(text))
    const settings = stored.settings as Record<string, unknown>
    expect(settings.disabled).toEqual(['claude'])
    expect(settings).not.toHaveProperty('apiKeys')
    expect(settings).not.toHaveProperty('providers')
    const prefs = await api.prefs()
    expect(prefs.theme).toBe('dark')
    expect(prefs.hiddenSites).toEqual(['https://example.com/kept'])
    // The picture didn't come with it; there is none here to show.
    expect(prefs.backdrop).not.toBe('picture')
  })
})

describe('prefs: the rows under the box', () => {
  it('keeps a source turned off, and has every one on for prefs saved before the switches', async () => {
    stored = { newtab: { theme: 'dark' } }
    expect((await createNewTabApi().prefs()).box).toEqual({ tabs: true, bookmarks: true, history: true, sites: true, engine: true, learn: true })
    stored = { newtab: { box: { engine: false } } }
    expect((await createNewTabApi().prefs()).box).toEqual({ tabs: true, bookmarks: true, history: true, sites: true, engine: false, learn: true })
  })

  it('does not read back a widget switch this version no longer has, and reads the sites switch through to the rows', async () => {
    stored = { newtab: { widgets: { clock: true, sites: true, weather: false, todos: true } } }
    expect((await createNewTabApi().prefs()).widgets).toEqual({ clock: true })
    stored = { newtab: { widgets: { clock: true, sites: false } } }
    expect((await createNewTabApi().prefs()).rows.find((row) => row.id === 'sites')).toEqual({ id: 'sites', on: false })
  })
})

describe('refreshPicture', () => {
  /** Bing's JSON, then its picture; counts what was asked for. */
  const bing = () =>
    vi.fn(async (url: string) =>
      url.includes('HPImageArchive')
        ? Response.json({ images: [{ url: '/th?id=OHR.Tide.jpg' }] })
        : new Response(new Blob(['jpeg'], { type: 'image/jpeg' }), { headers: { 'content-type': 'image/jpeg' } }),
    )

  it('fetches Bing\'s picture once a day, not on every new tab', async () => {
    const fetch = bing()
    vi.stubGlobal('fetch', fetch)
    stored = { newtab: { backdrop: 'picture', picture: { source: 'bing' } } }
    const api = createNewTabApi()
    expect(await api.refreshPicture()).toEqual({ ok: true, fetched: true })
    expect(await api.refreshPicture()).toEqual({ ok: true, fetched: false })
    expect(fetch).toHaveBeenCalledTimes(2) // the JSON and the picture, once
    vi.unstubAllGlobals()
  })

  it('fetches a link again after an upload took its picture\'s place', async () => {
    vi.stubGlobal('fetch', bing())
    stored = { newtab: { backdrop: 'picture', picture: { source: 'link', link: 'https://example.com/tide.jpg' } } }
    const api = createNewTabApi()
    await api.refreshPicture()
    await api.setBackground(new File(['png'], 'mine.png', { type: 'image/png' }))
    expect(await api.refreshPicture()).toEqual({ ok: true, fetched: true })
    vi.unstubAllGlobals()
  })
})
