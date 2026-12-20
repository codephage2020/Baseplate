import { createPortal } from 'react-dom'
import { useEffect, useState, type ReactNode } from 'react'
import { Check, ChevronUp, Copy, X, LayoutGrid, Bookmark, Braces } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { Kbd } from '../Kbd'

// Desktop settings are a companion pane. Other dialogs own the keyboard and wheel.
function drawerBlocked() {
  return document.querySelector(
    '[role="alertdialog"], [role="dialog"]:not(.drawer-layer, .settings-sheet), .settings-sheet[aria-modal="true"]',
  )
}

export function DrawerLayer({
  children,
  sites,
  bookmarks,
}: {
  sites?: ReactNode
  bookmarks?: ReactNode
  children(close: () => void): ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState('全部站点')
  const [json, setJson] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState<'json' | 'notes' | null>(null)
  const [notes, setNotes] = useState(() => localStorage.getItem('baseplate.notes') ?? '')
  const still = useReducedMotion()

  const copyText = (kind: 'json' | 'notes', value: string) => {
    if (!value) return
    void navigator.clipboard.writeText(value).then(
      () => {
        setCopied(kind)
        setTimeout(() => setCopied((cur) => (cur === kind ? null : cur)), 1400)
      },
      () => setError('无法写入剪贴板'),
    )
  }

  useEffect(() => {
    if (!open) return
    const stage = document.querySelector<HTMLElement>('.new-tab main')
    const previous = document.activeElement
    if (stage) stage.inert = true
    document.querySelector<HTMLElement>('.drawer-layer [aria-pressed=true]')?.focus({ preventScroll: true })
    return () => {
      if (stage) stage.inert = false
      if (document.activeElement?.closest('.settings-sheet')) return
      const target = previous instanceof HTMLElement && previous.isConnected && previous !== document.body
        ? previous : document.querySelector<HTMLElement>('.drawer-trigger')
      target?.focus({ preventScroll: true })
    }
  }, [open])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented || drawerBlocked()) return
      if (open && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') setOpen(false)
      if (e.altKey && e.key === 'ArrowDown') {
        e.preventDefault()
        setOpen((v) => !v)
      } else if (e.key === 'Escape' && open) {
        if (e.target instanceof Element && e.target.closest('.settings-sheet')) return
        e.stopPropagation()
        setOpen(false)
      }
    }
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || (e.target instanceof Element && e.target.closest('.settings-sheet')) || drawerBlocked()) return
      if (open && e.deltaY < -45 && !(e.target instanceof Element && e.target.closest('textarea,section')?.scrollTop)) setOpen(false)
      if (
        e.deltaY > 45 &&
        !open &&
        !document.querySelector('[role=listbox]') &&
        !(e.target instanceof Element && e.target.closest('textarea,aside,[role=menu]'))
      ) {
        setOpen(true)
      }
    }
    window.addEventListener('keydown', key, true)
    window.addEventListener('wheel', wheel, { passive: true })
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('wheel', wheel)
    }
  }, [open])

  return open ? (
    createPortal(
      <div
        className="drawer-layer"
        role="dialog"
        aria-label="工作抽屉"
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false)
        }}
      >
        <motion.section
          initial={still ? false : { y: '100%' }}
          animate={{ y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="drawer-handle-bar" aria-hidden />
          <div className="mb-5 flex items-center gap-2">
            {(
              [
                ['全部站点', LayoutGrid],
                ['精选书签', Bookmark],
                ['快捷工具', Braces],
              ] as const
            ).map(([title, Icon]) => (
              <button key={title} type="button" className="drawer-tab" aria-pressed={tab === title} onClick={() => setTab(title)}>
                <Icon size={14} />
                {title}
              </button>
            ))}
            <button type="button" className="drawer-close ml-auto" aria-label="收起抽屉" onClick={() => setOpen(false)}>
              <X size={16} />
            </button>
          </div>
          {tab === '全部站点' ? (
            sites || <p className="py-8 text-center text-sm text-muted-foreground">请在设置中开启站点。</p>
          ) : tab === '精选书签' ? (
            bookmarks || <p className="py-8 text-center text-sm text-muted-foreground">请在设置中开启书签。</p>
          ) : (
            <>
              <div className="grid gap-4 @[640px]:grid-cols-2">
                <div className="drawer-tool-card">
                  <label>
                    <span>JSON 格式化</span>
                    <span className="flex items-center gap-1.5">
                      <button
                        type="button"
                        className="drawer-tool-action"
                        onClick={() => {
                          try {
                            setJson(JSON.stringify(JSON.parse(json), null, 2))
                            setError('')
                          } catch {
                            setError('请检查 JSON 格式')
                          }
                        }}
                      >
                        格式化
                      </button>
                      <button type="button" className="drawer-tool-action" onClick={() => copyText('json', json)}>
                        {copied === 'json' ? <Check size={12} /> : <Copy size={12} />}
                        {copied === 'json' ? '已复制' : '复制'}
                      </button>
                    </span>
                    <textarea
                      value={json}
                      placeholder='{"key": "value"}'
                      onChange={(e) => setJson(e.target.value)}
                    />
                  </label>
                  {error && (
                    <p role="alert" className="mt-2 text-xs text-destructive">
                      {error}
                    </p>
                  )}
                </div>
                <div className="drawer-tool-card">
                  <label>
                    <span>随手记</span>
                    <span className="flex items-center gap-2 text-2xs font-normal text-muted-foreground">
                      <span>{notes.length} 字</span>
                      <button type="button" className="drawer-tool-action" onClick={() => copyText('notes', notes)}>
                        {copied === 'notes' ? <Check size={12} /> : <Copy size={12} />}
                        {copied === 'notes' ? '已复制' : '复制'}
                      </button>
                    </span>
                    <textarea
                      value={notes}
                      placeholder="临时草稿自动保存在本地…"
                      onChange={(e) => {
                        setNotes(e.target.value)
                        localStorage.setItem('baseplate.notes', e.target.value)
                      }}
                    />
                  </label>
                </div>
              </div>
              {children(() => setOpen(false))}
            </>
          )}
        </motion.section>
      </div>,
      document.querySelector('.new-tab') ?? document.body,
    )
  ) : (
    <button
      type="button"
      aria-label="展开抽屉"
      title="网站、书签与工具，Alt ↓"
      onClick={() => setOpen(true)}
      className="drawer-trigger"
    >
      <ChevronUp size={14} />
      <span>工作区抽屉</span>
      <Kbd>Alt ↓</Kbd>
    </button>
  )
}
