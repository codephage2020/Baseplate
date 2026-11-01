// A site's own mark, in ASCII like the platforms': made in the page from the
// site's icon, tinted with the icon's own colour, and kept so a second look
// is not a second read. The canvas is one mark tall and keeps its size
// whatever the icon gives; an icon the browser has not cached (or one that
// gives nothing) draws nothing at all — the row beside it does not move.
import { useEffect, useRef, useState } from 'react'
import { drawArt, imageToArt, tintOfImage } from './ascii-art'
import { iconIsPlaceholder } from './favicon-check'
import { APPEAR_MS } from './marks'

/** The cell size at most, as the platforms' marks have it. */
const CELL = 4.5
const BOB = 2

/** The height one mark takes, as AsciiMarks' has (a cell 2 wide by 3 tall). */
export const SITE_MARK_HEIGHT = 8 * CELL * 1.5 + BOB * 2

interface Made {
  rows: readonly string[]
  tint: readonly [number, number, number]
}

/** Marks already made this session, by the icon's address. */
const made = new Map<string, Made>()

export function AsciiSiteMark({ faviconUrl, seedKey }: { faviconUrl: string; seedKey: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [art, setArt] = useState<Made | null>(() => made.get(faviconUrl) ?? null)
  const artRef = useRef(art)
  artRef.current = art
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    const known = made.get(faviconUrl)
    if (known) {
      setArt(known)
      return
    }
    let current = true
    setArt(null)
    const image = new Image()
    image.src = faviconUrl
    image
      .decode()
      .then(async () => {
        // The endpoint answers with a grey globe for a page it has no icon
        // for; that is not the site's mark, so nothing is drawn from it.
        if (await iconIsPlaceholder(faviconUrl, 64, image)) return
        const rows = await imageToArt(image, 15)
        if (!rows || !current) return
        const one: Made = { rows, tint: tintOfImage(image) }
        made.set(faviconUrl, one)
        if (current) setArt(one)
      })
      .catch(() => {})
    return () => void (current = false)
  }, [faviconUrl])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    // The buffer takes the CSS size (device pixels and all): drawArt's cell
    // maths speaks CSS px, and an unsized canvas keeps its 300×150 default,
    // which would shrink the mark into a corner of its own tile.
    let raf = 0
    let last = performance.now()
    let since = performance.now()
    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width < 1) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(rect.width * dpr)
      canvas.height = Math.round(rect.height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    const frame = (now: number) => {
      const quiet = still || reduced.matches
      last = now
      const one = artRef.current
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      if (one) {
        const rows = one.rows.length
        const cols = one.rows[0]?.length ?? 0
        // Cells shrink to fit the canvas's own width; the mark is centred in it.
        const rect = canvas.getBoundingClientRect()
        const cw = Math.min(CELL, rect.width / Math.max(1, cols))
        const ch = cw * 1.5
        const top = rect.height - rows * ch
        const x = (rect.width - cols * cw) / 2
        const t = quiet ? 0 : now / 1000
        const bob = quiet ? 0 : Math.sin(t * 1.1) * BOB * 0.7
        ctx.font = `600 ${Math.max(4, Math.round(ch * 0.74))}px ${getComputedStyle(canvas).fontFamily}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        drawArt(one.rows, one.tint, {
          ctx,
          x,
          y: top + bob,
          cw,
          ch,
          t,
          shown: quiet ? 1 : Math.min(1, (now - since) / APPEAR_MS),
          seed: 1,
          still: quiet,
        })
      }
      if (!quiet) raf = requestAnimationFrame(frame)
    }
    const start = () => {
      cancelAnimationFrame(raf)
      resize()
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
    const observer = new ResizeObserver(start)
    observer.observe(canvas)
    start()
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [still])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-site-mark={seedKey}
      style={{ width: '100%', height: SITE_MARK_HEIGHT, display: 'block' }}
    />
  )
}
