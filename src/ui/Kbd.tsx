import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * A key, or a prefix typed at the box, drawn as one chip wherever it is
 * named: the shortcuts list, the `/help` sheet, a saved prefix. The cap
 * itself is styled once, globally (kbd in index.css); this only keeps the
 * inline layout.
 */
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd className={cn('inline-flex shrink-0 items-center', className)}>
      {children}
    </kbd>
  )
}
