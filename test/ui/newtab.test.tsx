// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_PREFS, SITE_ROW_DEFAULT, type NewTabApi, type NewTabPrefs, type Site } from '../../src/shared/newtab'
import { BUILTIN_SOURCES, recordPick } from '../../src/shared/box-query'
import { App } from '../../src/ui/App'
import { reorderSites } from '../../src/ui/newtab/sites-order'
import { OceanEngine } from '../../src/ui/vendor/ascii-sharks/engine'
import { createNewTabStore } from '../../src/ui/newtab/store'
import { installFakeApi, shellState } from './fake-api'

/** The platforms live behind the box's one mark: open it before picking one. */
const showPlatforms = () => fireEvent.change(screen.getByRole('textbox'), { target: { value: '@' } })

/** The new tab's own API (window.newtab), with what the test sets. */
function fakeNewTab(over: Partial<NewTabPrefs> = {}, topSites: Site[] = []) {
  const saved = { ...DEFAULT_PREFS, ...over }
  const prefs = { current: saved }
  const api: NewTabApi = {
    prefs: async () => prefs.current,
    setPrefs: async (change: Partial<NewTabPrefs>) => (prefs.current = { ...prefs.current, ...change }),
    topSites: async () => topSites,
    recentHistory: async () => [],
    favicon: (url: string) => `favicon:${url}`,
    faviconOnline: vi.fn(async () => null),
    search: vi.fn(),
    open: vi.fn(),
    openTabs: async () => [],
    bookmarkTree: async () => [],
    places: async () => ({ bookmarks: [], history: [] }),
    suggestions: async () => ({ engine: '', queries: [] }),
    readings: async () => () => [],
    boxPicks: async () => ({}),
    searchSources: async () => [...BUILTIN_SOURCES, ...prefs.current.scopes],
    pickRow: vi.fn(async () => {}),
    switchTab: vi.fn(async () => {}),
    background: async () => null,
    setBackground: async () => {},
    refreshPicture: async () => ({ ok: true }),
    pictureLibrary: async () => [],
    keepPicture: async () => 'library:1:x',
    usePicture: async () => {},
    removePicture: async () => {},
    exportBackup: vi.fn(async () => new Blob(['{}'], { type: 'application/json' })),
    importBackup: vi.fn(async () => {}),
    askInSite: vi.fn(async () => true),
    askInPanels: vi.fn(async () => []),
    answeredOnSite: vi.fn(async () => true),
    version: async () => '0.1.0',
    commandShortcut: async () => '⇧⌘K',
    openShortcutsPage: vi.fn(),
    openOptionsPage: vi.fn(),
    platformPrefs: async () => ({ order: [], disabled: [], relayOnSite: true }),
    setPlatformPrefs: async (change) => ({ order: [], disabled: [], relayOnSite: true, ...change }),
  }
  window.newtab = api
  return { api, prefs }
}

beforeEach(() => {
  installFakeApi({ state: shellState() })
  localStorage.clear()
  delete (window as unknown as { newtab?: NewTabApi }).newtab
})

describe('the new tab layout', () => {
  it('switches between layouts from Settings, and keeps the choice', async () => {
    const { prefs } = fakeNewTab()
    render(<App />)
    await waitFor(() => expect(document.querySelector('main')?.dataset.layout).toBe('center'))
    // Nothing floats in the page's corners: the layout is set beside it, in
    // the settings column, and the page behind changes as it is picked.
    await openSettings()
    fireEvent.click(await screen.findByRole('button', { name: '新标签页' }))
    const picker = await screen.findByRole('group', { name: '版面' })
    const buttons = within(picker).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual(['居中', '靠左', '分栏'])
    expect(buttons.every((button) => button.querySelector('svg[viewBox] g'))).toBe(true)
    expect(within(picker).getByRole('button', { pressed: true })).toBe(buttons[0])
    for (const [index, layout] of ['center', 'start', 'split'].entries()) {
      fireEvent.click(buttons[index])
      await waitFor(() => expect(document.querySelector('main')?.dataset.layout).toBe(layout))
      expect(within(picker).getByRole('button', { pressed: true })).toBe(buttons[index])
      expect(prefs.current.layout).toBe(layout)
    }
  })

  it('says the worker is not answering instead of staying blank', async () => {
    const { api } = installFakeApi()
    api.getState.mockRejectedValueOnce(new Error('getState: no answer'))
    fakeNewTab()
    render(<App />)
    expect((await screen.findByText(/^连不上扩展：/)).textContent).toBe('连不上扩展：getState: no answer')
    expect(await screen.findByRole('textbox', {}, { timeout: 2000 })).toBeTruthy() // drawn once it answers
    expect(screen.queryByText(/连不上扩展/)).toBeNull()
  })
})

describe('the first paint', () => {
  /** A promise the test settles. */
  const held = <T,>() => {
    let settle!: (value: T) => void
    const promise = new Promise<T>((r) => (settle = r))
    return { promise, settle }
  }
  const drawn = () => document.querySelector('main') !== null

  it('draws nothing until the saved prefs are in, so the defaults never show first', async () => {
    const { api } = fakeNewTab({})
    const prefs = held<NewTabPrefs>()
    api.prefs = () => prefs.promise
    render(<App />)
    await act(async () => {})
    expect(drawn()).toBe(false)
    expect(document.querySelector('time')).toBeNull()
    await act(async () => prefs.settle({ ...DEFAULT_PREFS, layout: 'start' }))
    expect(await screen.findByRole('textbox')).toBeTruthy()
  })

  it('waits for the picture to be decoded, and draws it with the rest', async () => {
    const { api } = fakeNewTab({ backdrop: 'picture' })
    api.background = async () => 'blob:picture'
    const decode = held<void>()
    const original = HTMLImageElement.prototype.decode
    HTMLImageElement.prototype.decode = () => decode.promise
    try {
      render(<App />)
      await act(async () => {})
      expect(drawn()).toBe(false)
      await act(async () => decode.settle())
      await waitFor(() => expect(drawn()).toBe(true))
      expect(document.body.innerHTML).toContain('blob:picture')
    } finally {
      HTMLImageElement.prototype.decode = original
    }
  })
})

describe('the new tab stage', () => {
  it('keeps the chosen platform in the box when the clock is hidden', async () => {
    fakeNewTab({ widgets: {clock: false} })
    render(<App />)
    await screen.findByRole('textbox')
    expect(screen.queryByRole('time')).toBeNull()
    showPlatforms()
    fireEvent.click(screen.getByTitle(/^DeepSeek/))
    expect(screen.getByLabelText('切换平台，当前DeepSeek')).toBeTruthy()
  })

  it('opens the shared command layer with Cmd+K and restores the draft on Escape', async () => {
    fakeNewTab()
    render(<App />)
    fireEvent.change(await screen.findByRole('textbox'), {target: {value: '草稿'}})
    fireEvent.keyDown(window, {key: 'k', metaKey: true})
    const layer = screen.getByRole('dialog', { name: '网页命令栏' })
    const input = within(layer).getByRole('textbox')
    expect(document.activeElement).toBe(input)
    fireEvent.keyDown(input, {key: 'Escape'})
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByDisplayValue('草稿')).toBeTruthy()
  })
})

