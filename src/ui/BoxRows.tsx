import { motion, useReducedMotion } from 'motion/react'
import { targetType } from '../shared/box-query'
import type { ContextSource } from '../shared/ipc'
import { Kbd } from './Kbd'
import { ArrowRight, Bookmark, Check, Globe, History, PanelsTopLeft, Pin, Search, Terminal } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { PlatformId } from '../shared/platforms'
import type { BoxTarget, BoxAction, BoxSuggestion } from '../shared/box-query'
import { PlatformMark } from './PlatformMark'
import { useIconPresence } from './newtab/useIconPresence'
import { cn } from '@/lib/utils'
export function targetContrast(hex: string): string {
  const value = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16) / 255)
  const linear = [r, g, b].map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722 > 0.42 ? '#17202A' : '#FFFFFF'
}

export function TargetMark({ target, favicon, size = 24, className }: { target: BoxTarget; favicon?: string; size?: number; className?: string }) {
  // A platform's mark carries its own brand tile (its shipped icon is white);
  // a site's or engine's coloured icon sits on a light wash of the target's
  // colour — never on the colour itself, which would swallow it.
  if (target.kind === 'ai') return <PlatformMark platform={target.platform} favicon={favicon} size={size} className={className} />
  return (
    <span
      className={cn('inline-grid shrink-0 place-items-center overflow-hidden rounded-sm leading-none font-semibold', className)}
      style={{ width: size, height: size, backgroundColor: `${target.color}1F`, color: targetContrast(target.color), fontSize: size * 0.5 }}
      aria-hidden
    >
      <SiteMark target={target} size={Math.max(14, size - 8)} />
    </span>
  )
}

/** A search site's or engine's icon, shipped with the build
    (public/sites/<id>.png): every target has one, whatever the browser has
    cached — the same guarantee the platforms' own icons have. */
export function siteIconOf(target: Exclude<BoxTarget, { kind: 'ai' }>): string {
  const id = target.kind === 'engine' ? target.engine.id : target.source.key
  return `${location.origin}/sites/${id}.png`
}

/** A search site's icon in the target's tile, falling back to its initial
    (a custom source has no shipped icon; a build's file is there or it isn't). */
export function SiteMark({ target, size }: { target: Exclude<BoxTarget, { kind: 'ai' }>; size: number }) {
  const src = siteIconOf(target)
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [src])
  const presence = useIconPresence(src, size * 2)
  if (broken || presence !== 'yes') return <>{target.name.slice(0, 1)}</>
  return (
    <img
      className="size-full object-contain dark:bg-white"
      src={src}
      alt=""
      width={size}
      height={size}
      draggable={false}
      onError={() => setBroken(true)}
    />
  )
}

export function Highlight({ text, query }: { text: string; query: string }) {
  const at = text.toLocaleLowerCase().indexOf(query.trim().toLocaleLowerCase())
  if (!query.trim() || at < 0) return <>{text}</>
  return <>{text.slice(0, at)}<mark>{text.slice(at, at + query.trim().length)}</mark>{text.slice(at + query.trim().length)}</>
}

export interface DisplayRow {
  id: string
  title: string
  detail: string
  action?: BoxAction
  target?: BoxTarget
  fill?: string
  history?: boolean
  source?: { row: BoxSuggestion; index: number }
}

/** A suggestion row's leading tile: the target's mark, a green arrow for an address, else the row kind's glyph on a neutral tile. */
export function RowGlyph({ row, favicons }: { row: DisplayRow; favicons: Partial<Record<PlatformId, string>> }) {
  if (row.target) {
    return <TargetMark target={row.target} favicon={row.target.kind === 'ai' ? favicons[row.target.platform.id] : undefined} size={30} />
  }
  const kind = row.history ? 'history' : (row.source?.row.kind ?? (row.action?.type === 'open' ? 'url' : row.action?.type === 'search' ? 'query' : 'command'))
  const green = kind === 'url'
  const Glyph = { history: History, url: ArrowRight, bookmark: Bookmark, tab: PanelsTopLeft, site: Globe, query: Search, scope: Pin, command: Terminal }[kind] ?? Terminal
  return (
    <span
      aria-hidden
      className={cn('inline-grid size-[30px] shrink-0 place-items-center rounded-sm', green ? 'text-white' : 'bg-muted text-muted-foreground')}
      style={green ? { backgroundColor: '#0e9f6e' } : undefined}
    >
      <Glyph className="size-3.5" />
    </span>
  )
}

