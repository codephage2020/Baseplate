import { AnimatePresence, motion } from 'motion/react'
import { AlignHorizontalJustifyCenter, ChevronDown, ChevronUp, Columns2, GalleryVerticalEnd, LayoutGrid, PanelLeft, RectangleHorizontal, RectangleVertical } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useStore } from 'zustand'
import { CLOCK_FACES, CLOCK_FONTS, CLOCK_FORMATS, CLOCK_SIZES, CLOCK_WEIGHTS, type ClockFont, type ClockSize, type ClockWeight } from '../../shared/clock'
import { LAYOUTS, NEW_TAB_ROWS, type BookmarksView, type NewTabRow } from '../../shared/newtab'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import type { NewTabStore } from '../newtab/store'
import { Choice } from './Choice'
import { Field, Section } from './Section'

/** Moves a row of the box's under-things one place up or down. */
function moveRow(rows: NewTabRow[], id: NewTabRow['id'], step: -1 | 1): NewTabRow[] {
  const at = rows.findIndex((row) => row.id === id)
  const to = at + step
  if (at < 0 || to < 0 || to >= rows.length) return rows
  const next = [...rows]
  ;[next[at], next[to]] = [next[to], next[at]]
  return next
}

/** The layout a name draws as: the page's own three arrangements. */
const LAYOUT_ICONS: Record<string, LucideIcon> = {
  center: AlignHorizontalJustifyCenter,
  start: PanelLeft,
  split: Columns2,
}

/** One on/off, as every switch in Settings is drawn: a pill with a thumb
 *  that springs across. */
function OnOff({ on, label, onCheckedChange }: { on: boolean; label: string; onCheckedChange(on: boolean): void }) {
  return <Switch checked={on} onCheckedChange={(next) => onCheckedChange(next === true)} aria-label={label} />
}

/** What the new tab is made of: the layout, the clock (its settings unfold
 *  under its switch while it is shown), and the rows under the box. */
export function NewTabSection({ store }: { store: NewTabStore }) {
  const { prefs } = useStore(store)
  const update = store.getState().update

  return (
    <Section title="新标签页">
      <Field label="版面" hint={LAYOUTS.find((layout) => layout.id === prefs.layout)?.hint}>
        <Choice
          label="版面"
          value={prefs.layout}
          options={LAYOUTS.map(({ id, name }) => ({ id, icon: LAYOUT_ICONS[id], title: name }))}
          onValueChange={(layout) => void update({ layout })}
        />
      </Field>

      <Field label="AI 快捷工具" hint="总结网页、对比多个标签页、翻译和润色。">
        <OnOff on={prefs.aiTools} label="显示 AI 快捷工具" onCheckedChange={(on) => void update({ aiTools: on })} />
      </Field>

      <Field label="时钟" hint="时间、问候，农历日期取自本地。">
        <OnOff
          on={prefs.widgets.clock}
          label="显示时间和问候"
          onCheckedChange={(on) => void update({ widgets: { ...prefs.widgets, clock: on } })}
        />
      </Field>

      <AnimatePresence initial={false}>
        {prefs.widgets.clock && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="flex w-full min-w-0 flex-col gap-2.5 rounded-lg border p-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="w-12 shrink-0 text-xs text-muted-foreground">样子</span>
                <Choice
                  label="时间格式"
                  value={prefs.clock.format}
                  options={CLOCK_FORMATS.map((f) => ({ id: f.id, label: f.label }))}
                  onValueChange={(format) => void update({ clock: { ...prefs.clock, format } })}
                />
                <Choice
                  label="时间的样子"
                  value={prefs.clock.face}
                  options={CLOCK_FACES.map((f) => ({
                    id: f.id,
                    icon: f.id === 'plain' ? RectangleHorizontal : RectangleVertical,
                    title: `${f.label}：${f.hint}`,
                  }))}
                  onValueChange={(face) => void update({ clock: { ...prefs.clock, face } })}
                />
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="w-12 shrink-0 text-xs text-muted-foreground">数字</span>
                <Choice
                  label="时间的字体"
                  value={prefs.clock.font}
                  options={CLOCK_FONTS.map((f) => ({ id: f.id, label: f.label }))}
                  onValueChange={(font: ClockFont) => void update({ clock: { ...prefs.clock, font } })}
                />
                <Choice
                  label="时间的字重"
                  value={prefs.clock.weight}
                  options={CLOCK_WEIGHTS.map((w) => ({ id: w.id, label: w.label }))}
                  onValueChange={(weight: ClockWeight) => void update({ clock: { ...prefs.clock, weight } })}
                />
                <Choice
                  label="时间的大小"
                  value={prefs.clock.size}
                  options={CLOCK_SIZES.map((s) => ({ id: s.id, label: s.label }))}
                  onValueChange={(size: ClockSize) => void update({ clock: { ...prefs.clock, size } })}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Field label="每日一句" hint="时钟下面的一行，一天一句。">
        <OnOff on={prefs.dayLine} label="每日一句" onCheckedChange={(on) => void update({ dayLine: on })} />
      </Field>

      <Field label="框下面排什么" hint="关掉的不会出现，也不会被读取。">
        <ul className="flex flex-col items-stretch gap-1">
          {prefs.rows.map((row, index) => {
            const label = NEW_TAB_ROWS.find(([id]) => id === row.id)?.[1] ?? row.id
            return (
              <li key={row.id} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1">{label}</span>
                {row.id === 'bookmarks' && row.on && (
                  <Choice
                    label="书签的样子"
                    value={prefs.bookmarks === 'off' ? 'bar' : prefs.bookmarks}
                    options={[
                      { id: 'bar' as BookmarksView, icon: GalleryVerticalEnd, title: '书签栏' },
                      { id: 'grid' as BookmarksView, icon: LayoutGrid, title: '书签格' },
                    ]}
                    onValueChange={(view) => void update({ bookmarks: view })}
                  />
                )}
                <div className="inline-flex flex-col">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`把${label}往上移`}
                    disabled={index === 0}
                    className="h-4 rounded-b-none px-0"
                    onClick={() => void update({ rows: moveRow(prefs.rows, row.id, -1) })}
                  >
                    <ChevronUp />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`把${label}往下移`}
                    disabled={index === prefs.rows.length - 1}
                    className="h-4 rounded-t-none px-0"
                    onClick={() => void update({ rows: moveRow(prefs.rows, row.id, 1) })}
                  >
                    <ChevronDown />
                  </Button>
                </div>
                <OnOff
                  on={row.on}
                  label={`显示${label}`}
                  onCheckedChange={(on) => {
                    const rows = prefs.rows.map((r) => (r.id === row.id ? { ...r, on } : r))
                    // A bookmarks row turned on with no view picked would show
                    // nothing: the bar is the view as made, so this switch
                    // alone is enough.
                    if (row.id === 'bookmarks' && on && prefs.bookmarks === 'off') void update({ rows, bookmarks: 'bar' })
                    else void update({ rows })
                  }}
                />
              </li>
            )
          })}
        </ul>
      </Field>
    </Section>
  )
}
