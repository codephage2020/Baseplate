import type { ContextSource } from './ipc'
import type { OpenTab, Site } from './newtab'

export interface BarPages {
  tabs: OpenTab[]
  sites: Site[]
  enabled: string[]
  sources: ContextSource[]
  readings: Record<string, string[]>
  nonce: string
  theme: string
}

// The command bar: the new tab's box on any page, opened with ⌘⇧K, in a
// closed shadow root so the page's styles cannot reach it. What is typed is
// read the same way the new tab's box reads it (shared/box-query.ts): an
// address opens, a search searches with the browser's engine, a question is
// asked, and a prefix pins a scope. This file is what is shared by the page's
// script and its checks.

/** The panel's size, at most: it is a bar, not a window. */
export const BAR_WIDTH = 560
/** Room from the top of the page, and from its edges. */
export const BAR_TOP = 96
export const BAR_EDGE = 16

/** What Enter does with what was typed, as the bar tells the worker. */
export type BarAsk =
  | { kind: 'open'; url: string }
  | { kind: 'search'; text: string }
  | { kind: 'ask'; text: string }

/** The bar's shortcut, as the manifest suggests it (the user may rebind it). */
export const COMMAND_BAR_KEYS = { mac: 'Command+Shift+K', other: 'Ctrl+Shift+K' } as const

/** Whether a keystroke is the bar's: Cmd/Ctrl+K with optional Shift, anywhere on the page. */
export function isBarShortcut(event: { key: string; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }): boolean {
  if (event.altKey) return false
  return (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k'
}

/**
 * The bar's own keys, besides Enter: Esc closes it. `true` when the bar took
 * the key (Esc closes it, so a page's own Esc handler does not also run).
 */
export function barKey(key: string): 'close' | null {
  return key === 'Escape' ? 'close' : null
}

/** Where the bar sits: centred, a fixed distance from the top, clear of the page's edges. */
export function barBox(viewport: { width: number; height: number }): { left: number; top: number; width: number } {
  const width = Math.min(BAR_WIDTH, Math.max(0, viewport.width - BAR_EDGE * 2))
  return { left: Math.max(BAR_EDGE, (viewport.width - width) / 2), top: Math.min(BAR_TOP, Math.max(BAR_EDGE, viewport.height / 4)), width }
}

/**
 * The text the bar sends to be read: the pinned scope's words with the prefix
 * put back, so the worker reads it exactly as the new tab's box would.
 */
export function withScope(scope: string | null, text: string): string {
  return scope ? `${scope} ${text}`.trim() : text
}
