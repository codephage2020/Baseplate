// Which of the new tab's prefs travel with the browser account, and which stay
// on this computer. storage.sync has a small quota (8KB an item, 100KB in all)
// and syncs between the user's machines; storage.local has room for a picture
// library and a few dozen sites. Small choices (the layout, how it looks, the
// clock, the sites) sync; what is this machine's day (the picture, the list's
// width, hidden sites) stay.
//
// This machine's copy wins where it has a value: a change made here is saved
// here, and copied to the account. Where local has nothing yet — a fresh
// install on another machine — the account's copy fills in.

import { browser } from 'wxt/browser'
import type { NewTabPrefs } from '../../src/shared/newtab'

/** The prefs that sync: small, and about how the new tab looks and works, not its day's state. */
export const SYNCED = [
  'widgets',
  'rows',
  'box',
  'searchEngine',
  'layout',
  'clock',
  'theme',
  'ocean',
  'blobPalette',
  'bookmarks',
  'siteRow',
  'aiTools',
  'dayLine',
  'customSites',
  'scopes',
] as const satisfies readonly (keyof NewTabPrefs)[]

/** The prefs that stay on this computer: the picture and its library, hidden sites, the list. */
export const LOCAL_ONLY = [
  'hiddenSites',
  'sidebarWidth',
  'backdrop',
  'picture',
] as const satisfies readonly (keyof NewTabPrefs)[]

/** `prefs` split into what syncs and what stays. */
export function splitPrefs(prefs: Partial<NewTabPrefs>): { synced: Partial<NewTabPrefs>; local: Partial<NewTabPrefs> } {
  const synced: Record<string, unknown> = {}
  const local: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(prefs)) {
    if ((SYNCED as readonly string[]).includes(key)) synced[key] = value
    else local[key] = value
  }
  return { synced: synced as Partial<NewTabPrefs>, local: local as Partial<NewTabPrefs> }
}

/** The account's prefs as this machine may use them: only the keys that sync, and only ones not kept here. */
export function fillFromSync(here: Partial<NewTabPrefs>, synced: Partial<NewTabPrefs> | undefined): Partial<NewTabPrefs> {
  if (!synced) return here
  const filled: Record<string, unknown> = { ...here }
  for (const key of SYNCED) {
    if (filled[key] === undefined && synced[key] !== undefined) filled[key] = synced[key]
  }
  return filled as Partial<NewTabPrefs>
}

/**
 * The account's copy, or undefined: a browser (or a page) with no sync at all,
 * and a quota the browser refuses, both read as nothing to fill in.
 */
async function syncedPrefs(): Promise<Partial<NewTabPrefs> | undefined> {
  try {
    const { newtabSync } = await browser.storage.sync.get('newtabSync')
    return (newtabSync ?? undefined) as Partial<NewTabPrefs> | undefined
  } catch {
    return undefined
  }
}

/** This machine's saved prefs, with the account's filling in what it has never saved. */
export async function readLocalPrefs(): Promise<Partial<NewTabPrefs>> {
  const { newtab } = await browser.storage.local.get('newtab')
  const here = (newtab ?? {}) as Partial<NewTabPrefs>
  return fillFromSync(here, await syncedPrefs())
}

/** The page's saves, one after another: each reads what the last one wrote. */
let saving: Promise<void> = Promise.resolve()

/**
 * Saves `change`: what syncs goes to the account as well, what stays is here
 * only. A quota error leaves the change saved here (nothing is lost) and says
 * nothing to the user: the next change tries the account again.
 */
export function savePrefs(change: Partial<NewTabPrefs>): Promise<void> {
  // Two saves read at once would each write the old prefs with only their own change.
  const save = saving.then(() => saveNow(change))
  saving = save.catch(() => {})
  return save
}

async function saveNow(change: Partial<NewTabPrefs>): Promise<void> {
  const { newtab } = await browser.storage.local.get('newtab')
  const merged = { ...((newtab ?? {}) as Partial<NewTabPrefs>), ...change }
  await browser.storage.local.set({ newtab: merged })
  const { synced } = splitPrefs(merged)
  try {
    await browser.storage.sync.set({ newtabSync: synced })
  } catch {
    // Too large for the account, or sync is off: this machine keeps it.
  }
}
