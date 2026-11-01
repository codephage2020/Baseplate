// The adapter's DOM logic: finding the composer and the send button, and
// saying what a page shows when a call to it failed. Plain DOM, so tests run
// it against saved page snapshots (test/fixtures). Nothing here reads a
// conversation: the answer is on the site, where the user is looking.
import type { Diagnosis } from '../shared/adapter'
import type { Platform, PlatformId } from '../shared/platforms'
import type { Selectors } from '../shared/selectors'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// --- Writing ---------------------------------------------------------------

export async function focusComposer(sel: Selectors): Promise<boolean> {
  for (let waited = 0; waited < 20_000; waited += 250) {
    const el = document.querySelector<HTMLElement>(sel.composer)
    // A page still loading gets 15 s; after that its composer is used anyway.
    const loading = sel.pageLoading && waited < 15_000 && document.querySelector(sel.pageLoading)
    if (el && !loading) {
      el.focus()
      if (el instanceof HTMLTextAreaElement) {
        el.setSelectionRange(el.value.length, el.value.length)
      } else {
        const range = document.createRange()
        range.selectNodeContents(el)
        range.collapse(false)
        const selection = getSelection()
        selection?.removeAllRanges()
        selection?.addRange(range)
      }
      return true
    }
    await sleep(250)
  }
  return false
}

export function sendButton(sel: Selectors): HTMLElement | null {
  // Search outward from the composer so a send button elsewhere on the page
  // (an edit-message form, say) is never the one clicked.
  for (let box = document.querySelector(sel.composer)?.parentElement; box; box = box.parentElement) {
    const button = box.querySelector<HTMLElement>(sel.send)
    if (button) return button
  }
  return null
}

/** Whether the site's send button can be clicked now. */
export function sendReady(sel: Selectors): boolean {
  const button = sendButton(sel)
  return Boolean(button && !isDisabled(button))
}

const isDisabled = (el: HTMLElement) =>
  el.matches(':disabled, [aria-disabled="true"], [data-disabled="true"], .ds-button--disabled')

export async function submit(sel: Selectors): Promise<boolean> {
  // Sites enable the button a beat after the composer's input event.
  for (let waited = 0; waited < 5_000; waited += 100) {
    const button = sendButton(sel)
    if (button && !isDisabled(button)) {
      button.click()
      return true
    }
    await sleep(100)
  }
  return false
}

// --- Sign-in state and diagnosis -------------------------------------------

export function loginStatus(sel: Selectors): { loggedIn: boolean | null } {
  if (sel.loggedIn && document.querySelector(sel.loggedIn)) return { loggedIn: true }
  // Without a positive marker, judge only once the page has rendered its composer.
  if (!document.querySelector(sel.composer)) return { loggedIn: null }
  if (sel.loggedOut) return { loggedIn: !document.querySelector(sel.loggedOut) }
  return { loggedIn: sel.loggedIn ? false : null }
}

const CHALLENGE = '#challenge-form, #challenge-running, [name="cf-turnstile-response"], iframe[src*="challenges.cloudflare.com"]'

/** What the page shows right now: a broken adapter looks different from a page still loading. */
export function diagnose(platform: Platform, sel: Selectors): Diagnosis {
  return {
    challenge: /请稍候|just a moment|verify you are human|attention required/i.test(document.title) || !!document.querySelector(CHALLENGE),
    loggedIn: loginStatus(sel).loggedIn,
    composer: !!document.querySelector(sel.composer),
    send: !!sendButton(sel),
  }
}
