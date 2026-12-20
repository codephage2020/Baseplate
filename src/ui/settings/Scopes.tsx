import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { useStore } from 'zustand'
import { BUILTIN_SOURCES, checkSource } from '../../shared/search-scopes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { NewTabStore } from '../newtab/store'
import { Kbd } from '../Kbd'
import { Panel } from '../Panel'

/**
 * The prefixes the box pins: the sites as made (a fixed list, shown so the
 * user can see what is taken), and the user's own — a token, a name, and a
 * search page with `{query}` where the words go.
 */
export function Scopes({ store }: { store: NewTabStore }) {
  const custom = useStore(store, (s) => s.prefs.scopes)
  const update = store.getState().update
  const [adding, setAdding] = useState(false)
  const [key, setKey] = useState('')
  const [name, setName] = useState('')
  const [template, setTemplate] = useState('')
  const [aliases, setAliases] = useState('')
  const [problem, setProblem] = useState('')

  const add = () => {
    const checked = checkSource({ key, name, template, aliases }, [...BUILTIN_SOURCES, ...custom])
    if ('problem' in checked) return setProblem(checked.problem)
    void update({ scopes: [...custom, checked.source] })
    setKey('')
    setName('')
    setTemplate('')
    setAliases('')
    setProblem('')
    setAdding(false)
  }

  return (
    <Panel
      title="搜索前缀"
      note={custom.length > 0 ? `自定义 ${custom.length} 个` : undefined}
      hint="输入前缀和空格，按 Tab 锁定搜索范围。"
    >
      <details className="mb-3 text-xs">
        <summary className="cursor-pointer text-muted-foreground">查看 {BUILTIN_SOURCES.length} 个内置前缀</summary>
        <ul className="mt-2 grid grid-cols-2 gap-2">
          {BUILTIN_SOURCES.map(({ key, name }) => (
            <li key={key} className="flex min-w-0 items-center gap-1.5">
              <Kbd>{key}</Kbd><span className="truncate" title={name}>{name}</span>
            </li>
          ))}
        </ul>
      </details>
      {custom.length > 0 && (
        <ul className="mb-2 flex flex-col gap-1">
          {custom.map((source) => (
            <li key={source.key} className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm">
              <Kbd className="font-mono">{source.key}</Kbd>
              <span className="min-w-0 flex-1 truncate">{source.name}</span>
              <span className="hidden min-w-0 max-w-[45%] truncate text-xs text-muted-foreground @[480px]:block">{source.template}</span>
              <button
                className="rounded-sm p-1 text-muted-foreground hover:text-destructive"
                aria-label={`删掉 ${source.name}`}
                title={`删掉 ${source.name}`}
                onClick={() => void update({ scopes: custom.filter((s) => s.key !== source.key) })}
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <form
          className="flex flex-col gap-1.5"
          onSubmit={(event) => {
            event.preventDefault()
            add()
          }}
          onKeyDown={(event) => {
            // Esc is 取消 here, not "close Settings" with what was typed in it.
            if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
            event.stopPropagation()
            setAdding(false)
          }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <Input
              autoFocus
              value={key}
              onChange={(e) => {
                setKey(e.target.value)
                setProblem('')
              }}
              placeholder="前缀，如 doc"
              aria-label="前缀"
              className="h-8 w-28 font-mono text-xs"
              autoComplete="off"
              spellCheck={false}
            />
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="名字，如文档"
              aria-label="名字"
              className="h-8 w-32 text-xs"
              autoComplete="off"
            />
            <Input
              value={aliases}
              onChange={(e) => setAliases(e.target.value)}
              placeholder="别名（可不填）"
              aria-label="别名"
              className="h-8 w-28 text-xs"
              autoComplete="off"
            />
          </div>
          <Input
            value={template}
            onChange={(e) => {
              setTemplate(e.target.value)
              setProblem('')
            }}
            placeholder="https://example.com/search?q={query}"
            aria-label="搜索地址"
            className="h-8 font-mono text-xs"
            autoComplete="off"
            spellCheck={false}
          />
          <div className="flex items-center gap-1.5">
            <Button type="submit" variant="outline" size="sm" disabled={!key.trim() || !name.trim() || !template.trim()}>
              添加
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>
              取消
            </Button>
          </div>
          {problem && (
            <p className="text-xs text-destructive" role="alert">
              {problem}
            </p>
          )}
        </form>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
          <Plus />
          添加前缀
        </Button>
      )}
    </Panel>
  )
}
