// The platforms being asked, as their ASCII marks in a row (marks.ts draws
// one): lined up at the canvas's right end, the first chosen rightmost and
// each one after to its left, or (`align="start"`) at its left end growing
// rightward; their bottoms on the canvas's, whatever size they shrink to. The canvas keeps its height whatever is chosen, so nothing
// around it moves; a mark slides to its new place when another comes or
// goes, and fills in cell by cell, from the end it grows from, when its
// platform is chosen. With motion reduced it is drawn still. Where the marks
// are drawn goes to `keepOut`, for the water to swim around.
import { useEffect, useRef } from 'react'
import type { PlatformId } from '../../shared/platforms'
import type { KeepOut } from '../vendor/ascii-sharks/world'
import { APPEAR_MS, drawMark, MARK_COLS, MARK_ROWS } from './marks'

/** A cell's size at most (it shrinks to fit many marks), and the gap between marks. */
const CELL = 4.5
const GAP = 10
/** Room above and below the marks for their bob. */
const BOB = 2
export const MARKS_HEIGHT = MARK_ROWS * CELL * 1.5 + BOB * 2

interface Placed {
  /** Where it is drawn now, easing toward where it belongs. */
  x: number
  since: number
  seed: number
}

export function AsciiMarks(props: {
  ids: PlatformId[]
  /** Light theme over the water: drawn for dark water and inverted, as the ocean is. */
  invert: boolean
  /** Set to the area the marks are drawn in, client px; empty with none. */
  keepOut?: { current: KeepOut[] }
  /** Which end of the canvas the row starts from: the right (`end`, the default) or the left. */
  align?: 'start' | 'end'
  className?: string
}) {
  const { ids, invert, keepOut, align = 'end', className } = props
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // The loop reads the latest choice without starting over.
  const wanted = useRef(ids)
  wanted.current = ids
  const redraw = useRef<() => void>(() => {})
  useEffect(() => redraw.current(), [ids])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const placed = new Map<PlatformId, Placed>()
    let width = 0
    let seeds = 0
    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width < 1) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = rect.width
      canvas.width = Math.round(rect.width * dpr)
      canvas.height = Math.round(MARKS_HEIGHT * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      const still = reduced.matches
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const chosen = wanted.current
      for (const id of [...placed.keys()]) if (!chosen.includes(id)) placed.delete(id)
      // Cells shrink when the row would not fit; they are 2 wide by 3 tall.
      const cw = Math.min(CELL, (width - GAP * Math.max(0, chosen.length - 1)) / Math.max(1, chosen.length * MARK_COLS))
      const ch = cw * 1.5
      const markW = MARK_COLS * cw
      const top = MARKS_HEIGHT - BOB - MARK_ROWS * ch
      ctx.clearRect(0, 0, width, MARKS_HEIGHT)
      ctx.font = `600 ${Math.max(4, Math.round(ch * 0.74))}px ${getComputedStyle(canvas).fontFamily}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      chosen.forEach((id, i) => {
        const target = align === 'start' ? i * (markW + GAP) : width - markW - i * (markW + GAP)
        let one = placed.get(id)
        if (!one) placed.set(id, (one = { x: target, since: now, seed: ++seeds }))
        one.x = still ? target : one.x + (target - one.x) * Math.min(1, dt * 10)
        const t = still ? 0 : now / 1000
        const bob = still ? 0 : Math.sin(t * 1.1 + one.seed * 1.3) * BOB * 0.7
        drawMark(id, {
          ctx,
          x: one.x,
          y: top + bob,
          cw,
          ch,
          t,
          shown: still ? 1 : Math.min(1, (now - one.since) / APPEAR_MS),
          seed: one.seed,
          still,
          from: align === 'start' ? 'left' : 'right',
        })
      })
      if (keepOut) {
        const xs = [...placed.values()].map((one) => one.x)
        const rect = canvas.getBoundingClientRect()
        const left = Math.min(...xs)
        keepOut.current = xs.length
          ? [{ x: rect.left + left, y: rect.top + top - BOB, w: Math.max(...xs) + markW - left, h: MARK_ROWS * ch + BOB * 2 }]
          : []
      }
      if (!still) raf = requestAnimationFrame(frame)
    }
    const start = () => {
      cancelAnimationFrame(raf)
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }
    // A still page draws when something changes; a moving one is drawing anyway.
    redraw.current = () => {
      if (reduced.matches) start()
    }
    const observer = new ResizeObserver(() => {
      resize()
      start()
    })
    observer.observe(canvas)
    resize()
    start()
    reduced.addEventListener('change', start)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      reduced.removeEventListener('change', start)
      redraw.current = () => {}
      if (keepOut) keepOut.current = []
    }
    // The area is kept in one place for the life of the canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-marks={ids.join(' ')}
      className={className}
      style={{ width: '100%', height: MARKS_HEIGHT, display: 'block', ...(invert ? { filter: 'invert(1) hue-rotate(180deg)' } : {}) }}
    />
  )
}
