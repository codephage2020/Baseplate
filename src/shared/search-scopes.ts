// Where a pinned prefix searches: a short token, its other names, and a
// template with `{query}` where the words go. Data, not code — the list is
// the sites the user gets as made, and their own live in Settings (prefs
// `scopes`). Three tokens find things the browser already has (open tabs,
// bookmarks, history) instead of a site.

/** One place a pinned prefix searches. `{query}` is the encoded words. */
export interface SearchSource {
  /** The token typed before the words: "gh", "bd", "wiki". */
  key: string
  /** Other words that pick it: "github", "百度". */
  aliases: readonly string[]
  name: string
  /** The search page, with `{query}` where the encoded words go. */
  template: string
}

/**
 * A few dozen sites, not every site: the ones a new tab's box is asked for.
 * A sentence never matches one of these — only the first word does, and only
 * when it is the key or an alias.
 */
export const BUILTIN_SOURCES: readonly SearchSource[] = [
  { key: 'gg', aliases: ['google'], name: 'Google', template: 'https://www.google.com/search?q={query}' },
  { key: 'bd', aliases: ['baidu'], name: '百度', template: 'https://www.baidu.com/s?wd={query}' },
  { key: 'bi', aliases: ['bing'], name: '必应', template: 'https://www.bing.com/search?q={query}' },
  { key: 'zh', aliases: ['zhihu'], name: '知乎', template: 'https://www.zhihu.com/search?type=content&q={query}' },
  { key: 'weibo', aliases: ['wb'], name: '微博', template: 'https://s.weibo.com/weibo?q={query}' },
  { key: 'xhs', aliases: ['redbook'], name: '小红书', template: 'https://www.xiaohongshu.com/search_result?keyword={query}' },
  { key: 'bili', aliases: ['bb', 'bilibili'], name: 'Bilibili', template: 'https://search.bilibili.com/all?keyword={query}' },
  { key: 'dy', aliases: ['douyin'], name: '抖音', template: 'https://www.douyin.com/search/{query}' },
  { key: 'yt', aliases: ['youtube'], name: 'YouTube', template: 'https://www.youtube.com/results?search_query={query}' },
  { key: 'gh', aliases: ['github'], name: 'GitHub', template: 'https://github.com/search?q={query}' },
  { key: 'so', aliases: ['stackoverflow'], name: 'Stack Overflow', template: 'https://stackoverflow.com/search?q={query}' },
  { key: 'mdn', aliases: [], name: 'MDN', template: 'https://developer.mozilla.org/zh-CN/search?q={query}' },
  { key: 'npm', aliases: [], name: 'npm', template: 'https://www.npmjs.com/search?q={query}' },
  { key: 'pypi', aliases: [], name: 'PyPI', template: 'https://pypi.org/search/?q={query}' },
  { key: 'crates', aliases: ['cargo'], name: 'crates.io', template: 'https://crates.io/search?q={query}' },
  { key: 'hf', aliases: ['huggingface'], name: 'Hugging Face', template: 'https://huggingface.co/models?search={query}' },
  { key: 'arxiv', aliases: [], name: 'arXiv', template: 'https://arxiv.org/search/?query={query}&searchtype=all' },
  { key: 'wiki', aliases: ['wikipedia'], name: '维基百科', template: 'https://zh.wikipedia.org/w/index.php?search={query}' },
  { key: 'enwiki', aliases: ['enwikipedia'], name: '维基百科（英文）', template: 'https://en.wikipedia.org/w/index.php?search={query}' },
  { key: 'baike', aliases: [], name: '百度百科', template: 'https://baike.baidu.com/search?word={query}' },
  { key: 'db', aliases: ['douban'], name: '豆瓣', template: 'https://www.douban.com/search?q={query}' },
  { key: 'movie', aliases: ['film'], name: '豆瓣电影', template: 'https://search.douban.com/movie/subject_search?search_text={query}' },
  { key: 'tb', aliases: ['taobao'], name: '淘宝', template: 'https://s.taobao.com/search?q={query}' },
  { key: 'jd', aliases: ['jingdong'], name: '京东', template: 'https://search.jd.com/Search?keyword={query}' },
  { key: 'pdd', aliases: [], name: '拼多多', template: 'https://mobile.yangkeduo.com/search_result.html?search_key={query}' },
  { key: 'smzdm', aliases: [], name: '什么值得买', template: 'https://search.smzdm.com/?c=home&s={query}' },
  { key: 'juejin', aliases: ['jj'], name: '掘金', template: 'https://juejin.cn/search?query={query}' },
  { key: 'sspai', aliases: [], name: '少数派', template: 'https://sspai.com/search/post/{query}' },
  { key: 'v2', aliases: ['v2ex'], name: 'V2EX', template: 'https://www.bing.com/search?q=site%3Av2ex.com+{query}' },
  { key: 'x', aliases: ['twitter'], name: 'X', template: 'https://x.com/search?q={query}' },
  { key: 'reddit', aliases: [], name: 'Reddit', template: 'https://www.reddit.com/search/?q={query}' },
  { key: 'dict', aliases: ['fy', 'youdao'], name: '有道词典', template: 'https://dict.youdao.com/search?q={query}' },
  { key: 'tr', aliases: ['translate'], name: 'Google 翻译', template: 'https://translate.google.com/?sl=auto&tl=zh-CN&text={query}' },
  { key: 'music', aliases: ['wyy'], name: '网易云音乐', template: 'https://music.163.com/#/search/m/?s={query}' },
]

