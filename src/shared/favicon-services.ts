// The favicon services the new tab asks when the browser's own cache has no
// icon for a page: each is asked in turn — no cookies, no referrer, nothing
// sent but the host itself — until one answers a real image. The hosts are
// named here once: host_permissions (wxt.config.ts) takes its origins from
// this list, and the no-tracking test's ALLOWED list names the same ones.
//
// Live and reachable 2026-10-31, from a China network as well. The Chinese
// services that once answered (favicon.link, api.iowen.cn) answer nothing
// now; what is left is international, which is why the list has four and not
// two of them: reachability is the whole reason the chain exists.

export interface FaviconService {
  /** Which hosts its requests reach (host_permissions; the no-tracking list). */
  origins: string[]
  /** The icon the service answers for `host`, `size` pixels square. */
  icon: (host: string, size: number) => string
}

export const FAVICON_SERVICES: FaviconService[] = [
  // Google's are the sharpest at the sizes the tiles draw, and sz honours the
  // size asked for. Its s2 page answers through a redirect to any of gstatic's
  // t-servers, so the whole domain is named.
  {
    origins: ['https://www.google.com', 'https://*.gstatic.com'],
    icon: (host, size) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=${size}`,
  },
  {
    origins: ['https://icons.duckduckgo.com'],
    icon: (host) => `https://icons.duckduckgo.com/ip3/${host}.ico`,
  },
  {
    origins: ['https://favicon.yandex.net'],
    // It takes no size: the v2 page answers the icon it has, in its own size.
    icon: (host) => `https://favicon.yandex.net/favicon/v2/${encodeURIComponent(host)}`,
  },
  {
    origins: ['https://a.favicon.im'],
    icon: (host) => `https://a.favicon.im/${host}?larger=true`,
  },
]

/** Every host a favicon service can reach, as host_permissions patterns. */
export const FAVICON_ORIGINS = [...new Set(FAVICON_SERVICES.flatMap((service) => service.origins.map((origin) => `${origin}/*`)))]