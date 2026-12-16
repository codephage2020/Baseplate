// The adapter in a site's own page: the DOM work in src/page, driven over
// runtime messages by the service worker.
// It runs in an isolated world and never sends anything to the site itself.
import { replySnapshot } from '../../src/page/latest-reply'
import { browser } from 'wxt/browser'
import { defineContentScript } from 'wxt/utils/define-content-script'
import type { PageFile } from '../../src/shared/adapter'
import { platformForHost, SITE_PLATFORMS, type Platform, type SitePlatformId } from '../../src/shared/platforms'
import { fromBase64 } from '../../src/shared/files'
import { BUNDLED_SELECTORS, type Selectors } from '../../src/shared/selectors'
import { applyChoices, attachFiles, clearAttachments, readChoices } from '../../src/page/choices'
import { diagnose, focusComposer, sendReady, submit } from '../../src/page/dom'
import { adapterCall, adapterPing, PONG, type AdapterAnswer, type EncodedFile } from '../lib/adapter-bridge'

export default defineContentScript({
  matches: SITE_PLATFORMS.map((p) => `${new URL(p.url).origin}/*`),
  runAt: 'document_idle',
  main() {
    const platform = platformForHost(location.hostname)
    if (platform) install(platform)
  },
})

function install(platform: Platform): void {
  // The worker sends the selectors in use with every call (a fallback, a
  // download); until the first call, the bundled set.
  // Only a site platform's page runs this script, so its selectors are there.
  let current: Selectors = BUNDLED_SELECTORS.platforms[platform.id as SitePlatformId]
  const sel = () => current
  let bar: HTMLElement | undefined
  // Some adapters expose no stop button. Wait for a quiet interval on
  // those pages, including when a review is launched from a panel itself.
  let lastText = ''
  let changedAt = 0
  const snapshot = () => {
    const result = replySnapshot(sel())
    if (sel().streaming || sel().stop) return result
    if (lastText !== result.text) {
      lastText = result.text
      changedAt = performance.now()
    }
    return { ...result, done: result.done && performance.now() - changedAt >= 3000 }
  }
  const ops = {
    replySnapshot: async () => snapshot(),
    latestReply: async () => {
      const first = snapshot()
      if (first.done) return first.text
      if (!first.text || sel().streaming || sel().stop) return null
      await new Promise(resolve => setTimeout(resolve, 3050))
      const final = snapshot()
      return final.done && final.text === first.text ? final.text : null
    },
    reviewBar: async (round: string, judges: string[]) => {
      bar?.remove()
      if (round) bar = reviewBar(round, judges)
    },
    diagnose: async () => diagnose(platform, sel()),
    focusComposer: async () => focusComposer(sel()),
    submit: async () => {
      lastText = ''
      return submit(sel())
    },
    choices: async (_model?: string) => readChoices(sel(), _model),
    choose: async (options: { model?: string; effort?: string }) => applyChoices(sel(), options),
    attach: async (files: PageFile[]) => attachFiles(sel(), files, () => sendReady(sel())),
    clearAttachments: async () => clearAttachments(sel()),
    type: (text: string) => typeInto(sel(), text),
    attachEncoded: async (files: EncodedFile[]) =>
      attachFiles(sel(), files.map((f) => ({ name: f.name, type: f.type, data: fromBase64(f.data) })), () => sendReady(sel())),
  }

  browser.runtime.onMessage.addListener((message, _sender, reply) => {
    if (adapterPing(message)) {
      reply(PONG)
      return true
    }
    if (!adapterCall(message)) return false
    if (message.sel) current = message.sel
    const run = (ops as Record<string, (...args: unknown[]) => Promise<unknown>>)[message.op]
    if (!run) {
      reply({ kind: 'adapter-answer', id: message.id, ok: false, error: `unknown op: ${message.op}` } satisfies AdapterAnswer)
      return true
    }
    Promise.resolve()
      .then(() => run(...message.args))
      .then(
        (value) => reply({ kind: 'adapter-answer', id: message.id, ok: true, value: value ?? null } satisfies AdapterAnswer),
        (err: unknown) =>
          reply({
            kind: 'adapter-answer',
            id: message.id,
            ok: false,
            error: err instanceof Error ? err.message : String(err),
          } satisfies AdapterAnswer),
      )
    return true // answered asynchronously
  })
}