describe('the ASCII water', () => {
  it('swims as set, and changes when the setting does, without starting over', async () => {
    const setOptions = vi.spyOn(OceanEngine.prototype, 'setOptions')
    const destroy = vi.spyOn(OceanEngine.prototype, 'destroy')
    fakeNewTab({ backdrop: 'ocean', ocean: { fish: 0, surface: 1, splash: 3 } })
    render(<App />)
    await waitFor(() => expect(setOptions).toHaveBeenLastCalledWith({ fish: 0, surface: 0.5, splash: 1.7 }))
    await openSettings()
    fireEvent.click(await screen.findByRole('button', { name: '外观' }))
    fireEvent.click(within(screen.getByRole('group', { name: '鱼群' })).getByRole('button', { name: '少' }))
    await waitFor(() => expect(setOptions).toHaveBeenLastCalledWith({ fish: 0.5, surface: 0.5, splash: 1.7 }))
    expect(destroy).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })
})

describe('AI tools on the new tab', () => {
  it('keeps reading opt-in and respects both switches', async () => {
    const { api } = fakeNewTab({ aiTools: false })
    api.readPage = vi.fn()
    const first = render(<App />)
    await screen.findByRole('time')
    expect(screen.queryByRole('group', { name: 'AI 快捷工具' })).toBeNull()
    first.unmount()
    const { api: local } = fakeNewTab({ box: { ...DEFAULT_PREFS.box, tabs: false } })
    local.readPage = vi.fn()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    fireEvent.click(screen.getByRole('button', {name: '快捷工具'}))
    await screen.findByRole('button', { name: '翻译' })
    expect(screen.queryByRole('button', { name: '总结网页' })).toBeNull()
    expect(local.readPage).not.toHaveBeenCalled()
  })

  it('only reads the selected tab and allows review before sending', async () => {
    const { api } = fakeNewTab()
    api.openTabs = async () => [{ id: 9, title: '月球', url: 'https://example.org/article?private' }]
    api.readPage = vi.fn(async () => '月球的引力影响潮汐')
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    fireEvent.click(screen.getByRole('button', {name: '快捷工具'}))
    fireEvent.click(await screen.findByRole('button', { name: '总结网页' }))
    const item = await screen.findByRole('button', { name: /月球/ })
    expect(api.readPage).not.toHaveBeenCalled()
    fireEvent.click(item)
    fireEvent.click(await screen.findByRole('button', { name: /加入提问/ }))
    expect(api.askInSite).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: '提问' }))
    await waitFor(() => expect(api.askInSite).toHaveBeenCalledTimes(1))
    const request = vi.mocked(api.askInSite).mock.calls[0][0]
    expect(request.text).toContain('月球的引力影响潮汐')
    expect(request.text).not.toContain('private')
  })

  it.each(['翻译', '润色'])('keeps %s text out of search and treats addresses as content', async (name) => {
    const { api } = fakeNewTab()
    api.suggestions = vi.fn()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    fireEvent.click(screen.getByRole('button', {name: '快捷工具'}))
    fireEvent.click(await screen.findByRole('button', { name }))
    const box = screen.getByRole('textbox')
    fireEvent.change(box, { target: { value: '私人文字' } })
    fireEvent.change(box, { target: { value: 'example.org' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(api.askInSite).toHaveBeenCalledTimes(1))
    expect(vi.mocked(api.askInSite).mock.calls[0][0].text).toContain(name)
    expect(api.open).not.toHaveBeenCalled()
    expect(api.suggestions).not.toHaveBeenCalled()
  })
})

