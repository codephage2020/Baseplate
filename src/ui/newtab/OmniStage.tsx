import { Kbd } from '../Kbd'
import { Columns2 } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useState, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import type { Attachment, ChatChoices, ChatOptions, ContextApi, ContextSource } from '../../shared/ipc'
import type { Platform, PlatformId } from '../../shared/platforms'
import { kindOf } from '../../shared/files'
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
  BUILTIN_SOURCES,
  type BoxAction,
  type BoxPicks,
  type BoxTarget,
  type SearchScope,
} from '../../shared/box-query'
import type { SearchSource } from '../../shared/search-scopes'
import { urlOf, type EngineSuggestions, type LayoutId, type OpenTab, type Places, type Site } from '../../shared/newtab'
import { commandArgument, type BoxCommand } from '../../shared/commands'
import { wantsReadings, type Readings } from '../../shared/pinyin'
import { ChatExtras, readFiles } from '../ChatExtras'
import { Button } from '../components/ui/button'
import { OmniBox, type ComposerHandle } from './OmniBox'
import { promptFor, toolInfo, type Task, type PageReader } from './QuickTools'
import { cn } from '@/lib/utils'
import { TargetMark, targetContrast, rowId, SuggestionRows, TargetPicker, type DisplayRow } from '../BoxRows'
import { PlatformMark } from '../PlatformMark'
import type { StageAtmosphere } from './StageClock'
import { mentionAt, contextMatches, contextPrompt, clipboardSource, nextPreset, boxIntent, platformColor } from '../../shared/box-query'

