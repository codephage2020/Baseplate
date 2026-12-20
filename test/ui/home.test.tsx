// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Places } from '../../src/shared/newtab'
import { SITE_PLATFORMS } from '../../src/shared/platforms'
import { Home } from '../../src/ui/Home'
import { chooseFrom, installFakeApi } from './fake-api'

/** The platforms are behind the box's one mark: open it the way a person
    would, with "@" — the picker is the filter's own list. */
const show = () => {
  const box = screen.getByRole('textbox') as HTMLTextAreaElement
  if (!box.value.startsWith('@')) fireEvent.change(box, { target: { value: '@' } })
}
const many = () => {
  show()
  fireEvent.click(screen.getByRole('button', { name: '多家' }))
}
const pick = (name: string) => {
  show()
  return screen.getByTitle(new RegExp(`^${name}`))
}
/** What the box is aimed at, as its own words say it (the mark is canvas). */
const aimed = () => (screen.getByRole('textbox') as HTMLTextAreaElement).placeholder
const type = (text: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value: text } })
const enter = () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  try {
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
    act(() => vi.advanceTimersByTime(900))
  } finally {
    vi.useRealTimers()
  }
}

beforeEach(() => {
  installFakeApi()
  localStorage.clear()
})

describe('Home', () => {
  it('asks one platform by default, and a click picks another', () => {
    const onStart = vi.fn()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={onStart} />)
    expect(aimed()).toBe('问 Claude')
    fireEvent.click(pick('DeepSeek'))
    expect(aimed()).toBe('问 DeepSeek')
    type('什么是潮汐')
    enter()
    expect(onStart).toHaveBeenCalledWith(['deepseek'], '什么是潮汐', {})
  })

  it('asks several when 多选 is on, and remembers the pick', () => {
    const onStart = vi.fn()
    const { unmount } = render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={onStart} />)
    many()
    fireEvent.click(pick('Kimi'))
    type('比较一下')
    enter()
    expect(onStart).toHaveBeenCalledWith(['claude', 'kimi'], '比较一下', {})
    unmount()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} />)
    expect(aimed()).toBe('问 Claude、Kimi')
  })

  it('keeps the displayed platform and the recipient together when leaving multi mode', () => {
    const start = vi.fn()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={start} />)
    many()
    fireEvent.click(pick('Kimi'))
    fireEvent.click(screen.getByRole('button', { name: '一家' }))
    expect(aimed()).toBe('问 Claude')
    type('潮汐')
    enter()
    expect(start).toHaveBeenCalledWith(['claude'], '潮汐', {})
  })

  it('carries the one-or-several switch on the box, before any panel is opened', () => {
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} />)
    // The choice the page exists for is on the box itself: nothing typed, no
    // panel open, both states in sight.
    expect(screen.getByRole('group', { name: '问几家' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '一家' })).toBeNull()
    const many = screen.getByRole('button', { name: '多家' })
    expect(many.getAttribute('aria-pressed')).toBe('false')
    // Turning it to several opens the platforms to pick among them.
    expect(screen.queryByRole('listbox', { name: '选择平台' })).toBeNull()
    fireEvent.click(many)
    expect(screen.getByRole('listbox', { name: '选择平台' })).toBeTruthy()
  })

  it('keeps the several platforms when the box\'s own first row is taken', async () => {
    const onStart = vi.fn()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={onStart} web={{ open: vi.fn(), search: vi.fn() }} />)
    many()
    fireEvent.click(pick('Kimi'))
    // The panel put away, the platforms it named kept; the rows come back.
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('listbox', { name: '选择平台' })).toBeNull())
    type('比较一下')
    // The first row is the box's own: it says whom the question reaches, and
    // taking it asks all of them rather than turning back into one.
    const first = screen.getAllByRole('option')[0]
    expect(first.textContent).toContain('Claude、Kimi')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    try {
      fireEvent.click(first)
      act(() => vi.advanceTimersByTime(900))
    } finally {
      vi.useRealTimers()
    }
    expect(onStart).toHaveBeenCalledWith(['claude', 'kimi'], '比较一下', {})
    expect(aimed()).toBe('问 Claude、Kimi，或输入网址')
  })

  it('offers 多家 from a search target too, and aims at the platforms', () => {
    localStorage.setItem('baseplate.lastTarget', 'engine:google')
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} web={{ open: vi.fn(), search: vi.fn() }} />)
    expect(aimed()).toBe('用 Google 搜索，或输入网址')
    many()
    // Several platforms are the box's aim now, not a mode on top of a search.
    expect(aimed()).toBe('问 Claude，或输入网址')
    expect(screen.getByRole('button', { name: '一家' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(pick('Kimi'))
    expect(aimed()).toBe('问 Claude、Kimi，或输入网址')
  })

  it('shows each asked platform\'s pickers as its choices arrive, slow ones included', async () => {
    // A site's choices take as long as its page does (Kimi's half a minute): the
    // row says what it is waiting for, and is there from the start, at the height
    // the pickers take, so the box doesn't jump when they land.
    let landKimi!: (c: unknown) => void

    const { api } = installFakeApi({
      choices: {
        claude: { models: [{ id: 'a', name: 'Claude A' }, { id: 'b', name: 'Claude B' }], model: 'a', efforts: [], files: true, documents: true },
      },
    })
    api.chatChoices.mockImplementation(async (id: string) =>
      id === 'kimi'
        ? new Promise((resolve) => (landKimi = resolve as (c: unknown) => void))
        : { models: [{ id: 'a', name: 'Claude A' }, { id: 'b', name: 'Claude B' }], model: 'a', efforts: [], files: true, documents: true },
    )
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} />)
    many()
    fireEvent.click(pick('Kimi'))
    expect(await screen.findByLabelText('Claude 的模型和思考强度')).toBeTruthy()
    expect(screen.getByLabelText('Kimi 的模型和思考强度').textContent).toContain('正在读取模型…')
    await act(async () => landKimi({ models: [{ id: 'k', name: 'Kimi K3' }, { id: 'k2', name: 'Kimi K2' }], model: 'k', efforts: [], files: true, documents: true }))
    await waitFor(() => expect(screen.getByLabelText('Kimi 的模型和思考强度').textContent).toContain('Kimi K3'))
    // Each picker is named for its platform, so the row never reads as one control.
    expect(screen.getByLabelText('Kimi 的模型')).toBeTruthy()
  })

  it('stops waiting for a platform\'s choices the worker could not read', async () => {
    const { api } = installFakeApi()
    api.chatChoices.mockImplementation(async (id: string) => {
      if (id === 'kimi') throw new Error('chatChoices: no answer')
      return { models: [{ id: 'a', name: 'Claude A' }, { id: 'b', name: 'Claude B' }], model: 'a', efforts: [], files: true, documents: true }
    })
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} />)
    many()
    fireEvent.click(pick('Kimi'))
    expect(await screen.findByLabelText('Claude 的模型')).toBeTruthy()
    // Nothing to pick for Kimi then, rather than a row reading forever.
    await waitFor(() => expect(screen.queryByLabelText('Kimi 的模型和思考强度')).toBeNull())
  })

  it('does not send on Enter while an input method is composing', () => {
    const onStart = vi.fn()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={onStart} />)
    type('chao')
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', isComposing: true })
    expect(onStart).not.toHaveBeenCalled()
  })

  it('starts from a carried-over conversation on the chosen platform', () => {
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} draft={'对话记录…'} platform="chatgpt" onStart={vi.fn()} />)
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('对话记录…')
    expect(aimed()).toBe('问 ChatGPT')
  })

  it('walks the platforms with Shift+Tab, round to the one it started on', () => {
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} />)
    const box = screen.getByRole('textbox')
    const start = aimed()
    const seen = new Set([start])
    for (let step = 1; step < SITE_PLATFORMS.length; step += 1) {
      fireEvent.keyDown(box, { key: 'Tab', shiftKey: true })
      seen.add(aimed())
    }
    fireEvent.keyDown(box, { key: 'Tab', shiftKey: true })
    expect(aimed()).toBe(start)
    expect(seen.size).toBe(SITE_PLATFORMS.length)
  })

  it('takes a platform by name with @, and leaves the box empty for the question', () => {
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} />)
    const box = screen.getByRole('textbox') as HTMLTextAreaElement
    type('@ki')
    expect(screen.getByTitle(/^Kimi/)).toBeTruthy()
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(box.value).toBe('')
    expect(aimed()).toBe('问 Kimi')
    type('真正的问题')
    expect(screen.getByRole('button', { name: '提问' })).toBeTruthy()
  })

  it('puts the @ list away with Esc', async () => {
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} />)
    const box = screen.getByRole('textbox') as HTMLTextAreaElement
    type('@cl')
    expect(screen.getByRole('listbox', { name: '选择平台' })).toBeTruthy()
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(box.value).toBe('')
    await waitFor(() => expect(screen.queryByRole('listbox', { name: '选择平台' })).toBeNull())
  })
})