describe('the rows under the box', () => {
  const type = (text: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value: text } })

  it('reads none of the sources Settings turned off', async () => {
    const { api } = fakeNewTab({ box: { tabs: false, bookmarks: true, history: false, sites: false, engine: false, learn: false } }, [
      { title: '潮汐站', url: 'https://tide.example/' },
    ])
    api.openTabs = vi.fn(async () => [{ id: 1, title: '潮汐标签', url: 'https://tab.example/' }])
    api.places = vi.fn(async () => ({ bookmarks: [{ title: '潮汐书签', url: 'https://mark.example/' }], history: [] }))
    api.suggestions = vi.fn(async () => ({ engine: 'Google', queries: ['潮汐表'] }))
    render(<App />)
    await screen.findByRole('textbox')
    type('潮汐')
    expect(await screen.findByRole('option', { name: /潮汐书签/ })).toBeTruthy()
    await new Promise((done) => setTimeout(done, 200))
    expect(api.places).toHaveBeenCalledWith('潮汐', { bookmarks: true, history: false })
    expect(api.openTabs).not.toHaveBeenCalled()
    expect(api.suggestions).not.toHaveBeenCalled()
    expect(screen.queryByRole('option', { name: /潮汐站|潮汐标签|潮汐表/ })).toBeNull()
  })

  it('loads the readings once, when pinyin is first typed, and finds an open tab by them', async () => {
    const { api } = fakeNewTab()
    api.openTabs = vi.fn(async () => [{ id: 1, title: '潮汐表', url: 'https://tide.example/' }])
    api.readings = vi.fn(async () => (char: string) => ({ 潮: ['chao'], 汐: ['xi'], 表: ['biao'] })[char] ?? [])
    render(<App />)
    await screen.findByRole('textbox')
    type('潮')
    await new Promise((done) => setTimeout(done, 50))
    expect(api.readings).not.toHaveBeenCalled()
    type('cx')
    expect(await screen.findByRole('option', { name: /潮汐表/ })).toBeTruthy()
    type('cxb')
    await new Promise((done) => setTimeout(done, 50))
    expect(api.readings).toHaveBeenCalledTimes(1)
  })

  it('lists a page picked for the text before first, and remembers the page picked now', async () => {
    const { api } = fakeNewTab()
    api.places = vi.fn(async () => ({
      bookmarks: [{ title: '潮汐表', url: 'https://tide.example/' }],
      history: [{ title: '潮汐的成因', url: 'https://why.example/' }],
    }))
    api.boxPicks = vi.fn(async () => recordPick({}, '潮汐', 'https://why.example/'))
    render(<App />)
    await screen.findByRole('textbox')
    type('潮汐')
    // The box's own rows (the primary action and the cross-target shortcuts)
    // lead; the browser's pages close the list, the picked page first.
    const pages = () => screen.getAllByRole('option').map((row) => row.textContent).slice(-2)
    await waitFor(() => expect(pages()).toEqual(['潮汐的成因历史记录填充', '潮汐表书签Enter']))
    // The pick made now lifts the page for the same text, while the rows stay put.
    fireEvent.click(screen.getByRole('option', { name: /潮汐表/ }))
    expect(api.pickRow).toHaveBeenCalledWith('潮汐', 'https://tide.example/')
    await waitFor(() => expect(api.open).toHaveBeenCalledWith('https://tide.example/', true), { timeout: 2000 })
    await waitFor(() => expect(pages()).toEqual(['潮汐表书签Enter', '潮汐的成因历史记录填充']))
  })

  it('writes one pick for one page, and none for the engine\'s suggestion', async () => {
    const { api } = fakeNewTab()
    api.suggestions = vi.fn(async () => ({ engine: 'Google', queries: ['潮汐表'] }))
    render(<App />)
    await screen.findByRole('textbox')
    type('潮汐')
    const row = await screen.findByRole('option', { name: /潮汐表/ })
    await waitFor(() => expect(row.textContent).toBe('潮汐表Google 搜索Enter'))
    fireEvent.click(row)
    expect(api.search).toHaveBeenCalledWith('潮汐表')
    expect(api.pickRow).not.toHaveBeenCalled()
  })

  it('reads and keeps no picks with 记住选择 off', async () => {
    const { api } = fakeNewTab({ box: { ...DEFAULT_PREFS.box, learn: false } })
    api.places = vi.fn(async () => ({
      bookmarks: [{ title: '潮汐表', url: 'https://tide.example/' }],
      history: [{ title: '潮汐的成因', url: 'https://why.example/' }],
    }))
    api.boxPicks = vi.fn(async () => recordPick({}, '潮汐', 'https://why.example/'))
    render(<App />)
    await screen.findByRole('textbox')
    type('潮汐')
    const pages = () => screen.getAllByRole('option').map((row) => row.textContent).slice(-2)
    await waitFor(() => expect(pages()).toEqual(['潮汐表书签Enter', '潮汐的成因历史记录填充']))
    fireEvent.click(screen.getByRole('option', { name: /潮汐表/ }))
    await waitFor(() => expect(api.open).toHaveBeenCalledWith('https://tide.example/', true), { timeout: 2000 })
    expect(api.boxPicks).not.toHaveBeenCalled()
    expect(api.pickRow).not.toHaveBeenCalled()
  })

  it('narrows the rows to one source under a local prefix, asking for its own words', async () => {
    const { api } = fakeNewTab()
    api.places = vi.fn(async (text: string) => ({
      bookmarks: [{ title: `书签 ${text}`, url: 'https://tide.example/' }],
      history: [{ title: `历史 ${text}`, url: 'https://why.example/' }],
    }))
    render(<App />)
    await screen.findByRole('textbox')
    type('bm 潮汐')
    await waitFor(() => expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual(['书签 潮汐书签Enter']))
    expect(api.places).toHaveBeenLastCalledWith('潮汐', { bookmarks: true, history: true })
    // Tab pins it, and the chip says what it does.
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Tab' })
    expect(await screen.findByLabelText('取消搜索范围')).toBeTruthy()
    expect(screen.getByText('只在书签里找')).toBeTruthy()
  })

  it('pins a site scope with the chip left of the text, and the box and the clock say so', async () => {
    fakeNewTab({ backdrop: 'plain' })
    render(<App />)
    await screen.findByRole('textbox')
    type('gh 潮汐')
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Tab' })
    // The chip belongs to the composer, alongside the text field.
    const chip = await screen.findByLabelText('取消搜索范围')
    const inputRow = screen.getByRole('textbox').parentElement
    expect(chip.parentElement?.parentElement).toBe(inputRow)
    expect(chip.parentElement?.textContent).toContain('GitHub')
    // The placeholder says where the words go now.
    expect(screen.getByRole('textbox').getAttribute('placeholder')).toBe('在 GitHub 里搜，Esc 取消')
    expect(screen.getByRole('time')).toBeTruthy()
  })

  it('uses a prefix the user added', async () => {
    const { api } = fakeNewTab({ scopes: [{ key: 'mk', aliases: [], name: '我的搜索', template: 'https://mk.example/s?q={query}' }] })
    api.searchSources = vi.fn(api.searchSources)
    render(<App />)
    await screen.findByRole('textbox')
    type('mk 潮汐')
    await waitFor(() => expect(api.searchSources).toHaveBeenCalled())
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Tab' })
    // A custom scope's chip is its mark and its name; what it does is the title.
    await waitFor(() => expect(screen.getByTitle('在 我的搜索 搜索')).toBeTruthy())
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
    // The jump's short curtain comes first; the page opens as it ends.
    await waitFor(() => expect(api.open).toHaveBeenCalledWith('https://mk.example/s?q=%E6%BD%AE%E6%B1%90', true), { timeout: 2000 })
  })

  it('runs a slash command from the rows, and never sends one to search or an AI', async () => {
    const { api } = fakeNewTab()
    render(<App />)
    await screen.findByRole('textbox')
    type('/')
    await waitFor(() => expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual([
      '设置打开设置Enter',
      '版面换新标签页的排法Enter',
      '新对话清空输入框，回到新标签页Enter',
      '主题浅色、深色或跟随系统Enter',
      '帮助看看输入框能做什么Enter',
    ]))
    fireEvent.click(screen.getByRole('option', { name: /^设置/ }))
    // A column beside the page, not over it: the new tab stays on show.
    expect(await screen.findByRole('dialog', { name: '设置' })).toBeTruthy()
    expect(api.search).not.toHaveBeenCalled()
    expect(api.open).not.toHaveBeenCalled()
  })

  it('opens the help from "/help"', async () => {
    fakeNewTab()
    render(<App />)
    await screen.findByRole('textbox')
    type('/help')
    await waitFor(() => expect(screen.getAllByRole('option')[0].textContent).toBe('帮助看看输入框能做什么Enter'))
    fireEvent.click(screen.getByRole('option'))
    expect(await screen.findByRole('dialog', { name: '输入框能做什么' })).toBeTruthy()
  })

  it('moves with Ctrl+N and Ctrl+P, takes a row with the command key and a number, and takes back one layer with Esc', async () => {
    const { api } = fakeNewTab()
    api.places = vi.fn(async () => ({
      bookmarks: [{ title: '潮汐表', url: 'https://tide.example/' }],
      history: [{ title: '潮汐的成因', url: 'https://why.example/' }],
    }))
    render(<App />)
    await screen.findByRole('textbox')
    const box = screen.getByRole('textbox')
    type('潮汐')
    // The box's rows lead (the primary action, then the cross-target
    // shortcuts); the browser's pages close the list.
    const rows = await waitFor(() => {
      const found = screen.getAllByRole('option')
      expect(found).toHaveLength(7)
      return found
    })
    const listbox = screen.getByRole('listbox', { name: '输入建议' })
    // The listbox names the chosen row, for a screen reader.
    fireEvent.keyDown(box, { key: 'n', ctrlKey: true })
    await waitFor(() => expect(listbox.getAttribute('aria-activedescendant')).toBe(rows[0].id))
    fireEvent.keyDown(box, { key: 'p', ctrlKey: true })
    await waitFor(() => expect(listbox.getAttribute('aria-activedescendant')).toBe(rows[rows.length - 1].id))
    // Esc lets go of the chosen row first…
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(listbox.hasAttribute('aria-activedescendant')).toBe(false)
    // …then a pinned scope.
    type('bm 潮汐')
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))
    fireEvent.keyDown(box, { key: 'Tab' })
    expect(await screen.findByText('只在书签里找')).toBeTruthy()
    fireEvent.keyDown(box, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByText('只在书签里找')).toBeNull())
    // The command key with a number opens that row (a history row only fills
    // the box now, so a bookmark stands in).
    type('潮汐')
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(7))
    fireEvent.keyDown(box, { key: '6', metaKey: true })
    await waitFor(() => expect(api.open).toHaveBeenCalledWith('https://tide.example/', true), { timeout: 2000 })
  })

  it('leaves a plain digit in a question as text', async () => {
    const { api } = fakeNewTab()
    api.places = vi.fn(async () => ({ bookmarks: [{ title: '潮汐表', url: 'https://tide.example/' }], history: [] }))
    render(<App />)
    await screen.findByRole('textbox')
    type('潮汐')
    await screen.findByRole('option', { name: /潮汐表/ })
    fireEvent.keyDown(screen.getByRole('textbox'), { key: '1' })
    expect(api.open).not.toHaveBeenCalled()
    expect(api.search).not.toHaveBeenCalled()
  })

  it('asks for no bookmarks or history at all with both off', async () => {
    const { api } = fakeNewTab({ box: { ...DEFAULT_PREFS.box, bookmarks: false, history: false } })
    api.places = vi.fn(async () => ({ bookmarks: [], history: [] }))
    render(<App />)
    await screen.findByRole('textbox')
    type('潮汐')
    await new Promise((done) => setTimeout(done, 50))
    expect(api.places).not.toHaveBeenCalled()
  })
})

