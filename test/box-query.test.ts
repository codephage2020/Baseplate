import { describe, expect, it } from 'vitest'
import {
  mentionAt, contextMatches, contextPrompt, nextPreset, boxIntent,
  decideEnter,
  decideTab,
  normalizeHostDots,
  recordPick,
  scopeSearch,
  suggestable,
  suggestionsFor,
  typedScope,
} from '../src/shared/box-query'

const tabs = [
  { id: 4, title: 'Baseplate', url: 'https://github.com/codephage2020/Baseplate' },
  { id: 9, title: '潮汐', url: 'https://example.com/tide' },
]
const sites = [
  { title: 'GitHub', url: 'https://github.com/' },
  { title: 'Hidden', url: 'https://hidden.example/' },
]

describe('normalizeHostDots', () => {
  it('reads a full-width stop as a dot only inside a plain domain', () => {
    expect(normalizeHostDots('baidu。com')).toBe('baidu.com')
    expect(normalizeHostDots('潮汐是怎么形成的。')).toBe('潮汐是怎么形成的。')
  })
})

describe('suggestionsFor', () => {
  it('lists an open tab once, then a frequent site, and skips a hidden site', () => {
    const rows = suggestionsFor({ text: 'git', tabs, sites, hidden: ['https://hidden.example/'] })
    expect(rows.map((row) => row.kind)).toEqual(['tab', 'site'])
    expect(rows[0].tabId).toBe(4)
  })

  it('lists bookmarks after open tabs and history last, each page once', () => {
    const rows = suggestionsFor({
      text: 'git',
      tabs,
      sites,
      hidden: [],
      bookmarks: [
        { title: 'Baseplate', url: 'https://github.com/codephage2020/Baseplate/' },
        { title: 'GitHub Docs', url: 'https://docs.github.com/' },
      ],
      history: [
        { title: 'GitHub', url: 'https://github.com' },
        { title: 'Git book', url: 'https://git-scm.com/book' },
      ],
    })
    // The bookmarked tab and the visited frequent site are listed once, as before.
    expect(rows.map((row) => [row.kind, row.title, row.detail])).toEqual([
      ['tab', 'Baseplate', '已打开的标签'],
      ['bookmark', 'GitHub Docs', '书签'],
      ['site', 'GitHub', '常用网站'],
      ['history', 'Git book', '历史记录'],
    ])
  })

  it('keeps the last rows for the engine\'s suggestions, which search when chosen', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ id: i, title: `潮汐 ${i}`, url: `https://example.com/${i}` }))
    const rows = suggestionsFor({ text: '潮汐', tabs: many, sites: [], hidden: [], queries: ['潮汐', '潮汐表', '潮汐力', '潮汐锁定', '潮汐表'], engine: 'Google' })
    expect(rows).toHaveLength(8)
    // The typed text itself is not a suggestion; three are kept, after the pages.
    expect(rows.slice(5).map((row) => [row.kind, row.title, row.detail])).toEqual([
      ['query', '潮汐表', 'Google 搜索'],
      ['query', '潮汐力', 'Google 搜索'],
      ['query', '潮汐锁定', 'Google 搜索'],
    ])
    expect(decideEnter({ text: '潮汐', scope: null, selected: 5, suggestions: rows, alt: false })).toEqual({ type: 'search', text: '潮汐表' })
  })

  it('finds an open tab by pinyin and a frequent site by a Han word, only with readings', () => {
    const table: Record<string, string[]> = { 潮: ['chao'], 汐: ['xi'], 百: ['bai'], 度: ['du'] }
    const readings = (char: string) => table[char] ?? []
    const baidu = [{ title: '首页', url: 'https://www.baidu.com/' }]
    expect(suggestionsFor({ text: 'cx', tabs, sites: [], hidden: [], readings }).map((row) => row.tabId)).toEqual([9])
    expect(suggestionsFor({ text: '百度', tabs: [], sites: baidu, hidden: [], readings }).map((row) => row.title)).toEqual(['首页'])
    expect(suggestionsFor({ text: 'cx', tabs, sites: [], hidden: [], readings: null }).filter((row) => row.kind === 'tab')).toEqual([])
    expect(suggestionsFor({ text: '百度', tabs: [], sites: baidu, hidden: [] }).filter((row) => row.kind === 'site')).toEqual([])
  })

  it('lists a page picked before for the same text first among the pages, the most picked first', () => {
    const now = Date.UTC(2026, 9, 23)
    const bookmarks = [{ title: 'GitHub Docs', url: 'https://docs.github.com/' }]
    const history = Array.from({ length: 9 }, (_, i) => ({ title: `Git ${i}`, url: `https://git.example/${i}` }))
    let picks = recordPick({}, 'git', 'https://git.example/8', now)
    picks = recordPick(picks, 'Git ', 'https://git.example/8', now)
    picks = recordPick(picks, 'git', 'https://docs.github.com', now)
    const rows = suggestionsFor({ text: 'GIT', tabs, sites, hidden: [], bookmarks, history, picks, now })
    // The ninth visited page was below the eight rows; picked twice, it heads them.
    expect(rows.slice(0, 3).map((row) => row.title)).toEqual(['Git 8', 'GitHub Docs', 'Baseplate'])
    expect(rows).toHaveLength(8)
    // Picked for other text, or with no picks, the order is the usual one.
    expect(suggestionsFor({ text: 'gi', tabs, sites, hidden: [], bookmarks, history, picks, now })[0].title).toBe('Baseplate')
    expect(suggestionsFor({ text: 'git', tabs, sites, hidden: [], bookmarks, history, now })[0].title).toBe('Baseplate')
    // Forgotten after 45 days.
    expect(suggestionsFor({ text: 'git', tabs, sites, hidden: [], bookmarks, history, picks, now: now + 46 * 86_400_000 })[0].title).toBe('Baseplate')
  })

  it('keeps a pinned prefix and a typed address above a page picked for them', () => {
    const picks = recordPick({}, 'gh', 'https://github.com/')
    expect(suggestionsFor({ text: 'gh', tabs: [], sites, hidden: [], picks }).map((row) => row.kind)).toEqual(['scope'])
    const bookmarks = [{ title: 'Settings', url: 'https://github.com/settings' }]
    const address = recordPick({}, 'github.com', 'https://github.com/settings')
    expect(suggestionsFor({ text: 'github.com', tabs, sites, hidden: [], bookmarks, picks: address }).map((row) => row.kind)).toEqual(['url', 'bookmark', 'tab'])
  })

  it('remembers at most twelve pages a text and eighty texts, the newest kept', () => {
    let picks = {}
    for (let i = 0; i < 14; i++) picks = recordPick(picks, 'git', `https://git.example/${i}`, 1000 + i)
    expect(Object.keys((picks as Record<string, object>).git)).toHaveLength(12)
    expect(Object.keys((picks as Record<string, object>).git)).not.toContain('https://git.example/0')
    for (let i = 0; i < 81; i++) picks = recordPick(picks, `q${i}`, 'https://example.com/', 2000 + i)
    expect(Object.keys(picks)).toHaveLength(80)
    expect(picks).not.toHaveProperty('git')
    expect(recordPick(picks, '  ', 'https://example.com/')).toBe(picks)
  })

  it('offers to pin a bare prefix, and matches an address to an open tab', () => {
    const prefix = suggestionsFor({ text: 'gh', tabs: [], sites: [], hidden: [] })
    expect(prefix[0]).toMatchObject({ kind: 'scope', scope: { key: 'gh', name: 'GitHub' } })
    const address = suggestionsFor({ text: 'github.com/codephage2020/Baseplate', tabs, sites: [], hidden: [] })
    expect(address[0]).toMatchObject({ kind: 'tab', tabId: 4 })
  })
})

