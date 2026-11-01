// The box's bookmarks and history, read in the page: web pages only, and the
// history from its start, not the browser's default of the last day.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const bookmarks = { search: vi.fn() }
const history = { search: vi.fn() }
vi.mock('wxt/browser', () => ({ browser: { bookmarks, history } }))
vi.mock('../../extension/lib/api', () => ({ call: vi.fn() }))

const { createNewTabApi } = await import('../../extension/lib/newtab-api')

beforeEach(() => {
  vi.clearAllMocks()
  bookmarks.search.mockResolvedValue([
    { id: '1', title: '潮汐表', url: 'https://example.com/tide' },
    { id: '2', title: '潮汐文件夹' },
    { id: '3', title: '小书签', url: 'javascript:alert(1)' },
  ])
  history.search.mockResolvedValue([
    { id: '4', title: '', url: 'https://example.org/tide' },
    { id: '5', title: '设置', url: 'chrome://settings/' },
  ])
})

describe('places', () => {
  it('keeps the web pages, and searches the whole history', async () => {
    expect(await createNewTabApi().places(' 潮汐 ')).toEqual({
      bookmarks: [{ title: '潮汐表', url: 'https://example.com/tide' }],
      history: [{ title: 'https://example.org/tide', url: 'https://example.org/tide' }],
    })
    expect(bookmarks.search).toHaveBeenCalledWith('潮汐')
    expect(history.search).toHaveBeenCalledWith(expect.objectContaining({ text: '潮汐', startTime: 0 }))
  })

  it('leaves a source it is not asked for unread', async () => {
    expect(await createNewTabApi().places('潮汐', { bookmarks: false, history: true })).toEqual({
      bookmarks: [],
      history: [{ title: 'https://example.org/tide', url: 'https://example.org/tide' }],
    })
    expect(bookmarks.search).not.toHaveBeenCalled()
    await createNewTabApi().places('潮汐', { bookmarks: true, history: false })
    expect(history.search).toHaveBeenCalledTimes(1)
  })

  it('asks nothing for an empty box', async () => {
    expect(await createNewTabApi().places('  ')).toEqual({ bookmarks: [], history: [] })
    expect(bookmarks.search).not.toHaveBeenCalled()
  })
})