describe('Home: a new chat\'s model, strength and files', () => {
  const deepseek = {
    models: [
      { id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' },
      { id: 'deepseek-v4-pro', name: 'DeepSeek-V4-Pro' },
    ],
    model: 'deepseek-flash',
    efforts: [
      { id: 'none', name: '不思考' },
      { id: 'max', name: '最高' },
    ],
    effort: 'max',
    files: true,
    documents: false,
  }
  const file = new File(['一行字'], 'note.txt', { type: 'text/plain' })

  it('picks the model and thinking strength, attaches files, and starts with them', async () => {
    installFakeApi({ choices: { deepseek } })
    localStorage.setItem('baseplate.lastPlatforms', JSON.stringify(['deepseek']))
    const onStart = vi.fn()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={onStart} />)
    await chooseFrom('模型', 'DeepSeek-V4-Pro')
    await chooseFrom('思考强度', '不思考')
    await act(async () => fireEvent.change(screen.getByTestId('attach-input'), { target: { files: [file] } }))
    expect(screen.getByText('note.txt')).toBeTruthy()
    type('总结一下')
    enter()
    const [platforms, text, start] = onStart.mock.calls[0]
    expect([platforms, text, start.options]).toEqual([['deepseek'], '总结一下', { deepseek: { model: 'deepseek-v4-pro', effort: 'none' } }])
    // jsdom's bytes come from another realm: compare what they say.
    expect(start.attachments.map((a: { name: string; type: string; data: Uint8Array }) => [a.name, a.type, new TextDecoder().decode(a.data)])).toEqual([
      ['note.txt', 'text/plain', '一行字'],
    ])
  })

  it('will not send files to a platform that cannot take them', async () => {
    installFakeApi({ choices: { deepseek } })
    localStorage.setItem('baseplate.lastPlatforms', JSON.stringify(['deepseek']))
    const onStart = vi.fn()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={onStart} />)
    await waitFor(() => expect(window.baseplate.chatChoices).toHaveBeenCalled())
    await act(async () => fireEvent.change(await screen.findByTestId('attach-input'), { target: { files: [file] } }))
    fireEvent.click(pick('Kimi'))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Kimi 现在不能收附件'))
    type('总结一下')
    enter()
    expect(onStart).not.toHaveBeenCalled()
    expect(screen.queryByTestId('attach-input')).toBeNull()
  })
})

