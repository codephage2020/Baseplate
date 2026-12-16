// The page bar shares the stage's routing, mentions, intent and presets.
import { extractPage } from '../lib/context-harvester'
import type { ContextSource } from '../../src/shared/ipc'
import { platformById } from '../../src/shared/platforms'
import { browser } from 'wxt/browser'
import { defineContentScript } from 'wxt/utils/define-content-script'

import { barBox, barKey, isBarShortcut, withScope, type BarAsk } from '../../src/shared/command-bar'
import {
  boxIntent, clipboardSource, contextMatches, mentionAt, nextPreset, MODEL_PRESETS,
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
  let events: AbortController | undefined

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
    events?.abort()
    host?.remove()
    host = null
  }

  const open = async (): Promise<void> => {
    // The tabs and the frequent sites first: a typed address matches an open tab.
    const { tabs, sites, enabled, sources, readings } = await readPages()
    let pills = sources.filter(s => s.current && !s.group && s.pages[0]?.url === location.href)
    let chosen = enabled.slice(0, 1)
    let clipboard = ''
    let pending = false
    let matches: ContextSource[] = []
    if (host) return
    let scope: SearchScope | null = null
    let rows: BoxSuggestion[] = []
    let selected = -1

    const box = barBox({ width: window.innerWidth, height: window.innerHeight })
    host = document.createElement('div')
    host.id = 'baseplate-command'
    host.style.cssText = `all: initial; position: fixed; left: ${box.left}px; top: ${box.top}px; width: ${box.width}px; z-index: 2147483647;`
    const shadow = host.attachShadow({ mode: 'closed' })
    const style = document.createElement('style')
    style.textContent = STYLE
    const panel = document.createElement('div')
    panel.className = 'panel'
    const input = document.createElement('input')
    input.className = 'box'
    input.type = 'text'
    input.placeholder = '输入问题，按 @ 引用其他网页或剪贴板'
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
    const tags = document.createElement('div')
    const target = document.createElement('select')
    target.setAttribute('aria-label', '选择 AI 平台')
    for (const id of enabled) target.add(new Option(platformById(id).name, id))
    for (const ids of MODEL_PRESETS) {
      if (ids.every(id => enabled.includes(id))) target.add(new Option(ids.map(id => platformById(id).name).join(' + '), ids.join(',')))
    }
    target.onchange = () => { chosen = target.value.split(','); input.focus() }
    const status = document.createElement('small')
    status.setAttribute('role', 'status')
    const error = document.createElement('span')
    error.setAttribute('role', 'alert')
    panel.append(tags, input, chip, list, target, status, error)
    shadow.append(style, panel)

    const draw = () => {
      const mention = mentionAt(input.value, input.selectionStart ?? input.value.length)
      tags.replaceChildren(...pills.map(p => {
        const button = document.createElement('button')
        button.className = 'chip'
        button.textContent = '@' + p.title + ' ×'
        button.title = p.pages.map(page => page.url).join('\n')
        button.onclick = () => {
          pills = pills.filter(item => item !== p)
          if (p.key === 'clipboard') clipboard = ''
          selected = -1
          draw()
          input.focus()
        }
        return button
      }))
      status.textContent = boxIntent(input.value, !!pills.length) + ' · @ 引用 · Tab 切换组合'
      matches = mention ? contextMatches([...sources, clipboardSource], mention.query, c => readings[c] ?? [])
        .filter(s => !pills.some(p => p.key === s.key)) : []
      rows = mention ? matches.map(s => ({ id: s.key, title: s.title, detail: s.group ? '标签组 · ' + s.pages.length : s.pages[0]?.url ?? '剪贴板', url: '', kind: 'tab' }))
        : pills.length ? [] : suggestionsFor({ text: input.value, tabs, sites, hidden: [], sources: BUILTIN_SOURCES })
      if (mention && selected < 0 && rows.length) selected = 0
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
      list.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
    }

    const send = (ask: BarAsk) => {
      close()
      void browser.runtime.sendMessage({ kind: 'command-bar', ask }).catch(() => {})
    }

    const run = async () => {
      if (pending) return
      error.textContent = ''
      const mention = mentionAt(input.value, input.selectionStart ?? input.value.length)
      if (mention) {
        const source = matches[Math.max(selected,0)]
        if (!source) return
        if (source.key === 'clipboard') {
          try {
            clipboard = (await navigator.clipboard.readText()).slice(0,12000)
            if (!clipboard.trim()) throw Error()
          } catch { error.textContent = '请允许读取剪贴板并复制文字'; return }
        }
        scope = null
        pills.push(source)
        input.value = mention.rest
        selected = -1
        draw()
        input.focus()
        return
      }
      const text = input.value.trim()
      if (!text) return close()
      const action = pills.length ? { type: 'ask' as const } : decideEnter({ text, scope, selected, suggestions: rows, alt: false, sources: BUILTIN_SOURCES })
      if (action.type === 'open') return send({ kind: 'open', url: action.url })
      if (action.type === 'switch') {
        void browser.runtime.sendMessage({ kind: 'bar-switch', tabId: action.tabId })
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
      pending = true
      input.readOnly = true
      status.textContent = '正在发送…'
      try {
        const result = await browser.runtime.sendMessage({ kind: 'bar-submit', platforms: chosen, text: withScope(scope?.key ?? null, text),
          sources: pills.filter(p => p.key !== 'clipboard'), clipboard }) as { ok?: boolean; error?: string }
        if (!result?.ok) throw Error(result?.error ?? '发送失败')
        if (panel.isConnected) close()
      } catch (e) {
        error.textContent = String(e)
        pending = false
        input.readOnly = false
        draw()
      }
    }

    input.addEventListener('keydown', (event) => {
      event.stopPropagation()
      if (!event.isTrusted || event.isComposing) return
      if (barKey(event.key) === 'close') {
        event.preventDefault()
        event.stopPropagation()
        const mention = mentionAt(input.value, input.selectionStart ?? input.value.length)
        if (mention) {
          input.value = mention.rest
          selected = -1
          return draw()
        }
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
        if ((event.metaKey || event.ctrlKey) && !pills.length && !matches.length) {
          const text = input.value.trim()
          if (text && suggestable(text)) send({ kind: 'search', text })
          return
        }
        return run()
      }
      if (event.key === 'Tab' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const pinned = decideTab(input.value, scope, true, BUILTIN_SOURCES)
        if (!pinned || pills.length) {
          const next = nextPreset(enabled, chosen)
          if (next.length) {
            event.preventDefault()
            chosen = next
            target.value = next.join(',')
          }
          return
        }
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
    events = new AbortController()
    // A click outside, and the page scrolling under it, close the bar.
    document.addEventListener(
      'mousedown',
      (event) => {
        if (host && !event.composedPath().includes(host)) close()
      },
      { capture: true, signal: events.signal },
    )
    window.addEventListener('scroll', close, { signal: events.signal })
  }

  // The shortcut inside the page, and the browser's own command (the manifest's
  // ⌘⇧K reaches the worker, which tells the page's script to open the bar).
  document.addEventListener(
    'keydown',
    (event) => {
      if (!event.isTrusted || !isBarShortcut(event)) return
      event.preventDefault()
      event.stopPropagation()
      toggle()
    },
    true,
  )
  browser.runtime.onMessage.addListener((message: unknown, sender, respond) => {
    const request = message as { kind?: string; url?: string } | null
    if (request?.kind === 'extract-context' && sender.id === browser.runtime.id && !sender.tab) {
      respond(extractPage())
      return false
    }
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
interface BarPages {
  tabs: OpenTab[]
  sites: Site[]
  enabled: string[]
  sources: ContextSource[]
  readings: Record<string, string[]>
}
async function readPages(): Promise<BarPages> {
  const result = await browser.runtime.sendMessage({ kind: 'command-bar-pages' }) as BarPages
  return result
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
  .panel select { font: inherit; color: inherit; background: transparent; border: 0; align-self: flex-start; }
  .chip { max-width: 88%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rows { max-height: 40vh; overflow: auto; list-style: none; margin: 0; padding: 0; }
  .rows:empty { display: none; }
  .rows li {
    display: flex; align-items: baseline; justify-content: space-between; gap: 12px;
    padding: 5px 8px; border-radius: 6px; cursor: pointer; min-width: 0;
  }
  .rows li[aria-selected="true"] { background: #f0f0f0; }
  .rows .title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rows .detail { max-width: 50%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 11px; color: #8d8d8d; }
  @media (prefers-color-scheme: dark) {
    .panel { background: #111111; color: #eeeeee; border-color: #3a3a3a; }
    .chip, .rows li[aria-selected="true"] { background: #222222; }
    .chip { color: #b4b4b4; }
    .box::placeholder, .rows .detail { color: #8d8d8d; }
  }
`
