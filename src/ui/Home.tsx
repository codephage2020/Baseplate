import { ArrowRight, Bookmark, Check, ChevronDown, Globe, History, PanelsTopLeft, Pin, Search, Terminal } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useState, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import type { Attachment, ChatChoices, ChatOptions } from '../shared/ipc'
import type { Platform, PlatformId } from '../shared/platforms'
import { kindOf } from '../shared/files'
import {
  boxTargets,
  decideEnter,
  decideTab,
  recordPick,
  suggestable,
  suggestionsFor,
  targetType,
  targetUrl,
  typedScope,
  normalizeHostDots,
  scopeOf,
  scopeSearch,
  BUILTIN_SOURCES,
  type BoxAction,
  type BoxPicks,
  type BoxSuggestion,
  type BoxTarget,
  type SearchScope,
} from '../shared/box-query'
import type { SearchSource } from '../shared/search-scopes'
import { urlOf, type EngineSuggestions, type LayoutId, type OpenTab, type Places, type Site } from '../shared/newtab'
import { commandArgument, type BoxCommand } from '../shared/commands'
import { wantsReadings, type Readings } from '../shared/pinyin'
import { ChatExtras, readFiles } from './ChatExtras'
import { Button } from './components/ui/button'
import { Choice } from './settings/Choice'
import { Composer, type ComposerHandle } from './Composer'
import { QuickTools, promptFor, toolInfo, type Task, type PageReader } from './newtab/QuickTools'
import { Kbd } from './Kbd'
import { cn } from '@/lib/utils'
import { PlatformMark } from './PlatformMark'
import { useIconPresence } from './newtab/useIconPresence'

interface Props {
  platforms: readonly Platform[]
  favicons: Partial<Record<PlatformId, string>>
  /** Text to start from: a question carried in from the browser's bar. */
  draft?: string
  /** Platform to preselect. */
  platform?: PlatformId
  onStart(platforms: PlatformId[], text: string, start: NewChat): void
  tools?: { reader?: PageReader }
  /** As a browser's new tab: addresses, web searches and the rows under the box. */
  web?: {
    open(url: string, newTab?: boolean): void
    search(text: string): void
    suggest?(): Promise<{ tabs: OpenTab[]; sites: Site[]; hidden: string[] }>
    places?(text: string): Promise<Places>
    suggestions?(text: string, signal: AbortSignal): Promise<EngineSuggestions>
    readings?(): Promise<Readings>
    picks?(): Promise<BoxPicks>
    pick?(text: string, url: string): void
    sources?(): Promise<readonly SearchSource[]>
    command?(command: BoxCommand, argument: string): void
    switchTab?(id: number): void
  }
  header?: ReactNode | ((chosen: PlatformId[], site: { key: string; icon: string } | null) => ReactNode)
  footer?: ReactNode
  aboveBox?: (chosen: PlatformId[], site: { key: string; icon: string } | null) => ReactNode
  layout?: LayoutId
}

/** What a new chat starts with besides its text. */
export interface NewChat {
  options?: Partial<Record<PlatformId, ChatOptions>>
  attachments?: Attachment[]
}

const LAST_PICK = 'baseplate.lastPlatforms'
const LAST_TARGET = 'baseplate.lastTarget'
const TRANSITION_MS = 240
const UNREAD: ChatChoices = { models: [], efforts: [], files: false, documents: false }
const rowId = (id: string): string => `row-${encodeURIComponent(id)}`

function rememberedPick(): PlatformId[] {
  try {
    return JSON.parse(localStorage.getItem(LAST_PICK) ?? '[]')
  } catch {
    return []
  }
}

function rememberedTarget(): string | null {
  try {
    return localStorage.getItem(LAST_TARGET)
  } catch {
    return null
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Remembering a target is a convenience, never a reason to stop a search.
  }
}

function picksOf(chosen: PlatformId[], options: Partial<Record<PlatformId, ChatOptions>>) {
  const picked = chosen.flatMap((id) => {
    const o = options[id]
    return o && (o.model || o.effort) ? [[id, o] as const] : []
  })
  return picked.length ? Object.fromEntries(picked) : undefined
}

function targetsFor(platforms: readonly Platform[], sources: readonly SearchSource[], web: boolean): BoxTarget[] {
  const all = boxTargets(platforms, sources)
  return web ? all : all.filter((target) => target.kind === 'ai')
}

function targetContrast(hex: string): string {
  const value = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16) / 255)
  const linear = [r, g, b].map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722 > 0.42 ? '#17202A' : '#FFFFFF'
}

