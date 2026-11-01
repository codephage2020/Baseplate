// Keyboard shortcuts as each system writes them: ⌘ on a Mac, Ctrl elsewhere.

/** Whether this is a Mac (or an iPad/iPhone), where ⌘ does what Ctrl does elsewhere. */
export function isMac(): boolean {
  const nav = globalThis.navigator as (Navigator & { userAgentData?: { platform?: string } }) | undefined
  return /mac|iphone|ipad/i.test(nav?.userAgentData?.platform || nav?.platform || '')
}

/** The command key's name here: "⌘" or "Ctrl". */
export const modKey = (): string => (isMac() ? '⌘' : 'Ctrl')

/** A chord with the command key: "⌘ 回车" on a Mac, "Ctrl+回车" elsewhere. */
export const withMod = (key: string): string => (isMac() ? `⌘ ${key}` : `Ctrl+${key}`)
