// On each AI site's own page: a 「换一家问」 row under the last answer, once the
// site has finished writing it. A button carries this conversation's question
// to another platform, whose page opens (in front) and asks it there — the
// same way a question for one platform is answered from the new tab
// (sender.ts, askInSite). The row lives in a shadow root, so the page's styles
// can't reach it, and it never touches the site's own transcript: should the
// site stop matching what it looks for, the row simply doesn't show.
import { browser } from 'wxt/browser'
import { defineContentScript } from 'wxt/utils/define-content-script'

import type { Message } from '../../src/shared/adapter'
import { platformById, platformForHost, SITE_PLATFORMS, type PlatformId, type SitePlatformId } from '../../src/shared/platforms'
import { BUNDLED_SELECTORS, type Selectors } from '../../src/shared/selectors'
import { replyFinished, relayMessage, type OnPage } from '../../src/shared/site-relay'
import type { RelayFromSite } from '../lib/relay-bridge'

/** How often the page is looked at: often enough to feel live, cheap enough to ignore. */
const EVERY_MS = 1_500
/** The question a conversation started with, as the row carries it: a few turns back is plenty. */
const KEEP_TURNS = 6
const LABEL = '换一家问：'

export default defineContentScript({
  matches: SITE_PLATFORMS.map((p) => `${new URL(p.url).origin}/*`),
  runAt: 'document_idle',
  main() {
    const platform = platformForHost(location.hostname)
    if (platform) install(platform.id)
  },
})

function install(platformId: PlatformId): void {
  const selectors: Selectors | undefined = BUNDLED_SELECTORS.platforms[platformId as SitePlatformId]
  if (!selectors) return

  // The row's host (in the page it may reach) and the row itself (in a shadow
  // root, where the page's styles can't reach it).
  let host: HTMLElement | null = null
  let rowEl: HTMLElement | null = null
  /** The last answer on the page: where the row goes. */
  let last: Element | null = null
  // What the row was last drawn from: redrawn only when it changes.
  let drawn = ''
  let targets: PlatformId[] = []
  let asking = false

  const rowFor = (): { host: HTMLElement; row: HTMLElement } => {
    if (host && rowEl) return { host, row: rowEl }
    host = document.createElement('div')
    host.id = 'baseplate-relay'
    host.style.cssText = 'all: initial; display: block; margin: 8px 0 4px;'
    const shadow = host.attachShadow({ mode: 'open' })
    shadow.appendChild(styles())
    rowEl = document.createElement('div')
    rowEl.className = 'row'
    rowEl.setAttribute('role', 'group')
    rowEl.setAttribute('aria-label', LABEL)
    shadow.append(rowEl)
    return { host, row: rowEl }
  }

  /** The row's text, drawn under the last answer. */
  const place = (text: string, buttons: PlatformId[]): void => {
    const { host, row: rowEl } = rowFor()
    const signature = `${text}|${buttons.join(',')}|${asking}`
    if (signature === drawn && host.isConnected) return
    drawn = signature
    rowEl.replaceChildren()
    const label = document.createElement('span')
    label.className = 'label'
    label.textContent = text
    rowEl.append(label)
    for (const id of buttons) {
      const platform = platformById(id)
      const button = document.createElement('button')
      button.className = 'target'
      button.type = 'button'
      button.disabled = asking
      button.title = `在 ${platform.name} 新开对话问这个问题`
      button.textContent = platform.name
      button.addEventListener('click', () => relay(id))
      rowEl.append(button)
    }
    if (!host.isConnected) last?.insertAdjacentElement('afterend', host)
  }

  const relay = (target: PlatformId): void => {
    if (asking) return
    const page = readPage()
    if (!page) return
    asking = true
    drawn = ''
    void browser.runtime
      .sendMessage({ kind: 'relay-from-site', text: relayMessage(platformById(platformId).name, page), targets: [target] } satisfies RelayFromSite)
      .catch(() => {
        // The worker went away: the row can be tried again.
      })
      .finally(() => {
        asking = false
        drawn = ''
      })
  }

  /** The last answer on the page, and the question it answers — as the site shows them. */
  const readPage = (): OnPage | null => {
    const messages = [...document.querySelectorAll(selectors.message)].filter((el) => el.textContent?.trim())
    const lastAnswer = messages.findLast((el) => !el.matches(selectors.user))
    if (!lastAnswer) return null
    const at = messages.lastIndexOf(lastAnswer)
    const before: Message[] = []
    for (const el of messages.slice(0, at)) {
      const text = textOf(el)
      if (text) before.push({ role: el.matches(selectors.user) ? 'user' : 'assistant', text })
    }
    const asked = messages.slice(0, at).findLast((el) => el.matches(selectors.user))
    return {
      before: before.slice(-KEEP_TURNS),
      question: asked ? textOf(asked) : '',
      answer: textOf(lastAnswer),
    }
  }

  const textOf = (el: Element): string =>
    (el.matches(selectors.user) && selectors.userText ? el.querySelector(selectors.userText)?.textContent : null) ??
    (selectors.assistantText && el.querySelector(selectors.assistantText)?.textContent) ??
    el.textContent ??
    ''

  const look = (): void => {
    if (asking) return
    const page = readPage()
    if (!page) return hide()
    const streaming = selectors.streaming ? Boolean(document.querySelector(selectors.streaming)) : false
    const stop = selectors.stop ? Boolean(document.querySelector(selectors.stop)) : false
    if (!replyFinished(page, { streaming, stop })) return hide()
    const lastAnswer = [...document.querySelectorAll(selectors.message)]
      .filter((el) => el.textContent?.trim())
      .findLast((el) => !el.matches(selectors.user))
    if (!lastAnswer) return hide()
    last = lastAnswer
    if (!targets.length) return hide()
    place(LABEL, targets)
  }

  const hide = (): void => {
    host?.remove()
  }

  // What the row may offer, asked once when the page loads and again when the
  // row is first due (the worker may not be awake yet, or settings may change).
  const readTargets = (): void => {
    void browser.runtime
      .sendMessage({ kind: 'site-relay-targets', from: platformId })
      .then((answer: unknown) => {
        targets = Array.isArray(answer) ? (answer as PlatformId[]).filter((id) => id !== platformId) : []
        drawn = ''
        look()
      })
      .catch(() => {})
  }
  readTargets()

  // The site draws its reply as it goes; the row follows it.
  setInterval(look, EVERY_MS)
  document.addEventListener('visibilitychange', look)
}

function styles(): HTMLStyleElement {
  const style = document.createElement('style')
  style.textContent = `
    :host { all: initial; }
    .row {
      display: flex; flex-wrap: wrap; align-items: center; gap: 4px;
      font: 400 12px/1.6 -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
      color: #6b7280;
    }
    .label { margin-inline-end: 2px; }
    .target {
      font: inherit; cursor: pointer; padding: 3px 10px; border-radius: 999px;
      border: 1px solid #e5e7eb; background: #fff; color: #374151;
    }
    .target:hover { background: #f3f4f6; }
    .target:disabled { cursor: default; opacity: .6; }
    @media (prefers-color-scheme: dark) {
      .row { color: #9ca3af; }
      .target { border-color: #3f3f46; background: #27272a; color: #e4e4e7; }
      .target:hover { background: #3f3f46; }
    }
  `
  return style
}