/**
 * Puts `text` in the composer, replacing any restored draft. Editors differ
 * in what they accept: a textarea takes execCommand or its value; a
 * framework editor (Kimi's is Lexical) keeps its own text, undoes changes
 * to its DOM it didn't make, and takes text from paste and beforeinput
 * events; and execCommand needs focus, which a background tab may not get.
 * So each way is tried in turn, each replacing what is there (no doubled
 * text), until the composer holds the text a moment later.
 */
async function typeInto(sel: Selectors, text: string): Promise<boolean> {
  const el = document.querySelector<HTMLElement>(sel.composer)
  if (!el) return false
  const field = el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement ? el : null
  const selectAll = () => {
    el.focus()
    if (field) field.setSelectionRange(0, field.value.length)
    else {
      const range = document.createRange()
      range.selectNodeContents(el)
      const selection = getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
    }
  }
  const ways: (() => void)[] = [
    // Framework editors (Slate, Lexical, ProseMirror) take text from
    // beforeinput or paste; their own state then updates, so the site's send
    // button becomes enabled. execCommand may change the DOM without that.
    () =>
      el.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: text, bubbles: true, cancelable: true })),
    () => {
      const data = new DataTransfer()
      data.setData('text/plain', text)
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    },
    () => document.execCommand('insertText', false, text),
    () => {
      if (field) {
        const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
        Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(field, text)
        field.dispatchEvent(new Event('input', { bubbles: true }))
      } else {
        el.textContent = text
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }))
      }
    },
  ]
  for (const way of ways) {
    selectAll()
    way()
    // An editor that undoes a change does so a moment later: look after it.
    await new Promise((r) => setTimeout(r, 80))
    if (typed(el, text)) return true
  }
  return false
}

/** Whether the composer holds the start of what was typed. */
function typed(el: HTMLElement, text: string): boolean {
  const head = text.replace(/\s+/g, ' ').trim().slice(0, 12)
  const there = el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement ? el.value : (el.innerText ?? el.textContent ?? '')
  return there.replace(/\s+/g, ' ').includes(head)
}

function reviewBar(round: string, judges: string[]) {
  const host = document.createElement('div')
  host.style.cssText = 'all:initial;position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483646;max-width:95vw'
  const root = host.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  style.textContent = `
    section {font:13px/1.5 system-ui;color-scheme:light dark;color:light-dark(#18181b,#f4f4f5);background:light-dark(#ffffffd1,#18181bd9);border:1px solid #8883;
      border-radius:16px;padding:5px 9px;box-shadow:0 5px 24px #1226411a;backdrop-filter:blur(18px);width:max-content;max-width:88vw}
    select,button {font:inherit;color:inherit;background:transparent;border:none;cursor:pointer;padding:4px}
    button:hover {background:#8882;border-radius:8px} output {display:block;white-space:normal;max-width:280px}
  `
  const strip = document.createElement('section')
  const judge = document.createElement('select')
  judge.setAttribute('aria-label', '裁判模型')
  for (const p of SITE_PLATFORMS) if (judges.includes(p.id)) judge.add(new Option(p.name, p.id))
  const run = document.createElement('button')
  run.textContent = '⚡ 一键交叉评审'
  const dismiss = document.createElement('button')
  dismiss.textContent = '×'
  dismiss.setAttribute('aria-label', '关闭评审栏')
  dismiss.onclick = () => host.remove()
  const output = document.createElement('output')
  run.onclick = async e => {
    if (!e.isTrusted || run.disabled) return
    run.disabled = true
    output.textContent = '正在读取本轮回复…'
    try {
      output.textContent = await browser.runtime.sendMessage({ kind: 'panel-review', round, judge: judge.value }) as string
    } catch { output.textContent = '评审失败，请刷新面板重试' }
    finally { run.disabled = false }
  }
  strip.append('裁判 ', judge, run, dismiss, output)
  root.append(style, strip)
  document.documentElement.append(host)
  return host
}
