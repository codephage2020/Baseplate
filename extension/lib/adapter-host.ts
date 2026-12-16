// The service worker's side of the adapter: finds a platform's open tab and
// asks its content script to do one operation, timing out if the page doesn't
// answer. A tab that is still loading has no content script yet, so each call
// first pings until one answers.
import { browser } from 'wxt/browser'
import type { AdapterOp, AdapterOps } from '../../src/shared/adapter'
import { normalizeUrl, platformById, platformForHost, type PlatformId } from '../../src/shared/platforms'
import type { Selectors } from '../../src/shared/selectors'
import type { AdapterAnswer, AdapterCall, AdapterOpName, OpMap } from './adapter-bridge'

const READY_MS = 20_000
const PING_MS = 500
/** A ping the page never answers (its main thread is stuck) must not hold the call forever. */
const PING_TIMEOUT_MS = 2_000
/**
 * A page that finished loading this long ago and still has nothing to answer
 * has no script of ours in it: it was loaded while the extension was being
 * reloaded, and a rebuilt extension leaves the open pages without one. Its
 * page is loaded again, script and all. A page still loading gets its whole
 * wait: its script runs at document_idle, after the load, and the sites take
 * up to half a minute (Kimi's does).
 */
const NO_SCRIPT_MS = 6_000
/** How many times a page without a script is loaded again before saying so. */
const RELOADS = 1

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

interface Pending {
  timer: ReturnType<typeof setTimeout>
}

export class AdapterHost {
  private nextId = 1
  private readonly pending = new Map<number, Pending>()

  constructor(
    /** The selectors a platform's page is driven with now. */
    private readonly selectorsFor: (id: PlatformId) => Promise<Selectors | undefined> = async () => undefined,
  ) {}

  /**
   * A tab's page is loaded and its script answers (a window just made, say).
   * Nothing is navigated or shown.
   */
  async ready(tabId: number): Promise<void> {
    await this.waitLoaded(tabId)
    await this.waitReady(tabId)
  }

  /** The tab already open on this platform, if any. */
  async openTab(platform: PlatformId): Promise<number | undefined> {
    const origin = new URL(platformById(platform).url).origin
    const tabs = await browser.tabs.query({ url: `${origin}/*` })
    return tabs.find((t) => t.id !== undefined)?.id
  }

  /**
   * The site's own page, for the user to sit in front of: the tab already on
   * that exact address, else any tab of the site's (loaded with `url` when one
   * is given), else a new one. The tab and its window come to the front. A new
   * tab is not put in the Baseplate group: it is the page the user is using,
   * not one the extension drives in the background.
   */
  async showSite(platform: PlatformId, url?: string, seen?: (tabId: number) => void): Promise<number> {
    const target = url || platformById(platform).url
    const origin = new URL(platformById(platform).url).origin
    const tabs = await browser.tabs.query({ url: `${origin}/*` })
    const exact = url ? tabs.find((t) => t.url && normalizeUrl(t.url) === normalizeUrl(url)) : undefined
    const shown = exact ?? tabs[0]
    let id: number
    if (shown?.id !== undefined) {
      id = shown.id
      await browser.tabs.update(id, { active: true, ...(!exact && url ? { url: target } : {}) })
      if (shown.windowId !== undefined) await browser.windows.update(shown.windowId, { focused: true }).catch(() => {})
    } else {
      const created = await browser.tabs.create({ url: target, active: true })
      id = created.id!
      if (created.windowId !== undefined) await browser.windows.update(created.windowId, { focused: true }).catch(() => {})
    }
    seen?.(id)
    await this.waitLoaded(id)
    await this.waitReady(id)
    return id
  }

  /** Runs one operation in a platform's open tab; rejects when there is none. */
  async call<K extends AdapterOp>(
    platform: PlatformId,
    op: K,
    args: Parameters<AdapterOps[K]>,
    options: { timeoutMs?: number } = {},
  ): Promise<ReturnType<AdapterOps[K]>> {
    const tabId = await this.openTab(platform)
    if (tabId === undefined) throw new Error(`no open tab for ${platform}`)
    // Past the waits a page of its own gets: reading a chat or a menu gives up
    // at its own limit, but waiting for the page never ends before that one.
    return this.withBudget(READY_MS * 2 + (options.timeoutMs ?? 30_000), async () => {
      await this.waitLoaded(tabId)
      await this.waitReady(tabId)
      return this.send(tabId, op, args, options) as Promise<ReturnType<AdapterOps[K]>>
    })
  }

