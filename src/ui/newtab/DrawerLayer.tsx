import { createPortal } from 'react-dom'
import { useEffect, useState, type ReactNode } from 'react'
import { ChevronUp, X, LayoutGrid, Bookmark, Braces } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'

export function DrawerLayer({ children, sites, bookmarks }: { sites?: ReactNode; bookmarks?: ReactNode; children(close: () => void): ReactNode }) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState('全部站点')
  const [json, setJson] = useState('')
  const [error, setError] = useState('')
  const [notes, setNotes] = useState(() => localStorage.getItem('baseplate.notes') ?? '')
  const still = useReducedMotion()
  useEffect(() => {
    if (!open) return
    const stage = document.querySelector<HTMLElement>('.new-tab main')
    const previous = document.activeElement
    if (stage) stage.inert = true
    document.querySelector<HTMLElement>('.drawer-layer [aria-pressed=true]')?.focus({ preventScroll: true })
    return () => {
      if (stage) stage.inert = false
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }, [open])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || document.querySelector('[role=dialog]:not(.drawer-layer)')) return
      if (open && (e.ctrlKey || e.metaKey) && [',','k'].includes(e.key.toLowerCase())) setOpen(false)
      if (e.altKey && e.key === 'ArrowDown') {
        e.preventDefault()
        setOpen(v => !v)
      } else if (e.key === 'Escape' && open) {
        e.stopPropagation()
        setOpen(false)
      }
    }
    const wheel = (e: WheelEvent) => {
      if (open && e.deltaY < -45 && !(e.target instanceof Element && e.target.closest('textarea,section')?.scrollTop)) setOpen(false)
      if (e.deltaY > 45 && !e.ctrlKey && !document.querySelector('[role=dialog], [role=listbox]') &&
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
    <div className="drawer-layer" role="dialog" aria-modal="true" aria-label="工作抽屉" onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}>
      <motion.section initial={still ? false : {y: '100%'}} animate={{y: 0}} transition={{ duration: .28, ease: [.22,1,.36,1] }}>
        <div className="mb-5 flex items-center gap-2">
          {([['全部站点', LayoutGrid], ['精选书签', Bookmark], ['快捷工具', Braces]] as const).map(([title, Icon]) =>
            <button key={title} aria-pressed={tab === title} onClick={() => setTab(title)}><Icon size={14}/>{title}</button>)}
          <button className="ml-auto" aria-label="收起抽屉" onClick={() => setOpen(false)}><X size={16}/></button>
        </div>
        {tab === '全部站点' ? sites || '请在设置中开启站点。' : tab === '精选书签' ? bookmarks || '请在设置中开启书签。' : <>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>JSON 极速格式化 <button onClick={() => {
              try { setJson(JSON.stringify(JSON.parse(json), null, 2)); setError('') }
              catch { setError('请检查 JSON 格式') }
            }}>格式化</button>
              <textarea value={json} onChange={e => setJson(e.target.value)}/>{error}</label>
            <label>随手记<textarea value={notes} onChange={e => {
              setNotes(e.target.value)
              localStorage.setItem('baseplate.notes', e.target.value)
            }}/></label>
          </div>
          {children(() => setOpen(false))}
        </>}
      </motion.section>
    </div>,
    document.querySelector('.new-tab') ?? document.body,
  ) : (
    <button aria-label="展开抽屉" title="网站、书签与工具 · Alt ↓" onClick={() => setOpen(true)}
      className="drawer-trigger"><ChevronUp size={14}/>向下滚动打开工作区抽屉（书签 · 全部站点 · 工具）</button>
  )
}
