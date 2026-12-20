// The new tab's pictures: Bing's picture of the day, one from a link, or one
// of the user's own uploads kept in a library. The bytes live in IndexedDB
// (extension/lib/newtab-api.ts); this is what is chosen and how a day is named.

/** Where the page's picture comes from. */
export type PictureSource = 'bing' | 'link' | 'upload' | 'library'

export const PICTURE_SOURCES: { id: PictureSource; label: string; hint: string }[] = [
  { id: 'bing', label: '必应每日', hint: '每天自动更新，图片缓存在本机。' },
  { id: 'link', label: '链接', hint: '粘贴 HTTPS 图片直链，图片保存在本机。' },
  { id: 'upload', label: '上传', hint: '从本机选择一张图片。' },
  { id: 'library', label: '图库', hint: '选择一张之前保存的图片。' },
]

export interface PictureChoice {
  source: PictureSource
  /** The address a `link` picture comes from. */
  link: string | null
}

export const PICTURE_DEFAULT: PictureChoice = { source: 'upload', link: null }

export function isPictureSource(value: unknown): value is PictureSource {
  return PICTURE_SOURCES.some((option) => option.id === value)
}

/** A saved choice, each part missing or broken as made. */
export function readPictureChoice(value: unknown): PictureChoice {
  const saved = (value ?? {}) as Partial<Record<keyof PictureChoice, unknown>>
  return {
    source: isPictureSource(saved.source) ? saved.source : PICTURE_DEFAULT.source,
    link: typeof saved.link === 'string' && saved.link.trim() ? saved.link.trim() : null,
  }
}

/** A picture as the page shows it: a blob URL, and the tone text over it must have. */
export interface PictureView {
  url: string
  /** `dark` pictures take white text; `light` ones keep the interface's own. */
  tone: 'dark' | 'light'
  /** Where it came from, for the Settings row. */
  source: PictureSource
}

/** The day a cached Bing picture belongs to: "2026-10-23", in local time. */
export function dayKey(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

/** The address Bing's picture of the day, from its own JSON (as it answers it). */
export function bingPictureUrl(json: unknown): string | null {
  const images = (json as { images?: unknown })?.images
  if (!Array.isArray(images) || images.length === 0) return null
  const url = (images[0] as { url?: unknown })?.url
  if (typeof url !== 'string' || !url.trim()) return null
  if (/^https?:\/\//i.test(url)) return url
  return `https://www.bing.com${url.startsWith('/') ? '' : '/'}${url}`
}

/** Whether a link is worth fetching as a picture. */
export function pictureLink(value: string): string | null {
  const text = value.trim()
  if (!text) return null
  try {
    const url = new URL(text)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null
  } catch {
    return null
  }
}

/** An average colour's brightness, 0 (black) to 255: the line under which text goes white. */
export function toneOfBrightness(brightness: number): 'dark' | 'light' {
  return brightness < 140 ? 'dark' : 'light'
}
