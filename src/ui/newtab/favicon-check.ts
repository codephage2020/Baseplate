// What the browser's _favicon endpoint does with a page it has no icon for:
// it answers, with a grey globe — never a 404, never a broken image — so an
// <img onError> never fires and a fallback never shows. This draws that
// placeholder once (for a URL nothing will ever have visited) and a caller
// compares its own icon's pixels with it; a match is "no icon".

/** One icon read, by address: its pixels (null when it never drew). */
const reads = new Map<string, Uint8ClampedArray | null>()

/** The placeholder's pixels at one size, being read. */
const placeholders = new Map<number, Promise<Uint8ClampedArray | null>>()

/**
 * Reads an icon URL's pixels through a canvas, once per address this
 * session. Null when the image won't draw (not loaded, a test's jsdom):
 * the caller then does what it does for a missing icon.
 */
export function readIcon(src: string, size: number, image: HTMLImageElement): Uint8ClampedArray | null {
  if (reads.has(src)) return reads.get(src) ?? null
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  try {
    ctx.drawImage(image, 0, 0, size, size)
    const pixels = ctx.getImageData(0, 0, size, size).data
    reads.set(src, pixels)
    return pixels
  } catch {
    reads.set(src, null)
    return null
  }
}

/** The placeholder's pixels at one size, drawn once the image has really loaded. */
export function placeholderFor(size: number): Promise<Uint8ClampedArray | null> {
  let read = placeholders.get(size)
  if (!read) {
    read = (async () => {
      if (typeof document === 'undefined' || typeof location === 'undefined') return null
      const image = new Image()
      image.src = `${location.origin}/_favicon/?pageUrl=${encodeURIComponent('https://baseplate.placeholder.invalid/')}&size=${size}`
      try {
        await image.decode()
      } catch {
        return null
      }
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return null
      try {
        ctx.drawImage(image, 0, 0, size, size)
        return ctx.getImageData(0, 0, size, size).data
      } catch {
        return null
      }
    })()
    placeholders.set(size, read)
  }
  return read
}

/**
 * Whether `src`'s icon is the placeholder's: no cache entry, so no icon.
 * `image` is the already-decoded image `src` points at.
 */
export async function iconIsPlaceholder(src: string, size: number, image: HTMLImageElement): Promise<boolean> {
  const pixels = readIcon(src, size, image)
  if (!pixels) return false
  const other = await placeholderFor(size)
  if (!other || other.length !== pixels.length) return false
  for (let i = 0; i < pixels.length; i++) if (pixels[i] !== other[i]) return false
  return true
}
