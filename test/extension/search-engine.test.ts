// The browser's default engine, learned from where a search the new tab
// started lands, and its suggestions fetched without cookies; an address
// is never sent. The engine the user named in Settings answers directly,
// and its suggestions are asked of it, not of the learned one.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let local: Record<string, unknown> = {}
let session: Record<string, unknown> = {}
const area = (get: () => Record<string, unknown>, put: (items: Record<string, unknown>) => void) => ({
  get: vi.fn(async (key: string) => (key in get() ? { [key]: get()[key] } : {})),
  set: vi.fn(async (items: Record<string, unknown>) => put({ ...get(), ...items })),
  remove: vi.fn(async (key: string) => {
    const { [key]: _gone, ...rest } = get()
    put(rest)
  }),
})
const storage = {
  local: area(() => local, (items) => void (local = items)),
  session: area(() => session, (items) => void (session = items)),
}
vi.mock('wxt/browser', () => ({ browser: { storage } }))
vi.mock('../../extension/lib/api', () => ({ call: vi.fn() }))

const { learnEngine, searchStarted } = await import('../../extension/lib/search-engine')
const { createNewTabApi } = await import('../../extension/lib/newtab-api')

const fetched = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(['潮汐', ['潮汐表', '潮汐力']])))

beforeEach(() => {
  local = {}
  session = {}
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fetched)
})

afterEach(() => {
  // The `location` a named-engine search asks for, stubbed below.
  vi.unstubAllGlobals()
})

describe('the engine the user named', () => {
  it('searches with it, and asks it — not the learned one — for suggestions', async () => {
    // A valid backdrop keeps the picture database out of the test.
    local.newtab = { backdrop: 'blobs', searchEngine: 'bing' }
    const assign = vi.fn()
    vi.stubGlobal('location', { assign })
    const api = createNewTabApi()
    api.search('潮汐')
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('https://www.bing.com/search?q=%E6%BD%AE%E6%B1%90'))
    // A named engine wins over whatever the first search learned.
    local.searchEngine = 'google'
    expect(await api.suggestions('潮汐')).toEqual({ engine: '必应', queries: ['潮汐表', '潮汐力'] })
    expect(fetched).toHaveBeenCalledWith('https://api.bing.com/osjson.aspx?query=%E6%BD%AE%E6%B1%90', expect.anything())
  })

  it("keeps the browser's own, and a broken name is read as the browser's", async () => {
    local.newtab = { backdrop: 'blobs', searchEngine: { what: 'no' } }
    const api = createNewTabApi()
    expect(await api.prefs()).toMatchObject({ searchEngine: 'browser' })
  })
})

describe('learnEngine', () => {
  it('keeps the engine the marked tab lands on, past a redirect', async () => {
    await searchStarted(7, 1_000)
    await learnEngine(8, 'https://www.bing.com/search?q=tide', 1_500)
    expect(local.searchEngine).toBeUndefined()
    await learnEngine(7, 'https://consent.google.com/ml?continue=x', 1_600)
    expect(local.searchEngine).toBeUndefined()
    await learnEngine(7, 'https://www.google.com.hk/search?q=tide', 2_000)
    expect(local.searchEngine).toBe('google')
    // Done: the tab's later pages teach nothing.
    await learnEngine(7, 'https://www.bing.com/search?q=tide', 2_500)
    expect(local.searchEngine).toBe('google')
  })

  it('forgets a search that landed nowhere it knows in time', async () => {
    await searchStarted(7, 1_000)
    await learnEngine(7, 'https://www.baidu.com/s?wd=tide', 20_000)
    expect(local.searchEngine).toBeUndefined()
    expect(session.searchPending).toBeUndefined()
  })
})

describe('suggestions', () => {
  it('asks nothing until an engine is known', async () => {
    // A valid backdrop keeps the picture database out of the test.
    local.newtab = { backdrop: 'blobs' }
    expect(await createNewTabApi().suggestions('潮汐')).toEqual({ engine: '', queries: [] })
    expect(fetched).not.toHaveBeenCalled()
  })

  it('asks the learned engine without cookies or referrer, and never for an address', async () => {
    local.newtab = { backdrop: 'blobs' }
    local.searchEngine = 'google'
    const api = createNewTabApi()
    expect(await api.suggestions(' 潮汐 ')).toEqual({ engine: 'Google', queries: ['潮汐表', '潮汐力'] })
    const [url, init] = fetched.mock.calls[0]
    expect(url).toContain('suggestqueries.google.com')
    expect(url).toContain('q=%E6%BD%AE%E6%B1%90')
    expect(init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' })
    fetched.mockClear()
    expect((await api.suggestions('github.com/codephage')).queries).toEqual([])
    expect((await api.suggestions('/layout')).queries).toEqual([])
    expect(fetched).not.toHaveBeenCalled()
  })
})
