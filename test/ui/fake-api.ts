// A stand-in for the extension's window.baseplate (the worker) and
// window.newtab (the browser): calls are recorded, events are fired by the
// test, and data comes from what the test sets.
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import type { BaseplateApi, ChatChoices, ShellState } from '../../src/shared/ipc'
import { BUILTIN_SOURCES } from '../../src/shared/box-query'
import { DEFAULT_PREFS, type NewTabApi, type NewTabPrefs, type PlatformPrefs } from '../../src/shared/newtab'
import { SITE_PLATFORMS, type PlatformId } from '../../src/shared/platforms'

type Events = {
  [K in keyof BaseplateApi as K extends `on${string}` ? K : never]: Parameters<BaseplateApi[K]>[0]
}

export function shellState(overrides: Partial<ShellState> = {}): ShellState {
  return {
    platforms: SITE_PLATFORMS,
    enabled: SITE_PLATFORMS.map((p) => p.id),
    favicons: {},
    health: {},
    ...overrides,
  }
}

export function installFakeApi(data: { state?: ShellState; choices?: Partial<Record<PlatformId, ChatChoices>> } = {}) {
  const listeners = new Map<string, Set<(value: unknown) => void>>()
  const on =
    (name: string) =>
    <T,>(listener: (value: T) => void): (() => void) => {
      const set = listeners.get(name) ?? new Set()
      listeners.set(name, set)
      set.add(listener as (value: unknown) => void)
      return () => {
        set.delete(listener as (value: unknown) => void)
      }
    }

  const api = {
    getState: vi.fn(async () => data.state ?? shellState()),
    openInWeb: vi.fn(),
    onEnabled: on('onEnabled'),
    onHealth: on('onHealth'),
    onChoices: on('onChoices'),
    chatChoices: vi.fn(async (id: PlatformId) => data.choices?.[id] ?? { models: [], efforts: [], files: false, documents: false }),
  } satisfies BaseplateApi

  ;(window as unknown as { baseplate: BaseplateApi }).baseplate = api

  /** Fires an event, as the worker would. */
  const emit = <K extends keyof Events>(name: K, value: Parameters<Events[K]>[0]) => {
    for (const listener of listeners.get(name) ?? []) listener(value)
  }
  // The listeners, for a test that reports an event through the page's own API.
  ;(api as unknown as { __listeners: typeof listeners }).__listeners = listeners
  return { api, emit }
}

/** Picks `option` in the select labelled `label` (Base UI's: opened, then chosen, as a user would). */
export async function chooseFrom(label: string, option: string): Promise<void> {
  await userEvent.click(await screen.findByRole('combobox', { name: label }))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

/** window.newtab: the browser's own features, as a page has them, with `prefs` saved. */
export function fakeNewTab(prefs: Partial<NewTabPrefs>, background: string | null = null): NewTabApi {
  let saved = { ...DEFAULT_PREFS, ...prefs }
  let platformPrefs: PlatformPrefs = { order: SITE_PLATFORMS.map((p) => p.id), disabled: [], relayOnSite: true }
  return {
    prefs: async () => saved,
    setPrefs: async (change: Partial<NewTabPrefs>) => (saved = { ...saved, ...change }),
    topSites: async () => [],
    recentHistory: async () => [],
    favicon: () => '',
    faviconOnline: async () => null,
    search: () => {},
    open: () => {},
    openTabs: async () => [],
    bookmarkTree: async () => [],
    places: async () => ({ bookmarks: [], history: [] }),
    suggestions: async () => ({ engine: '', queries: [] }),
    readings: async () => () => [],
    boxPicks: async () => ({}),
    searchSources: async () => BUILTIN_SOURCES,
    pickRow: async () => {},
    switchTab: async () => {},
    background: async () => background,
    setBackground: async () => {},
    refreshPicture: async () => ({ ok: true }),
    pictureLibrary: async () => [],
    keepPicture: async () => 'library:1:x',
    usePicture: async () => {},
    removePicture: async () => {},
    exportBackup: vi.fn(async () => new Blob(['{}'], { type: 'application/json' })),
    importBackup: vi.fn(async () => {}),
    askInSite: async () => true,
    askInPanels: async () => [],
    answeredOnSite: async () => true,
    version: async () => '0.1.0',
    platformPrefs: async () => platformPrefs,
    setPlatformPrefs: async (change: Partial<PlatformPrefs>) => (platformPrefs = { ...platformPrefs, ...change }),
  } as unknown as NewTabApi
}
