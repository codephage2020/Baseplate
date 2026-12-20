import { useState } from 'react'
import { useStore } from 'zustand'
import { BOX_ROWS, focusBoxWanted, readSearchEngine, setFocusBoxWanted } from '../../shared/newtab'
import { SEARCH_ENGINES } from '../../shared/search-engines'
import { Switch } from '@/components/ui/switch'
import { Scopes } from './Scopes'
import type { NewTabStore } from '../newtab/store'
import { Choice } from './Choice'
import { Field, Section, SwitchRow } from './Section'

/** What a plain Enter asks: the engine it searches, what the box lists, and the prefixes of the user's own. */
export function SearchSection({ store }: { store: NewTabStore }) {
  const { prefs } = useStore(store)
  const update = store.getState().update
  const [focusBox, setFocusBox] = useState(focusBoxWanted)

  return (
    <Section title="搜索">
      <Field label="搜索引擎" hint="用于网页搜索和搜索联想。">
        <Choice
          label="默认搜索引擎"
          value={prefs.searchEngine}
          options={[
            { id: 'browser' as const, label: '浏览器默认' },
            ...SEARCH_ENGINES.map((engine) => ({ id: engine.id, label: engine.name })),
          ]}
          onValueChange={(engine) => void update({ searchEngine: readSearchEngine(engine) })}
        />
      </Field>

      <Field label="搜索建议来源" hint="开启搜索引擎联想后，输入内容会发送给搜索引擎。">
        <div role="group" aria-label="搜索建议来源" className="flex w-full flex-col gap-2 @[480px]:flex-row @[480px]:flex-wrap @[480px]:gap-x-4 @[480px]:gap-y-1.5">
          {BOX_ROWS.map(([key, label]) => (
            <label key={key} className="inline-flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-1.5 text-sm @[480px]:flex-none @[480px]:justify-start">
              {label}
              <Switch
                checked={prefs.box[key]}
                onCheckedChange={(on) => void update({ box: { ...prefs.box, [key]: on === true } })}
                aria-label={label}
              />
            </label>
          ))}
        </div>
      </Field>

      <SwitchRow
        label="记住选择"
        hint="再次输入时优先显示选过的网页。"
        on={prefs.box.learn}
        onCheckedChange={(on) => void update({ box: { ...prefs.box, learn: on } })}
      />

      <SwitchRow
        label="新标签页自动聚焦搜索框"
        hint="开启后，浏览器地址栏会显示扩展地址。"
        on={focusBox}
        onCheckedChange={(on) => {
          setFocusBoxWanted(on)
          setFocusBox(on)
        }}
      />
      <Scopes store={store} />
    </Section>
  )
}
