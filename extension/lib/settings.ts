// The extension's settings, in browser.storage.local.
import { browser } from 'wxt/browser'
import { inOrder, SITE_PLATFORM_IDS, type PlatformId } from '../../src/shared/platforms'

export interface Settings {
  /** Platforms the user turned off. */
  disabled: PlatformId[]
  /** The user's order of platforms (the pickers); missing ones follow. */
  order: PlatformId[]
  /** The 「换一家问」 row on each site's own page. */
  relayOnSite: boolean
}

const DEFAULTS: Settings = {
  disabled: [],
  order: [],
  relayOnSite: true,
}

/** What an older version kept beside these: providers of the user's own, their keys, a site's API. */
type Stored = Partial<Settings> & { providers?: unknown; apiKeys?: unknown; backends?: unknown; customBaseUrl?: unknown }

const GONE = ['providers', 'apiKeys', 'backends', 'customBaseUrl'] as const

export async function readSettings(): Promise<Settings> {
  const stored = (await browser.storage.local.get('settings')).settings as Stored | undefined
  // No providers of the user's own, and no site reached through an API, any
  // more: what an older version saved for them is deleted here rather than
  // ignored — a key is a secret, and leaving it in storage keeps it readable.
  if (stored && GONE.some((key) => key in stored)) {
    const cleaned = { ...stored }
    for (const key of GONE) delete cleaned[key]
    void browser.storage.local.set({ settings: cleaned }).catch(() => {})
  }
  const known = new Set<PlatformId>(SITE_PLATFORM_IDS)
  const pick = (value: unknown): PlatformId[] =>
    (Array.isArray(value) ? value : []).filter((id): id is PlatformId => typeof id === 'string' && known.has(id))
  return {
    disabled: stored?.disabled === undefined ? DEFAULTS.disabled : pick(stored.disabled),
    order: inOrder(Array.isArray(stored?.order) ? stored.order : []).map((p) => p.id),
    relayOnSite: stored?.relayOnSite ?? DEFAULTS.relayOnSite,
  }
}

/** The enabled platforms, in the user's order. */
export const enabledOf = (s: Settings): PlatformId[] => s.order.filter((id) => !s.disabled.includes(id))

export async function updateSettings(change: (s: Settings) => void): Promise<Settings> {
  const settings = await readSettings()
  change(settings)
  await browser.storage.local.set({ settings })
  return settings
}