describe('the clock', () => {
  it('reads 12 hours and shows seconds when Settings say so', async () => {
    fakeNewTab({ clock: { format: '12', seconds: true, face: 'plain', size: 'large', font: 'default', weight: 'thin' } })
    render(<App />)
    const time = await screen.findByRole('time')
    // The time and the 上午/下午 label beside it.
    expect(time.textContent).toMatch(/^(1[0-2]|[1-9]):\d{2}:\d{2}(上午|下午)$/)
    fireEvent.click(time)
    expect(screen.getByTitle('退出专注')).toBeTruthy()
    expect(screen.getByRole('time').style.fontSize).toContain('136px')
    fireEvent.keyDown(window, {key: 'Escape'})
    expect(screen.getByTitle('专注模式')).toBeTruthy()
  })

  it('stacks the hours over the minutes in the stacked face', async () => {
    fakeNewTab({ clock: { format: '24', seconds: false, face: 'stacked', size: 'small', font: 'default', weight: 'thin' } })
    render(<App />)
    const time = await screen.findByRole('time')
    fireEvent.click(time)
    const hero = screen.getByRole('time')
    expect(hero.getAttribute('data-face')).toBe('stacked')
    expect(hero.querySelector('br')).toBeTruthy()
    expect(hero.style.fontSize).toContain('88px')
  })

  it('takes the font and weight Settings chose', async () => {
    fakeNewTab({ clock: { format: '24', seconds: false, face: 'plain', size: 'medium', font: 'serif', weight: 'bold' } })
    render(<App />)
    const time = await screen.findByRole('time')
    fireEvent.click(time)
    expect(screen.getByRole('time').style.fontFamily).toBe('var(--font-serif)')
    expect(screen.getByRole('time').style.fontWeight).toBe('700')
    // The smallest size, and the thin default: the type's own look.
    expect(screen.getByRole('time').style.fontSize).toContain('108px')
  })
})

describe('a line for the day', () => {
  it('is not under the clock unless it is turned on', async () => {
    fakeNewTab()
    render(<App />)
    await screen.findByRole('time')
    expect(screen.queryByText(/——/)).toBeNull()
  })

  it('is under the clock when turned on, the same one all day', async () => {
    fakeNewTab({ dayLine: true })
    render(<App />)
    await screen.findByRole('time')
    const line = screen.getByText(/——/)
    expect(screen.getByRole('main').contains(line)).toBe(true)
    const text = line.textContent
    // A second render an hour later does not change it.
    expect(line.textContent).toBe(text)
  })
})

describe('the new tab’s picture', () => {
  it('fetches Bing’s picture of the day for a picture backdrop, and shows what came', async () => {
    const { api } = fakeNewTab({ backdrop: 'picture', picture: { source: 'bing', link: null } })
    let shown: string | null = null
    api.refreshPicture = vi.fn(async () => {
      shown = 'blob:bing'
      return { ok: true, fetched: true }
    })
    api.background = async () => shown
    render(<App />)
    await waitFor(() => expect(api.refreshPicture).toHaveBeenCalled())
    // The picture is drawn with the rest, once it is in.
    const picture = await waitFor(() => {
      const found = document.querySelector('img[src^="blob:"]')
      expect(found).toBeTruthy()
      return found as HTMLImageElement
    })
    expect(picture.src).toContain('blob:bing')
  })

  it('fetches nothing for an upload, which is already there', async () => {
    const { api } = fakeNewTab({ backdrop: 'picture', picture: { source: 'upload', link: null } })
    api.background = async () => 'blob:mine'
    api.refreshPicture = vi.fn(async () => ({ ok: true }))
    render(<App />)
    await screen.findByRole('textbox')
    expect(api.refreshPicture).not.toHaveBeenCalled()
  })
})