describe('suggestable', () => {
  it('sends a short search, and never an address, a command or a question', () => {
    for (const text of ['潮汐', 'tide table', 'c++ 模板', '潮汐.表']) expect(suggestable(text), text).toBe(true)
    for (const text of [
      '',
      'github.com',
      'github.com/co',
      'localhost:3000',
      'https://example.com/a b',
      'baidu。com',
      '/settings',
      '潮汐是怎么形成的？月亮和太阳的引力各占多少，为什么一天有两次涨落呢',
    ]) {
      expect(suggestable(text), text).toBe(false)
    }
  })
})

describe('decideEnter', () => {
  const rows = suggestionsFor({ text: '潮汐', tabs, sites: [], hidden: [] })

  it('asks when nothing is chosen, and switches only to the chosen row', () => {
    expect(decideEnter({ text: '潮汐', scope: null, selected: -1, suggestions: rows, alt: false })).toEqual({ type: 'ask' })
    expect(decideEnter({ text: '潮汐', scope: null, selected: 0, suggestions: rows, alt: false })).toEqual({ type: 'switch', tabId: 9 })
  })

  it('opens an address, a pinned scope, and a ⌘Enter search, in that order', () => {
    expect(decideEnter({ text: 'baidu。com', scope: null, selected: -1, suggestions: [], alt: false })).toEqual({
      type: 'open',
      url: 'https://baidu.com',
    })
    expect(
      decideEnter({ text: '潮汐', scope: { key: 'zh', name: '知乎' }, selected: -1, suggestions: [], alt: false }),
    ).toEqual({ type: 'open', url: 'https://www.zhihu.com/search?type=content&q=%E6%BD%AE%E6%B1%90' })
    expect(decideEnter({ text: '潮汐', scope: null, selected: 0, suggestions: rows, alt: true })).toEqual({
      type: 'search',
      text: '潮汐',
    })
  })
})

