// The browser's own search engine, as far as an extension can know it.
// Chrome never says which engine is the default, so the box learns it from
// where a search it started lands (extension/lib/search-engine.ts), then asks
// that engine for suggestions as the user types.

export type EngineId = 'google' | 'bing' | 'baidu' | 'duckduckgo'

export interface SearchEngine {
  id: EngineId
  name: string
  /** A results page: its host, its path, and the parameters a query sits in. */
  host: RegExp
  path: string
  params: readonly string[]
  /** The results page for a query. */
  search(query: string): string
  /** The suggestion endpoint for a query. */
  suggest(query: string): string
  /** The suggestions in the endpoint's reply. */
  read(data: unknown): string[]
}

const q = encodeURIComponent

/** OpenSearch's reply: `[query, [suggestion, …], …]`. */
function openSearch(data: unknown): string[] {
  return Array.isArray(data) && Array.isArray(data[1]) ? data[1].filter((item): item is string => typeof item === 'string') : []
}

/** A few, the defaults Chrome offers here; not a catalog. */
export const SEARCH_ENGINES: readonly SearchEngine[] = [
  {
    id: 'google',
    name: 'Google',
    host: /(^|\.)google\.(?:com|[a-z]{2}|(?:co|com)\.[a-z]{2})$/,
    path: '/search',
    params: ['q'],
    search: (query) => `https://www.google.com/search?q=${q(query)}`,
    suggest: (query) => `https://suggestqueries.google.com/complete/search?client=firefox&ie=utf-8&oe=utf-8&q=${q(query)}`,
    read: openSearch,
  },
  {
    id: 'bing',
    name: '必应',
    host: /(^|\.)bing\.com$/,
    path: '/search',
    params: ['q'],
    search: (query) => `https://www.bing.com/search?q=${q(query)}`,
    suggest: (query) => `https://api.bing.com/osjson.aspx?query=${q(query)}`,
    read: openSearch,
  },
  {
    id: 'baidu',
    name: '百度',
    host: /(^|\.)baidu\.com$/,
    path: '/s',
    params: ['wd', 'word'],
    search: (query) => `https://www.baidu.com/s?wd=${q(query)}`,
    suggest: (query) => `https://www.baidu.com/sugrec?ie=utf-8&json=1&prod=pc&wd=${q(query)}`,
    read: (data) => {
      const rows = (data as { g?: unknown } | null)?.g
      return Array.isArray(rows) ? rows.flatMap((row) => (typeof row?.q === 'string' ? [row.q] : [])) : []
    },
  },
  {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    host: /(^|\.)duckduckgo\.com$/,
    path: '/',
    params: ['q'],
    search: (query) => `https://duckduckgo.com/?q=${q(query)}`,
    suggest: (query) => `https://duckduckgo.com/ac/?type=list&q=${q(query)}`,
    read: openSearch,
  },
]

/** Where the suggestions come from, for the manifest's host permissions. */
export const SUGGEST_ORIGINS = SEARCH_ENGINES.map((engine) => `${new URL(engine.suggest('')).origin}/*`)

export function engineById(id: unknown): SearchEngine | null {
  return SEARCH_ENGINES.find((engine) => engine.id === id) ?? null
}

/** The engine whose results page this is, with a query in it; null for any other page. */
export function engineOfResult(url: string): SearchEngine | null {
  let page: URL
  try {
    page = new URL(url)
  } catch {
    return null
  }
  if (page.protocol !== 'https:' && page.protocol !== 'http:') return null
  const path = page.pathname.replace(/\/+$/, '') || '/'
  return (
    SEARCH_ENGINES.find(
      (engine) =>
        engine.host.test(page.hostname.toLowerCase()) &&
        path === engine.path &&
        engine.params.some((param) => page.searchParams.get(param)?.trim()),
    ) ?? null
  )
}
