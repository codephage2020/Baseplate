import { useStore } from 'zustand'
import { CLOCK_FACES, CLOCK_FONTS, CLOCK_FORMATS, CLOCK_SIZES, CLOCK_WEIGHTS } from '../../shared/clock'
import { LAYOUTS, NEW_TAB_ROWS, type LayoutId } from '../../shared/newtab'
import type { NewTabStore } from '../newtab/store'
import { Choice, ThumbnailChoice } from './Choice'
import { Field, Section, SwitchRow } from './Section'

/** Show the wide layout even when the open settings pane narrows the home page. */
function LayoutPreview({ layout }: { layout: LayoutId }) {
  const split = layout === 'split'
  const searchX = split ? 51 : layout === 'start' ? 10 : 30
  return (
    <svg viewBox="0 0 150 90" className="size-full bg-muted text-foreground" fill="currentColor">
      <rect x="10" y="9" width="6" height="6" rx="2" opacity=".7" />
      <rect x="19" y="11" width="13" height="2" rx="1" opacity=".35" />
      <rect x="65" y="9" width="20" height="5" rx="2.5" opacity=".18" />
      <g transform={split ? 'translate(10 38)' : `translate(${searchX} 25)`}>
        <rect width="15" height="2.5" rx="1.25" opacity=".35" />
        <rect y="5" width="27" height="5" rx="2" opacity=".78" />
      </g>
      <g transform={`translate(${searchX} 39)`}>
        <rect width="90" height="11" rx="5.5" fill="var(--card)" stroke="currentColor" strokeOpacity=".4" />
        <circle cx="6" cy="5.5" r="2.5" fill="var(--brand)" />
        <rect x="12" y="4.5" width="24" height="2" rx="1" opacity=".22" />
        <circle cx="84" cy="5.5" r="2.5" opacity=".45" />
        {Array.from({ length: 6 }, (_, i) => (
          <rect key={i} x={i * 15.5} y="16" width="12.5" height="8" rx="2.5" opacity=".32" />
        ))}
      </g>
      <rect x="64" y="80" width="22" height="3" rx="1.5" opacity=".18" />
    </svg>
  )
}

export function NewTabSection({ store }: { store: NewTabStore }) {
  const { prefs, update } = useStore(store)
  const { clock } = prefs
  return (
    <Section title="新标签页">
      <Field label="版面" hint={LAYOUTS.find(({ id }) => id === prefs.layout)?.hint}>
        <ThumbnailChoice
          label="版面"
          value={prefs.layout}
          options={LAYOUTS.map((layout) => ({ ...layout, preview: <LayoutPreview layout={layout.id} /> }))}
          onValueChange={(layout) => void update({ layout })}
        />
      </Field>
      <SwitchRow
        label="显示时间和问候"
        on={prefs.widgets.clock}
        onCheckedChange={(on) => void update({ widgets: { ...prefs.widgets, clock: on } })}
      />
      {prefs.widgets.clock && (
        <>
          <Field label="时间格式">
            <Choice label="时间格式" value={clock.format} options={CLOCK_FORMATS}
              onValueChange={(format) => void update({ clock: { ...clock, format } })} />
          </Field>
          <details>
            <summary className="cursor-pointer text-sm">专注模式时钟</summary>
            <p className="my-2 text-xs text-muted-foreground">点击首页顶部的时间进入专注模式，按 Esc 退出。</p>
            <div className="flex flex-col gap-2.5">
              <Field label="排列">
                <Choice label="时间排列" value={clock.face} options={CLOCK_FACES}
                  onValueChange={(face) => void update({ clock: { ...clock, face } })} />
              </Field>
              <Field label="字体">
                <Choice label="时间的字体" value={clock.font} options={CLOCK_FONTS}
                  onValueChange={(font) => void update({ clock: { ...clock, font } })} />
              </Field>
              <Field label="字重">
                <Choice label="时间的字重" value={clock.weight} options={CLOCK_WEIGHTS}
                  onValueChange={(weight) => void update({ clock: { ...clock, weight } })} />
              </Field>
              <Field label="大小">
                <Choice label="时间的大小" value={clock.size} options={CLOCK_SIZES}
                  onValueChange={(size) => void update({ clock: { ...clock, size } })} />
              </Field>
            </div>
          </details>
        </>
      )}
      <SwitchRow label="每日一句" on={prefs.dayLine} onCheckedChange={(on) => void update({ dayLine: on })} />
      <SwitchRow label="显示 AI 快捷工具" hint="总结网页、对比标签页、翻译和润色。"
        on={prefs.aiTools} onCheckedChange={(on) => void update({ aiTools: on })} />

      {NEW_TAB_ROWS.map(([id, label]) => (
        <SwitchRow
          key={id}
          label={`显示${label}`}
          hint={id === 'sites' ? '首页展示前 6 个，全部网站在底部抽屉中。' : id === 'history' ? '在底部抽屉的「全部站点」中显示。' : '在底部抽屉的「精选书签」中显示。'}
          on={prefs.rows.some((row) => row.id === id && row.on) && (id !== 'bookmarks' || prefs.bookmarks !== 'off')}
          onCheckedChange={(on) => {
            const rows = prefs.rows.map((row) => row.id === id ? { ...row, on } : row)
            if (id === 'bookmarks' && on && prefs.bookmarks === 'off') void update({ rows, bookmarks: 'bar' })
            else void update({ rows })
          }}
        />
      ))}
      {prefs.rows.some((row) => row.id === 'bookmarks' && row.on) && prefs.bookmarks !== 'off' && (
        <Field label="书签布局">
          <Choice
            label="书签的样子"
            value={prefs.bookmarks}
            options={[{ id: 'bar' as const, label: '书签栏' }, { id: 'grid' as const, label: '书签格' }]}
            onValueChange={(bookmarks) => void update({ bookmarks })}
          />
        </Field>
      )}
    </Section>
  )
}
