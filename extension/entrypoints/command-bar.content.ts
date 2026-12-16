// The command bar on any page (⌘⇧K, or Ctrl+Shift+K): the new tab's box, in a
// closed shadow root so the page's styles cannot reach it. It reads what is
// typed the way the new tab does (shared/box-query.ts): an address opens, a
// search searches, a question goes to the new tab with it in the box, one
// Enter away; nothing is sent to a site from here.
import { browser } from 'wxt/browser'
import { defineContentScript } from 'wxt/utils/define-content-script'

import { barBox, barKey, isBarShortcut, withScope, type BarAsk } from '../../src/shared/command-bar'
import {
  BUILTIN_SOURCES,
  decideEnter,
  decideTab,
  suggestable,
  suggestionsFor,
  type BoxSuggestion,
  type SearchScope,
} from '../../src/shared/box-query'
import type { OpenTab, Site } from '../../src/shared/newtab'

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    if (window.top !== window) return // not in a frame
    install()
  },
})

function install(): void {
  let host: HTMLDivElement | null = null
  let opening = false

  /** Opens the bar, or closes it when it is already open (the shortcut is a toggle). */
  const toggle = () => {
    if (host) return close()
    if (opening) return
    opening = true
    open()
      .catch((err) => console.error('[command-bar]', err))
      .finally(() => (opening = false))
  }

  const close = () => {
    host?.remove()
    host = null
  }

  const open = async (): Promise<void> => {
    // The tabs and the frequent sites first: a typed address matches an open tab.
    const [tabs, sites] = await readPages()
    if (host) return
    let scope: SearchScope | null = null
    let rows: BoxSuggestion[] = []
    let selected = -1

    const box = barBox({ width: window.innerWidth, height: window.innerHeight })
    host = document.createElement('div')
    host.id = 'baseplate-command'
    host.style.cssText = `all: initial; position: fixed; left: ${box.left}px; top: ${box.top}px; width: ${box.width}px; z-index: 2147483647;`
    const shadow = host.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = STYLE
    const panel = document.createElement('div')
    panel.className = 'panel'
    const input = document.createElement('input')
    input.className = 'box'
    input.type = 'text'
    input.placeholder = '问 AI、打开网址或搜索；前缀加空格再按 Tab 锁定'
    input.setAttribute('aria-label', '命令栏')
    input.autocomplete = 'off'
    input.spellcheck = false
    const chip = document.createElement('button')
    chip.className = 'chip'
    chip.type = 'button'
    chip.hidden = true
    const list = document.createElement('ul')
    list.className = 'rows'
    list.setAttribute('role', 'listbox')
    list.setAttribute('aria-label', '输入建议')
    panel.append(input, chip, list)
    shadow.append(style, panel)

    const draw = () => {
      rows = suggestionsFor({ text: input.value, tabs, sites, hidden: [], sources: BUILTIN_SOURCES })
      chip.hidden = !scope
      chip.textContent = scope ? (scope.local ? `只在${scope.name}里找 ×` : `在 ${scope.name} 搜索 ×`) : ''
      list.replaceChildren(
        ...rows.map((row, index) => {
          const item = document.createElement('li')
          item.setAttribute('role', 'option')
          item.setAttribute('aria-selected', String(index === selected))
          const title = document.createElement('span')
          title.className = 'title'
          title.textContent = row.title
          const detail = document.createElement('span')
          detail.className = 'detail'
          detail.textContent = row.detail
          item.append(title, detail)
          item.addEventListener('mousedown', (event) => event.preventDefault())
          item.addEventListener('click', () => {
            selected = index
            run()
          })
          return item
        }),
      )
    }

    const send = (ask: BarAsk) => {
      close()
      void browser.runtime.sendMessage({ kind: 'command-bar', ask }).catch(() => {})
    }

    const run = () => {
      const text = input.value.trim()
      if (!text) return close()
      const action = decideEnter({ text, scope, selected, suggestions: rows, alt: false, sources: BUILTIN_SOURCES })
      if (action.type === 'open') return send({ kind: 'open', url: action.url })
      if (action.type === 'switch') {
        void browser.tabs.update(action.tabId, { active: true })
        return close()
      }
      if (action.type === 'search') return send({ kind: 'search', text: action.text })
      if (action.type === 'scope') {
        scope = action.scope
        input.value = action.rest
        selected = -1
        return draw()
      }
      // A slash command, or a half-typed one, does nothing here: the bar has no settings of its own.
      if (action.type === 'none' || action.type === 'command') return
      send({ kind: 'ask', text: withScope(scope?.key ?? null, text) })
    }

    input.addEventListener('keydown', (event) => {
      if (event.isComposing) return
      if (barKey(event.key) === 'close') {
        event.preventDefault()
        event.stopPropagation()
        return close()
      }
      if (event.key === 'ArrowDown' && rows.length > 0) {
        event.preventDefault()
        selected = selected < 0 ? 0 : (selected + 1) % rows.length
        return draw()
      }
      if (event.key === 'ArrowUp' && rows.length > 0) {
        event.preventDefault()
        selected = selected <= 0 ? rows.length - 1 : selected - 1
        return draw()
      }
      // ⌘Enter searches with the browser's own engine, as the new tab does.
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault()
        if (event.metaKey || event.ctrlKey) {
          const text = input.value.trim()
          if (text && suggestable(text)) send({ kind: 'search', text })
          return
        }
        return run()
      }
      if (event.key === 'Tab' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const pinned = decideTab(input.value, scope, true, BUILTIN_SOURCES)
        if (pinned) {
          event.preventDefault()
          scope = pinned.scope
          input.value = pinned.rest
          selected = -1
          return draw()
        }
      }
    })
    input.addEventListener('input', () => {
      selected = -1
      draw()
    })
    chip.addEventListener('click', () => {
      scope = null
      draw()
      input.focus()
    })

    document.documentElement.append(host)
    draw()
    input.focus()
    // A click outside, and the page scrolling under it, close the bar.
    document.addEventListener(
      'mousedown',
      (event) => {
        if (host && !event.composedPath().includes(host)) close()
      },
      true,
    )
    window.addEventListener('scroll', close, true)
  }

  // The shortcut inside the page, and the browser's own command (the manifest's
  // ⌘⇧K reaches the worker, which tells the page's script to open the bar).
  document.addEventListener(
    'keydown',
    (event) => {
      if (!isBarShortcut(event)) return
      event.preventDefault()
      event.stopPropagation()
      toggle()
    },
    true,
  )
  browser.runtime.onMessage.addListener((message: unknown, sender, respond) => {
    const request = message as { kind?: string; url?: string } | null
    if (request?.kind === 'read-page' && sender.id === browser.runtime.id &&
        sender.url?.startsWith(browser.runtime.getURL('/newtab.html')) && request.url === location.href) {
      // Capture only on a user request, and never include inputs or hidden markup.
      const root = document.querySelector<HTMLElement>('article, main, [role=main]') ?? document.body
      const selection = window.getSelection()?.toString().trim()
      const text = selection || (root.checkVisibility() ? root.innerText.trim() : '')
      respond(text.slice(0, 8000))
      return false
    }
    if ((message as { kind?: string } | undefined)?.kind === 'open-command-bar') toggle()
    return false
  })
}