  /**
   * Runs `work` with one deadline for all of it. The waits for a page to load
   * and its script to answer each had their own, so a caller asking for a
   * short read could still wait a minute for it. Past `ms`, the whole call is
   * given up as if it had timed out.
   */
  private async withBudget<T>(ms: number, work: () => Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined
    const expired = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`adapter call timed out (${ms} ms)`)), ms)
    })
    try {
      return await Promise.race([work(), expired])
    } finally {
      clearTimeout(timer)
    }
  }

  async replySnapshot(tabId: number, platform: PlatformId) {
    if (await this.platformOf(tabId) !== platform) throw Error('模型页面已关闭或跳转')
    return this.send(tabId, 'replySnapshot', [], { timeoutMs: 4000 })
  }

  async latestReply(tabId: number, platform: PlatformId): Promise<string | null> {
    if (await this.platformOf(tabId) !== platform) return null
    return this.send(tabId, 'latestReply', [], { timeoutMs: 6500 })
  }

  /** Runs one operation in a given tab. */
  async send<K extends AdapterOpName>(
    tabId: number,
    op: K,
    args: Parameters<OpMap[K]>,
    { timeoutMs = 30_000 }: { timeoutMs?: number } = {},
  ): Promise<ReturnType<OpMap[K]>> {
    const id = this.nextId++
    const sel = await this.platformOf(tabId).then((p) => (p ? this.selectorsFor(p) : undefined), () => undefined)
    const call: AdapterCall = { kind: 'adapter', id, op, args, ...(sel ? { sel } : {}) }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`adapter ${op} timed out`))
      }, timeoutMs)
      this.pending.set(id, { timer })
      ;(browser.tabs.sendMessage(tabId, call) as Promise<unknown>).then(
        (answer) => {
          clearTimeout(timer)
          this.pending.delete(id)
          const reply = answer as AdapterAnswer | undefined
          if (!reply) reject(new Error(`adapter ${op}: no answer`))
          else if (!reply.ok) reject(new Error(reply.error))
          else resolve(reply.value as ReturnType<OpMap[K]>)
        },
        (err: unknown) => {
          clearTimeout(timer)
          this.pending.delete(id)
          reject(new Error(err instanceof Error ? err.message : String(err)))
        },
      )
    })
  }

  /** The platform whose site a tab is on. */
  private async platformOf(tabId: number): Promise<PlatformId | undefined> {
    const tab = await browser.tabs.get(tabId)
    return tab.url ? platformForHost(new URL(tab.url).hostname)?.id : undefined
  }

  /**
   * Waits for the tab's page to finish loading. A page that is navigating
   * still has the old document in it for a moment, and that one answers a
   * ping — then the navigation replaces it and the call made to it is lost
   * ("adapter: no answer"). A call made right after a tab was loaded with a
   * chat was lost that way, and the page looked like it had nothing.
   */
  private async waitLoaded(tabId: number): Promise<void> {
    const deadline = Date.now() + READY_MS
    while (Date.now() < deadline) {
      const tab = await browser.tabs.get(tabId).catch(() => undefined)
      if (!tab) return
      // A discarded tab is loaded again by waitReady; there is nothing to wait for here.
      if (tab.status === 'complete' || tab.discarded) return
      await sleep(200)
    }
  }

  private async waitReady(tabId: number): Promise<void> {
    // Each attempt (and each reload) gets READY_MS.
    let deadline = Date.now() + READY_MS
    let completeSince: number | null = null
    let reloads = RELOADS
    for (;;) {
      const tab = await browser.tabs.get(tabId)
      // Chrome unloads idle tabs (Memory Saver), and their script with them:
      // a discarded tab is loaded again now that it is needed.
      if (tab.discarded) {
        await browser.tabs.reload(tabId)
        deadline = Date.now() + READY_MS
        completeSince = null
      }
      // "Receiving end does not exist": either the page is still loading or
      // its script is gone; the load's state tells which. A page whose main
      // thread is stuck answers nothing at all, so a ping is given a limit.
      const answered = await Promise.race([
        browser.tabs
          .sendMessage(tabId, { kind: 'adapter-ping' })
          .then((answer) => answer === 'adapter-pong')
          .catch(() => false),
        sleep(PING_TIMEOUT_MS).then(() => false),
      ])
      if (answered) return
      if (tab.status === 'complete') {
        completeSince ??= Date.now()
        if (Date.now() - completeSince > NO_SCRIPT_MS) {
          if (reloads-- <= 0) break
          await browser.tabs.reload(tabId)
          deadline = Date.now() + READY_MS
          completeSince = null
        }
      } else {
        completeSince = null
      }
      if (Date.now() > deadline) break
      await sleep(PING_MS)
    }
    const platform = await this.platformOf(tabId).catch(() => undefined)
    const name = platform ? platformById(platform).name : '这个网站'
    throw new Error(`${name} 的页面没有响应（可能还在加载）：刷新它的标签页后再试一次。`)
  }
}
