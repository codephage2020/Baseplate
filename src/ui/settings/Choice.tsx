import { motion, useReducedMotion } from 'motion/react'
import { Check, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** One option of a Choice: a word, an icon that says it alone, or a swatch of
 *  the colours it draws. The name read by screen readers is `title` when the
 *  picture carries the meaning. */
export interface ChoiceOption<T extends string> {
  id: T
  label?: string
  icon?: LucideIcon
  title?: string
  swatch?: readonly string[]
}

/** A choice among a few: one segmented control whose chosen segment carries a
 *  soft fill that springs to whichever is picked. One control to read, one
 *  place to click — no checkbox pairs, no separate confirm. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onValueChange,
}: {
  label: string
  value: T
  options: readonly ChoiceOption<T>[]
  onValueChange(value: T): void
}) {
  const reduced = useReducedMotion()
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap items-stretch rounded-lg border p-0.5">
      {options.map((option) => {
        const Icon = option.icon
        const chosen = value === option.id
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={chosen}
            aria-label={option.title ?? option.label}
            title={option.title ?? option.label}
            className={cn(
              'relative min-w-7 whitespace-nowrap rounded-md px-2.5 py-1 text-xs transition-colors duration-250 ease-out',
              options.length >= 5 && '@max-[340px]:px-1 @max-[270px]:px-0.5',
              chosen ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => !chosen && onValueChange(option.id)}
          >
            {chosen && (
              <motion.span
                layoutId={`choice-${label}`}
                className="absolute inset-0 rounded-md bg-accent"
                transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
            <span className="relative inline-flex items-center gap-1">
              {option.swatch ? (
                <span className="inline-flex gap-0.5">
                  {option.swatch.map((colour) => (
                    <span key={colour} className="size-2.5 rounded-full" style={{ backgroundColor: colour }} />
                  ))}
                </span>
              ) : (
                Icon && <Icon className="size-3.5" />
              )}
              {option.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Shared thumbnail and selection treatment for backgrounds and layouts. */
export function ThumbnailChoice<T extends string>({
  label, value, options, onValueChange,
}: {
  label: string
  value: T
  options: readonly { id: T; name: string; preview: ReactNode; className?: string }[]
  onValueChange(value: T): void
}) {
  return (
    <div role="group" aria-label={label} className="grid w-full grid-cols-3 gap-x-3 gap-y-3.5 py-1">
      {options.map(({ id, name, preview, className }) => {
        const active = id === value
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            className={cn('group min-w-0 rounded-lg text-xs', active ? 'font-semibold text-(--brand-text)' : 'text-muted-foreground hover:text-foreground')}
            onClick={() => !active && onValueChange(id)}
          >
            <span
              aria-hidden
              className={cn(
                'relative mb-2 grid aspect-5/3 place-items-center overflow-hidden rounded-lg border',
                active ? 'ring-2 ring-(--brand) ring-offset-2 ring-offset-background' : 'group-hover:border-foreground',
                className,
              )}
            >
              {preview}
              {active && (
                <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-(--brand-text) text-background @max-[340px]:size-4">
                  <Check className="size-3.5 @max-[340px]:size-3" strokeWidth={3} />
                </span>
              )}
            </span>
            {name}
          </button>
        )
      })}
    </div>
  )
}