describe('Home: several platforms at once', () => {
  it("lets each one's model and strength be chosen apart", async () => {
    const kimi = {
      models: [
        { id: 'kimi-k3', name: 'Kimi K3' },
        { id: 'kimi-k2.6', name: 'Kimi K2.6' },
      ],
      model: 'kimi-k3',
      efforts: [
        { id: 'low', name: '低' },
        { id: 'high', name: '高' },
      ],
      effort: 'high',
      files: true,
      documents: true,
    }
    const deepseek = { ...kimi, models: [{ id: 'flash', name: 'Flash' }, { id: 'pro', name: 'Pro' }], model: 'flash' }
    installFakeApi({ choices: { deepseek, kimi } })
    localStorage.setItem('baseplate.lastPlatforms', JSON.stringify(['deepseek', 'kimi']))
    const onStart = vi.fn()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={onStart} />)
    const kimiRow = await screen.findByRole('listitem', { name: 'Kimi 的模型和思考强度' })
    const deepseekRow = screen.getByRole('listitem', { name: 'DeepSeek 的模型和思考强度' })
    // Each picker is named for its platform: the row is not one control.
    await userEvent.click(within(kimiRow).getByRole('combobox', { name: 'Kimi 的模型' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Kimi K2.6' }))
    await userEvent.click(within(deepseekRow).getByRole('combobox', { name: 'DeepSeek 的思考强度' }))
    await userEvent.click(await screen.findByRole('option', { name: '低' }))
    type('比较一下')
    enter()
    expect(onStart).toHaveBeenCalledWith(['deepseek', 'kimi'], '比较一下', {
      options: { deepseek: { effort: 'low' }, kimi: { model: 'kimi-k2.6' } },
    })
  })
})

describe('Home: documents', () => {
  it('says which platform takes only text and images', async () => {
    installFakeApi({ choices: { deepseek: { models: [], efforts: [], files: true, documents: false } } })
    localStorage.setItem('baseplate.lastPlatforms', JSON.stringify(['deepseek']))
    const onStart = vi.fn()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={onStart} />)
    await waitFor(() => expect(window.baseplate.chatChoices).toHaveBeenCalled())
    const pdf = new File(['%PDF'], 'paper.pdf', { type: 'application/pdf' })
    await act(async () => fireEvent.change(await screen.findByTestId('attach-input'), { target: { files: [pdf] } }))
    expect(screen.getByRole('alert').textContent).toContain('DeepSeek 只收文本文件和图片')
    type('总结一下')
    enter()
    expect(onStart).not.toHaveBeenCalled()
  })
})

describe('Home as the browser new tab', () => {
  const setup = () => {
    const web = { open: vi.fn(), search: vi.fn() }
    const onStart = vi.fn()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={onStart} web={web} />)
    return { web, onStart }
  }

  it('opens a typed address instead of asking it', () => {
    const { web, onStart } = setup()
    type('github.com/codephage2020')
    expect(screen.getByText('网址直达')).toBeTruthy()
    expect(screen.getByRole('button', { name: '前往' })).toBeTruthy()
    enter()
    expect(web.open).toHaveBeenCalledWith('https://github.com/codephage2020', true)
    expect(onStart).not.toHaveBeenCalled()
  })

  it('routes keywords to search, questions to AI and lets Cmd+Enter override', () => {
    const { web, onStart } = setup()
    expect((screen.getByRole('button', { name: '提问' }) as HTMLButtonElement).disabled).toBe(true)
    type('潮汐 成因')
    expect(document.querySelector('.intent-search')).toBeTruthy()
    enter()
    expect(web.search).toHaveBeenCalledWith('潮汐 成因')
    type('如何解释潮汐？')
    expect(document.querySelector('.intent-ai')).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', metaKey: true })
    expect(web.search).toHaveBeenCalledWith('如何解释潮汐？')
    enter()
    expect(onStart).toHaveBeenCalledWith(['claude'], '如何解释潮汐？', {})
  })

  it('pins a prefix with Tab, and searches only there', () => {
    const { web, onStart } = setup()
    const box = screen.getByRole('textbox') as HTMLTextAreaElement
    type('gh 潮汐')
    box.selectionStart = box.selectionEnd = 'gh 潮汐'.length
    fireEvent.keyDown(box, { key: 'Tab' })
    // The pinned scope is a mark, its name and a way out.
    expect(screen.getByTitle('在 GitHub 搜索')).toBeTruthy()
    expect(screen.getByRole('button', { name: '取消搜索范围' })).toBeTruthy()
    enter()
    expect(web.open).toHaveBeenCalledWith('https://github.com/search?q=%E6%BD%AE%E6%B1%90', true)
    expect(onStart).not.toHaveBeenCalled()
  })

  it('folds the model, strength and files strip away while a scope is pinned', async () => {
    installFakeApi({ choices: { claude: { models: [], efforts: [], files: true, documents: false } } })
    const { web } = setup()
    const options = await screen.findByRole('button', { name: '提问选项' })
    expect(options.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByTestId('attach-input')).toBeNull()
    fireEvent.click(options)
    await screen.findByTestId('attach-input')
    // Pin the scope the way a person does: Tab on the prefix.
    const box = screen.getByRole('textbox') as HTMLTextAreaElement
    type('gh 潮汐')
    box.selectionStart = box.selectionEnd = 'gh 潮汐'.length
    fireEvent.keyDown(box, { key: 'Tab' })
    expect(screen.getByTitle('在 GitHub 搜索')).toBeTruthy()
    // Pinned, Enter goes to the scope: nothing to pick or attach any more,
    // even with the question typed.
    type('潮汐')
    await waitFor(() => expect(document.querySelector('[data-slot="composer-extras"]')).toBeNull())
    expect(web.open).not.toHaveBeenCalled()
    // And back out: the strip returns with the AI target.
    fireEvent.click(screen.getByRole('button', { name: '取消搜索范围' }))
    await waitFor(() => expect(document.querySelector('[data-slot="composer-extras"]')).toBeTruthy())
  })

  it('lists an open tab, and Enter searches until that row is chosen', async () => {
    const web = {
      open: vi.fn(),
      search: vi.fn(),
      switchTab: vi.fn(),
      suggest: async () => ({ tabs: [{ id: 9, title: '潮汐', url: 'https://example.com/tide' }], sites: [], hidden: [] }),
    }
    const onStart = vi.fn()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={onStart} web={web} />)
    type('潮汐')
    expect(await screen.findByRole('option', { name: '潮汐已打开的标签' })).toBeTruthy()
    enter()
    expect(web.search).toHaveBeenCalledWith('潮汐')
    expect(onStart).not.toHaveBeenCalled()
    expect(web.switchTab).not.toHaveBeenCalled()
    for (let index = 0; index < 6; index += 1) fireEvent.keyDown(screen.getByRole('textbox'), { key: 'ArrowDown' })
    enter()
    expect(web.switchTab).toHaveBeenCalledWith(9)
  })

  it('lists a bookmark and a visited page as the text changes, and only for the latest text', async () => {
    const replies: Record<string, (found: Places) => void> = {}
    const web = {
      open: vi.fn(),
      search: vi.fn(),
      places: vi.fn((text: string) => new Promise<Places>((done) => void (replies[text] = done))),
    }
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} web={web} />)
    type('潮')
    type('潮汐')
    expect(web.places).toHaveBeenLastCalledWith('潮汐')
    await act(async () =>
      replies['潮汐']({
        bookmarks: [{ title: '潮汐表', url: 'https://example.com/tide' }],
        history: [{ title: '潮汐的成因', url: 'https://example.org/why' }],
      }),
    )
    // The reply for the shorter text comes last, and is dropped.
    await act(async () => replies['潮']({ bookmarks: [{ title: '潮州', url: 'https://example.com/chaozhou' }], history: [] }))
    const options = screen.getAllByRole('option').filter((option) => /书签|历史记录/.test(option.textContent ?? ''))
    expect(options.map((option) => option.textContent)).toEqual(['潮汐表书签Enter', '潮汐的成因历史记录填充'])
    for (let index = 0; index < 6; index += 1) fireEvent.keyDown(screen.getByRole('textbox'), { key: 'ArrowDown' })
    enter()
    expect(web.open).toHaveBeenCalledWith('https://example.com/tide', true)
  })

  it('lists the engine\'s suggestions, and asks for none for an address or a pinned scope', async () => {
    const web = {
      open: vi.fn(),
      search: vi.fn(),
      suggestions: vi.fn(async (text: string) => ({ engine: 'Google', queries: [`${text}表`] })),
    }
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} web={web} />)
    type('github.com/co')
    type('/layout')
    type('潮汐')
    expect(await screen.findByRole('option', { name: '潮汐表Google 搜索' })).toBeTruthy()
    // Only the text the typing paused on was sent.
    expect(web.suggestions.mock.calls.map(([text]) => text)).toEqual(['潮汐'])
    for (let index = 0; index < 6; index += 1) fireEvent.keyDown(screen.getByRole('textbox'), { key: 'ArrowDown' })
    enter()
    expect(web.search).toHaveBeenCalledWith('潮汐表')

    const box = screen.getByRole('textbox') as HTMLTextAreaElement
    type('gh 潮汐')
    box.selectionStart = box.selectionEnd = 'gh 潮汐'.length
    fireEvent.keyDown(box, { key: 'Tab' })
    await new Promise((done) => setTimeout(done, 250))
    expect(web.suggestions.mock.calls.map(([text]) => text)).toEqual(['潮汐'])
    expect(screen.queryByRole('option', { name: /Google 搜索/ })).toBeNull()
  })
})

