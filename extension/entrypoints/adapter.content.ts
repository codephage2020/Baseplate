// The adapter in a site's own page: the DOM work in src/page, driven over
// runtime messages by the service worker.
// It runs in an isolated world and never sends anything to the site itself.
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
  const ops = {
    diagnose: async () => diagnose(platform, sel()),
    focusComposer: async () => focusComposer(sel()),
    submit: async () => submit(sel()),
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