describe('a local scope', () => {
  const bookmarks = [{ title: '潮汐表', url: 'https://tide.example/' }]
  const history = [
    { title: '潮汐的成因', url: 'https://why.example/' },
    { title: 'GitHub', url: 'https://github.com/' },
  ]

  it('lists only its own source once the text is typed after it', () => {
    const rows = suggestionsFor({ text: 'bm 潮汐', tabs, sites, hidden: [], bookmarks, history })
    expect(rows.map((row) => [row.kind, row.title])).toEqual([['bookmark', '潮汐表']])
    const tabsOnly = suggestionsFor({ text: 'tabs 潮汐', tabs, sites, hidden: [], bookmarks, history })
    expect(tabsOnly.map((row) => [row.kind, row.title])).toEqual([['tab', '潮汐']])
    // Bookmarks and history arrive already matched by the browser, for the words after the prefix.
    const matched = [{ title: '潮汐的成因', url: 'https://why.example/' }]
    expect(suggestionsFor({ text: 'hist 潮汐', tabs, sites, hidden: [], history: matched }).map((row) => row.kind)).toEqual(['history'])
  })

  it('reads no address, no suggestion and no frequent site under it', () => {
    const rows = suggestionsFor({
      text: 'bm github.com',
      tabs,
      sites,
      hidden: [],
      bookmarks: [{ title: 'GitHub', url: 'https://github.com/' }],
      queries: ['github'],
      engine: 'Google',
    })
    expect(rows.map((row) => row.kind)).toEqual(['bookmark'])
  })

  it('is offered as a pinned scope, and pins with Tab like a site', () => {
    const offered = suggestionsFor({ text: 'bm', tabs: [], sites: [], hidden: [] })
    expect(offered[0]).toMatchObject({ kind: 'scope', title: '只在书签里找', scope: { key: 'bookmarks', local: 'bookmarks' } })
    expect(typedScope('bm 潮汐')).toMatchObject({ kind: 'local', local: { key: 'bookmarks' }, rest: '潮汐' })
    expect(decideTab('hist ', null, true)).toEqual({ scope: { key: 'history', name: '历史记录', local: 'history' }, rest: '' })
  })

  it('keeps empty local searches on the page and opens the first local result', () => {
    const scope = { key: 'bookmarks', name: '书签', local: 'bookmarks' as const }
    expect(decideEnter({ text: '潮汐', scope, selected: -1, suggestions: [], alt: false })).toEqual({ type: 'none' })
    const suggestions = suggestionsFor({ text: '潮汐', pinnedLocal: scope.local, tabs, sites, hidden: [], bookmarks, history })
    expect(suggestions.map((item) => item.kind)).toEqual(['bookmark'])
    expect(decideEnter({ text: '潮汐', scope, selected: -1, suggestions, alt: false })).toEqual({ type: 'open', url: bookmarks[0].url })
    expect(scopeSearch(scope, '潮汐')).toEqual({ kind: 'local', local: 'bookmarks' })
    expect(scopeSearch({ key: 'gh', name: 'GitHub' }, 'x')).toEqual({ kind: 'site', url: 'https://github.com/search?q=x' })
  })
})