describe('Home: invoked search targets', () => {
  it('keeps the empty box to an input that names its aim, with the send button disabled', () => {
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} web={{ open: vi.fn(), search: vi.fn() }} />)
    expect(aimed()).toBe('问 Claude，或输入网址')
    // The aim is there from the first paint; an empty box cannot send.
    const send = screen.getByRole('button', { name: '提问' })
    expect((send as HTMLButtonElement).disabled).toBe(true)
  })

  it('groups search engines, site searches and AI platforms behind the mark', async () => {
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} web={{ open: vi.fn(), search: vi.fn() }} />)
    show()
    expect(screen.getByRole('group', { name: '搜索引擎' })).toBeTruthy()
    expect(screen.getByRole('group', { name: '站内搜索' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'AI 平台' })).toBeTruthy()
    fireEvent.click(screen.getByTitle('Google', { exact: true }))
    expect(aimed()).toBe('用 Google 搜索，或输入网址')
    await waitFor(() => expect(screen.queryByRole('listbox', { name: '选择平台' })).toBeNull())
  })

  it('cycles presets on Tab and walks the AI platforms with Shift+Tab', () => {
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} />)
    const box = screen.getByRole('textbox')
    type('潮汐')
    fireEvent.keyDown(box, { key: 'Tab' })
    expect(aimed()).toBe('问 Claude、DeepSeek')
    fireEvent.keyDown(box, { key: 'Tab' })
    expect(aimed()).toBe('问 Kimi、豆包')
    fireEvent.keyDown(box, { key: 'Tab' })
    expect((box as HTMLTextAreaElement).value).toBe('潮汐')
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.keyDown(box, { key: 'Tab', shiftKey: true })
    // The walk is backwards through the AI platforms alone: from the first
    // it wraps to the last (元宝), then on to the one before it (千问).
    expect(aimed()).toBe('问 元宝')
    expect(screen.getByRole('status').textContent).toContain('已切换至 元宝')
    fireEvent.keyDown(box, { key: 'Tab', shiftKey: true })
    expect(aimed()).toBe('问 千问')
  })

  it('accepts punctuation around an @ filter and leaves focus ready for the question', () => {
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} />)
    const box = screen.getByRole('textbox') as HTMLTextAreaElement
    type('@//cl/')
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(box.value).toBe('')
    expect(aimed()).toBe('问 Claude')
    expect(document.activeElement).toBe(box)
  })

  it('searches a chosen engine with an encoded query and remembers it', () => {
    const web = { open: vi.fn(), search: vi.fn() }
    const { unmount } = render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} web={web} />)
    show()
    fireEvent.click(screen.getByTitle('Google', { exact: true }))
    type('潮汐 & 月')
    expect(screen.getByRole('button', { name: '搜索' })).toBeTruthy()
    expect(screen.getByText('网页搜索')).toBeTruthy()
    enter()
    expect(web.open).toHaveBeenCalledWith('https://www.google.com/search?q=%E6%BD%AE%E6%B1%90%20%26%20%E6%9C%88', true)
    unmount()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} web={web} />)
    expect(aimed()).toBe('用 Google 搜索，或输入网址')
  })

  it('switches and executes immediately from a cross-target suggestion', () => {
    const web = { open: vi.fn(), search: vi.fn() }
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} web={web} />)
    type('潮汐')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    try {
      fireEvent.click(screen.getByRole('option', { name: '潮汐改用 Google 搜索' }))
      expect(aimed()).toBe('用 Google 搜索，或输入网址')
      act(() => vi.advanceTimersByTime(900))
    } finally {
      vi.useRealTimers()
    }
    expect(web.open).toHaveBeenCalledWith('https://www.google.com/search?q=%E6%BD%AE%E6%B1%90', true)
  })

  it('fills a history match without opening it', async () => {
    const web = {
      open: vi.fn(),
      search: vi.fn(),
      places: async () => ({ bookmarks: [], history: [{ title: '潮汐的成因', url: 'https://example.com/tide' }] }),
    }
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} web={web} />)
    const box = screen.getByRole('textbox') as HTMLTextAreaElement
    type('潮汐')
    fireEvent.click(await screen.findByRole('option', { name: '潮汐的成因历史记录' }))
    expect(box.value).toBe('潮汐的成因')
    expect(web.open).not.toHaveBeenCalled()
  })

  it('closes suggestions before clearing the input with Esc', async () => {
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} web={{ open: vi.fn(), search: vi.fn() }} />)
    const box = screen.getByRole('textbox') as HTMLTextAreaElement
    type('潮汐')
    fireEvent.keyDown(box, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('listbox', { name: '输入建议' })).toBeNull())
    expect(box.value).toBe('潮汐')
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(box.value).toBe('')
  })

  it('focuses the box with slash from elsewhere on the page', () => {
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} />)
    const box = screen.getByRole('textbox')
    ;(box as HTMLTextAreaElement).blur()
    fireEvent.keyDown(document, { key: '/' })
    expect(document.activeElement).toBe(box)
  })

  it('keeps the draft and focus when the target changes through its mark', () => {
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} />)
    type('明天的计划')
    fireEvent.click(screen.getByRole('button', { name: '切换平台，当前Claude' }))
    fireEvent.click(screen.getByTitle('Kimi'))
    const box = screen.getByRole('textbox') as HTMLTextAreaElement
    expect(box.value).toBe('明天的计划')
    expect(document.activeElement).toBe(box)
    expect(aimed()).toContain('Kimi')
  })

  it('keeps a pinned bookmark search local, even while the next results load', async () => {
    const web = {
      open: vi.fn(), search: vi.fn(), suggestions: vi.fn(),
      places: async () => ({
        bookmarks: [{ title: '潮汐表', url: 'https://tide.example/' }],
        history: [{ title: '潮汐历史', url: 'https://other.example/' }],
      }),
    }
    const start = vi.fn()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={start} web={web} />)
    type('bm 潮汐')
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Tab' })
    expect(await screen.findByRole('option', { name: '潮汐表书签' })).toBeTruthy()
    expect(screen.getAllByRole('option')).toHaveLength(1)
    enter()
    expect(web.open).toHaveBeenCalledWith('https://tide.example/', true)
    type('新关键词')
    enter()
    expect(web.open).toHaveBeenCalledTimes(1)
    expect(start).not.toHaveBeenCalled()
    expect(web.suggestions).not.toHaveBeenCalled()
  })

  it('switches to an exact URL and keeps path case significant', async () => {
    const web = {
      open: vi.fn(), search: vi.fn(), switchTab: vi.fn(),
      suggest: async () => ({ tabs: [{ id: 9, title: '潮汐', url: 'https://example.com/Tide' }], sites: [], hidden: [] }),
    }
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} web={web} />)
    type('example.com/Tide')
    await screen.findByRole('button', { name: '切换' })
    enter()
    expect(web.switchTab).toHaveBeenCalledWith(9)
    type('example.com/tide')
    enter()
    expect(web.open).toHaveBeenCalledWith('https://example.com/tide', true)
  })

  it('opens a direct address immediately without a platform transition', () => {
    const web = { open: vi.fn(), search: vi.fn() }
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={vi.fn()} web={web} />)
    type('example.com')
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
    expect(screen.queryByRole('dialog', { name: '正在跳转' })).toBeNull()
    expect(web.open).toHaveBeenCalledWith('https://example.com', true)
  })
})

