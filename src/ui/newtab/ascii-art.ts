// The ASCII mark language, shared by the platforms' traced art
// (marks-art.ts, scripts/dev/ascii-marks.mjs) and marks made in the page
// from a site's own icon (AsciiSiteMark.tsx): one string per row, one
// character per cell, a digit 1–9 how much of the cell the image covers, a
// space none. drawArt draws such a grid the way the ocean draws a shark's
// hide — a tinted tile under a dark glyph, sparse where it is lit, dense in
// shadow, an accent colour now and then.

export interface ArtFrame {
  ctx: CanvasRenderingContext2D
  /** Top-left of the mark, and its cell size (a cell is drawn 2 wide by 3 tall as a ratio). */
  x: number
  y: number
  cw: number
  ch: number
  /** Seconds; frozen when motion is reduced. */
  t: number
  /** 0 → 1 as the mark appears. */
  shown: number
  /** Distinguishes marks so their shimmer doesn't march in step. */
  seed: number
  /** No light sweep, no re-rolled colours. */
  still: boolean
  /** The side the mark fills in from as it appears; the left when growing that way. */
  from?: 'left' | 'right'
}

/** The ocean's own glyph sets and accents. */
const SKIN_RAMP = ':;t%SX8#@'
const EDGE_HEAVY = ':;'
const EDGE_LIGHT = ".',`"
export const ART_ACCENTS = ['#e0892c', '#e03a32', '#b44ae0', '#33c8cc', '#3cb54a', '#3150e8', '#d9c14a']

function hash(a: number, b: number, c: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f, 0x165667b1)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  return (h >>> 0) / 4294967296
}

/**
 * One mark's rows: how many rows and columns each has is the caller's (the
 * platforms' traced art is 10×15; a mark from a site's icon is whatever the
 * generator chose), so nothing here assumes a size.
 */
export function drawArt(rows: readonly string[], tint: readonly [number, number, number], f: ArtFrame): void {
  const { ctx, cw, ch, t, shown, seed, still, from = 'left' } = f
  const rowsN = rows.length
  const colsN = rows[0]?.length ?? 0
  // A band of light crosses the mark every few seconds, top-left to bottom-right.
  const period = 5.5
  const phase = ((t + seed * 0.9) % period) / period
  const band = -4 + phase * (colsN + rowsN + 8) * 1.6
  for (let r = 0; r < rowsN; r++) {
    const line = rows[r]
    for (let c = 0; c < colsN; c++) {
      const digit = line.charCodeAt(c) - 48
      if (digit < 1 || digit > 9) continue
      const key = Math.floor(hash(seed, r, c) * 1e9)
      // Cells pop in at their own moment as the mark appears, the side it comes from first.
      const along = c / Math.max(1, colsN - 1)
      if (shown < 1 && 0.55 * (from === 'right' ? 1 - along : along) + 0.45 * hash(key, 3, seed) > shown) continue
      const cover = digit / 9
      const sweep = still ? 0 : 0.42 * Math.exp(-((c + r * 0.7 - band) ** 2) / 5)
      // Lit from above, like a back seen through water.
      const shade = Math.min(1, 0.32 + 0.42 * cover + 0.22 * (1 - r / rowsN) + sweep)
      const tick = still ? 0 : Math.floor(t * 2.4 + (key % 997) / 97)
      const roll = hash(key, tick, 7)
      const x = f.x + c * cw
      const y = f.y + r * ch
      if (cover < 0.5) {
        // The soft edge: no tile, a light glyph.
        const set = cover >= 0.3 ? EDGE_HEAVY : EDGE_LIGHT
        const g = 70 + shade * 80
        ctx.fillStyle = roll < 0.05 ? ART_ACCENTS[key % ART_ACCENTS.length] : `rgb(${Math.round(g * tint[0])},${Math.round(g * tint[1])},${Math.round(g * tint[2])})`
        ctx.fillText(set[(key >>> 8) % set.length], x + cw / 2, y + ch / 2 + 0.5)
        continue
      }
      const level = 46 + shade * 160
      ctx.fillStyle = `rgb(${Math.min(255, Math.round(level * tint[0]))},${Math.min(255, Math.round(level * tint[1]))},${Math.min(255, Math.round(level * tint[2] + 4))})`
      ctx.fillRect(x + 0.5, y + 0.5, cw - 0.5, ch - 0.5)
      const jitter = ((key >>> 4) % 3) - 1
      const glyph = SKIN_RAMP[Math.max(0, Math.min(SKIN_RAMP.length - 1, Math.floor((1 - shade) * 8.99) + jitter))]
      ctx.fillStyle = roll < 0.06 ? ART_ACCENTS[key % ART_ACCENTS.length] : roll < 0.09 ? '#ffffff' : shade > 0.55 ? '#0e0f13' : '#1b1d24'
      ctx.fillText(glyph, x + cw / 2, y + ch / 2 + 0.5)
    }
  }
}