/**
 * The tabs of this window and the browser's frequent sites. A content script
 * has no `tabs` or `topSites` of its own: the worker reads them and answers
 * (`command-bar-pages`), and with no answer the bar still opens, with no rows.
 */
async function readPages(): Promise<[OpenTab[], Site[]]> {
  try {
    const reply = (await browser.runtime.sendMessage({ kind: 'command-bar-pages' })) as
      | { tabs?: OpenTab[]; sites?: Site[] }
      | undefined
    return [reply?.tabs ?? [], reply?.sites ?? []]
  } catch {
    return [[], []]
  }
}

/** The bar's own styles: Gray steps from Radix, spelled out because the page's stylesheet cannot reach in. */
const STYLE = `
  :host { all: initial; }
  .panel {
    font: 500 13px/1.5 -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
    display: flex; flex-direction: column; gap: 4px;
    background: #fcfcfc; color: #202020; border: 1px solid #d9d9d9;
    border-radius: 10px; padding: 8px; box-shadow: 0 8px 30px rgba(0,0,0,.18);
  }
  .box {
    font: inherit; width: 100%; box-sizing: border-box; border: 0; outline: 0;
    background: transparent; color: inherit; padding: 6px 8px;
  }
  .box::placeholder { color: #8d8d8d; }
  .chip {
    align-self: flex-start; font: inherit; font-size: 11px; color: #6f6f6f; cursor: pointer;
    background: #f0f0f0; border: 0; border-radius: 6px; padding: 2px 6px; margin: 0 8px;
  }
  .chip[hidden] { display: none; }
  .rows { list-style: none; margin: 0; padding: 0; }
  .rows:empty { display: none; }
  .rows li {
    display: flex; align-items: baseline; justify-content: space-between; gap: 12px;
    padding: 5px 8px; border-radius: 6px; cursor: pointer; min-width: 0;
  }
  .rows li[aria-selected="true"] { background: #f0f0f0; }
  .rows .title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rows .detail { flex: 0 0 auto; font-size: 11px; color: #8d8d8d; }
  @media (prefers-color-scheme: dark) {
    .panel { background: #111111; color: #eeeeee; border-color: #3a3a3a; }
    .chip, .rows li[aria-selected="true"] { background: #222222; }
    .chip { color: #b4b4b4; }
    .box::placeholder, .rows .detail { color: #8d8d8d; }
  }
`
