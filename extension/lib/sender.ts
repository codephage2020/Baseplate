// Sending: the site's own composer. Baseplate renders nothing and keeps
// nothing — the question is typed into the page the site already gives the
// user, and the answer is read there, on the site.
import { browser } from 'wxt/browser'
import { base64 } from '../../src/shared/files'
import type { Attachment, ChatOptions } from '../../src/shared/ipc'
import { platformById, type PlatformId } from '../../src/shared/platforms'
import type { AdapterHost } from './adapter-host'
import type { Health } from './health'

/** Whether a question for these platforms is answered on a site's own page: exactly one platform. */
export const answeredOnSite = (platforms: readonly PlatformId[]): boolean => platforms.length === 1

/** Runs `work` with the tab in front of its window, then puts back the tab that was. */
async function withTabShown<T>(tabId: number, work: () => Promise<T>): Promise<T> {
  const tab = await browser.tabs.get(tabId)
  if (tab.active) return work()
  const [before] = await browser.tabs.query({ active: true, windowId: tab.windowId })
  await browser.tabs.update(tabId, { active: true })
  try {
    return await work()
  } finally {
    if (before?.id !== undefined) await browser.tabs.update(before.id, { active: true }).catch(() => {})
  }
}

/**
 * Puts `text` in the site's composer and sends it there: its own model menu
 * first (the page only), any draft it restored cleared, the prompt typed, a
 * file through its own upload input, then its own send button. `tabId` is the
 * tab already at hand; without one the site's page is brought to the front
 * (the user asked for that page) and typed into there.
 */
export async function askInSite(
  host: AdapterHost,
  platform: PlatformId,
  text: string,
  {
    options,
    attachments = [],
    tabId,
    at,
    health,
    onTab,
  }: {
    options?: ChatOptions
    attachments?: Attachment[]
    tabId?: number
    at?: string
    health?: Health
    /** Told the tab as soon as it is known: the browser is already acting on the click. */
    onTab?: (tabId: number) => void
  } = {},
): Promise<void> {
  // A new question opens the site's new chat, never whatever its tab is
  // showing: a question sent from Baseplate is a question on its own, and a
  // chat already open is only continued when its own address is given (`at`).
  const tab = tabId ?? (await host.showSite(platform, at ?? platformById(platform).newChatUrl, onTab))
  onTab?.(tab)
  const focused = await host.send(tab, 'focusComposer', [], { timeoutMs: 25_000 })
  if (!focused) {
    void health?.failed(platform, 'composer', tab)
    throw new Error('没找到输入框')
  }
  // The site's own model menu and thinking switch, before typing: menus take focus.
  if (options?.model || options?.effort) {
    await host.send(tab, 'choose', [options], { timeoutMs: 20_000 })
    await host.send(tab, 'focusComposer', [], { timeoutMs: 5_000 })
  }
  // Clear any draft the site restored (Claude keeps unsent text, Kimi files).
  await host.send(tab, 'clearAttachments', [], { timeoutMs: 10_000 })
  // Some editors take text only with keyboard focus, which a tab in the
  // background doesn't get. A site's editor may also take longer than the
  // call allows in a hidden tab: show the tab a moment and try again.
  const typeOnce = () => host.send(tab, 'type', [text], { timeoutMs: 20_000 }).catch(() => false)
  if (!(await typeOnce())) {
    if (!(await withTabShown(tab, typeOnce))) throw new Error('输入框没有接受这句话')
  }
  // The page's own upload input, as a file picker would; it waits until the uploads finish.
  if (attachments.length) {
    const encoded = attachments.map((a) => ({ name: a.name, type: a.type, data: base64(a.data) }))
    await host.send(tab, 'attachEncoded', [encoded], { timeoutMs: 130_000 })
  }
  const submitOnce = () => host.send(tab, 'submit', [], { timeoutMs: 20_000 }).catch(() => false)
  if (!(await submitOnce()) && !(await withTabShown(tab, submitOnce))) {
    void health?.failed(platform, 'send', tab)
    throw new Error('发送按钮不可用')
  }
}
