import { describe, expect, it } from 'vitest'
import {
  BUILTIN_SOURCES,
  LOCAL_SCOPES,
  checkSource,
  localScopeByKey,
  searchUrl,
  sourceByKey,
  sourcesOf,
} from '../src/shared/search-scopes'

describe('the prefixes as made', () => {
  it('names about thirty sites, each with its own token', () => {
    expect(BUILTIN_SOURCES.length).toBeGreaterThanOrEqual(30)
    const keys = BUILTIN_SOURCES.map((source) => source.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const source of BUILTIN_SOURCES) {
      expect(source.template, source.key).toContain('{query}')
      expect(new URL(source.template.replaceAll('{query}', 'q')).protocol).toBe('https:')
    }
  })

  it('finds a site by its token or an alias, and the browser’s own lists by theirs', () => {
    expect(sourceByKey('GH')?.name).toBe('GitHub')
    expect(sourceByKey('github')?.key).toBe('gh')
    expect(sourceByKey('bd')?.key).toBe('bd')
    // A Han word is never a prefix: it is what the box searches or matches.
    expect(sourceByKey('百度')).toBeNull()
    expect(sourceByKey('nope')).toBeNull()
    expect(localScopeByKey('bm')?.key).toBe('bookmarks')
    expect(localScopeByKey('标签')?.key).toBe('tabs')
    expect(LOCAL_SCOPES.map((scope) => scope.key)).toEqual(['tabs', 'bookmarks', 'history'])
  })

  it('puts the user’s own source before a made one of the same token', () => {
    const own = { key: 'gh', aliases: [], name: '我的 GitHub', template: 'https://github.com/search?q={query}&type=code' }
    const sources = sourcesOf([own])
    expect(sourceByKey('gh', sources)).toBe(own)
    // Every other made source stays.
    expect(sources.filter((source) => !source.aliases.includes('github')).length).toBe(BUILTIN_SOURCES.length)
  })

  it('builds a search page with the words encoded', () => {
    expect(searchUrl(sourceByKey('bd')!, '潮汐 表')).toBe('https://www.baidu.com/s?wd=%E6%BD%AE%E6%B1%90%20%E8%A1%A8')
  })
})

describe('a prefix the user adds', () => {
  const draft = { key: 'mk', name: '我的搜索', template: 'https://mk.example/s?q={query}', aliases: 'mine, 搜我' }

  it('is checked into a source, its aliases split on commas or spaces', () => {
    const checked = checkSource(draft)
    expect(checked).toEqual({
      source: { key: 'mk', aliases: ['mine', '搜我'], name: '我的搜索', template: 'https://mk.example/s?q={query}' },
    })
  })

  it('says what is wrong: the token, the name, the address, the {query}', () => {
    expect(checkSource({ ...draft, key: 'm' })).toEqual({ problem: '前缀要 2 到 12 个字母或数字' })
    expect(checkSource({ ...draft, key: 'M K' })).toEqual({ problem: '前缀只能用小写字母、数字、- 和 _' })
    expect(checkSource({ ...draft, name: ' ' })).toEqual({ problem: '给它起个名字' })
    expect(checkSource({ ...draft, template: 'not a url' })).toEqual({ problem: '搜索地址要像 https://example.com/search?q={query}' })
    expect(checkSource({ ...draft, template: 'file:///tmp/{query}' })).toEqual({ problem: '搜索地址要以 http:// 或 https:// 开头' })
    expect(checkSource({ ...draft, template: 'https://mk.example/s?q=' })).toEqual({ problem: '搜索地址里要有 {query}，搜索的词填在那里' })
  })

  it('will not take a token another prefix already has', () => {
    expect(checkSource({ ...draft, key: 'gh' })).toEqual({ problem: '「gh」已经被另一个前缀用了' })
    expect(checkSource({ ...draft, aliases: 'github' })).toEqual({ problem: '「github」已经被另一个前缀用了' })
    expect(checkSource({ ...draft, key: 'bm' })).toEqual({ problem: '「bm」已经被另一个前缀用了' })
    // An alias repeating its own token clashes with nothing.
    expect(checkSource({ ...draft, aliases: 'mk' })).toHaveProperty('source')
  })
})