describe('the new tab’s bookmarks', () => {
  const tree = [
    { id: 'p1', title: '一', url: 'https://one.example/' },
    { id: 'f1', title: '工作', children: [
      { id: 'p2', title: '二', url: 'https://two.example/' },
      { id: 'f2', title: '旧', children: [{ id: 'p3', title: '三', url: 'https://three.example/' }] },
    ] },
  ]

  it('is not read at all when off, which is as made', async () => {
    const { api } = fakeNewTab()
    api.bookmarkTree = vi.fn(async () => tree)
    render(<App />)
    await screen.findByRole('textbox')
    expect(screen.queryByRole('navigation', { name: '书签' })).toBeNull()
    expect(api.bookmarkTree).not.toHaveBeenCalled()
  })

  it('shows a bar of the first level, a folder opening its pages in place', async () => {
    const { api } = fakeNewTab({ bookmarks: 'bar', rows: [{ id: 'bookmarks', on: true }, { id: 'history', on: true }, { id: 'sites', on: true }] })
    api.bookmarkTree = vi.fn(async () => tree)
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    fireEvent.click(screen.getByRole('button', {name: '精选书签'}))
    const bar = await screen.findByRole('navigation', { name: '书签' })
    expect([...bar.querySelectorAll('a')].map((a) => a.getAttribute('title'))).toEqual(['一'])
    fireEvent.click(within(bar).getByRole('button', { name: /工作/ }))
    await waitFor(() => expect([...bar.querySelectorAll('a')].map((a) => a.getAttribute('title'))).toEqual(['一', '二']))
    // The folder inside it opens in place too.
    fireEvent.click(within(bar).getByRole('button', { name: /旧/ }))
    await waitFor(() => expect([...bar.querySelectorAll('a')].map((a) => a.getAttribute('title'))).toEqual(['一', '二', '三']))
  })

  it('shows a grid of every page under the folders', async () => {
    const { api } = fakeNewTab({ bookmarks: 'grid', rows: [{ id: 'bookmarks', on: true }, { id: 'history', on: true }, { id: 'sites', on: true }] })
    api.bookmarkTree = vi.fn(async () => tree)
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    fireEvent.click(screen.getByRole('button', {name: '精选书签'}))
    const grid = await screen.findByRole('navigation', { name: '书签' })
    expect([...grid.querySelectorAll('a')].map((a) => a.getAttribute('title'))).toEqual(['一', '二', '三'])
  })
})

