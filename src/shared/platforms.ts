import chatgpt from './platform-plugins/chatgpt'
import claude from './platform-plugins/claude'
import deepseek from './platform-plugins/deepseek'
import doubao from './platform-plugins/doubao'
import kimi from './platform-plugins/kimi'
import tongyi from './platform-plugins/tongyi'
import yuanbao from './platform-plugins/yuanbao'

/** One option in a picker: a model, a thinking strength. */
export interface Choice {
  id: string
  name: string
}

export interface Platform {
  id: PlatformId
  name: string
  url: string
  /** Opens an empty conversation. */
  newChatUrl: string
}

export type PlatformId = string

/**
 * The platforms Baseplate asks, one plugin each
 * (src/shared/platform-plugins/<id>.ts: where it lives, how its URLs look), with its selectors under the same id in
 * selectors.json. This order is only the default: the user reorders and
 * turns platforms off in Settings.
 */
export const SITE_PLATFORM_IDS = ['claude', 'deepseek', 'kimi', 'chatgpt', 'doubao', 'tongyi', 'yuanbao'] as const

export type SitePlatformId = (typeof SITE_PLATFORM_IDS)[number]

const PLUGINS: Record<SitePlatformId, Platform> = { claude, deepseek, kimi, chatgpt, doubao, tongyi, yuanbao }

/** Every platform there is. */
export const SITE_PLATFORMS: readonly Platform[] = SITE_PLATFORM_IDS.map((id) => PLUGINS[id])

/** A platform by its id; an id no plugin has is a bug, not something to show. */
export function platformById(id: PlatformId): Platform {
  const platform = SITE_PLATFORMS.find((p) => p.id === id)
  if (!platform) throw new Error(`没有这个平台：${id}`)
  return platform
}

/** The platform a page belongs to, by its host (subdomains included). */
export function platformForHost(host: string): Platform | undefined {
  return SITE_PLATFORMS.find((p) => {
    const base = new URL(p.url).hostname.replace(/^www\./, '')
    return host === base || host.endsWith(`.${base}`)
  })
}

/** A conversation's URL without query or hash, so one chat has one key. */
export function normalizeUrl(url: string): string {
  const parsed = URL.parse(url)
  return parsed ? parsed.origin + parsed.pathname : url
}

export function isPlatformId(value: unknown): value is PlatformId {
  return typeof value === 'string' && SITE_PLATFORMS.some((p) => p.id === value)
}

/** All platforms in the user's order: those `order` names first, then the rest in default order. */
export function inOrder(order: readonly unknown[]): Platform[] {
  const known = new Set(SITE_PLATFORMS.map((p) => p.id))
  const named = order.filter((id): id is PlatformId => typeof id === 'string' && known.has(id))
  return [...new Set([...named, ...SITE_PLATFORMS.map((p) => p.id)])].map(platformById)
}
