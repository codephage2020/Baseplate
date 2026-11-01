// One file holding this Baseplate as its user set it up: the new tab's prefs
// and the settings. The background picture (too big for a JSON file) stays
// out. Conversations are not here: they live on their own sites.
import type { NewTabPrefs } from '../../src/shared/newtab'
import type { Settings } from './settings'

export interface Backup {
  format: 'baseplate-backup'
  version: 1
  exportedAt: number
  prefs: NewTabPrefs
  settings: Settings
}

export function backupOf(prefs: NewTabPrefs, settings: Settings, now = Date.now()): Backup {
  return { format: 'baseplate-backup', version: 1, exportedAt: now, prefs, settings }
}

const isBackup = (value: unknown): value is Backup =>
  (value as Backup | null)?.format === 'baseplate-backup' &&
  (value as Backup).version === 1 &&
  typeof (value as Backup).prefs === 'object' &&
  typeof (value as Backup).settings === 'object'

/** A file's text as a backup; throws, saying why, for anything else. */
export function parseBackup(text: string): Backup {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('这不是 JSON 文件')
  }
  if (isBackup(data)) return data
  throw new Error('这不是 Baseplate 导出的备份')
}

/**
 * The settings a backup brings, keeping only what this version has: a file
 * from an older one may carry providers, keys or backends, which are gone.
 */
export function settingsFrom(backup: Backup): Settings {
  const { order, disabled, relayOnSite } = backup.settings
  return {
    order: Array.isArray(order) ? order : [],
    disabled: Array.isArray(disabled) ? disabled : [],
    relayOnSite: relayOnSite !== false,
  }
}
