// The page bar shares the stage's routing, mentions, intent and presets.
import { extractPage } from '../lib/context-harvester'
import { browser } from 'wxt/browser'
import { defineContentScript } from 'wxt/utils/define-content-script'
import { isBarShortcut, type BarPages } from '../../src/shared/command-bar'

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
  let port: MessagePort | undefined
  let previous: HTMLElement | null
  const close = () => {
    port?.close()
    host?.remove()
    host = null
    previous?.focus({ preventScroll: true })
  }

  // Only the small launcher runs on every page. The extension frame loads
  // React and the same OmniStage chunks as the new tab when requested.
  const toggle = () => {
    if (host) return close()
    previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    host = document.createElement('div')
    host.id = 'baseplate-command'
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;backdrop-filter:blur(10px)'
    const root = host.attachShadow({ mode: 'closed' })
    const frame = document.createElement('iframe')
    frame.title = 'Baseplate 网页命令栏'
    frame.style.cssText = 'width:100%;height:100%;border:0;display:block'
    frame.allow = 'clipboard-read'
    frame.src = browser.runtime.getURL('/command.html')
    const channel = new MessageChannel()
    port = channel.port1
    const active = port
    active.onmessage = async ({ data }) => {
      if (active !== port || !host) return
      if (data.kind === 'close') return close()
      if (!['bar-submit','bar-switch','command-bar'].includes(data.kind)) return
      try {
        const result = await browser.runtime.sendMessage(data) as {ok?: boolean; error?: string} | undefined
        if (data.kind !== 'command-bar' && !result?.ok) throw Error(result?.error ?? '发送失败')
        if (port === active) close()
      } catch (e) { active.postMessage(String(e)) }
    }
    frame.addEventListener('load', async () => {
      try {
        const pages = await browser.runtime.sendMessage({ kind: 'command-bar-pages' }) as BarPages
        if (!frame.isConnected) return
        frame.contentWindow?.postMessage(pages, new URL(frame.src).origin, [channel.port2])
        frame.focus()
      } catch (error) {
        console.error('[command-bar]', error)
        if (port === active) close()
      }
    }, { once: true })
    root.append(frame)
    document.documentElement.append(host)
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
