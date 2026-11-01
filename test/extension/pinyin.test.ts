// The readings from pinyin-pro itself, and the pages pinyin finds that the
// browser's own search can't: every bookmark, the recent history.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const bookmarks = { search: vi.fn(), getTree: vi.fn() }
const history = { search: vi.fn() }
vi.mock('wxt/browser', () => ({ browser: { bookmarks, history } }))
vi.mock('../../extension/lib/api', () => ({ call: vi.fn() }))

const { forgetPools, loadReadings, pinyinPlaces } = await import('../../extension/lib/pinyin')
const { createNewTabApi } = await import('../../extension/lib/newtab-api')

beforeEach(() => {
  vi.clearAllMocks()
  forgetPools()
  bookmarks.search.mockResolvedValue([])
  bookmarks.getTree.mockResolvedValue([
    {
      title: '',
      children: [
        { title: '书签栏', children: [{ title: '潮汐表', url: 'https://tide.example/' }, { title: 'Docs', url: 'https://docs.example/' }] },
      ],
    },
  ])
  history.search.mockImplementation(async ({ text }: { text: string }) =>
    text === ''
      ? [
          { title: '首页', url: 'https://www.baidu.com/' },
          { title: '银行卡', url: 'https://bank.example/' },
          { title: 'chaoxi', url: 'https://latin.example/' },
        ]
      : [],
  )
})

describe('loadReadings', () => {
  it('gives every reading of a polyphone, toneless, and ü as v and u', async () => {
    const read = await loadReadings()
    expect(read('行')).toEqual(expect.arrayContaining(['xing', 'hang']))
    expect(read('吕')).toEqual(['lv', 'lu'])
    expect(read('a')).toEqual([])
    expect(await loadReadings()).toBe(read)
  })
})

describe('pinyinPlaces', () => {
  it('finds a bookmark by its pinyin and a page by its host, among titles the browser search missed', async () => {
    expect(await pinyinPlaces('cxb', { bookmarks: true, history: true })).toEqual({
      bookmarks: [{ title: '潮汐表', url: 'https://tide.example/' }],
      history: [],
    })
    expect((await pinyinPlaces('百度', { bookmarks: true, history: true })).history).toEqual([
      { title: '首页', url: 'https://www.baidu.com/' },
    ])
    expect((await pinyinPlaces('yinhang', { bookmarks: true, history: true })).history).toEqual([
      { title: '银行卡', url: 'https://bank.example/' },
    ])
  })

  it('reads the pages once a minute, and only the kind wanted', async () => {
    await pinyinPlaces('cx', { bookmarks: true, history: false }, 1000)
    await pinyinPlaces('cxb', { bookmarks: true, history: false }, 2000)
    expect(bookmarks.getTree).toHaveBeenCalledTimes(1)
    expect(history.search).not.toHaveBeenCalled()
    await pinyinPlaces('cxb', { bookmarks: true, history: false }, 62_000)
    expect(bookmarks.getTree).toHaveBeenCalledTimes(2)
  })
})

describe('places with pinyin', () => {
  it('adds what pinyin finds after what the browser found, each page once', async () => {
    bookmarks.search.mockResolvedValue([{ title: '潮汐表', url: 'https://tide.example/' }])
    expect(await createNewTabApi().places('cx', { bookmarks: true, history: true })).toEqual({
      bookmarks: [{ title: '潮汐表', url: 'https://tide.example/' }],
      history: [],
    })
  })

  it('reads no pages for text pinyin can\'t help', async () => {
    await createNewTabApi().places('github.com', { bookmarks: true, history: true })
    expect(bookmarks.getTree).not.toHaveBeenCalled()
    expect(history.search.mock.calls.map(([query]) => query.text)).toEqual(['github.com'])
  })
})
