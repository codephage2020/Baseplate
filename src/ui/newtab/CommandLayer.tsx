import { Command, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { Kbd } from '../Kbd'

export function CommandLayer({ close, children }: { close(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector('textarea')?.focus()
    return () => {
      requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('.new-tab main textarea')?.focus())
    }
  }, [])
  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label="网页命令栏"
      className="command-layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div>
        <div className="command-layer-head">
          <Command size={14} />
          <span>全局网页命令栏</span>
          <Kbd className="ml-auto">Esc</Kbd>
          <button type="button" className="rounded-sm p-1 hover:bg-muted" aria-label="关闭" onClick={close}>
            <X size={14} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