/**
 * A token that finds what the browser already has rather than searching a
 * site: the rows under the box are only that source's, and Enter opens the
 * first one.
 */
export interface LocalScope {
  key: 'tabs' | 'bookmarks' | 'history'
  aliases: readonly string[]
  name: string
}

export const LOCAL_SCOPES: readonly LocalScope[] = [
  { key: 'tabs', aliases: ['tab', '标签'], name: '打开的标签页' },
  { key: 'bookmarks', aliases: ['bm', '书签'], name: '书签' },
  { key: 'history', aliases: ['hist', '历史'], name: '历史记录' },
]

/** The longest token a prefix may be, and the shortest (one letter clashes). */
const KEY_LENGTH = { min: 2, max: 12 }

/** Every source the box knows: the sites as made, then the user's own (a shared key is theirs). */
export function sourcesOf(custom: readonly SearchSource[] = []): SearchSource[] {
  const own = custom.filter((source) => source.key && source.template)
  const theirs = new Set(own.map((source) => source.key.toLowerCase()))
  return [...BUILTIN_SOURCES.filter((source) => !theirs.has(source.key)), ...own]
}

/** The site `token` names, or null. */
export function sourceByKey(token: string, sources: readonly SearchSource[] = BUILTIN_SOURCES): SearchSource | null {
  const key = token.trim().toLowerCase()
  if (!key) return null
  return (
    sources.find(
      (source) =>
        source.key.toLowerCase() === key ||
        (source.aliases ?? []).some((alias) => alias.toLowerCase() === key),
    ) ?? null
  )
}

/** The browser's own things `token` narrows the rows to, or null. */
export function localScopeByKey(token: string): LocalScope | null {
  const key = token.trim().toLowerCase()
  if (!key) return null
  return (
    LOCAL_SCOPES.find((scope) => scope.key === key || scope.aliases.some((alias) => alias.toLowerCase() === key)) ?? null
  )
}

/** The search page for `query`. */
export function searchUrl(source: SearchSource, query: string): string {
  return source.template.replaceAll('{query}', encodeURIComponent(query))
}

/** A source the user typed into Settings, as stored (undefined when a field is wrong). */
export interface SourceDraft {
  key: string
  name: string
  template: string
  aliases: string
}

export type SourceCheck = { source: SearchSource } | { problem: string }

/**
 * A draft checked into a source: a short Latin token nothing else uses, a
 * name, a search page with `{query}` in it, and names split on commas.
 * `taken` are the tokens and aliases already spoken for (the built-in ones,
 * local scopes, and the user's other sources).
 */
export function checkSource(draft: SourceDraft, taken: readonly SearchSource[] = []): SourceCheck {
  const key = draft.key.trim().toLowerCase()
  const name = draft.name.trim()
  const template = draft.template.trim()
  if (key.length < KEY_LENGTH.min || key.length > KEY_LENGTH.max) {
    return { problem: `前缀要 ${KEY_LENGTH.min} 到 ${KEY_LENGTH.max} 个字母或数字` }
  }
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(key)) return { problem: '前缀只能用小写字母、数字、- 和 _' }
  if (!name) return { problem: '给它起个名字' }
  let url: URL
  try {
    url = new URL(template.replaceAll('{query}', 'query'))
  } catch {
    return { problem: '搜索地址要像 https://example.com/search?q={query}' }
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { problem: '搜索地址要以 http:// 或 https:// 开头' }
  if (!template.includes('{query}')) return { problem: '搜索地址里要有 {query}，搜索的词填在那里' }
  const aliases = draft.aliases
    .split(/[,，\s]+/)
    .map((alias) => alias.trim())
    .filter(Boolean)
  const clash = [key, ...aliases].find(
    (token) =>
      sourceByKey(token, taken) !== null ||
      localScopeByKey(token) !== null ||
      (sourceByKey(token) !== null && !taken.some((source) => source.key === key)),
  )
  if (clash) return { problem: `「${clash}」已经被另一个前缀用了` }
  return { source: { key, aliases, name, template } }
}

/** The prefix a source is typed with, for the hint under the box. */
export function scopeHint(source: SearchSource): string {
  return `${source.key} 在 ${source.name} 搜索`
}