/** Whether a pixel is white enough to be the paper inside an icon: the play
 *  triangle within YouTube's red, a letter knocked out of a tile. The mark
 *  paints everything it covers in the icon's own tint, so such a shape kept
 *  as a part would read as the ground's colour — and vanish into it. */
export function isPaper(r: number, g: number, b: number): boolean {
  return Math.min(r, g, b) >= 200
}

/**
 * A mark from any image, in the page: the image drawn small, each cell
 * sampled 8×8 so edges come out part-covered, not jagged. Returns rows in
 * drawArt's shape, or null when the image has nothing to give. `columns` is
 * how wide the mark is; rows follow the image's own shape (a square icon
 * gives a mark 2 wide by 3 tall a row, as the platforms' have).
 */
export async function imageToArt(image: HTMLImageElement, columns = 15): Promise<readonly string[] | null> {
  const n = 8
  // A cell is drawn 2 wide by 3 tall, so the image is fitted into a canvas of
  // that shape and kept square on screen.
  const w = columns * n * 2
  const rows = Math.max(1, Math.round((columns * (image.naturalHeight || image.height)) / (image.naturalWidth || image.width) / 1.5))
  const h = rows * n * 3
  if (!w || !h) return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(image, 0, 0, w, h)
  const px = ctx.getImageData(0, 0, w, h).data
  // Whether the paper inside is a hole: only when the icon's own colour
  // outnumbers it. A white glyph on nothing is the shape itself; white
  // inside a coloured ground (YouTube's triangle) is the shape's detail.
  let chromatic = 0
  let paper = 0
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue
    if (isPaper(px[i], px[i + 1], px[i + 2])) paper++
    else if (Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]) >= 60) chromatic++
  }
  const holes = chromatic > paper
  const cw = w / columns
  const chh = h / rows
  const out: string[] = []
  for (let r = 0; r < rows; r++) {
    let line = ''
    for (let c = 0; c < columns; c++) {
      let sum = 0
      for (let sy = 0; sy < n; sy++) {
        for (let sx = 0; sx < n; sx++) {
          const x = Math.floor(c * cw + ((sx + 0.5) * cw) / n)
          const y = Math.floor(r * chh + ((sy + 0.5) * chh) / n)
          const at = (y * w + x) * 4
          if (holes && px[at + 3] >= 128 && isPaper(px[at], px[at + 1], px[at + 2])) continue
          sum += px[at + 3] / 255
        }
      }
      const cover = sum / (n * n)
      line += cover < 0.1 ? ' ' : String(Math.max(1, Math.min(9, Math.round(cover * 9))))
    }
    out.push(line)
  }
  // Nothing but empty cells: the image gave nothing (an icon not yet cached).
  if (!out.some((line) => line.trim().length > 0)) return null
  return out
}

/**
 * A tint for an image's mark, from one strong pixel of it: the icon's own
 * colour, kept off the extremes so the tiles stay readable on either theme.
 */
export function tintOfImage(image: HTMLImageElement): [number, number, number] {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 8
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return [0.75, 0.78, 0.85]
  ctx.drawImage(image, 0, 0, 8, 8)
  const px = ctx.getImageData(0, 0, 8, 8).data
  // The most saturated pixel wins: an icon's colour, not its white ground.
  let best: [number, number, number] = [0.75, 0.78, 0.85]
  let bestScore = -1
  for (let i = 0; i < 64; i++) {
    const [r, g, b, a] = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2], px[i * 4 + 3]]
    if (a < 128) continue
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const score = (max - min) * (a / 255)
    if (score > bestScore) {
      bestScore = score
      best = [r / 255, g / 255, b / 255]
    }
  }
  // Off the extremes: a tile at full channel drowns its glyph.
  return best.map((v) => Math.max(0.25, Math.min(1, v))) as [number, number, number]
}
