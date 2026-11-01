// The right-hand sidebar of the new tab: opened by a control on the page
// (the settings button, the /settings command), never by where the pointer
// happens to pass. A column that holds settings (or anything else put in
// it). Its width is dragged, and remembered.
import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const MIN_WIDTH = 280
const MAX_WIDTH = 720

interface Props {
  open: boolean
  /** The page gives the column its width; told as it opens and closes, so both move together. */
  onRoom?(width: number | null): void
  onOpenChange(open: boolean): void
  /** The column's width in pixels, as dragged. */
  width: number
  onWidth(width: number): void
  /** A click outside the column closes it. */
  title: string
  children: React.ReactNode
}

/**
 * A column on the right, opened by the page's own control, with a drag
 * handle on its left border. A settings column: it does not cover the
 * page, it takes its width from it.
 */
export function EdgeSidebar({ open, onOpenChange, width, onWidth, onRoom, title, children }: Props) {
  const panel = useRef<HTMLElement>(null)
  const [dragging, setDragging] = useState(false)
  const [shown, setShown] = useState(width)
  const still = useReducedMotion()
  // The page's room outlives the column by one slide-out: it is taken away
  // when the exit is over, not when the close starts, or the page would
  // spring back as the column was still leaving.
  const [room, setRoom] = useState(open ? width : null)

  useEffect(() => setShown(width), [width])
  useEffect(() => setRoom(open ? width : null), [open, width])
  useEffect(() => onRoom?.(room), [room, onRoom])

  // A click anywhere on the page closes it.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node)) onOpenChange(false)
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [open, onOpenChange])

  // Dragging the left border: the width follows the pointer, saved once it lands.
  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault()
    setDragging(true)
    const startX = e.clientX
    const from = shown
    const move = (ev: PointerEvent) => {
      const next = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, from + (startX - ev.clientX)))
      setShown(next)
    }
    const up = (ev: PointerEvent) => {
      setDragging(false)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      const next = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, from + (startX - ev.clientX)))
      onWidth(Math.round(next))
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  // It slides in from the edge as the page makes room, and slides back out
  // before it is taken away (reduced motion: it simply is there). The exit
  // gives the page its margin back only once the column is out of sight.
  return (
    <AnimatePresence onExitComplete={() => setRoom(null)}>
      {open && (
    <motion.aside
      ref={panel as never}
      aria-label={title}
      initial={still ? false : { x: '100%', opacity: 0.6 }}
      animate={{ x: 0, opacity: 1 }}
      exit={still ? undefined : { x: '100%', opacity: 0.6 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className={cn(
        'absolute inset-y-0 right-0 z-30 flex flex-col border-l border-glass-border bg-glass-strong shadow-float backdrop-blur-xl backdrop-saturate-150',
        !dragging && 'transition-[width] duration-250 ease-out',
      )}
      style={{ width: shown }}
    >
      <header className="page-gutter flex items-center gap-2 hairline-b py-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        <Button variant="ghost" size="icon-sm" className="ml-auto" onClick={() => onOpenChange(false)} aria-label={`关闭${title}`}>
          <X />
        </Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {/* The grip: the column's own left edge is what moves it. */}
      <div
        role="separator"
        aria-label={`调整${title}的宽度`}
        aria-orientation="vertical"
        className="absolute inset-y-0 left-0 w-1.5 cursor-col-resize hover:bg-border"
        onPointerDown={startDrag}
      />
    </motion.aside>
      )}
    </AnimatePresence>
  )
}
