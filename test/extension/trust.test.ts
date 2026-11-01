// Who may ask the worker for what. The content scripts run on every page, so a
// message from one may come from a compromised page: the worker's calls and
// events answer only the extension's own pages, and a site's reports count
// only from that site's tab.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const listeners: ((message: unknown, sender: unknown) => void)[] = []
vi.mock('wxt/browser', () => ({
  browser: {
    runtime: {
      id: 'baseplate-id',
      sendMessage: vi.fn(),
      onMessage: {
        addListener: (l: (message: unknown, sender: unknown) => void) => listeners.push(l),
        removeListener: () => {},
      },
    },
    tabs: { query: vi.fn(async () => []) },
    storage: { session: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) } },
  },
}))

const { callListener, fromExtension, fromSite } = await import('../../extension/lib/trust')
const { createApi } = await import('../../extension/lib/api')

const page = { id: 'baseplate-id', url: 'chrome-extension://baseplate-id/newtab.html', tab: { url: 'chrome-extension://baseplate-id/newtab.html' } }
const worker = { id: 'baseplate-id', url: 'chrome-extension://baseplate-id/background.js' }
// A content script on some page: the extension's own id, the page's address.
const anyPage = { id: 'baseplate-id', url: 'https://evil.example/', tab: { url: 'https://evil.example/' } }
const deepseek = { id: 'baseplate-id', url: 'https://chat.deepseek.com/a/chat/s/1', tab: { url: 'https://chat.deepseek.com/a/chat/s/1' } }

beforeEach(() => {
  listeners.length = 0
})

describe('fromExtension', () => {
  it('is the extension’s own pages and worker', () => {
    expect(fromExtension(page)).toBe(true)
    expect(fromExtension(worker)).toBe(true)
  })

  it('is not a content script, nor another extension’s page', () => {
    expect(fromExtension(anyPage)).toBe(false)
    expect(fromExtension(deepseek)).toBe(false)
    expect(fromExtension({ id: 'other', url: 'chrome-extension://other/x.html' })).toBe(false)
    expect(fromExtension({ id: 'baseplate-id', url: 'chrome-extension://other/x.html' })).toBe(false)
    expect(fromExtension({ id: 'baseplate-id' })).toBe(false)
  })
})

describe('fromSite', () => {
  it('names the platform of a site’s tab, and nothing for any other page', () => {
    expect(fromSite(deepseek)?.id).toBe('deepseek')
    expect(fromSite(anyPage)).toBeUndefined()
    expect(fromSite(page)).toBeUndefined()
    expect(fromSite({ tab: { url: 'not a url' } })).toBeUndefined()
  })
})

describe('the worker’s calls', () => {
  const exportArchive = vi.fn(async () => ({ conversations: ['…'] }))

  it('answers the extension’s own pages', async () => {
    const reply = vi.fn()
    expect(callListener({ exportArchive })({ kind: 'call', method: 'exportArchive', args: [] }, page, reply)).toBe(true)
    await vi.waitFor(() => expect(reply).toHaveBeenCalledWith({ ok: true, value: { conversations: ['…'] } }))
  })

  it('refuses a content script, and never runs the call', () => {
    exportArchive.mockClear()
    const reply = vi.fn()
    callListener({ exportArchive })({ kind: 'call', method: 'exportArchive', args: [] }, anyPage, reply)
    expect(exportArchive).not.toHaveBeenCalled()
    expect(reply).toHaveBeenCalledWith({ ok: false, error: expect.stringMatching(/refused/) })
  })

  it('leaves other messages to other listeners', () => {
    const reply = vi.fn()
    expect(callListener({ exportArchive })({ kind: 'turn' }, page, reply)).toBe(false)
    expect(reply).not.toHaveBeenCalled()
  })
})

describe('the pages’ events', () => {
  it('hears the worker, not a content script dressed as it', () => {
    const heard = vi.fn()
    createApi().onHealth(heard)
    const event = { kind: 'event', name: 'health', value: {} }
    for (const l of listeners) l(event, anyPage)
    expect(heard).not.toHaveBeenCalled()
    for (const l of listeners) l(event, worker)
    expect(heard).toHaveBeenCalledWith({})
  })
})
