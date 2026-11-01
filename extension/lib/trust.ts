// Who a runtime message came from. The content scripts run on every page, and
// a page whose renderer is compromised can send anything its content script
// could; so the worker's calls and events are taken only from the extension's
// own pages and worker, and what a site's page reports only from that site's tab.
import { browser } from 'wxt/browser'
import { platformForHost, type Platform } from '../../src/shared/platforms'
import { isCall, type Answer } from './bridge'

/** The part of Chrome's `MessageSender` these checks read. */
export interface Sender {
  id?: string
  url?: string
  tab?: { url?: string }
}

/** A message from one of the extension's own pages or its worker, not a content script. */
export function fromExtension(sender: Sender): boolean {
  const url = sender.url ? URL.parse(sender.url) : null
  return sender.id === browser.runtime.id && url?.protocol === 'chrome-extension:' && url.hostname === browser.runtime.id
}

/** The site platform whose tab sent a message, if it came from one. */
export function fromSite(sender: Sender): Platform | undefined {
  const url = sender.tab?.url ? URL.parse(sender.tab.url) : null
  return url ? platformForHost(url.hostname) : undefined
}

type Handlers = Record<string, (...args: never[]) => unknown>

/**
 * The worker's listener for the pages' calls (`window.baseplate`): each is
 * answered by the handler of its name, asynchronously. A call from anywhere
 * but the extension's own pages is refused: it would read the settings or send
 * a question as the user.
 */
export function callListener(handlers: Handlers) {
  return (message: unknown, sender: Sender, reply: (answer: Answer) => void): boolean => {
    if (!isCall(message)) return false
    if (!fromExtension(sender)) {
      reply({ ok: false, error: `refused: ${message.method} from outside the extension` })
      return false
    }
    const handler = handlers[message.method]
    if (!handler) {
      reply({ ok: false, error: `unknown call: ${message.method}` })
      return false
    }
    Promise.resolve()
      .then(() => (handler as (...args: unknown[]) => unknown)(...message.args))
      .then(
        (value) => reply({ ok: true, value: value ?? null }),
        (err: unknown) => reply({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      )
    return true // answered asynchronously
  }
}