describe('the new tab sites', () => {
  it('updates the shortcuts under the search box as icon settings change', async () => {
    const { prefs } = fakeNewTab({ siteRow: { ...SITE_ROW_DEFAULT, size: 'small', radius: 'sharp' } })
    render(<App />)
    const pins = await screen.findByRole('navigation', { name: '快捷入口' })
    const icon = within(pins).getByRole('link', { name: 'GitHub' }).querySelector('img')!
    expect(icon.width).toBe(20)
    expect(icon.parentElement?.classList.contains('rounded-sm')).toBe(true)

    await openSettings()
    const settings = within(await screen.findByRole('dialog', { name: '设置' }))
    fireEvent.click(settings.getByRole('button', { name: '常用网址' }))
    fireEvent.click(settings.getByRole('button', { name: '大' }))
    fireEvent.click(settings.getByRole('button', { name: '圆形' }))
    expect(icon.width).toBe(30)
    expect(icon.parentElement?.style.width).toBe('56px')
    expect(icon.parentElement?.classList.contains('rounded-full')).toBe(true)
    expect(prefs.current.siteRow).toMatchObject({ size: 'large', radius: 'round' })

    fireEvent.click(settings.getByRole('button', { name: '关闭设置' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '设置' })).toBeNull())
    expect(within(pins).getAllByRole('link')).toHaveLength(6)
    expect(icon.parentElement?.classList.contains('rounded-full')).toBe(true)
  })

  it('shows the built-in list, not the browser’s most visited, and the user’s own before them', async () => {
    const { prefs } = fakeNewTab({ customSites: [{ title: '我的博客', url: 'https://blog.example/' }] }, [
      { title: '一个刚去过的地方', url: 'https://recent.example/' },
    ])
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    const row = await screen.findByRole('navigation', { name: '常用网站' })
    const names = [...row.querySelectorAll('a')].map((a) => a.getAttribute('title'))
    expect(names).toEqual(['我的博客', 'GitHub', '知乎', '哔哩哔哩', '少数派', 'MDN', '掘金', 'V2EX'])
    // The browser's most visited are not this row's — the history row below is.
    expect(names).not.toContain('一个刚去过的地方')
    fireEvent.click(screen.getByRole('button', { name: '添加常用网站' }))
    fireEvent.change(await screen.findByLabelText('网址'), { target: { value: 'example.com/docs' } })
    fireEvent.click(screen.getByRole('button', { name: '添加' }))
    await waitFor(() => expect(prefs.current.customSites).toEqual([
      { title: '我的博客', url: 'https://blog.example/' },
      { title: 'example.com', url: 'https://example.com/docs' },
    ]))
  })

  it('does not add a site the user already has, however its address is written', async () => {
    const { prefs } = fakeNewTab({ customSites: [{ title: 'GitHub', url: 'https://github.com/' }] })
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    fireEvent.click(await screen.findByRole('button', { name: '添加常用网站' }))
    fireEvent.change(await screen.findByLabelText('网址'), { target: { value: 'GitHub.com' } })
    fireEvent.click(screen.getByRole('button', { name: '添加' }))
    expect((await screen.findByRole('alert')).textContent).toBe('这个网站已经在常用网站里了')
    expect(prefs.current.customSites).toHaveLength(1)
  })

  it('says what is wrong with something that is not an address', async () => {
    fakeNewTab()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    fireEvent.click(await screen.findByRole('button', { name: '添加常用网站' }))
    fireEvent.change(await screen.findByLabelText('网址'), { target: { value: 'readme.md' } })
    fireEvent.click(screen.getByRole('button', { name: '添加' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
  })

  it('deletes a site the user added, and hides a built-in one, each undone from the row', async () => {
    const { prefs } = fakeNewTab({ customSites: [{ title: '我的博客', url: 'https://blog.example/' }] })
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: '删掉 我的博客' })))
    expect(prefs.current.customSites).toEqual([])
    // The row says what left and offers it back.
    expect((await screen.findByRole('status', { name: '已移除' })).textContent).toContain('我的博客')
    fireEvent.click(screen.getByRole('button', { name: '撤销' }))
    await waitFor(() => expect(prefs.current.customSites).toEqual([{ title: '我的博客', url: 'https://blog.example/' }]))
    fireEvent.click(await screen.findByRole('button', { name: '不再显示 GitHub' }))
    expect(prefs.current.hiddenSites).toEqual(['https://github.com/'])
    fireEvent.click(screen.getByRole('button', { name: '撤销' }))
    await waitFor(() => expect(prefs.current.hiddenSites).toEqual([]))
  })

  it('puts a site the user added back where they had it', async () => {
    const mine = ['甲', '乙', '丙'].map((title, i) => ({ title, url: `https://${i}.example/` }))
    const { prefs } = fakeNewTab({ customSites: mine })
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: '删掉 乙' })))
    expect(prefs.current.customSites).toEqual([mine[0], mine[2]])
    fireEvent.click(screen.getByRole('button', { name: '撤销' }))
    await waitFor(() => expect(prefs.current.customSites).toEqual(mine))
  })

  it('offers back every tile taken off in a row, not just the last', async () => {
    const mine = ['甲', '乙', '丙'].map((title, i) => ({ title, url: `https://${i}.example/` }))
    const { prefs } = fakeNewTab({ customSites: mine })
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: '删掉 甲' })))
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: '不再显示 GitHub' })))
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: '删掉 丙' })))
    expect(prefs.current.customSites).toEqual([mine[1]])
    expect(screen.getByRole('status', { name: '已移除' }).textContent).toContain('甲、GitHub、丙')
    fireEvent.click(screen.getByRole('button', { name: '撤销' }))
    await waitFor(() => expect(prefs.current.customSites).toEqual(mine))
    expect(prefs.current.hiddenSites).toEqual([])
  })

  it('keeps a tile a link: Enter opens it, and Space picks it up to move', async () => {
    fakeNewTab()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    const tile = within(await screen.findByRole('navigation', {name: '常用网站'})).getByRole('link', { name: 'GitHub' })
    tile.focus()
    // fireEvent says whether the page let the key do what it does (false: prevented).
    expect(fireEvent.keyDown(tile, { key: 'Enter', code: 'Enter' })).toBe(true)
    expect(fireEvent.keyDown(tile, { key: ' ', code: 'Space' })).toBe(false)
  })

  it('skips history reads when both history sources are disabled', async () => {
    const { api } = fakeNewTab({
      box: { ...DEFAULT_PREFS.box, history: false },
      rows: DEFAULT_PREFS.rows.map((row) => row.id === 'history' ? { ...row, on: false } : row),
    })
    api.recentHistory = vi.fn(async () => [])
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    await screen.findByRole('navigation', { name: '常用网站' })
    expect(api.recentHistory).not.toHaveBeenCalled()
  })

  it('uses the saved tile count and size and lets the drawer fit columns to its width', async () => {
    fakeNewTab({ siteRow: { count: 6, columns: 5, size: 'small', radius: 'soft', showNames: true } })
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    const row = await screen.findByRole('navigation', { name: '常用网站' })
    expect([...row.querySelectorAll('a')].map((a) => a.getAttribute('title'))).toEqual(['GitHub', '知乎', '哔哩哔哩', '少数派', 'MDN', '掘金'])
    expect(row.style.gridTemplateColumns).toBe('')
    const tile = row.querySelector('a span') as HTMLElement
    expect(tile.style.width).toBe('36px')
  })

  it('draws the icon round as picked, and can take the names off', async () => {
    fakeNewTab({ siteRow: { ...SITE_ROW_DEFAULT, radius: 'round', showNames: false } })
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    const row = await screen.findByRole('navigation', { name: '常用网站' })
    // The round ground is the tile's own first span, carrying the capsule class.
    const ground = row.querySelector('a span') as HTMLElement
    expect(ground.className).toContain('rounded-full')
    // Names off: the tile's text is only the favicon's own fallback letter if
    // it has one — no name line under the icon.
    expect(row.querySelector('a')!.textContent).not.toContain('GitHub')
    expect(row.querySelector('a')!.getAttribute('title')).toBe('GitHub')
  })

  it('lets a click end a drag without opening the site', async () => {
    fakeNewTab()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: '展开抽屉' }))
    const row = await screen.findByRole('navigation', { name: '常用网站' })
    const tile = row.querySelector('a') as HTMLAnchorElement
    // The browser's own link drag (which dnd-kit's pointer flow never hears)
    // is turned away at the tile...
    expect(fireEvent.dragStart(tile)).toBe(false)
    // dnd-kit stops the click of a drag it took, but only by propagation: the
    // link's default — opening — still runs, so the row itself refuses a click
    // that lands far from where its pointer went down (a drag coming back up).
    // (A pointer's click says `detail` 1; a keyboard's has none.)
    fireEvent.pointerDown(tile, { button: 0, clientX: 100, clientY: 100 })
    expect(fireEvent.click(tile, { detail: 1, clientX: 240, clientY: 100 })).toBe(false)
    // A plain click, barely moved, is not a drag: it opens.
    fireEvent.pointerDown(tile, { button: 0, clientX: 100, clientY: 100 })
    expect(fireEvent.click(tile, { detail: 1, clientX: 103, clientY: 101 })).toBe(true)
    // Enter on the focused tile is a click with no pointer at all (detail 0):
    // it is never a drag coming back up, however far from the last press it is.
    fireEvent.pointerDown(tile, { button: 0, clientX: 100, clientY: 100 })
    expect(fireEvent.click(tile, { detail: 0, clientX: 240, clientY: 100 })).toBe(true)
  })

  it('a drag rearranges the sites the user arranged, and takes a built-in one into them', async () => {
    // The rule the row follows, checked on its own: dnd-kit's own pointer
    // handling is not what is under test, and jsdom has no layout to drag on.
    const custom = [
      { title: '一', url: 'https://one.example/' },
      { title: '二', url: 'https://two.example/' },
    ]
    expect(reorderSites(custom, custom[0], custom[1]).map((site) => site.title)).toEqual(['二', '一'])
    // Dropped on a built-in one, it goes to the end of the user's; dropped on
    // one of them, it lands where that one is.
    const builtin = { title: 'GitHub', url: 'https://github.com/' }
    expect(reorderSites(custom, builtin, custom[1]).map((site) => site.title)).toEqual(['一', 'GitHub', '二'])
    expect(reorderSites(custom, builtin, builtin).map((site) => site.title)).toEqual(['一', '二', 'GitHub'])
  })
})

describe('the box\'s pickers', () => {
  it('says it is reading in single mode, then takes a later read without a second click', async () => {
    const { api, emit } = installFakeApi()
    let first!: (choices: { models: { id: string; name: string }[]; model?: string; efforts: { id: string; name: string }[]; effort?: string; files: boolean; documents: boolean }) => void
    api.chatChoices.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          first = resolve
        }),
    )
    window.newtab = fakeNewTab().api
    document.documentElement.dataset.page = 'newtab'
    render(<App />)
    // The box keeps to a mark and an input until there's a question; typing
    // one unfolds the model row, which says it's reading rather than staying
    // empty.
    const box = await screen.findByRole('textbox')
    fireEvent.change(box, { target: { value: '问点什么' } })
    expect(await screen.findByText('正在读取模型…')).toBeTruthy()
    await act(async () => first({ models: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], efforts: [], files: true, documents: true }))
    expect(await screen.findByRole('combobox', { name: '模型' })).toBeTruthy()
    // The worker reads again behind it: the box shows the new set itself.
    await act(async () => {
      emit('onChoices', {
        platform: 'claude',
        model: null,
        choices: { models: [{ id: 'c', name: 'C' }, { id: 'd', name: 'D' }], efforts: [], files: true, documents: true },
      })
    })
    // The select now offers what the worker read, with no second click.
    await act(async () => {
      const select = screen.getByRole('combobox', { name: '模型' }) as HTMLElement
      select.click()
    })
    expect(await screen.findByRole('option', { name: 'C' })).toBeTruthy()
  })
})

