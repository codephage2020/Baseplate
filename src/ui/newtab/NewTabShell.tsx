import { DayLine } from './Clock'
import { ReplyStage } from './ReplyStage'
import type { AnswerStart } from '../../shared/newtab'
import { Command, Settings, Moon, Sun, X } from 'lucide-react'
import { StageClock, StageMasthead, type StageAtmosphere } from './StageClock'
import { AsciiWaveCanvas } from './AsciiWaveCanvas'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useStore } from 'zustand'
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Boundary, Crashed } from '../Boundary'
import { Kbd } from '../Kbd'
import type { ShellStore } from '../store'
import { SettingsContent } from '../SettingsView'
import { SettingsResizeHandle } from './SettingsResizeHandle'
import type { PanelFailure } from '../../shared/ipc'
import { applyTheme } from '../../shared/appearance'
import { isLayoutId, OCEAN_SCALES } from '../../shared/newtab'
import { COMMANDS, type BoxCommand } from '../../shared/commands'
import { withMod } from '../../shared/keys'
import { BUILTIN_SOURCES } from '../../shared/search-scopes'
import { useResolvedTheme } from './useTheme'
import { AsciiOcean } from '../vendor/ascii-sharks/react'
import type { KeepOut } from '../vendor/ascii-sharks/world'
import { BlobBackdrop } from './BlobBackdrop'
import { useNewTab } from './context'
import { Bookmarks } from './Bookmarks'
import { Sites } from './Sites'
import { visibleSites } from './sites-order'
import { Home } from '../Home'

/** What "/help" says: the box's own verbs and the prefixes it pins. */
function BoxHelp() {
  return (
    <div className="page-gutter min-h-0 flex-1 overflow-y-auto py-4 text-sm">
      <p className="mb-4">输入 @ 引用网页、标签组或剪贴板。Tab 切换模型组，Shift + Tab 切换单个平台。Alt + ↓ 展开网站和工具，Esc 收起。</p>
      <h3 className="mb-2 text-sm font-semibold">命令</h3>
      <ul className="mb-5 flex flex-col gap-1">
        {COMMANDS.map((command) => (
          <li key={command.id} className="flex items-baseline justify-between gap-3">
            <Kbd className="font-mono">/{command.name}</Kbd>
            <span className="min-w-0 flex-1 text-xs text-muted-foreground">{command.detail}</span>
          </li>
        ))}
      </ul>
      <h3 className="mb-3 text-sm font-semibold">前缀（Tab 锁定）</h3>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {BUILTIN_SOURCES.slice(0, 12).map((source) => `${source.key} ${source.name}`).join('、')}
        …… 全部在设置 → 搜索里，也可以加自己的。只找浏览器自己的东西用 bm（书签）、hist（历史记录）、tabs（标签页）。
      </p>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">回车搜索关键词、打开网址或提问，Shift + 回车将关键词交给 AI，{withMod('回车')} 搜索网页，↓ 选一行。</p>
    </div>
  )
}

/** How far around a line of text the water keeps clear, in px. */
const ROOM = 10

/**
 * The browser's new tab: the clock, one box that asks the AI, opens an
 * address or searches, and frequent sites, over the user's picture or the
 * brand tint. Asking moves the question to the sites themselves — one
 * platform's own page, or a tiled window each for several — so this page
 * keeps nothing of a conversation and has no list of them.
 */
