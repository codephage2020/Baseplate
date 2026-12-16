import { createPortal } from 'react-dom'
import { useEffect, useState, type ReactNode } from 'react'
import { ChevronUp, X } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'

export function DrawerLayer({ children }: { children(close: () => void): ReactNode }) {
  const [open, setOpen] = useState(false)
  const still = useReducedMotion()
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || document.querySelector('[role=dialog]')) return
      if (e.altKey && e.key === 'ArrowDown') {
        e.preventDefault()
        setOpen(v => !v)
      } else if (e.key === 'Escape' && open) {
        e.stopPropagation()
        setOpen(false)
      }
    }
    const wheel = (e: WheelEvent) => {
      if (e.deltaY > 8 && !e.ctrlKey && !document.querySelector('[role=dialog], [role=listbox]') &&
          !(e.target instanceof Element && e.target.closest('textarea,aside,[role=menu]'))) setOpen(true)
    }
    window.addEventListener('keydown', key, true)
    window.addEventListener('wheel', wheel, { passive: true })
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('wheel', wheel)
    }
  }, [open])
  return open ? createPortal(
    <motion.section aria-label="工作抽屉" initial={still ? false : { y: 36, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
      transition={{ duration: .2 }} className="fixed inset-x-3 bottom-3 z-30 mx-auto max-h-[55vh] max-w-4xl overflow-auto overscroll-contain rounded-2xl border border-glass-border bg-glass-strong p-5 shadow-float backdrop-blur-2xl">
      <div className="mx-auto flex max-w-[720px] flex-col items-center gap-3">
        <button className="absolute right-3 top-3 rounded-full p-2 hover:bg-muted" aria-label="收起抽屉" onClick={() => setOpen(false)}><X size={16}/></button>
        {children(() => setOpen(false))}
      </div>
    </motion.section>,
    document.querySelector('.new-tab') ?? document.body,
  ) : (
    <button aria-label="展开抽屉" title="网站、书签与工具 · Alt ↓" onClick={() => setOpen(true)}
      className="flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-xs hover:bg-muted"><ChevronUp size={15}/>更多</button>
  )
}
