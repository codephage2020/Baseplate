// window.baseplate for the extension's pages: what the UI asks of the
// worker, carried to it as runtime messages.
import { browser } from 'wxt/browser'
import type { BaseplateApi, ShellState } from '../../src/shared/ipc'
import { isBroadcast, type Answer, type Call } from './bridge'
import { fromExtension, type Sender } from './trust'

/** Calls that change nothing, so asking twice is safe. */
const READS = new Set(['getState', 'chatChoices'])

/** One call to the service worker, by method name. */
export async function call(method: string, ...args: unknown[]): Promise<unknown> {
  const message = { kind: 'call', method, args } satisfies Call
  // Chrome may stop the worker while it answers; a new one is up at once.
  // Calls that only read are asked again; one that acts (a send) is not.
  const answer = (await browser.runtime.sendMessage(message).catch(async (err: unknown) => {
    const dropped = err instanceof Error && /message channel closed|Receiving end does not exist/i.test(err.message)
    if (!dropped || !READS.has(method)) throw err
    await new Promise((r) => setTimeout(r, 300))
    return browser.runtime.sendMessage(message)
  })) as Answer | undefined
  if (!answer) throw new Error(`${method}: no answer`)
  if (!answer.ok) throw new Error(answer.error)
  return answer.value
}

const send = (method: string) => (...args: unknown[]) => void call(method, ...args).catch(() => {})

function on(name: string) {
  return (listener: (value: never) => void) => {
    // Events come from the worker; a content script's message is not one.
    const handle = (message: unknown, sender: Sender) => {
      if (isBroadcast(message) && message.name === name && fromExtension(sender)) listener(message.value as never)
    }
    browser.runtime.onMessage.addListener(handle)
    return () => browser.runtime.onMessage.removeListener(handle)
  }
}

const ask = <T>(method: string) => (...args: unknown[]) => call(method, ...args) as Promise<T>

export function createApi(): BaseplateApi {
  return {
    getState: () => ask<ShellState>('getState')(),
    chatChoices: ask('chatChoices'),
    openInWeb: send('openInWeb'),
    onEnabled: on('enabled'),
    onHealth: on('health'),
    onChoices: on('choices'),
  }
}