export function NewTabShell({ shell }: { shell: ShellStore }) {
  const { api, store } = useNewTab()!
  const { state } = useStore(shell)
  const { prefs, background } = useStore(store)
  // The box's rows, as Settings has them: a source turned off is never read.
  const { bookmarks: wantBookmarks, history: wantHistory } = prefs.box
  const places = (text: string) => api.places(text, { bookmarks: wantBookmarks, history: wantHistory })
  const wantLearn = prefs.box.learn
  const [settings, setSettings] = useState(false)
  const [compactSettings, setCompactSettings] = useState(() => window.matchMedia('(width < 640px)').matches)
  useEffect(() => {
    const query = window.matchMedia('(width < 640px)')
    const change = () => {
      setCompactSettings(query.matches)
      if (query.matches && !document.activeElement?.closest('.settings-sheet')) {
        document.querySelector<HTMLElement>('.settings-sheet [data-slot="sheet-close"]')?.focus()
      }
    }
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  const [zen, setZen] = useState(false)
  const [round, setRound] = useState<AnswerStart & { roundId: string }>()
  const [overlay, setOverlay] = useState(false)
  const [atmosphere, setAtmosphere] = useState<StageAtmosphere>({
    color: '#D97757',
    color2: '#E29E4B',
    targetName: 'Claude',
    modeLabel: 'AI 直达通道',
  })
  const handleAtmosphere = useCallback((next: StageAtmosphere) => {
    setAtmosphere((prev) =>
      prev.color === next.color &&
      prev.color2 === next.color2 &&
      prev.targetName === next.targetName &&
      prev.modeLabel === next.modeLabel
        ? prev
        : next,
    )
  }, [])
  useEffect(() => {
    const listen = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSettings(false)
        setOverlay(v => !v)
      } else if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault()
        setOverlay(false)
        setSettings(v => !v)
      } else if (e.key === 'Escape') {
        if (overlay) setOverlay(false)
        else if (!settings && !document.querySelector('[role=dialog]')) {
          if (round) setRound(undefined)
          else setZen(false)
        }
      }
    }
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [overlay, settings, round])
  const [help, setHelp] = useState(false)
  const latest = useRef('')
  const send = async (request: AnswerStart) => {
    const roundId = crypto.randomUUID()
    latest.current = roundId
    setPanelFailures([])
    setRound(undefined)
    const start = { ...request, roundId }
    try {
      const failures = request.platforms.length > 1 ? await api.askInPanels(start)
        : await api.askInSite(start) ? [] : [{ platform: request.platforms[0], error: '没能在这个平台的页面上提问' }]
      if (latest.current !== roundId) return
      setPanelFailures(failures)
      if (api.panelReplies && !failures.length) setRound(start)
    } catch (e) {
      if (latest.current === roundId) setPanelFailures(request.platforms.map(platform => ({ platform, error: String(e) })))
    }
  }
  const [panelFailures, setPanelFailures] = useState<PanelFailure[]>([])
  // A question carried in from the browser's own bar or a page's command bar:
  // the new tab opens with it in the box, one Enter away.
  const [draft] = useState(() => new URLSearchParams(location.search).get('ask') ?? '')
  const runCommand = (command: BoxCommand, argument: string) => {
    if (command.id === 'settings') return setSettings(true)
    if (command.id === 'help') return setHelp(true)
    if (command.id === 'layout' && isLayoutId(argument)) return void store.getState().update({ layout: argument })
    setSettings(true)
  }

  const drawnAreas = useRef<KeepOut[]>([])
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!content || prefs.backdrop !== 'ocean') return
    const measure = () => {
      // Room for a body: a shark is steered by its snout, so a line only as
      // tall as its glyphs is one its flank can still sweep.
      drawnAreas.current = [...(content.parentElement ?? content).querySelectorAll<HTMLElement>('[data-over-water]')]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 1 && r.height > 1)
        .map((r) => ({ x: r.left - ROOM, y: r.top - ROOM, w: r.width + ROOM * 2, h: r.height + ROOM * 2 }))
    }
    measure()
    const layout = new ResizeObserver(measure)
    layout.observe(content)
    const changes = new MutationObserver(measure)
    changes.observe(content.parentElement ?? content, { subtree: true, childList: true, characterData: true })
    window.addEventListener('resize', measure)
    return () => {
      layout.disconnect()
      changes.disconnect()
      window.removeEventListener('resize', measure)
      drawnAreas.current = []
    }
  }, [content, drawnAreas, prefs.backdrop])
  // Bing's picture of the day, or a link's: fetched once (Bing once a day) and
  // shown as the backdrop, without holding the first paint for it.
  useEffect(() => {
    const { prefs } = store.getState()
    if (prefs.backdrop !== 'picture') return
    if (prefs.picture.source === 'upload' || prefs.picture.source === 'library') return
    void store.getState().refreshPicture()
  }, [store])
  useEffect(() => applyTheme(prefs.theme), [prefs.theme])
  // The ocean paints for dark water; a light theme inverts it.
  const resolvedTheme = useResolvedTheme(prefs.theme)

  if (!state) return null
  // The first draw with everything in hand: what the size and speed checks measure.
  if (typeof performance !== 'undefined' && !performance.getEntriesByName('first-paint').length) {
    requestAnimationFrame(() => performance.mark('first-paint'))
  }
  const platforms = state.platforms.filter((p) => state.enabled.includes(p.id))
  // The picture shows only when the backdrop asks for it.
  const picture = prefs.backdrop === 'picture' ? background : null
  const alpine = prefs.backdrop === 'alpine'
  const onImage = picture !== null || alpine
  // The tiles under the box: the sites' row and the history's are one
  // component's (a tile each), on when either is; the bookmarks keep their
  // own view beside them.
  const rowOn = (id: string) => prefs.rows.find((row) => row.id === id)?.on ?? false
  const tilesOn = rowOn('sites') || rowOn('history')

  return (
    <div
      data-settings-open={settings}
      data-zen={zen}
      data-chat={!!round}
      data-backdrop={prefs.backdrop === 'picture' && !picture ? 'plain' : prefs.backdrop}
      data-theme-mode={resolvedTheme}
      style={{ '--stage-accent': atmosphere.color, '--stage-accent-2': atmosphere.color2 } as CSSProperties}
      className="new-tab relative flex h-full flex-col overflow-hidden bg-background"
    >
      {prefs.backdrop === 'wave' ? (
        <AsciiWaveCanvas
          theme={resolvedTheme}
          dimmed={zen || overlay || !!round}
          accent={atmosphere.color}
          accent2={atmosphere.color2}
        />
      ) : alpine ? (
        <div aria-hidden className="mountain-view absolute inset-0">
          <img src={resolvedTheme === 'dark' ? '/alpine-night.webp' : '/alpine.webp'} alt="" fetchPriority="high" className="size-full object-cover" />
        </div>
      ) : prefs.backdrop === 'blobs' ? (
        <Boundary name="backdrop">
          <BlobBackdrop palette={prefs.blobPalette} dark={resolvedTheme === 'dark'} />
        </Boundary>
      ) : (
        (prefs.backdrop === 'ocean' || picture) && (
          // The ocean and the picture; only the ocean is inverted for a light
          // theme (the blobs take their own dimming, the picture none).
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 overflow-hidden"
            style={resolvedTheme === 'light' && !picture ? { filter: 'invert(1) hue-rotate(180deg)' } : undefined}
          >
            {picture ? (
              <>
                <img src={picture} alt="" className="size-full object-cover" />
                {/* Keeps white text readable on a light picture. */}
                <div className="absolute inset-0 bg-linear-to-b from-over-shade via-over-shade-soft to-over-shade" />
              </>
            ) : (
              // The ASCII water.
              <Boundary name="ocean">
                <AsciiOcean
                  className="size-full font-mono opacity-80"
                  keepOut={drawnAreas}
                  options={{
                    fish: OCEAN_SCALES[prefs.ocean.fish],
                    surface: OCEAN_SCALES[prefs.ocean.surface],
                    splash: OCEAN_SCALES[prefs.ocean.splash],
                  }}
                />
              </Boundary>
            )}
          </div>
        )
      )}

      <div className="architect-frame" aria-hidden>
        <span className="frame-mark frame-tl" />
        <span className="frame-mark frame-tr" />
        <span className="frame-mark frame-bl" />
        <span className="frame-mark frame-br" />
      </div>

      {!zen && (
        <header className="stage-header">
          <div className="wordmark">
            <span className="wordmark-seal" aria-hidden>B</span>
            <span className="wordmark-text">
              <strong>BASEPLATE</strong>
              <em>SOLSTICE</em>
            </span>
          </div>
          {prefs.widgets.clock && <StageClock prefs={prefs.clock} zen={false} toggle={() => setZen(true)} />}
          <div className="header-controls">
            <button type="button" className="header-btn header-btn-wide" title="网页浮层" onClick={() => setOverlay(true)}>
              <Command />
              <span>网页浮层</span>
              <Kbd>⌘K</Kbd>
            </button>
            <button
              type="button"
              className="header-btn"
              title={resolvedTheme === 'dark' ? '浅色模式' : '深色模式'}
              aria-label={resolvedTheme === 'dark' ? '浅色模式' : '深色模式'}
              onClick={() => void store.getState().update({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' })}
            >
              {resolvedTheme === 'dark' ? <Sun /> : <Moon />}
            </button>
            <button
              type="button"
              className="header-btn"
              title="设置"
              aria-label="设置"
              aria-expanded={settings}
              data-settings-trigger=""
              onClick={() => setSettings((v) => !v)}
            >
              <Settings />
            </button>
          </div>
        </header>
      )}

      <Sheet
        open={settings}
        modal={compactSettings}
        onOpenChange={(open, details) => {
          // The drawer and settings share the page. Keep ordinary outside-click dismissal.
          if (!compactSettings && details.reason === 'focus-out') return details.cancel()
          if (
            details.reason === 'outside-press' &&
            details.event.target instanceof Element &&
            details.event.target.closest('.drawer-trigger, .drawer-layer, [data-settings-trigger]')
          ) {
            return details.cancel()
          }
          setSettings(open)
        }}
      >
        <SheetContent side="right" aria-modal={compactSettings} showCloseButton={false} className="settings-sheet gap-0 overflow-hidden">
          <SettingsResizeHandle width={prefs.sidebarWidth} onWidth={(sidebarWidth) => void store.getState().update({ sidebarWidth })} />
          <SheetHeader className="page-gutter flex-row items-center justify-between py-3">
            <SheetTitle>设置</SheetTitle>
            <SheetClose className="grid size-8 place-items-center rounded-sm hover:bg-muted" aria-label="关闭设置">
              <X size={16} />
            </SheetClose>
          </SheetHeader>
          <Boundary name="settings" fallback={(error) => <Crashed error={error} className="flex-1" />}>
            <SettingsContent platforms={state.platforms} favicons={state.favicons} />
          </Boundary>
        </SheetContent>
      </Sheet>

      {/* "/help": what the box can do besides ask, on the page itself. */}
      <Sheet open={help} onOpenChange={setHelp}>
        <SheetContent side="right" className="gap-0 bg-background p-0 sm:max-w-[420px]">
          <SheetHeader className="page-gutter border-b py-3">
            <SheetTitle className="text-sm">输入框能做什么</SheetTitle>
          </SheetHeader>
          <BoxHelp />
        </SheetContent>
      </Sheet>

      <div
        ref={setContent}
        data-on-image={onImage}
        className="relative flex min-h-0 min-w-0 flex-1 transition-[padding] duration-250 ease-out motion-reduce:transition-none"
      >
        <Home
          platforms={platforms}
          favicons={state.favicons}
          draft={draft}
          context={prefs.box.tabs ? api.context : undefined}
          recent={wantHistory ? api.recentHistory : undefined}
          zen={zen || !!round}
          siteRow={prefs.siteRow}
          pins={rowOn('sites') ? visibleSites(prefs.customSites, prefs.hiddenSites) : []}
          tools={!zen && prefs.aiTools ? { reader: prefs.box.tabs ? api : undefined } : undefined}
          layout={prefs.layout}
          web={{
            open: api.open,
            search: api.search,
            switchTab: (id) => void api.switchTab(id),
            suggest: async () => ({
              tabs: prefs.box.tabs ? await api.openTabs() : [],
              sites: prefs.box.sites ? [...prefs.customSites, ...(await api.topSites())] : [],
              hidden: prefs.hiddenSites,
            }),
            places: wantBookmarks || wantHistory ? (text) => places(text) : undefined,
            suggestions: prefs.box.engine ? api.suggestions : undefined,
            readings: api.readings,
            sources: () => api.searchSources(),
            command: runCommand,
            picks: wantLearn ? api.boxPicks : undefined,
            pick: wantLearn ? (text, url) => void api.pickRow(text, url) : undefined,
          }}
          onStart={(platforms, text, extras) => void send({ platforms, text, ...extras })}
          onAtmosphere={handleAtmosphere}
          header={
            !round && (
              <>
                {zen ? (
                  <StageClock zen prefs={prefs.clock} toggle={() => setZen(false)} />
                ) : (
                  prefs.widgets.clock && <StageMasthead atmosphere={atmosphere} />
                )}
                {prefs.dayLine && <DayLine onImage={onImage} />}
              </>
            )
          }
          footer={
            <div className="flex flex-col items-center">
              {/* A platform whose page would not take the question: named
                  here, since its own window is the one in front. */}
              {round && <ReplyStage key={round.roundId} api={api} id={round.roundId} question={round.text.split('## 用户问题\n').at(-1)!} asked={round.platforms}
                platforms={platforms} close={() => setRound(undefined)}
                compare={id => void send({ ...round, platforms: [...round.platforms, id] })}/>}
              {panelFailures.length > 0 && (
                <p role="alert" className="my-2 rounded-md bg-glass-strong px-3 py-2 text-sm text-destructive">
                  {panelFailures
                    .map((f) => `${platforms.find((p) => p.id === f.platform)?.name ?? f.platform}：${f.error}`)
                    .join('；')}
                </p>
              )}
            </div>
          }
          drawer={tilesOn && <Boundary name="sites"><Sites api={api} store={store} onImage={false}/></Boundary>}
          bookmarks={rowOn('bookmarks') && prefs.bookmarks !== 'off' && <Boundary name="bookmarks"><Bookmarks api={api} store={store}/></Boundary>}
          commandOpen={overlay}
          closeCommand={() => setOverlay(false)}
        />
      </div>
    </div>
  )
}
