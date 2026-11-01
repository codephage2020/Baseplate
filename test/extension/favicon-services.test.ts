// The favicon services, asked only when the browser's own cache had no icon
// for a page: in order until one answers a real image, without cookies or a
// referrer, and remembered for the rest of the browser session so a service
// is asked once however many tiles show the host.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NewTabApi } from '../../src/shared/newtab'

let session: Record<string, unknown> = {}
const storageSession = {
  get: vi.fn(async (key: string) => (key in session ? { [key]: session[key] } : {})),
  set: vi.fn(async (items: Record<string, unknown>) => void Object.assign(session, items)),
}
vi.mock('wxt/browser', () => ({ browser: { storage: { session: storageSession } } }))

const { createNewTabApi } = await import('../../extension/lib/newtab-api')

/** The pages of a real png, small enough to mean nothing. */
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const image = (type = 'image/png') => new Blob([png], { type })

/** What each fetch answers, by the host part of the URL; fetches are logged. */
let answers: Record<string, Response | number>
let asked: { url: string; init?: RequestInit }[]
const fetchMock = vi.fn(async (url: unknown, init?: RequestInit) => {
  const key = new URL(String(url)).hostname
  asked.push({ url: String(url), init })
  const answer = answers[key]
  if (answer === undefined) return new Response('down', { status: 503 })
  return typeof answer === 'number' ? new Response('no', { status: answer }) : answer
})

let api: NewTabApi

beforeEach(() => {
  session = {}
  vi.clearAllMocks()
  answers = {}
  asked = []
  globalThis.fetch = fetchMock as typeof fetch
  api = createNewTabApi()
})

describe('the services, in turn', () => {
  it('asks them in order, stops at the first that answers, and sends nothing but the host', async () => {
    answers['icons.duckduckgo.com'] = new Response(image(), { status: 200 })
    await api.faviconOnline('https://www.bilibili.com/video/1', 48)
    // Google first (the sharpest), then DuckDuckGo — which answered, so no more.
    expect(asked.map((a) => new URL(a.url).hostname)).toEqual(['www.google.com', 'icons.duckduckgo.com'])
    // No cookies, no referrer: only the host goes out.
    expect(asked.every((a) => a.init?.credentials === 'omit' && a.init?.referrerPolicy === 'no-referrer')).toBe(true)
  })

  it('skips a service that answers something that is not an image', async () => {
    answers['www.google.com'] = new Response(new Blob(['<html>not found</html>'], { type: 'text/html' }), { status: 200 })
    answers['icons.duckduckgo.com'] = new Response(image('image/x-icon'), { status: 200 })
    const icon = await api.faviconOnline('https://v2ex.com/', 48)
    expect(icon).toBeTruthy()
    expect(icon?.startsWith('data:image/x-icon;base64,')).toBe(true)
  })

  it('answers a data URL of the image it was given', async () => {
    answers['favicon.yandex.net'] = new Response(image('image/png'), { status: 200 })
    const icon = await api.faviconOnline('https://example.org/', 48)
    // Node's own base64, not the helper's, is what the answer is held to.
    expect(icon).toBe(`data:image/png;base64,${Buffer.from(png).toString('base64')}`)
  })

  it('remembers the answer for the session, so a second tile asks no service again', async () => {
    answers['a.favicon.im'] = new Response(image(), { status: 200 })
    await api.faviconOnline('https://example.com/', 48)
    // The four services were asked once; the answer was put where a new page
    // finds it too.
    expect(session['favicon:example.com:48']).toBeTruthy()
    const again = await api.faviconOnline('https://example.com/other/page', 48)
    expect(again).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(4)
    // The same host at another size is its own question.
    await api.faviconOnline('https://example.com/', 64)
    expect(fetchMock).toHaveBeenCalledTimes(8)
  })

  it('answers null when every service failed, and does not ask them again', async () => {
    const none = await api.faviconOnline('https://nothing-has-this.example.net/', 48)
    expect(none).toBeNull()
    // Every service was asked, in order.
    expect(asked).toHaveLength(4)
    // Remembered: the tiles that follow get the same answer without asking.
    await api.faviconOnline('https://nothing-has-this.example.net/', 48)
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('asks nothing for what is not a page address', async () => {
    expect(await api.faviconOnline('not a url', 48)).toBeNull()
    expect(asked).toEqual([])
  })
})