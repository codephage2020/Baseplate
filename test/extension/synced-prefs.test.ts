import { describe, expect, it, vi } from 'vitest'
import { LOCAL_ONLY, SYNCED, fillFromSync, savePrefs, splitPrefs } from '../../extension/lib/synced-prefs'
import { DEFAULT_PREFS, type NewTabPrefs } from '../../src/shared/newtab'

const store = vi.hoisted(() => ({ stored: {} as Record<string, unknown> }))
vi.mock('wxt/browser', () => ({
  browser: {
    storage: {
      local: {
        get: async (key: string) => (key in store.stored ? { [key]: store.stored[key] } : {}),
        set: async (items: Record<string, unknown>) => void (store.stored = { ...store.stored, ...items }),
      },
      sync: { get: async () => ({}), set: async () => {} },
    },
  },
}))

describe('which prefs travel with the account', () => {
  it('syncs the small choices, and keeps the day’s state here', () => {
    expect(SYNCED).toContain('layout')
    expect(SYNCED).toContain('clock')
    expect(SYNCED).toContain('customSites')
    for (const key of ['picture', 'hiddenSites', 'sidebarWidth'] as const) {
      expect(LOCAL_ONLY).toContain(key)
      expect(SYNCED as readonly string[]).not.toContain(key)
    }
    // Every pref is one or the other, never both and never neither.
    const all = Object.keys(DEFAULT_PREFS)
    expect(new Set([...SYNCED, ...LOCAL_ONLY]).size).toBe(all.length)
    for (const key of all) expect([...(SYNCED as readonly string[]), ...LOCAL_ONLY].includes(key), key).toBe(true)
  })

  it('splits a saved prefs object in two', () => {
    const { synced, local } = splitPrefs({ layout: 'split', theme: 'dark', hiddenSites: ['https://example.com/'] })
    expect(synced).toEqual({ layout: 'split', theme: 'dark' })
    expect(local).toHaveProperty('hiddenSites')
    expect(local).not.toHaveProperty('layout')
  })

  it('fills in what this machine has never saved, and keeps what it has', () => {
    const prefs: NewTabPrefs = { ...DEFAULT_PREFS }
    const filled = fillFromSync({}, { layout: 'start', theme: 'dark', hiddenSites: ['https://theirs.example/'] })
    expect(filled.layout).toBe('start')
    expect(filled.theme).toBe('dark')
    // A pref that does not sync is never taken from the account.
    expect(filled.hiddenSites).toBeUndefined()
    // What is here wins, even against the account.
    expect(fillFromSync({ layout: 'center' }, { layout: 'start' }).layout).toBe('center')
    expect(fillFromSync({ layout: 'center' }, undefined).layout).toBe('center')
    expect(prefs.layout).toBe('center')
  })

  it('is small enough for storage.sync’s per-item quota', () => {
    const { synced } = splitPrefs(DEFAULT_PREFS)
    expect(JSON.stringify(synced).length).toBeLessThan(8 * 1024)
    // Sites and scopes as full as they may be. Bytes, not characters: a Han
    // character costs three of them to the account.
    const full = splitPrefs({
      ...DEFAULT_PREFS,
      customSites: Array.from({ length: 40 }, (_, i) => ({ title: '网'.repeat(30), url: `https://site${i}.example.com/` })),
      scopes: Array.from({ length: 10 }, (_, i) => ({
        key: `k${i}`,
        aliases: ['别'.repeat(10)],
        name: '名'.repeat(10),
        template: `https://s${i}.example.com/?q={query}`,
      })),
    }).synced
    expect(new TextEncoder().encode(JSON.stringify(full)).length).toBeLessThan(8 * 1024)
  })
})

describe('saving the prefs', () => {
  it('keeps both of two changes saved at once', async () => {
    store.stored = { newtab: { layout: 'center' } }
    await Promise.all([savePrefs({ theme: 'dark' }), savePrefs({ hiddenSites: ['https://example.com/'] })])
    expect(store.stored.newtab).toEqual({ layout: 'center', theme: 'dark', hiddenSites: ['https://example.com/'] })
  })
})
