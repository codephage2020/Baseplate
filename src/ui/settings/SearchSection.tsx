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
      <Field label="搜索引擎" hint="回车和联想都用它。「浏览器默认」是第一次搜索落在的那家。">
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

      <Field label="输入框下面列出" hint="关掉的不读取；联想会把输入的文字发给上面的搜索引擎。">
        <div role="group" aria-label="输入框下面列出" className="flex w-full flex-col gap-2 @[480px]:flex-row @[480px]:flex-wrap @[480px]:gap-x-4 @[480px]:gap-y-1.5">
          {BOX_ROWS.map(([key, label]) => (
            <label key={key} className="inline-flex min-w-0 flex-1 items-center justify-between gap-1.5 text-sm @[480px]:flex-none @[480px]:justify-start">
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
        hint="选过的网页，同样的文字再输入时排在最前。"
        on={prefs.box.learn}
        onCheckedChange={(on) => void update({ box: { ...prefs.box, learn: on } })}
      />

      <Scopes store={store} />

      <SwitchRow
        label="打开就打字"
        hint="光标直接在输入框里；地址栏会显示扩展的地址。"
        on={focusBox}
        onCheckedChange={(on) => {
          setFocusBoxWanted(on)
          setFocusBox(on)
        }}
      />
    </Section>
  )
}