describe('asking the platforms', () => {
  /** The box with `text` typed, and Enter. */
  const ask = async (text: string) => {
    const box = await screen.findByRole('textbox')
    fireEvent.change(box, { target: { value: text } })
    fireEvent.keyDown(box, { key: 'Enter' })
    return box
  }

  it('asks one platform on its own page, and keeps nothing here', async () => {
    installFakeApi()
    const { api } = fakeNewTab()
    window.newtab = api
    document.documentElement.dataset.page = 'newtab'
    render(<App />)
    await ask('今天写什么')
    await waitFor(() => expect(api.askInSite).toHaveBeenCalledTimes(1))
    expect(api.askInSite).toHaveBeenCalledWith(expect.objectContaining({ platforms: ['claude'], text: '今天写什么' }))
    // Several platforms are the windows' business, not the site's one page.
    expect(api.askInPanels).not.toHaveBeenCalled()
  })

  it('opens one window per platform when several are chosen', async () => {
    installFakeApi()
    const { api } = fakeNewTab()
    window.newtab = api
    document.documentElement.dataset.page = 'newtab'
    render(<App />)
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: '@' } })
    fireEvent.click(await screen.findByRole('button', { name: '多家' }))
    fireEvent.click(await screen.findByTitle(/^DeepSeek/))
    fireEvent.click(await screen.findByTitle(/^Kimi/))
    fireEvent.click(await screen.findByTitle(/^Claude/))
    await ask('多模态模型的发展')
    await waitFor(() => expect(api.askInPanels).toHaveBeenCalledTimes(1))
    expect(api.askInPanels).toHaveBeenCalledWith(
      expect.objectContaining({ platforms: ['deepseek', 'kimi'], text: '多模态模型的发展' }),
    )
    expect(api.askInSite).not.toHaveBeenCalled()
  })

  it('names the platform whose page would not take it', async () => {
    installFakeApi()
    const { api } = fakeNewTab()
    api.askInPanels = vi.fn(async () => [{ platform: 'kimi' as const, error: '没找到输入框' }])
    window.newtab = api
    document.documentElement.dataset.page = 'newtab'
    render(<App />)
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: '@' } })
    fireEvent.click(await screen.findByRole('button', { name: '多家' }))
    fireEvent.click(await screen.findByTitle(/^DeepSeek/))
    fireEvent.click(await screen.findByTitle(/^Kimi/))
    fireEvent.click(await screen.findByTitle(/^Claude/))
    await ask('多模态模型的发展')
    // The windows are in front: the note waits under the box for the way back.
    expect(await screen.findByText('Kimi：没找到输入框')).toBeTruthy()
  })
})

describe('settings drawer', () => {
  it('previews site changes in the workspace and keeps scrolling and Escape local to each pane', async () => {
    fakeNewTab()
    render(<App />)
    await openSettings()
    const panel = await screen.findByRole('dialog', { name: '设置' })
    fireEvent.wheel(panel, { deltaY: 60 })
    expect(screen.queryByRole('dialog', { name: '工作抽屉' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '展开抽屉' }))
    const drawer = await screen.findByRole('dialog', { name: '工作抽屉' })
    fireEvent.wheel(panel, { deltaY: -60 })
    fireEvent.click(within(panel).getByRole('button', { name: '常用网址' }))
    fireEvent.click(within(panel).getByRole('button', { name: '大' }))
    expect(within(drawer).getByRole('link', { name: 'GitHub' }).querySelector('img')?.width).toBe(30)
    fireEvent.keyDown(drawer, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: '工作抽屉' })).toBeNull()
    expect(screen.getByRole('dialog', { name: '设置' })).toBe(panel)
  })

  it('preserves the active workspace tab when opening and closing settings from the keyboard', async () => {
    fakeNewTab()
    render(<App />)
    await screen.findByRole('textbox')
    fireEvent.keyDown(window, { key: 'ArrowDown', altKey: true })
    const drawer = await screen.findByRole('dialog', { name: '工作抽屉' })
    fireEvent.click(within(drawer).getByRole('button', { name: '快捷工具' }))
    fireEvent.keyDown(window, { key: ',', metaKey: true })
    const panel = await screen.findByRole('dialog', { name: '设置' })
    expect(screen.getByRole('dialog', { name: '工作抽屉' })).toBe(drawer)
    fireEvent.keyDown(panel, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '设置' })).toBeNull())
    expect(screen.getByRole('button', { name: '快捷工具', pressed: true })).toBeTruthy()
  })

  it('keeps the wave at full brightness while previewing settings', async () => {
    fakeNewTab({ backdrop: 'wave' })
    render(<App />)
    await openSettings()
    await screen.findByRole('dialog', { name: '设置' })
    expect(document.querySelector<HTMLCanvasElement>('.new-tab > canvas')?.style.opacity).toBe('1')
  })

  it('applies the saved drawer width, supports keyboard resizing and restores the default', async () => {
    const { prefs } = fakeNewTab({ sidebarWidth: 320 })
    render(<App />)
    await openSettings()
    const handle = await screen.findByRole('separator', { name: '调整设置栏宽度' })
    const width = () => document.documentElement.style.getPropertyValue('--settings-width')
    expect(width()).toBe('320px')
    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    expect(width()).toBe('336px')
    expect(prefs.current.sidebarWidth).toBe(336)
    fireEvent.keyDown(handle, { key: 'Home' })
    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(width()).toBe('280px')
    fireEvent.doubleClick(handle)
    expect(prefs.current.sidebarWidth).toBe(DEFAULT_PREFS.sidebarWidth)
    fireEvent.click(screen.getByRole('button', { name: '关闭设置' }))
    await waitFor(() => expect(width()).toBe(''))
  })

  it('opens on the right of the existing stage and closes with its button', async () => {
    installFakeApi()
    window.newtab = fakeNewTab().api
    document.documentElement.dataset.page = 'newtab'
    render(<App />)
    await openSettings()
    const panel = await screen.findByRole('dialog', { name: '设置' })
    const home = document.querySelector('.new-tab')
    expect(home?.getAttribute('data-settings-open')).toBe('true')
    expect(panel.getAttribute('data-side')).toBe('right')
    expect(within(panel).getByRole('navigation', { name: '设置分类' })).toBeTruthy()
    expect(document.querySelector('textarea')).toBeTruthy()
    await act(async () => fireEvent.click(within(panel).getByRole('button', { name: '关闭设置' })))
    // It slides out before it goes; jsdom has no animations, so wait for the exit to finish.
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '设置' })).toBeNull())
    expect(home?.getAttribute('data-settings-open')).toBe('false')
  })
})


export async function openSettings(): Promise<void> {
  await act(async () => {
    fireEvent.click(await screen.findByRole('button', { name: '设置' }))
  })
}