describe('the user’s own prefixes', () => {
  const own = [{ key: 'mk', aliases: ['mine'], name: '我的搜索', template: 'https://mk.example/s?q={query}' }]

  it('pins, lists and searches with the sources handed in', () => {
    const offered = suggestionsFor({ text: 'mk', tabs: [], sites: [], hidden: [], sources: own })
    expect(offered[0]).toMatchObject({ kind: 'scope', scope: { key: 'mk', name: '我的搜索' } })
    expect(decideTab('mine 潮汐', null, true, own)).toEqual({ scope: { key: 'mk', name: '我的搜索' }, rest: '潮汐' })
    expect(
      decideEnter({ text: '潮汐', scope: { key: 'mk', name: '我的搜索' }, selected: -1, suggestions: [], alt: false, sources: own }),
    ).toEqual({ type: 'open', url: 'https://mk.example/s?q=%E6%BD%AE%E6%B1%90' })
  })

  it('is not known without being handed in', () => {
    expect(suggestionsFor({ text: 'mk', tabs: [], sites: [], hidden: [] })).toEqual([])
    expect(decideTab('mk 潮汐', null, true)).toBeNull()
  })
})

describe('decideTab', () => {
  it('pins a prefix at the end of the text, and leaves a caret in the middle alone', () => {
    expect(decideTab('gh 潮汐', null, true)).toEqual({ scope: { key: 'gh', name: 'GitHub' }, rest: '潮汐' })
    expect(decideTab('gh', null, false)).toBeNull()
    expect(decideTab('潮汐', null, true)).toBeNull()
    expect(decideTab('gh', { key: 'gh', name: 'GitHub' }, true)).toBeNull()
  })
})

describe('browser mentions', () => {
  it('keeps the question and skips email addresses and completed tokens', () => {
    expect(mentionAt('总结 @cx')).toEqual({ query: 'cx', rest: '总结 ' })
    expect(mentionAt('读 @cx 后回答', 5)).toEqual({ query: 'cx', rest: '读  后回答' })
    expect(mentionAt('mail@example.org')).toBeNull()
    expect(mentionAt('@cx ')).toBeNull()
    expect(mentionAt('@')).toEqual({ query: '', rest: '' })
  })

  it('matches pinyin initials, titles, URLs and current group aliases', () => {
    const source = { key: 'tab:9', title: '潮汐', pages: [tabs[1]] }
    const group = { ...source, key: 'group:1', title: '海水', group: true, current: true }
    const read = (char: string) => char === '潮' ? ['chao'] : char === '汐' ? ['xi'] : []
    for (const query of ['cx', 'chaox', '潮', 'example.com']) expect(contextMatches([source,group], query, read)).toEqual([source])
    expect(contextMatches([source,group], '当前标签组')).toEqual([group])
  })

  it('places quoted evidence before the question and respects enabled models', () => {
    const prompt = contextPrompt('总结', [{ ...tabs[1], text: '一\n二' }])
    expect(prompt).toContain('### 潮汐\n来源：https://example.com/tide\n> 一\n> 二')
    expect(prompt.endsWith('## 用户问题\n总结')).toBe(true)
    expect(nextPreset(['claude','kimi','doubao'], ['claude'])).toEqual(['kimi','doubao'])
    expect(boxIntent('example.org', false)).toBe('直达')
    expect(boxIntent('example.org', true)).toBe('AI')
    expect(boxIntent('如何做', false)).toBe('AI')
  })
})