it('attaches a tab by mention, reads only on send and keeps the source out of search', async () => {
  const page = { id: 7, title: '潮汐', url: 'https://example.org/tide' }
  const read = vi.fn(async () => [{ ...page, text: '引力' }])
  const onStart = vi.fn()
  const suggestions = vi.fn()
  render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={onStart}
    context={{ list: async () => [{ key: 'tab:7', title: page.title, pages: [page] }], read }}
    web={{ open: vi.fn(), search: vi.fn(), suggestions }} />)
  type('总结 @潮')
  fireEvent.click(await screen.findByRole('option', { name: /潮汐/ }))
  expect(read).not.toHaveBeenCalled()
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('总结 ')
  enter()
  await waitFor(() => expect(onStart).toHaveBeenCalledOnce())
  expect(read).toHaveBeenCalledWith([page])
  expect(onStart.mock.calls[0][1]).toContain('来源：https://example.org/tide\n> 引力')
  expect(suggestions).not.toHaveBeenCalled()
})

it('reads clipboard on selection and discards its content on removal', async () => {
  const readText = vi.fn(async () => 'private')
  const prior = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText } })
  try {
    const onStart = vi.fn()
    render(<Home platforms={SITE_PLATFORMS} favicons={{}} onStart={onStart}
      context={{ list: async () => [], read: async () => [] }} />)
    type('分析@剪贴板')
    expect(readText).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('option', { name: /剪贴板/ }))
    fireEvent.click(await screen.findByRole('button', { name: /剪贴板 ×/ }))
    enter()
    expect(readText).toHaveBeenCalledOnce()
    expect(onStart.mock.calls[0][1]).toBe('分析')
  } finally {
    if (prior) Object.defineProperty(navigator, 'clipboard', prior)
    else Reflect.deleteProperty(navigator, 'clipboard')
  }
})