function TargetMark({ target, favicon, size = 24, className }: { target: BoxTarget; favicon?: string; size?: number; className?: string }) {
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
function siteIconOf(target: Exclude<BoxTarget, { kind: 'ai' }>): string {
  const id = target.kind === 'engine' ? target.engine.id : target.source.key
  return `${location.origin}/sites/${id}.png`
}

/** A search site's icon in the target's tile, falling back to its initial
    (a custom source has no shipped icon; a build's file is there or it isn't). */
function SiteMark({ target, size }: { target: Exclude<BoxTarget, { kind: 'ai' }>; size: number }) {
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

function Highlight({ text, query }: { text: string; query: string }) {
  const at = text.toLocaleLowerCase().indexOf(query.trim().toLocaleLowerCase())
  if (!query.trim() || at < 0) return <>{text}</>
  return <>{text.slice(0, at)}<mark>{text.slice(at, at + query.trim().length)}</mark>{text.slice(at + query.trim().length)}</>
}

interface DisplayRow {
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
function RowGlyph({ row, favicons }: { row: DisplayRow; favicons: Partial<Record<PlatformId, string>> }) {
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
function rowChip(row: DisplayRow): string {
  if (row.history) return '填充'
  if (row.target && row.id !== 'main-action') return row.target.name
  return 'Enter'
}

interface Jump {
  target: BoxTarget
  url: string
  description: string
  run: () => void
}

/** A single target mark, an input, and everything else only when called for. */
export function Home({ platforms, favicons, draft = '', platform, onStart, web, tools, header, footer, aboveBox, layout = 'center' }: Props) {
  const usable = platforms
  const [text, setText] = useState(draft)
  const [activeTask, setTask] = useState<Task | null>(null)
  const task = tools && (!activeTask?.sources.length || tools.reader) ? activeTask : null
  // A draft written inside a tool stays out of suggestions even after Escape.
  const [privateDraft, setPrivateDraft] = useState(false)
  useEffect(() => {
    if (activeTask && !task) setTask(null)
    if (!task && !text) setPrivateDraft(false)
  }, [activeTask, task, text])
  const [scope, setScope] = useState<SearchScope | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState(false)
  const [found, setFound] = useState<{ tabs: OpenTab[]; sites: Site[]; hidden: string[] }>({ tabs: [], sites: [], hidden: [] })
  const [multi, setMulti] = useState(false)
  const [picked, setPicked] = useState<PlatformId[]>(() => {
    const start = platform ? [platform] : rememberedPick()
    const valid = start.filter((id) => usable.some((p) => p.id === id))
    return valid.length ? valid : usable.slice(0, 1).map((p) => p.id)
  })
  const [targetId, setTargetId] = useState(() => {
    const available = targetsFor(usable, BUILTIN_SOURCES, !!web)
    const wanted = platform ? `ai:${platform}` : rememberedTarget()
    if (wanted && available.some((target) => target.id === wanted)) return wanted
    const ai = picked[0] && `ai:${picked[0]}`
    return ai && available.some((target) => target.id === ai) ? ai : (available[0]?.id ?? '')
  })
  const [toast, setToast] = useState('')
  const [jump, setJump] = useState<Jump | null>(null)
  const composer = useRef<ComposerHandle>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const jumpTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const still = useReducedMotion()

  useEffect(() => composer.current?.focus(), [])
  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    if (jumpTimer.current) clearTimeout(jumpTimer.current)
  }, [])
  useEffect(() => {
    const slash = (event: globalThis.KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      const element = event.target
      if (element instanceof Element && element.closest('input, textarea, [contenteditable="true"]')) return
      event.preventDefault()
      composer.current?.focus()
    }
    document.addEventListener('keydown', slash)
    return () => document.removeEventListener('keydown', slash)
  }, [])
  useEffect(() => {
    if (!web?.suggest) return
    void web.suggest().then(setFound, () => setFound({ tabs: [], sites: [], hidden: [] }))
  }, [web])
  const query = text.trim()
  const question = () => task ? promptFor(task, query) : query
  const [picks, setPicks] = useState<BoxPicks>({})
  const boxPicksOf = web?.picks
  useEffect(() => {
    if (!boxPicksOf) return setPicks({})
    void boxPicksOf().then(setPicks, () => setPicks({}))
  }, [boxPicksOf])
  const [sources, setSources] = useState<readonly SearchSource[]>(BUILTIN_SOURCES)
  const sourcesOf = web?.sources
  useEffect(() => {
    if (!sourcesOf) return setSources(BUILTIN_SOURCES)
    void sourcesOf().then(setSources, () => setSources(BUILTIN_SOURCES))
  }, [sourcesOf])
  const targets = targetsFor(usable, sources, !!web)
  const currentTarget = targets.find((target) => target.id === targetId) ?? targets[0]
  // A site or engine the box is aimed at — or a site scope it has pinned, which
  // leads: its key and shipped icon, for the ASCII mark made from the icon
  // (null for a platform or a local scope, which has no mark of its own).
  const aimed = currentTarget && currentTarget.kind !== 'ai'
    ? { key: currentTarget.kind === 'engine' ? currentTarget.engine.id : currentTarget.source.key, icon: siteIconOf(currentTarget) }
    : null
  const scoped = !scope?.local
    ? targets.find((target): target is Extract<BoxTarget, { kind: 'site' }> => target.kind === 'site' && target.source.key === scope?.key)
    : undefined
  const siteMark = scoped
    ? { key: scoped.source.key, icon: siteIconOf(scoped) }
    : aimed
  useEffect(() => {
    if (targets.some((target) => target.id === targetId)) return
    const remembered = rememberedTarget()
    const next = targets.find((target) => target.id === remembered) ?? targets.find((target) => target.id === `ai:${picked[0]}`) ?? targets[0]
    if (next) setTargetId(next.id)
    // The target list settles once custom search sources arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources, usable])
  const [pageResult, setPages] = useState<{ query: string; pages: Places } | null>(null)
  const placesOf = web?.places
  const localWords = web && !task && !scope ? typedScope(text, sources) : null
  const localFilter = scope?.local ?? (localWords?.kind === 'local' ? localWords.local.key : undefined)
  const placesQuery = task ? '' : localWords?.kind === 'local' ? localWords.rest : query
  const pages = pageResult?.query === placesQuery ? pageResult.pages : undefined
  useEffect(() => {
    if (!placesOf || !placesQuery) return setPages(null)
    let current = true
    void placesOf(placesQuery).then(
      (found) => current && setPages({ query: placesQuery, pages: found }),
      () => current && setPages({ query: placesQuery, pages: { bookmarks: [], history: [] } }),
    )
    return () => void (current = false)
  }, [placesOf, placesQuery])
  const [readings, setReadings] = useState<Readings | null>(null)
  const readingsOf = web?.readings
  const needReadings = !!readingsOf && !readings && wantsReadings(query)
  useEffect(() => {
    if (!readingsOf || !needReadings) return
    let current = true
    void readingsOf().then(
      (found) => current && setReadings(() => found),
      () => {},
    )
    return () => void (current = false)
  }, [readingsOf, needReadings])
  useEffect(() => setMulti(picked.length > 1), []) // eslint-disable-line react-hooks/exhaustive-deps

  const chosen = picked.filter((id) => usable.some((p) => p.id === id))
  const names = platforms.filter((p) => chosen.includes(p.id)).map((p) => p.name)
  const [choices, setChoices] = useState<Partial<Record<PlatformId, ChatChoices>>>({})
  const readChoices = (id: PlatformId, model?: string) =>
    void window.baseplate.chatChoices(id, model).catch(() => UNREAD).then((c) => setChoices((s) => ({ ...s, [id]: c })))
  useEffect(
    () => window.baseplate.onChoices(({ platform, model, choices: read }) => {
      setChoices((s) => {
        const shown = s[platform]
        if (!shown) return s
        const model_ = options[platform]?.model
        if (model_ !== undefined && model_ !== (model ?? undefined)) return s
        return { ...s, [platform]: read }
      })
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const [options, setOptions] = useState<Partial<Record<PlatformId, ChatOptions>>>({})
  const [files, setFiles] = useState<Attachment[]>([])
  const [engine, setEngine] = useState<EngineSuggestions>({ engine: '', queries: [] })
  const suggestionsOf = web?.suggestions
  const askEngine = !privateDraft && !task && !!suggestionsOf && !scope && !localFilter && !query.startsWith('@') && !/[\r\n]/.test(query) && files.length === 0 && suggestable(query)
  useEffect(() => {
    if (!suggestionsOf || !askEngine) return setEngine({ engine: '', queries: [] })
    const stop = new AbortController()
    const timer = setTimeout(() => {
      void suggestionsOf(query, stop.signal).then(
        (found) => !stop.signal.aborted && setEngine(found),
        () => !stop.signal.aborted && setEngine({ engine: '', queries: [] }),
      )
    }, 150)
    return () => {
      clearTimeout(timer)
      stop.abort()
    }
  }, [suggestionsOf, askEngine, query])
  const chosenKey = chosen.join()
  useEffect(() => {
    const wanted = new Set(chosen)
    setChoices((s) => Object.fromEntries(Object.entries(s).filter(([id]) => wanted.has(id as PlatformId))))
    for (const id of chosen) readChoices(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosenKey])
  const single = chosen.length === 1 ? chosen[0] : undefined
  // A pin takes the box away from the target it was aimed at — Enter goes to
  // the scope, not the platform — so what the platform adds is not on offer
  // while one is pinned: no model or strength to pick, no files to attach.
  const filesAllowed = !scope && currentTarget?.kind === 'ai' && chosen.length > 0 && chosen.every((id) => choices[id]?.files)
  const hasDocuments = files.some((f) => kindOf(f) === 'document')
  const refusing = platforms.filter(
    (p) => chosen.includes(p.id) && files.length > 0 && !(choices[p.id]?.files && (!hasDocuments || choices[p.id]?.documents)),
  )
  const filesRefused = !scope && currentTarget?.kind === 'ai' && refusing.length > 0

  const choose = (id: PlatformId, next: ChatOptions) => {
    const before = options[id] ?? {}
    if (next.model !== before.model) setOptions((o) => ({ ...o, [id]: { model: next.model } }))
    else setOptions((o) => ({ ...o, [id]: next }))
  }
  const pick = (id: PlatformId) => {
    if (!multi) return setPicked([id])
    setPicked((p) => (p.includes(id) ? (p.length > 1 ? p.filter((x) => x !== id) : p) : [...p, id]))
  }
  const setMultiMode = (on: boolean) => {
    if (on === multi) return
    if (!on) {
      const one = chosen.slice(0, 1)
      if (one.length) {
        setTargetId(`ai:${one[0]}`)
        store(LAST_TARGET, `ai:${one[0]}`)
      }
      setChoosing(false)
      composer.current?.focus()
      setMulti(false)
      setPicked(one)
      store(LAST_PICK, JSON.stringify(one))
      return
    }
    setMulti(true)
    store(LAST_PICK, JSON.stringify(picked))
    // Several platforms are the box's own aim: from a site or an engine (where
    // the last target may have left it) asking them is one click, and the list
    // opens so the several can be picked.
    if (currentTarget?.kind !== 'ai') {
      const first = picked.find((id) => usable.some((p) => p.id === id)) ?? usable[0]?.id
      if (first) {
        setTargetId(`ai:${first}`)
        store(LAST_TARGET, `ai:${first}`)
      }
    }
    setChoosing(true)
  }

  const [choosing, setChoosing] = useState(false)
  const atQuery = !task && !scope && text.startsWith('@') ? text.slice(1).trim().toLowerCase() : null
  const normalizedAt = atQuery?.replace(/[^a-z0-9\u4e00-\u9fff]/g, '') ?? null
  const pickerTargets = [...targets.filter((t) => t.kind === 'ai'), ...targets.filter((t) => t.kind !== 'ai')]
  const atMatches = normalizedAt === null ? [] : pickerTargets.filter((target) => {
    if (!normalizedAt) return true
    const words = [target.name, ...target.aliases].map((word) => word.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, ''))
    return words.some((word) => word.startsWith(normalizedAt) || (normalizedAt.length > 1 && word.includes(normalizedAt)))
  })
  const [atPick, setAtPick] = useState(0)
  const atIndex = atMatches.length === 0 ? -1 : Math.min(atPick, atMatches.length - 1)
  const pickerShown = choosing || atQuery !== null

  const notify = (target: BoxTarget) => {
    setToast(`已切换至 ${target.name}，${targetType(target)}`)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 1800)
  }
  const rememberTarget = (id: string) => store(LAST_TARGET, id)
  const take = (target: BoxTarget | undefined) => {
    if (!target) return
    setTargetId(target.id)
    rememberTarget(target.id)
    if (target.kind === 'ai') {
      if (multi) {
        const next = picked.includes(target.platform.id)
          ? picked.length > 1 ? picked.filter((id) => id !== target.platform.id) : picked
          : [...picked, target.platform.id]
        if (!next.includes(target.platform.id) && next.length) {
          setTargetId(`ai:${next[0]}`)
          rememberTarget(`ai:${next[0]}`)
        }
        setPicked(next)
        store(LAST_PICK, JSON.stringify(next))
        if (atQuery !== null) {
          setText('')
          setChoosing(true)
        }
        return
      }
      pick(target.platform.id)
      store(LAST_PICK, JSON.stringify([target.platform.id]))
    } else {
      setMulti(false)
    }
    setChoosing(false)
    if (atQuery !== null) setText('')
    setSelected(null)
    setDismissed(false)
    composer.current?.focus()
  }
  /** Shift+Tab walks the AI platforms only: the box's aim moves between the
      things that take a question, and Tab's own job is pinning a prefix. */
  const cyclePlatform = (step: number) => {
    const ais = targets.filter((target) => target.kind === 'ai')
    if (ais.length < 2) return false
    const at = ais.findIndex((target) => target.id === currentTarget?.id)
    const next = ais[(at + step + ais.length) % ais.length]
    setTargetId(next.id)
    rememberTarget(next.id)
    setPicked([next.platform.id])
    store(LAST_PICK, JSON.stringify([next.platform.id]))
    setMulti(false)
    setChoosing(false)
    notify(next)
    return true
  }

  const address = web && !task && !scope ? urlOf(normalizeHostDots(text)) : null
  const rows = web && !task && atQuery === null
    ? suggestionsFor({ text, pinnedLocal: scope?.local, ...found, ...pages, queries: askEngine ? engine.queries : [], engine: engine.engine, readings: readingsOf ? readings : null, picks: boxPicksOf ? picks : undefined, sources })
    : []

  const startJump = (target: BoxTarget, url: string, description: string, run: () => void) => {
    if (jumpTimer.current) clearTimeout(jumpTimer.current)
    if (still) return run()
    setJump({ target, url, description, run })
    jumpTimer.current = setTimeout(() => {
      setJump(null)
      run()
      jumpTimer.current = null
    }, TRANSITION_MS)
  }
  const ask = (target: BoxTarget & { kind: 'ai' }, words: string) => {
    if (!words || chosen.length === 0 || filesRefused) return
    const askingCurrent = currentTarget?.id === target.id
    const asked = askingCurrent ? chosen : [target.platform.id]
    store(LAST_PICK, JSON.stringify(asked))
    onStart(asked, words, { options: picksOf(asked, options), attachments: files.length ? files : undefined })
  }
  const executeTarget = (target: BoxTarget, words = question()) => {
    if (!words) return
    const url = targetUrl(target, words)
    startJump(target, url, `正在前往 ${target.name}`, () => {
      if (target.kind === 'ai') ask(target, words)
      else web?.open(url, true)
    })
  }
  const run = (action: BoxAction) => {
    if (action.type === 'none' || !currentTarget) return
    if (action.type === 'command') {
      web?.command?.(action.command, commandArgument(text))
      setText('')
      setSelected(null)
      return
    }
    if (action.type === 'layout') return web?.command?.({ id: 'layout', name: 'layout', title: '版面', detail: '换新标签页的排法' }, action.layout)
    if (action.type === 'search') return web?.search(action.text)
    if (action.type === 'open') {
      return web?.open(action.url, true)
    }
    if (action.type === 'switch') return web?.switchTab?.(action.tabId)
    if (action.type === 'scope') {
      setScope(action.scope)
      setText(action.rest)
      setSelected(null)
      return
    }
    executeTarget(currentTarget)
  }

  const primary: BoxAction = task ? { type: 'ask' } : !currentTarget || !query
    ? { type: 'none' }
    : web
      ? decideEnter({ text, scope, selected: -1, suggestions: rows, alt: false, sources })
      : { type: 'ask' }
  const crossTargets = currentTarget
    ? ['engine:google', 'ai:claude', 'ai:chatgpt', 'site:gh', 'engine:bing', 'site:zh', 'ai:deepseek']
      .map((id) => targets.find((target) => target.id === id))
      .filter((target): target is BoxTarget => !!target && target.id !== currentTarget.id)
      .concat(targets.filter((target) => target.id !== currentTarget.id))
      .filter((target, index, all) => all.findIndex((other) => other.id === target.id) === index)
      .slice(0, 4)
    : []
  // A typed local prefix ("bm …") or a "/…" command already names what Enter
  // does through its own rows, so no primary or cross-target row joins them.
  const localOnly = localWords?.kind === 'local' || !!scope?.local || query.startsWith('/')
  const displayRows: DisplayRow[] = task || !web || !query || atQuery !== null || dismissed ? [] : [
    ...(primary.type !== 'none' && currentTarget && !localOnly ? [{
      id: 'main-action',
      title: address ?? query,
      detail: address
        ? primary.type === 'switch' ? '切换到已打开的标签' : '打开网址'
        : primary.type === 'command' || primary.type === 'layout'
          ? '页面命令'
          : primary.type === 'ask' && multi
            ? names.join('、')
            : currentTarget.name,
      action: primary,
      target: primary.type === 'ask' ? currentTarget : undefined,
    }] : []),
    ...(!localOnly && !scope && !address && primary.type !== 'none' ? crossTargets.map((target) => ({
      id: `cross:${target.id}`,
      title: query,
      detail: target.kind === 'ai' ? `改用 ${target.name} 提问` : `改用 ${target.name} 搜索`,
      target,
    })) : []),
    ...rows.flatMap((row, index): DisplayRow[] => {
      if (address && row.id.startsWith('url:')) return []
      if (row.kind === 'history' && !localFilter) return [{ id: row.id, title: row.title, detail: row.detail, fill: row.title, history: true, source: { row, index } }]
      return [{
        id: row.id,
        title: row.title,
        detail: row.detail,
        action: decideEnter({ text, scope, selected: index, suggestions: rows, alt: false, sources }),
        source: { row, index },
      }]
    }),
  ]
  const highlight = pickerShown ? -1 : displayRows.findIndex((row) => row.id === selected)
  const actionLabel = address
    ? '网址直达'
    : localWords?.kind === 'local'
      ? `只在${localWords.local.name}里找`
      : scope?.local
        ? '本地筛选'
        : primary.type === 'command' || primary.type === 'layout'
          ? '页面命令'
          : scope
            ? '站内搜索'
            : currentTarget?.kind === 'engine'
              ? '网页搜索'
              : currentTarget?.kind === 'site'
                ? '站内搜索'
                : 'AI 提问'

  const enter = (chosenRow: number, alt: boolean) => {
    if (choosing) setChoosing(false)
    if (atQuery !== null && !alt) return take(atMatches[atIndex] ?? atMatches[0])
    if (task) {
      if (currentTarget?.kind === 'ai' && !filesRefused) executeTarget(currentTarget)
      return
    }
    if (alt) return web?.search(query)
    const entry = displayRows[chosenRow]
    if (entry?.fill) {
      setText(entry.fill)
      setSelected(null)
      setDismissed(false)
      composer.current?.focus()
      return
    }
    if (entry?.source && web?.pick && ['tab', 'bookmark', 'site'].includes(entry.source.row.kind) && (entry.action?.type === 'open' || entry.action?.type === 'switch')) {
      web.pick(query, entry.source.row.url)
      setPicks((before) => recordPick(before, query, entry.source!.row.url))
    }
    if (entry?.target) {
      // The row the box itself puts first asks what the box is aimed at: the
      // several platforms when several are chosen. Taking it must not turn
      // them back into one — only a row naming another target re-aims.
      if (entry.id === 'main-action') return run(primary)
      setTargetId(entry.target.id)
      rememberTarget(entry.target.id)
      setMulti(false)
      if (entry.target.kind === 'ai') {
        setPicked([entry.target.platform.id])
        store(LAST_PICK, JSON.stringify([entry.target.platform.id]))
      }
      return executeTarget(entry.target)
    }
    if (entry?.action) return run(entry.action)
    if (currentTarget) run(primary)
  }

  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return false
    if (event.key === 'Tab' && event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) return cyclePlatform(-1)
    if (task) {
      if (event.key === 'Escape') {
        if (choosing) setChoosing(false)
        else setTask(null)
        return true
      }
      return false
    }
    if (atQuery !== null) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (atMatches.length === 0) return false
        const step = event.key === 'ArrowDown' ? 1 : -1
        setAtPick((i) => (i + step + atMatches.length) % atMatches.length)
        return true
      }
      if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
        take(atMatches[atIndex] ?? atMatches[0])
        return true
      }
      if (event.key === 'Escape') {
        setText('')
        setAtPick(0)
        setChoosing(false)
        return true
      }
      return false
    }
    if (event.key === 'Escape') {
      if (choosing) {
        setChoosing(false)
        return true
      }
      if (highlight >= 0) {
        setSelected(null)
        return true
      }
      if (scope) {
        setScope(null)
        return true
      }
      if (displayRows.length > 0) {
        setDismissed(true)
        return true
      }
      if (text) {
        setText('')
        return true
      }
      return false
    }
    // Tab pins a typed prefix and nothing else: a plain word is left as typed,
    // so Tab never steals the caret to walk the targets. What walks them is
    // Shift+Tab (above) — for the AI platforms — and the picker itself.
    if (event.key === 'Tab' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      if (!web) return true
      const field = event.currentTarget
      const pinned = decideTab(text, scope, field.selectionStart === text.length && field.selectionEnd === text.length, sources)
      if (pinned) {
        setScope(pinned.scope)
        setText(pinned.rest)
        setSelected(null)
        return true
      }
      // Nothing to pin: keep Tab from leaving the box.
      return true
    }
    if (!web || event.shiftKey) return false
    const mod = event.metaKey || event.ctrlKey
    const down = event.key === 'ArrowDown' || (event.ctrlKey && !event.metaKey && (event.key === 'n' || event.key === 'N'))
    const up = event.key === 'ArrowUp' || (event.ctrlKey && !event.metaKey && (event.key === 'p' || event.key === 'P'))
    if (down || up) {
      if (pickerShown) return false
      if (displayRows.length === 0 || (text.includes('\n') && !event.ctrlKey)) return false
      setDismissed(false)
      const step = down ? 1 : -1
      const next = (highlight === -1 ? (step > 0 ? 0 : displayRows.length - 1) : (highlight + step + displayRows.length) % displayRows.length)
      setSelected(displayRows[next].id)
      document.getElementById(rowId(displayRows[next].id))?.scrollIntoView?.({ block: 'nearest' })
      return true
    }
    if (!pickerShown && mod && /^[1-8]$/.test(event.key) && displayRows.length > 0) {
      const row = Number(event.key) - 1
      if (row < displayRows.length) {
        enter(row, false)
        return true
      }
    }
    if (event.key === 'Backspace' && scope && event.currentTarget.selectionStart === 0 && event.currentTarget.selectionEnd === 0) {
      setScope(null)
      return true
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey || highlight >= 0 || scope)) {
      enter(highlight, event.metaKey || event.ctrlKey)
      return true
    }
    return false
  }

  const anchor = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const away = (event: globalThis.PointerEvent) => {
      if (anchor.current?.contains(event.target as Node)) return
      setChoosing(false)
      setSelected(null)
      setDismissed(true)
    }
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setChoosing(false)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', escape)
    }
  }, [])

  const places = web ? LAYOUT_PLACES[layout] : LAYOUT_PLACES.center
  const heading = typeof header === 'function' ? header(chosen, siteMark) : (header ?? <h1 className="mb-5 text-base font-semibold tracking-tight">有什么可以帮你？</h1>)
  const headerShown = header !== undefined
  const targetStyle = currentTarget ? {
    '--target-color': currentTarget.color,
    '--target-soft': `${currentTarget.color}24`,
    '--target-glow': `${currentTarget.color}38`,
    '--target-foreground': targetContrast(currentTarget.color),
  } as CSSProperties : undefined
  const hasControls = chosen.some((id) => {
    const c = choices[id]
    if (!c) return !single || !!query
    return c.models.length > 1 || c.efforts.length > 0 || (single && (c.model || options[id]?.model))
  })
  const showExtras = !scope && currentTarget?.kind === 'ai' && (
    files.length > 0 || (!localFilter && !address && !query.startsWith('/') && (filesAllowed || hasControls))
  )
  // The box names its aim itself — including a pin, which changes the aim more
  // than any target: what is typed goes only to that scope, and the words say so.
  const placeholder = scope
    ? scope.local
      ? `只在${scope.name}里找，Esc 取消`
      : `在 ${scope.name} 里搜，Esc 取消`
    : !currentTarget
      ? '先在设置里打开一个平台'
      : currentTarget.kind === 'engine'
        ? `用 ${currentTarget.name} 搜索，或输入网址`
        : currentTarget.kind === 'site'
          ? `在 ${currentTarget.name} 搜索，或输入网址`
          : `${web ? `问 ${multi ? names.join('、') : currentTarget.name}，或输入网址` : `问 ${multi ? names.join('、') : currentTarget.name}`}`
  const sendLabel = task ? '提问' : atQuery !== null ? undefined
    : primary.type === 'switch' ? '切换'
    : localFilter ? primary.type === 'scope' ? '锁定' : '打开'
    : address ? '前往'
    : scope || currentTarget?.kind === 'site' ? '站内搜'
    : currentTarget?.kind === 'engine' ? '搜索'
    : '提问'
  // One platform or several, on the box itself: the switch the page is asked
  // for most often is not a thing to find in a panel's foot.
  const modeSwitch = usable.length > 1 && (
    <span className="shrink-0 self-center">
      <Choice
        label="问几家"
        value={multi ? 'many' : 'one'}
        options={[{ id: 'one', label: '一家' }, { id: 'many', label: '多家' }]}
        onValueChange={(value) => setMultiMode(value === 'many')}
      />
    </span>
  )

  const selectTask = (next: Task) => {
    if (currentTarget?.kind !== 'ai' && usable[0]) take(targets.find((t) => t.id === `ai:${chosen[0] ?? usable[0].id}`))
    setTask(next)
    setPrivateDraft(true)
    setChoosing(false)
    setSelected(null)
    requestAnimationFrame(() => composer.current?.focus())
  }

  const box = (
    <div ref={anchor} className={cn('relative w-full', places.box)} style={targetStyle}>
      {places.headingOverBox && heading}
      {!headerShown && aboveBox?.(chosen, siteMark)}
      <div className="relative">
        <Composer
          allowEmpty={!!task?.sources.length}
          context={task && (
            <div className="flex min-w-0 flex-wrap items-center gap-2 px-4 pt-3 text-sm">
              {multi && <span className="basis-full truncate text-left text-xs text-muted-foreground">发送给 {names.join('、')}</span>}
              <strong className="shrink-0">{toolInfo(task).name}</strong>
              {task.sources.map((source, i) => (
                <span key={i} title={source.title} className="min-w-0 flex-1 truncate rounded-sm bg-muted px-2 py-1">{source.title}</span>
              ))}
              <Button variant="ghost" size="icon-sm" aria-label="退出工具" onClick={() => { setTask(null); composer.current?.focus() }}>×</Button>
            </div>
          )}
          ref={composer}
          value={text}
          onChange={(value) => {
            setText(value)
            setChoosing(false)
            setSelected(null)
            setDismissed(false)
            if (!value.startsWith('@')) setAtPick(0)
          }}
          onKey={onKey}
          sendLabel={sendLabel}
          leading={scope ? (
            // A pinned scope replaces the target switch in the toolbar:
            // a small mark and a way out — the scope's own mark for a site
            // (its target's, at a glance), plain words for the browser's own
            // lists, which have no mark of their own.
            <span className="inline-flex shrink-0 items-center gap-1 self-center rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">
              {(() => {
                if (!scope.local) {
                  const scopeTarget = targets.find((target) => target.kind === 'site' && target.source.key === scope.key)
                  if (scopeTarget) {
                    return (
                      <span className="inline-flex items-center gap-1" title={`在 ${scope.name} 搜索`}>
                        <TargetMark target={scopeTarget} size={18} />
                        <span className="font-semibold">{scope.name}</span>
                      </span>
                    )
                  }
                }
                return <span>{scope.local ? `只在${scope.name}里找` : `在 ${scope.name} 搜索`}</span>
              })()}
              <button type="button" className="text-muted-foreground hover:text-foreground" aria-label="取消搜索范围" onClick={() => setScope(null)}>×</button>
            </span>
          ) : (
            <>
              {currentTarget && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 self-center gap-1 rounded-full px-2"
                  aria-label={`切换平台，当前${multi ? names.join('、') : currentTarget.name}`}
                  aria-expanded={pickerShown}
                  aria-haspopup="listbox"
                  onClick={() => {
                    if (atQuery !== null) setText('')
                    setChoosing(!pickerShown)
                    setSelected(null)
                    composer.current?.focus()
                  }}
                >
                  <TargetMark target={currentTarget} size={22} favicon={currentTarget.kind === 'ai' ? favicons[currentTarget.platform.id] : undefined} />
                  <span className="max-w-44 truncate @max-[390px]:hidden">{multi ? names.join('、') : currentTarget.name}</span>
                  <ChevronDown className="size-3 text-muted-foreground" />
                </Button>
              )}
              {modeSwitch}
            </>
          )}
          onSend={() => enter(highlight, false)}
          onSendAlt={web && currentTarget?.kind === 'ai' && !scope && !task && !localFilter && !address && !query.startsWith('/') && atQuery === null ? () => web.search(query) : undefined}
          rows={web ? 1 : draft ? 8 : 3}
          disabled={(!!localFilter && primary.type === 'none') || !currentTarget || (currentTarget.kind === 'ai' && (chosen.length === 0 || filesRefused))}
          placeholder={task ? toolInfo(task).hint : tools && !scope && !multi && currentTarget?.kind === 'ai' ? '问 AI、搜索网页，或输入网址' : placeholder}
          onFiles={filesAllowed ? (dropped) => void readFiles(dropped).then((read) => setFiles((f) => [...f, ...read])) : undefined}
        />
        {/* What some targets add unfolds under the box, in a strip of the
            target's own colour: the box itself holds its size, so the rest of
            the page never moves when it opens or closes. */}
        <AnimatePresence initial={false}>
          {showExtras && (
            <motion.div
              data-slot="composer-extras"
              initial={still ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={still ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: still ? 0 : 0.25, ease: 'easeOut' }}
              className="overflow-hidden"
            >
              <div
                className="concentric mt-1.5 rounded-lg border bg-card px-2 py-2"
                style={{ borderColor: 'var(--target-soft)' }}
              >
                {currentTarget?.kind === 'ai' && (
                  <>
                    <ChatExtras
                      choices={single ? choices[single] : undefined}
                      reading={single !== undefined && choices[single] === undefined}
                      options={single ? (options[single] ?? {}) : {}}
                      onOptions={(next) => single && choose(single, next)}
                      filesAllowed={filesAllowed}
                      attachments={files}
                      onAttachments={setFiles}
                    />
                    {!single && (
                      <ul className="mt-1.5 flex flex-col gap-1">
                        {platforms.filter((p) => chosen.includes(p.id)).map((p) => {
                          const c = choices[p.id]
                          if (c && c.models.length < 2 && c.efforts.length === 0) return null
                          return (
                            <li key={p.id} className="flex h-7 items-center gap-1.5" aria-label={`${p.name} 的模型和思考强度`}>
                              <span className="inline-flex w-24 min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                                <PlatformMark platform={p} favicon={favicons[p.id]} size={14} />
                                <span className="truncate">{p.name}</span>
                              </span>
                              {c !== undefined ? (
                                <ChatExtras choices={c} options={options[p.id] ?? {}} onOptions={(next) => choose(p.id, next)} labels={{ model: `${p.name} 的模型`, effort: `${p.name} 的思考强度`, short: true }} filesAllowed={false} attachments={[]} onAttachments={() => {}} />
                              ) : (
                                <span className="text-xs text-muted-foreground" aria-live="polite">正在读取模型…</span>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {pickerShown && currentTarget && (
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
              {(['ai', 'engine', 'site'] as const).map((kind) => {
                if (task && kind !== 'ai') return null
                const group = (atQuery === null ? targets : atMatches).filter((target) => target.kind === kind)
                if (group.length === 0) return null
                return (
                  <div key={kind} role="group" aria-label={targetType(group[0])} className="mb-2 last:mb-0">
                    <div className="px-1 pb-1.5 text-2xs font-bold tracking-widest text-muted-foreground">{targetType(group[0])}</div>
                    <div className="grid grid-cols-2 gap-1 @min-[510px]:grid-cols-3">
                      {group.map((target) => {
                        const index = atMatches.indexOf(target)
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
                            className={cn('pick focus-inset flex min-w-0 items-center gap-2 rounded-sm px-2 py-1.5 text-sm', on || at ? 'is-chosen' : 'is-hoverable')}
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
              {atQuery !== null && atMatches.length === 0 && <p className="px-2 py-1 text-xs text-muted-foreground">没有叫这个名字的平台</p>}
              <div className="mt-1 flex flex-wrap items-center gap-1 border-t px-1 pt-1.5 text-xs text-muted-foreground">
                <span className="ml-auto flex flex-wrap items-center gap-1 pr-1"><Kbd>@</Kbd> 过滤 <Kbd>↑↓</Kbd> 选择 <Kbd>Esc</Kbd> 关闭</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {tools && usable.length > 0 && !scope && !task && (
        <QuickTools reader={tools.reader} onChoose={selectTask} />
      )}
      <AnimatePresence>
        {displayRows.length > 0 && !pickerShown && (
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
        )}
      </AnimatePresence>
      {localFilter && (pages || !placesOf || localFilter === 'tabs') && query && !displayRows.length && !dismissed && (
        <p role="status" className="mt-2 text-sm text-muted-foreground">没有匹配的结果，试试其他关键词</p>
      )}
      {filesRefused && (
        <p className="mx-0.5 mt-2 text-xs text-destructive" role="alert">
          {refusing.map((p) => p.name).join('、')} {refusing.every((p) => choices[p.id]?.files) ? '只收文本文件和图片' : '现在不能收附件'}：移除附件，或换一个平台。
        </p>
      )}
      {footer}
      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            initial={still ? false : { opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4 }}
            className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-toast px-5 py-2.5 text-sm font-semibold text-white shadow-float"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {jump && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="正在跳转"
            className="transition-scrim fixed inset-0 z-[100] grid place-items-center p-6"
            initial={still ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: still ? 0 : 0.2 }}
          >
            <div className="flex w-[min(440px,100%)] flex-col items-center gap-4 rounded-2xl border border-glass-border bg-glass-strong px-12 py-8 text-center shadow-float">
              <motion.div animate={still ? undefined : { scale: [1, 1.1, 1] }} transition={{ duration: TRANSITION_MS / 1000, ease: 'easeInOut' }}>
                <TargetMark target={jump.target} favicon={jump.target.kind === 'ai' ? favicons[jump.target.platform.id] : undefined} size={56} className="rounded-md" />
              </motion.div>
              <div className="flex max-w-full min-w-0 flex-col items-center">
                <p className="text-base font-bold">{jump.description}</p>
                <code className="mt-2 block max-w-full truncate rounded-sm bg-muted px-2.5 py-1 font-mono text-xs text-muted-foreground" title={jump.url}>{jump.url}</code>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                <motion.div
                  className="h-full origin-left rounded-full"
                  style={{ background: `linear-gradient(90deg, ${jump.target.color}, ${jump.target.color}99)` }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: still ? 0 : TRANSITION_MS / 1000, ease: 'linear' }}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )

  return (
    <main className={cn('min-h-0 w-full flex-1', places.main)} data-layout={layout}>
      {places.headingUp && heading}
      {box}
    </main>
  )
}

const LAYOUT_PLACES: Record<LayoutId, { main: string; box: string; headingUp: boolean; headingOverBox: boolean }> = {
  center: {
    main: 'flex flex-col items-center justify-center-safe overflow-y-auto py-12',
    box: 'mb-[8vh] w-[min(720px,calc(100%-32px))] text-center [&>h1]:text-center',
    headingUp: false,
    headingOverBox: true,
  },
  start: {
    main: 'flex flex-col items-start justify-center-safe overflow-y-auto py-12 pl-[max(6vw,64px)] pr-[64px]',
    box: 'mb-[10vh] w-[min(680px,100%)] text-left',
    headingUp: false,
    headingOverBox: true,
  },
  split: {
    main: 'grid content-center items-center gap-x-[6vw] gap-y-8 overflow-y-auto px-[max(5vw,56px)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]',
    box: 'w-full text-left',
    headingUp: true,
    headingOverBox: false,
  },
}
