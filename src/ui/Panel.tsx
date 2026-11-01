import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * A box on the page: glass by slot (index.css draws every data-slot="panel"),
 * one radius, one padding. Settings' rows and the sites' list are both this,
 * so they read as one kind of thing rather than as boxes that each found
 * their own numbers.
 *
 * `title` names what the box holds, `note` says something about its state
 * on the right, and `hint` explains it under the title — never both a title
 * and a heading the column already has.
 */
export function Panel({
  title,
  note,
  hint,
  actions,
  className,
  children,
}: {
  title?: ReactNode
  /** A fact about the box, on the title's line at its end (a count, what is set). */
  note?: ReactNode
  /** One line under the title, when it carries a fact the title cannot. */
  hint?: ReactNode
  /** Controls on the title's line, after the note. */
  actions?: ReactNode
  className?: string
  children?: ReactNode
}) {
  const head = title !== undefined || note !== undefined || actions !== undefined
  return (
    <div data-slot="panel" className={cn('rounded-lg border px-3 py-3', className)}>
      {head && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          {title !== undefined && <span className="text-sm">{title}</span>}
          {(note !== undefined || actions !== undefined) && (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              {note}
              {actions}
            </span>
          )}
        </div>
      )}
      {hint !== undefined && <p className={cn('text-xs leading-relaxed text-muted-foreground', head ? 'mt-0.5' : '')}>{hint}</p>}
      {children !== undefined && <div className={head || hint !== undefined ? 'mt-2' : undefined}>{children}</div>}
    </div>
  )
}
