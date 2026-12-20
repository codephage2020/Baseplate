import type { ReactNode } from 'react'
import { Panel } from '../Panel'
import { Switch } from '@/components/ui/switch'

/**
 * A settings section: one Panel — glass, one edge, one padding — holding the
 * section's settings as rows (Field), a hairline between neighbours. It has
 * no heading of its own: Settings' column already names the section that is
 * open.
 */
export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="mb-5 last:mb-0" aria-label={title}>
      {hint && <p className="mb-3 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
      <Panel className="p-4"><div className="flex flex-col gap-4">{children}</div></Panel>
    </section>
  )
}

/** One setting: its name and, when needed, one line of how it works on the
 *  left; the way to change it on the right, wrapping under itself when the
 *  column is too narrow for both. Rows read as one surface — a hairline
 *  between neighbours, not a box around each. The split follows the column's
 *  own width (a container query, not the window's: Settings also lives in a
 *  narrow sidebar on a wide screen). */
export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 hairline-t -mt-0.5 pt-2.5 first:border-t-0 first:pt-0 first:mt-0 @[480px]:flex-row @[480px]:items-start @[480px]:gap-4">
      <div className="@[480px]:w-[38%] @[480px]:shrink-0">
        <span className="text-sm">{label}</span>
        {hint && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
      </div>
      <div className="@container flex min-w-0 flex-1 flex-wrap items-center gap-1.5">{children}</div>
    </div>
  )
}

/** A setting that is only ever on or off: its name and hint on the left, one
 *  switch on the right at every width — no checkbox to read, no second
 *  control to look for. Wide, the label holds the column's 38% and the switch
 *  sits where the other fields' controls begin. */
export function SwitchRow({ label, hint, on, onCheckedChange }: { label: string; hint?: ReactNode; on: boolean; onCheckedChange(on: boolean): void }) {
  return (
    <label className="hairline-t -mt-0.5 flex cursor-pointer items-center gap-4 pt-2.5 first:border-t-0 first:pt-0 first:mt-0">
      <span className="min-w-0 flex-1 @[480px]:w-[38%] @[480px]:shrink-0 @[480px]:grow-0">
        <span className="text-sm">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{hint}</span>}
      </span>
      <Switch checked={on} onCheckedChange={(next) => onCheckedChange(next === true)} aria-label={label} />
    </label>
  )
}