export interface StageProps {
  zen?: boolean
  pins?: Site[]
  overlay?: { close(): void; initial?: ContextSource; submit?(platforms: PlatformId[], text: string, sources: ContextSource[], clipboard: string): Promise<void> }
  platforms: readonly Platform[]
  favicons: Partial<Record<PlatformId, string>>
  /** Text to start from: a question carried in from the browser's bar. */
  draft?: string
  /** Platform to preselect. */
  platform?: PlatformId
  onStart(platforms: PlatformId[], text: string, start: NewChat): void
  onAtmosphere?(atmosphere: StageAtmosphere): void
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
  header?: ReactNode
  footer?: ReactNode
  sourcesOpen: ContextSource[]
  dock(actions: {
    summarize(source: ContextSource): void
    recipients: string
    selectTask(task: Task): void
    toolsAvailable: boolean
  }): ReactNode
  context?: ContextApi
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
  if (window !== window.top) return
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

interface Jump {
  target: BoxTarget
  url: string
  description: string
  run: () => void
}

/** A single target mark, an input, and everything else only when called for. */
export function OmniStage({ zen, pins = [], overlay, dock, sourcesOpen, context, platforms, favicons, draft = '', platform, onStart, onAtmosphere, web, tools, header, footer, layout = 'center' }: StageProps) {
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
    const start = platform ? [platform] : overlay?.submit ? [] : rememberedPick()
    const valid = start.filter((id) => usable.some((p) => p.id === id))
    return valid.length ? valid : usable.slice(0, 1).map((p) => p.id)
  })
  const [targetId, setTargetId] = useState(() => {
    const available = targetsFor(usable, BUILTIN_SOURCES, !!web)
    const wanted = overlay?.submit ? 'ai:' + picked[0] : platform ? `ai:${platform}` : rememberedTarget()
    if (wanted && available.some((target) => target.id === wanted)) return wanted
    const ai = picked[0] && `ai:${picked[0]}`
    return ai && available.some((target) => target.id === ai) ? ai : (available[0]?.id ?? '')
  })
  const [toast, setToast] = useState('')
  const [jump, setJump] = useState<Jump | null>(null)
  const anchor = useRef<HTMLDivElement>(null)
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
  const [pills, setPills] = useState<ContextSource[]>(overlay?.initial ? [overlay.initial] : [])
  const [clipboard, setClipboard] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<{ value: string; caret: number }>()
  const mention = !task && !scope ? mentionAt(text, edit?.value === text ? edit.caret : text.length) : null
  const query = text.trim()
  const question = () => task ? promptFor(task, query) : query || (pills.length ? '请总结所附资料并标注来源。' : '')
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
  const intended = boxIntent(text, !!pills.length || !!mention || !!task || multi)
  const currentTarget = targets.find((target) => target.id === targetId) ?? targets[0]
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
  const localWords = web && !pills.length && !task && !scope ? typedScope(text, sources) : null
  const localFilter = scope?.local ?? (localWords?.kind === 'local' ? localWords.local.key : undefined)
  const placesQuery = task || pills.length || mention ? '' : localWords?.kind === 'local' ? localWords.rest : query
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
  const needReadings = !!readingsOf && !readings && wantsReadings(mention?.query ?? query)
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
    () => window.baseplate?.onChoices(({ platform, model, choices: read }) => {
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
  const askEngine = intended !== 'AI' && !mention && !pills.length && !privateDraft && !task && !!suggestionsOf && !scope && !localFilter && !query.startsWith('@') && !/[\r\n]/.test(query) && files.length === 0 && suggestable(query)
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
    if (window.baseplate) for (const id of chosen) readChoices(id)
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
  const atQuery = mention?.query.toLowerCase() ?? null
  const normalizedAt = atQuery?.replace(/[^a-z0-9\u4e00-\u9fff]/g, '') ?? null
  const pickerTargets = pills.length ? targets.filter(t => t.kind === 'ai') : [...targets.filter((t) => t.kind === 'ai'), ...targets.filter((t) => t.kind !== 'ai')]
  const atMatches = normalizedAt === null ? [] : pickerTargets.filter((target) => {
    if (!normalizedAt) return true
    const words = [target.name, ...target.aliases].map((word) => word.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, ''))
    return words.some((word) => word.startsWith(normalizedAt) || (normalizedAt.length > 1 && word.includes(normalizedAt)))
  })
  const [atPick, setAtPick] = useState(0)
  const matches = mention && (context || overlay?.submit) ? contextMatches([
    ...sourcesOpen.filter(s => s.current), clipboardSource, ...sourcesOpen.filter(s => !s.current),
  ], mention.query, readings)
    .filter(s => !pills.some(p => p.key === s.key)) : []
  const count = matches.length + atMatches.length
  const atIndex = Math.min(atPick, count - 1)
  useEffect(() => {
    if (atIndex >= 0) anchor.current?.querySelector<HTMLElement>('[role=option][aria-selected=true]')?.scrollIntoView?.({ block: 'nearest' })
  }, [atIndex])
  const attach = async (item: ContextSource, rest: string) => {
    setError('')
    if (item.key === 'clipboard') {
      try {
        const value = await navigator.clipboard.readText()
        if (!value.trim()) throw Error()
        setClipboard(value.slice(0, 12000))
      } catch { setError('无法读取剪贴板，请检查权限和文字内容'); return }
    }
    setPills(prev => [...prev.filter(p => p.key !== item.key), item])
    setScope(null)
    setTask(null)
    if (currentTarget?.kind !== 'ai') setTargetId('ai:' + chosen[0])
    setText(rest)
    setSelected(null)
    setChoosing(false)
    setAtPick(0)
    composer.current?.focus()
  }
  const chooseMention = () => matches[atIndex] ? void attach(matches[atIndex], mention?.rest ?? '') : take(atMatches[atIndex - matches.length])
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
          setText(mention?.rest ?? '')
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
    if (mention) setText(mention.rest)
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

  const auto = web && currentTarget?.kind === 'ai' && !pills.length && !task && !scope && !multi && !files.length && !localWords
  const pin = auto && query.length >= 2 ? pins.find(p => p.title.toLowerCase().startsWith(query.toLowerCase())) : undefined
  const address = auto ? urlOf(normalizeHostDots(text)) ?? pin?.url ?? null : null
  const search = auto && query && !address && intended === '搜索' && !query.startsWith('/') && !privateDraft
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
  const submitContext = (asked: string[], words: string, extras: NewChat, sources: ContextSource[], clip = '') => {
    setDismissed(true)
    setSelected(null)
    if (overlay?.submit) {
      setBusy(true)
      void overlay.submit(asked, words, sources.filter(s => s.key !== 'clipboard'), clip)
        .catch(e => setError(String(e))).finally(() => setBusy(false))
      return
    }
    if (!sources.length) return onStart(asked, words, extras)
    if (!context) return setError('请重新启用标签页上下文或移除来源')
    setBusy(true)
    setError('')
    const pages = [...new Map(sources.flatMap(p => p.pages).map(p => [p.id, p])).values()]
    void context.read(pages).then(blocks => {
      const evidence = clip ? [...blocks, { title: '剪贴板', url: '', text: clip }] : blocks
      onStart(asked, contextPrompt(words, evidence), extras)
    }).catch(e => setError(e instanceof Error ? e.message : String(e))).finally(() => setBusy(false))
  }
  const ask = (target: BoxTarget & { kind: 'ai' }, words: string) => {
    if (!words || chosen.length === 0 || filesRefused || busy) return
    const askingCurrent = currentTarget?.id === target.id
    const asked = askingCurrent ? chosen : [target.platform.id]
    store(LAST_PICK, JSON.stringify(asked))
    const extras = { options: picksOf(asked, options), attachments: files.length ? files : undefined }
    submitContext(asked, words, extras, pills, clipboard)
  }
  const executeTarget = (target: BoxTarget, words = question()) => {
    if (!words) return
    if (target.kind === 'ai' && (overlay || web)) return ask(target, words)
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

  const primary: BoxAction = task || pills.length || files.length || (multi && !localWords && !scope && !query.startsWith('/')) ? { type: 'ask' } : !currentTarget || !query
    ? { type: 'none' }
    : pin ? { type: 'open', url: pin.url }
    : search ? { type: 'search', text: query }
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
  const displayRows: DisplayRow[] = task || pills.length || !web || !query || atQuery !== null || dismissed ? [] : [
    ...(primary.type !== 'none' && currentTarget && !localOnly ? [{
      id: 'main-action',
      title: address ?? query,
      detail: address
        ? primary.type === 'switch' ? '切换到已打开的标签' : '打开网址'
        : primary.type === 'command' || primary.type === 'layout'
          ? '页面命令'
          : primary.type === 'ask' && multi
            ? names.join('、')
            : search ? '网页搜索' : currentTarget.name,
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
    : search ? '网页搜索'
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
    if (atQuery !== null) return chooseMention()
    if (task || pills.length) {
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
    if (busy && event.key === 'Enter') return true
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
        if (count === 0) return false
        const step = event.key === 'ArrowDown' ? 1 : -1
        setAtPick((i) => (i + step + count) % count)
        return true
      }
      if ((event.key === 'Enter' || event.key === 'Tab') && !event.metaKey && !event.ctrlKey) {
        chooseMention()
        return true
      }
      if (event.key === 'Escape') {
        setText(mention?.rest ?? '')
        setAtPick(0)
        setChoosing(false)
        return true
      }
      return false
    }
    if (event.key === 'Backspace' && !text && pills.length) {
      if (pills.at(-1)?.key === 'clipboard') setClipboard('')
      setPills(pills.slice(0,-1))
      return true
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
      if (overlay) { overlay.close(); return true }
      if (zen) return false
      if (text) {
        setText('')
        return true
      }
      return false
    }
    // A typed scope takes precedence over platform presets.
    if (event.key === 'Tab' && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const field = event.currentTarget
      const pinned = web && decideTab(text, scope, field.selectionStart === text.length && field.selectionEnd === text.length, sources)
      if (pinned && !pills.length) {
        setScope(pinned.scope)
        setText(pinned.rest)
        setSelected(null)
        return true
      }
      const preset = nextPreset(usable.map(p => p.id), chosen)
      if (!preset.length && !scope) return cyclePlatform(1)
      if (preset.length && !scope) {
        rememberTarget('ai:' + preset[0])
        store(LAST_PICK, JSON.stringify(preset))
        setPicked(preset)
        setTargetId('ai:' + preset[0])
        setMulti(true)
        setChoosing(false)
      }
      return true
    }
    if (event.key === 'Enter' && event.shiftKey && search && currentTarget?.kind === 'ai') {
      executeTarget(currentTarget)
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
  useEffect(() => {
    if (!onAtmosphere) return
    if (address) {
      onAtmosphere({ color: '#0D9488', color2: '#38BDF8', targetName: address.replace(/^https?:\/\//, '').slice(0, 32), modeLabel: '网址直达' })
    } else if (search) {
      onAtmosphere({ color: '#0284C7', color2: '#6366F1', targetName: '全网检索', modeLabel: '搜索引擎' })
    } else if (scope) {
      onAtmosphere({ color: '#0284C7', color2: '#E29E4B', targetName: scope.name, modeLabel: scope.local ? '本地筛选' : '站内搜索' })
    } else if (multi && chosen.length > 1) {
      onAtmosphere({
        color: platformColor(chosen[0]),
        color2: platformColor(chosen[1]),
        targetName: names.join('、'),
        modeLabel: `多模型并行 ${chosen.length} 家`,
      })
    } else if (currentTarget) {
      onAtmosphere({
        color: currentTarget.color,
        color2: '#E29E4B',
        targetName: currentTarget.name,
        modeLabel: currentTarget.kind === 'ai' ? 'AI 直达通道' : currentTarget.kind === 'engine' ? '搜索引擎' : '站内搜索',
      })
    }
  }, [onAtmosphere, address, search, scope, multi, chosenKey, currentTarget?.id, currentTarget?.color, currentTarget?.name, currentTarget?.kind])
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
  const showExtras = !overlay?.submit && !scope && currentTarget?.kind === 'ai' && (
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
    : search || currentTarget?.kind === 'engine' ? '搜索'
    : '提问'
  // One platform or several, on the box itself: the switch the page is asked
  // for most often is not a thing to find in a panel's foot.
  const modeSwitch = usable.length > 1 && (
    <span role="group" aria-label="问几家" className="ml-auto">
      <button type="button" aria-label={multi ? '一家' : '多家'} aria-pressed={multi} onClick={() => setMultiMode(!multi)}>
        <Columns2 size={12}/>{multi ? '退出对比' : '多平台对比'}
      </button>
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

  /** One-click platform switch or multi-AI orchestra toggle from the composer rail. */
  const quickPick = (id: PlatformId) => {
    if (multi) {
      const next = picked.includes(id)
        ? picked.length > 1 ? picked.filter((x) => x !== id) : picked
        : [...picked, id]
      setPicked(next)
      store(LAST_PICK, JSON.stringify(next))
      const head = next.includes(id) ? id : next[0]
      if (head) {
        setTargetId(`ai:${head}`)
        rememberTarget(`ai:${head}`)
      }
    } else {
      setTargetId(`ai:${id}`)
      rememberTarget(`ai:${id}`)
      setPicked([id])
      store(LAST_PICK, JSON.stringify([id]))
    }
    setChoosing(false)
    setSelected(null)
    composer.current?.focus()
  }

  const lensVisual =
    !scope && currentTarget?.kind === 'ai' ? (
      multi && chosen.length > 1 ? (
        <span className="lens-stack">
          {chosen.slice(0, 3).map((id) => {
            const p = platforms.find((item) => item.id === id)
            return p ? <PlatformMark key={id} platform={p} favicon={favicons[id]} size={15} className="size-4 rounded-full" /> : null
          })}
        </span>
      ) : (
        <PlatformMark platform={currentTarget.platform} favicon={favicons[currentTarget.platform.id]} size={20} className="size-5 rounded-sm" />
      )
    ) : undefined

  const orchestraDeck =
    web && usable.length > 1 && !overlay?.submit && !scope && !zen && (
      <div className="orchestra-deck" aria-label="快捷切换 AI 平台">
        {usable.slice(0, 7).map((p) => {
          const order = chosen.indexOf(p.id)
          const active = currentTarget?.kind === 'ai' && order >= 0
          return (
            <button
              key={p.id}
              type="button"
              className="orchestra-key"
              data-active={active}
              data-multi={multi && active}
              aria-label={`快捷切换 ${p.name}`}
              aria-pressed={active}
              style={{ '--key-color': platformColor(p.id) } as CSSProperties}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => quickPick(p.id)}
            >
              <PlatformMark platform={p} favicon={favicons[p.id]} size={18} className="size-4 rounded-sm" />
              <span className="orchestra-name">{p.name}</span>
              {multi && active && <em className="orchestra-index">{order + 1}</em>}
              <i className="orchestra-led" aria-hidden />
            </button>
          )
        })}
      </div>
    )

  const box = (
    <div ref={anchor} className={cn('relative w-full', places.box)} style={targetStyle}>
      {places.headingOverBox && header}
      <div className="relative">
        <OmniBox
          allowEmpty={!!task?.sources.length || !!pills.length}
          lens={lensVisual}
          deck={orchestraDeck}
          className={cn(
            'backdrop-blur-xl transition-shadow',
            multi && currentTarget?.kind === 'ai' && !scope && !address && !search && 'intent-multi',
            (query || pills.length) && (address ? 'intent-direct' : search ? 'intent-search' : 'intent-ai'),
          )}
          context={pills.length ? <div className="flex flex-wrap gap-1 px-3 pt-3">
            {pills.map(p => <button key={p.key} title={p.pages.map(page => page.url).join('\n')} className="context-pill max-w-48 truncate" onClick={() => {
              setPills(prev => prev.filter(item => item.key !== p.key))
              if (p.key === 'clipboard') setClipboard('')
              setError('')
              composer.current?.focus()
            }}>@{p.title} ×</button>)}
          </div> : task && (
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
          onChange={(value, caret) => {
            setEdit({ value, caret })
            setText(value)
            setChoosing(false)
            setSelected(null)
            setDismissed(false)
            setAtPick(0)
          }}
          onKey={onKey}
          sendLabel={sendLabel}
          multi={multi && currentTarget?.kind === 'ai' && !scope && !address && !search}
          badge={sendLabel === '提问' ? (multi ? `对比 ${chosen.length} 家` : `问 ${currentTarget?.name}`) : address ? '直达' : sendLabel}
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
              {(context || overlay?.submit) && (
                <button
                  type="button"
                  className="context-trigger"
                  onClick={() => {
                    setText(mention ? mention.rest : (text && !/\s$/.test(text) ? text + ' ' : text) + '@')
                    setChoosing(false)
                    setAtPick(0)
                    composer.current?.focus()
                  }}
                >
                  <span>@ 上下文</span>
                  {sourcesOpen.length > 0 && <em className="context-count">{sourcesOpen.length}</em>}
                </button>
              )}
              {currentTarget && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 self-center gap-1.5 rounded-full px-2.5"
                  aria-label={`切换平台，当前${multi ? names.join('、') : currentTarget.name}`}
                  aria-expanded={pickerShown}
                  aria-haspopup="listbox"
                  onClick={() => {
                    if (mention) setText(mention.rest)
                    setChoosing(!pickerShown)
                    setSelected(null)
                    composer.current?.focus()
                  }}
                >
                  <i className="size-2 shrink-0 rounded-full bg-(--target-color)" />
                  <span className="max-w-44 truncate">{multi ? names.join('、') : currentTarget.name}</span>
                  <Kbd>Tab</Kbd>
                </Button>
              )}
              {search && <button type="button" className="ml-auto" onClick={() => currentTarget && executeTarget(currentTarget)}>⇧ Enter 问 AI</button>}
              {!search && modeSwitch}
            </>
          )}
          onSend={() => enter(highlight, false)}
          onSendAlt={web && !search && !multi && !pills.length && currentTarget?.kind === 'ai' && !scope && !task && !localFilter && !address && !query.startsWith('/') && atQuery === null ? () => web.search(query) : undefined}
          rows={web ? 1 : draft ? 8 : 3}
          disabled={busy || (!!localFilter && primary.type === 'none') || !currentTarget || (currentTarget.kind === 'ai' && (chosen.length === 0 || filesRefused))}
          placeholder={task ? toolInfo(task).hint : web && (context || overlay?.submit) && !scope && !multi && currentTarget?.kind === 'ai' ? '搜索网页、直接提问，或键入 @ 挂载标签页上下文…' : placeholder}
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
                data-slot="panel"
                className="concentric mt-1.5 rounded-lg border p-2"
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
            <TargetPicker matches={matches} atIndex={atIndex} atQuery={atQuery} atMatches={atMatches}
              targets={targets} currentTarget={currentTarget} chosen={chosen} favicons={favicons}
              aiOnly={!!task || !!pills.length} attach={source => void attach(source, mention?.rest ?? '')}
              take={take} setAtPick={setAtPick} />
          )}
        </AnimatePresence>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      {busy && <p role="status">正在读取来源…</p>}
      {web && !overlay && !zen && !task && !text && !pills.length && !scope && !pickerShown && (
        <div className="samples">
          {([
            ['01', '搜索', 'rust tokio 教程', 'rust tokio 教程'],
            ['02', '@上下文', '总结当前 PR 核心改动', '@'],
            ['03', '直达', 'github.com/apache/arrow-rs', 'github.com/apache/arrow-rs'],
          ] as const).map(([idx, tag, label, value], i) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setMultiMode(false)
                if (currentTarget?.kind !== 'ai' && chosen[0]) setTargetId('ai:' + chosen[0])
                const pr = sourcesOpen.find((s) => !s.group && s.pages.some((p) => /\/pull\/\d+/.test(p.url)))
                if (i === 1 && pr) void attach(pr, '帮我总结核心改动')
                else setText(value)
                composer.current?.focus()
              }}
            >
              <em className="sample-idx">{idx}</em>
              <i>{tag}</i>
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}
      <AnimatePresence>
        {displayRows.length > 0 && !pickerShown && (
          <SuggestionRows displayRows={displayRows} address={address} currentTarget={currentTarget} actionLabel={actionLabel}
            query={query} highlight={highlight} setSelected={setSelected} enter={enter} favicons={favicons} />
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
      {places.headingUp && header}
      {box}
      {!overlay && dock({
        recipients: names.join('、'),
        summarize: group => {
          if (!busy && chosen.length) submitContext(chosen, '请汇总各标签页的要点、分歧和待办，并标注来源。', { options: picksOf(chosen, options) }, [group])
        },
        selectTask,
        toolsAvailable: !!usable.length && !scope && !task && !pills.length,
      })}
    </main>
  )
}

const LAYOUT_PLACES: Record<LayoutId, { main: string; box: string; headingUp: boolean; headingOverBox: boolean }> = {
  center: {
    main: 'omni-stage flex flex-col items-center overflow-y-auto',
    box: 'w-[min(840px,calc(100%-32px))] text-center [&>h1]:text-center',
    headingUp: false,
    headingOverBox: true,
  },
  start: {
    main: 'flex flex-col items-start justify-center-safe overflow-y-auto py-12 pl-[max(6vw,64px)] pr-[64px]',
    box: 'mb-[10vh] w-[min(780px,100%)] text-left',
    headingUp: false,
    headingOverBox: true,
  },
  split: {
    main: 'grid content-center items-center gap-x-[6vw] gap-y-8 overflow-y-auto px-[max(5vw,56px)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]',
    box: 'w-full text-left',
    headingUp: true,
    headingOverBox: false,
  },
}
