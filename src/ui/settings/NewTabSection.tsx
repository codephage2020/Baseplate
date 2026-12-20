import { AlignHorizontalJustifyCenter, Columns2, PanelLeft } from 'lucide-react'
import { useStore } from 'zustand'
import { CLOCK_FACES, CLOCK_FONTS, CLOCK_FORMATS, CLOCK_SIZES, CLOCK_WEIGHTS } from '../../shared/clock'
import { LAYOUTS, NEW_TAB_ROWS } from '../../shared/newtab'
import type { NewTabStore } from '../newtab/store'
import { Choice } from './Choice'
import { Field, Section, SwitchRow } from './Section'

const LAYOUT_ICONS = { center: AlignHorizontalJustifyCenter, start: PanelLeft, split: Columns2 }

export function NewTabSection({ store }: { store: NewTabStore }) {
  const { prefs, update } = useStore(store)
  const { clock } = prefs
  return (
    <Section title="新标签页">
      <Field label="版面" hint={prefs.layout === 'split' ? '宽屏下左侧显示问候，右侧显示搜索框和网站。' : undefined}>
        <Choice
          label="版面"
          value={prefs.layout}
          options={LAYOUTS.map(({ id, name }) => ({ id, icon: LAYOUT_ICONS[id], label: name }))}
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