describe('the greeting and the sidebar', () => {
  it('shows a compact time and date in the header', async () => {
    installFakeApi()
    const page = fakeNewTab()
    window.newtab = page.api
    document.documentElement.dataset.page = 'newtab'
    render(<App />)
    const clock = await screen.findByRole('time')
    expect(clock.closest('header')).toBeTruthy()
    expect(clock.parentElement?.textContent).toMatch(/\d+月\d+日周[一二三四五六日天]/)
  })

  it('returns to the stage on Escape from settings', async () => {
    fakeNewTab()
    render(<App/>)
    await openSettings()
    fireEvent.keyDown(await screen.findByRole('dialog', {name: '设置'}), {key: 'Escape'})
    await waitFor(() => expect(screen.queryByRole('dialog', {name: '设置'})).toBeNull())
  })
})

it('keeps the drawer closed until wheel or shortcut and restores the stage on Escape', async () => {
  fakeNewTab()
  render(<App />)
  await screen.findByRole('textbox')
  expect(screen.queryByRole('navigation', { name: '常用网站' })).toBeNull()
  fireEvent.wheel(window, { deltaY: 22 })
  expect(screen.queryByRole('dialog', { name: '工作抽屉' })).toBeNull()
  fireEvent.wheel(window, { deltaY: 60 })
  expect(await screen.findByRole('navigation', { name: '常用网站' })).toBeTruthy()
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.queryByRole('dialog', { name: '工作抽屉' })).toBeNull()
  fireEvent.keyDown(window, { key: 'ArrowDown', altKey: true })
  expect(screen.getByRole('dialog', { name: '工作抽屉' })).toBeTruthy()
})

it('opens context from the inline @ button and returns to the draft with Escape', async () => {
  const { api } = fakeNewTab()
  api.context = { list: async () => [], read: vi.fn() }
  render(<App />)
  const box = await screen.findByRole('textbox') as HTMLTextAreaElement
  expect(box.placeholder).toBe('搜索、提问或输入网址')
  fireEvent.change(box, { target: { value: '整理一下' } })
  fireEvent.click(screen.getByRole('button', { name: '引用上下文' }))
  expect(screen.getByRole('listbox', { name: '选择平台' })).toBeTruthy()
  expect(box.value).toBe('整理一下 @')
  fireEvent.keyDown(box, { key: 'Escape' })
  expect(box.value.trim()).toBe('整理一下')
  expect(api.context.read).not.toHaveBeenCalled()
})

it('summarizes the active group in one click without sending the draft', async () => {
  const { api } = fakeNewTab()
  const pages = [1, 2].map(id => ({ id, title: '网页' + id, url: 'https://example.org/' + id }))
  api.context = {
    list: async () => [{ key: 'group:5', title: '工作', group: true, current: true, pages }],
    read: vi.fn(async () => pages.map(p => ({ ...p, text: '正文' + p.id }))),
  }
  render(<App />)
  fireEvent.change(await screen.findByRole('textbox'), { target: { value: '私人草稿' } })
  fireEvent.click(await screen.findByRole('button', { name: /汇总标签组/ }))
  await waitFor(() => expect(api.askInSite).toHaveBeenCalledOnce())
  expect(api.context.read).toHaveBeenCalledWith(pages)
  const prompt = vi.mocked(api.askInSite).mock.calls[0][0].text
  expect(prompt).toMatch(/正文1[\s\S]*正文2[\s\S]*汇总/)
  expect(prompt).not.toContain('私人草稿')
})

it('shows adapter snapshots and sends a review only after both answers finish', async () => {
  const { api } = fakeNewTab()
  localStorage.setItem('baseplate.lastPlatforms', JSON.stringify(['claude','deepseek']))
  const done = [{platform: 'claude', text: '回复甲', done: true}, {platform: 'deepseek', text: '回复乙', done: true}]
  api.panelReplies = vi.fn().mockResolvedValueOnce([{...done[0], done: false}, done[1]])
    .mockResolvedValueOnce(done).mockResolvedValue([...done, { platform: 'kimi', review: true, text: '综合结论', done: true }])
  api.reviewPanels = vi.fn(async () => '已发送')
  render(<App/>)
  const box = await screen.findByRole('textbox')
  fireEvent.change(box, {target: {value: '请比较'}})
  fireEvent.keyDown(box, {key: 'Enter'})
  await screen.findByText('回复甲')
  const review = screen.getByRole('button', {name: '一键交叉评审'}) as HTMLButtonElement
  expect(review.disabled).toBe(true)
  await waitFor(() => expect(review.disabled).toBe(false), {timeout: 2500})
  fireEvent.change(screen.getByRole('combobox', {name: '裁判模型'}), {target: {value: 'kimi'}})
  fireEvent.click(review)
  expect(api.reviewPanels).toHaveBeenCalledWith(vi.mocked(api.askInPanels).mock.calls[0][0].roundId, 'kimi')
  expect(await screen.findByText('综合结论')).toBeTruthy()
})

describe('the platform picker and masthead', () => {
  it('keeps platforms behind the current mark and supports comparing several', async () => {
    const { api } = fakeNewTab()
    render(<App />)
    await screen.findByRole('textbox')
    expect(screen.queryByRole('listbox', { name: '选择平台' })).toBeNull()
    expect(screen.queryByRole('button', { name: /快捷切换/ })).toBeNull()
    fireEvent.click(screen.getByLabelText('切换平台，当前Claude'))
    fireEvent.click(screen.getByTitle('Kimi'))
    expect(screen.getByLabelText('切换平台，当前Kimi')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '多家' }))
    fireEvent.click(screen.getByTitle('DeepSeek'))
    expect(screen.getByLabelText('切换平台，当前DeepSeek、Kimi')).toBeTruthy()
    const box = screen.getByRole('textbox')
    fireEvent.change(box, { target: { value: '对比一下两者' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    await waitFor(() => expect(api.askInPanels).toHaveBeenCalledOnce())
    expect(api.askInPanels).toHaveBeenCalledWith(expect.objectContaining({ platforms: ['kimi', 'deepseek'] }))
  })

  it('shows the greeting masthead with the clock widget on, and hides it when off', async () => {
    fakeNewTab({ widgets: { clock: true } })
    const first = render(<App />)
    await screen.findByRole('textbox')
    expect(document.querySelector('.stage-masthead')).toBeTruthy()
    expect(document.querySelector('.masthead-telemetry')?.textContent).toContain('Claude')
    fireEvent.click(screen.getByLabelText('切换平台，当前Claude'))
    fireEvent.click(screen.getByTitle('DeepSeek'))
    await waitFor(() => expect(document.querySelector('.masthead-telemetry')?.textContent).toContain('DeepSeek'))
    first.unmount()
    fakeNewTab({ widgets: { clock: false } })
    render(<App />)
    await screen.findByRole('textbox')
    expect(document.querySelector('.stage-masthead')).toBeNull()
  })
})
