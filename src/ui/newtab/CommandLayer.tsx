import { Command, X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

export function CommandLayer({ close, children }: { close(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector('textarea')?.focus()
    return () => {
      requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('.new-tab main textarea')?.focus())
    }
  }, [])
  return <div ref={ref} role="dialog" aria-modal="true" aria-label="网页命令栏" className="command-layer"
    onMouseDown={e => { if (e.target === e.currentTarget) close() }}>
    <div>
      <div className="flex items-center gap-2 border-b px-4 py-2.5 text-2xs"><Command size={14}/>全局网页命令栏
        <button className="ml-auto" aria-label="关闭" onClick={close}><X size={14}/></button>
      </div>
      {children}
    </div>
  </div>
}
