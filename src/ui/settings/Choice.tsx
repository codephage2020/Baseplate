import { motion, useReducedMotion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'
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
              options.length >= 5 && '@max-[340px]:px-1',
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