/** The row's right-hand chip says what Enter does with it. */
export function rowChip(row: DisplayRow): string {
  if (row.history) return '填充'
  if (row.target && row.id !== 'main-action') return row.target.name
  return 'Enter'
}


export const rowId = (id: string): string => `row-${encodeURIComponent(id)}`

export function TargetPicker({ matches, atIndex, atQuery, atMatches, targets, currentTarget, chosen, favicons, aiOnly, attach, take, setAtPick }: {
  matches: ContextSource[]
  atIndex: number
  atQuery: string | null
  atMatches: BoxTarget[]
  targets: BoxTarget[]
  currentTarget: BoxTarget
  chosen: PlatformId[]
  favicons: Partial<Record<PlatformId, string>>
  aiOnly: boolean
  attach(source: ContextSource): void
  take(target: BoxTarget): void
  setAtPick(index: number): void
}) {
  const still = useReducedMotion()
  return (
    <motion.div
      data-slot="panel"
      data-box-menu=""
      role="listbox"
      aria-label="选择平台"
      initial={still ? false : { opacity: 0, y: -6, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={still ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.99 }}
      transition={{ duration: still ? 0 : 0.22, ease: 'easeOut' }}
      className="@container absolute inset-x-0 top-full z-20 mt-1.5 max-h-[min(46vh,440px)] overflow-y-auto rounded-lg border p-2 text-left"
    >
      {matches.map((s,i) => <button type="button" key={s.key} role="option" aria-selected={i === atIndex}
        onMouseDown={e => e.preventDefault()} onClick={() => attach(s)}
        className={cn('flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-muted', i === atIndex && 'is-chosen')}>
        <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-2xs font-medium text-muted-foreground">{s.current ? '当前' : ''}{s.group ? `标签组 ${s.pages.length}` : s.pages.length ? '标签页' : '@'}</span>
        <span className="min-w-0 flex-1 truncate font-medium">{s.title}</span><small className="ml-auto max-w-48 truncate text-muted-foreground">{s.group ? '' : s.pages[0]?.url}</small>
      </button>)}
      {(['ai', 'engine', 'site'] as const).map((kind) => {
        if (aiOnly && kind !== 'ai') return null
        const group = (atQuery === null ? targets : atMatches).filter((target) => target.kind === kind)
        if (group.length === 0) return null
        return (
          <div key={kind} role="group" aria-label={targetType(group[0])} className="mb-2 last:mb-0">
            <div className="px-1 pb-1.5 text-2xs font-bold tracking-widest text-muted-foreground">{targetType(group[0])}</div>
            <div className="grid grid-cols-2 gap-1 @min-[510px]:grid-cols-3">
              {group.map((target) => {
                const index = matches.length + atMatches.indexOf(target)
                const on = target.kind === 'ai'
                  ? currentTarget.kind === 'ai' && chosen.includes(target.platform.id)
                  : target.id === currentTarget.id
                const at = atQuery !== null && index === atIndex
                return (
                  <button
                    key={target.id}
                    type="button"
                    role="option"
                    aria-selected={atQuery !== null ? at : on}
                    title={target.name}
                    className={cn('pick focus-inset flex min-w-0 items-center gap-2 rounded-sm px-2.5 py-2 text-left text-sm transition-colors duration-250 ease-out', on || at ? 'is-chosen' : 'is-hoverable')}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseMove={() => atQuery !== null && setAtPick(index)}
                    onClick={() => take(target)}
                  >
                    <TargetMark target={target} favicon={target.kind === 'ai' ? favicons[target.platform.id] : undefined} size={28} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{target.name}</span>
                    <span className={cn('shrink-0 rounded-sm px-1.5 py-0.5 text-2xs', on ? 'bg-brand-fill text-white' : 'bg-muted text-muted-foreground')}>
                      {target.kind === 'ai' ? 'AI' : target.kind === 'site' ? '站内' : '搜索'}
                    </span>
                    {on && <Check className="size-3.5 shrink-0 text-(--target-color)" />}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
      {atQuery !== null && !matches.length && !atMatches.length && <p className="px-2 py-1 text-xs text-muted-foreground">没有匹配的来源或平台</p>}
      <div className="mt-1 flex flex-wrap items-center gap-1 border-t px-1 pt-1.5 text-xs text-muted-foreground">
        <span className="ml-auto flex flex-wrap items-center gap-1 pr-1"><Kbd>@</Kbd> 过滤 <Kbd>↑↓</Kbd> 选择 <Kbd>Esc</Kbd> 关闭</span>
      </div>
    </motion.div>
  )
}

export function SuggestionRows({ address, currentTarget, displayRows, actionLabel, query, highlight, setSelected, enter, favicons }: {
  address: string | null
  currentTarget?: BoxTarget
  displayRows: DisplayRow[]
  actionLabel: string
  query: string
  highlight: number
  setSelected(id: string): void
  enter(index: number, alt: boolean): void
  favicons: Partial<Record<PlatformId, string>>
}) {
  const still = useReducedMotion()
  return (
    <motion.div
      data-slot="panel"
      data-box-menu=""
      initial={still ? false : { opacity: 0, y: -5, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={still ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.99 }}
      transition={{ duration: still ? 0 : 0.2, ease: 'easeOut' }}
      className="@container absolute inset-x-0 z-10 mt-1.5 overflow-hidden rounded-lg border text-left"
    >
      <div className="flex items-center gap-2 hairline-b px-3 py-2 text-xs">
        <span
          className="shrink-0 rounded-sm px-2 py-0.5 text-2xs font-bold"
          style={{
            color: address ? '#0e9f6e' : (currentTarget?.color ?? 'var(--brand)'),
            background: `color-mix(in srgb, ${address ? '#0e9f6e' : (currentTarget?.color ?? 'var(--brand)')} 12%, transparent)`,
          }}
        >
          {actionLabel}
        </span>
        {address && <span className="truncate text-muted-foreground">{address}</span>}
      </div>
      <ul role="listbox" aria-label="输入建议" aria-activedescendant={highlight >= 0 ? rowId(displayRows[highlight].id) : undefined} className="grid max-h-[39vh] grid-cols-2 overflow-y-auto @min-[490px]:grid-cols-4">
        {displayRows.map((row, index) => (
          <li key={row.id} role="presentation" className={row.id.startsWith('cross:') ? 'min-w-0 border-y' : 'col-span-full min-w-0'}>
            <button
              type="button"
              role="option"
              id={rowId(row.id)}
              aria-selected={index === highlight}
              className={cn('focus-inset flex w-full items-center gap-3 px-3 py-2 text-left', index === highlight ? 'is-chosen' : 'is-hoverable')}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => setSelected(row.id)}
              onClick={() => enter(index, false)}
            >
              <RowGlyph row={row} favicons={favicons} />
              {row.id.startsWith('cross:') ? (
                <>
                  <span className="sr-only">{row.title}{row.detail}</span>
                  <span aria-hidden className="truncate text-sm font-medium">{row.target?.name}</span>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-md font-semibold">{row.history ? <Highlight text={row.title} query={query} /> : row.title}</span>
                    <span className="block truncate text-2xs text-muted-foreground">{row.detail}</span>
                  </span>
                  <span
                    aria-hidden
                    className={cn('shrink-0 rounded-md px-2 py-0.5 text-2xs', index === highlight ? 'bg-brand-fill text-white' : 'bg-muted text-muted-foreground')}
                  >
                    {rowChip(row)}
                  </span>
                </>
              )}
            </button>
          </li>
        ))}
      </ul>
    </motion.div>
  )
}
