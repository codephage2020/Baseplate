import { motion, useReducedMotion } from 'motion/react'
import { Image, Settings, Layers, Mountain, Moon, Sun, Keyboard, Maximize, Minimize } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Boundary, Crashed } from '../Boundary'
import { Kbd } from '../Kbd'
import type { ShellStore } from '../store'
import { SettingsContent } from '../SettingsView'
import type { PanelFailure } from '../../shared/ipc'
import { applyTheme } from '../../shared/appearance'
import { isLayoutId, OCEAN_SCALES, BLOB_PALETTES } from '../../shared/newtab'
import { COMMANDS, type BoxCommand } from '../../shared/commands'
import { withMod } from '../../shared/keys'
import { BUILTIN_SOURCES } from '../../shared/search-scopes'
import { useResolvedTheme } from './useTheme'
import { AsciiOcean } from '../vendor/ascii-sharks/react'
import type { KeepOut } from '../vendor/ascii-sharks/world'
import { AsciiMarks } from './AsciiMarks'
import { AsciiSiteMark } from './AsciiSiteMark'
import { BlobBackdrop } from './BlobBackdrop'
import { Clock } from './Clock'
import { useNewTab } from './context'
import { Bookmarks } from './Bookmarks'
import { Sites } from './Sites'
import { EdgeSidebar } from './EdgeSidebar'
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
        …… 全部在设置 → 新标签页里，也可以加自己的。只找浏览器自己的东西用 bm（书签）、hist（历史记录）、tabs（标签页）。
      </p>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">回车问 AI，{withMod('回车')} 用浏览器搜索网页，↓ 选一行。</p>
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
  // The room the settings column takes from the page, as it slides in and out.
  const [settingsRoom, setSettingsRoom] = useState<number | null>(null)
  const [zen, setZen] = useState(false)
  const [help, setHelp] = useState(false)
  // Platforms whose own page would not take the question asked of several:
  // their windows are in front, so this waits under the box for the way back.
  const [panelFailures, setPanelFailures] = useState<PanelFailure[]>([])
  const still = useReducedMotion()
  // A question carried in from the browser's own bar or a page's command bar:
  // the new tab opens with it in the box, one Enter away.
  const [draft] = useState(() => new URLSearchParams(location.search).get('ask') ?? '')
  const runCommand = (command: BoxCommand, argument: string) => {
    if (command.id === 'settings') return setSettings(true)
    if (command.id === 'help') return setHelp(true)
    if (command.id === 'layout' && isLayoutId(argument)) return void store.getState().update({ layout: argument })
    setSettings(true)
  }

  // Where the platforms' marks are drawn over the water, for it to swim
  // around: either side of the clock, or over the box with no clock. `text`
  // holds whatever text the page draws over the water too (below).
  const [drawnAreas] = useState(() => {
    const left = { current: [] as KeepOut[] }
    const right = { current: [] as KeepOut[] }
    const over = { current: [] as KeepOut[] }
    const text = { current: [] as KeepOut[] }
    return {
      left,
      right,
      over,
      text,
      all: {
        get current() {
          return [...left.current, ...right.current, ...over.current, ...text.current]
        },
      },
    }
  })
  // Text the water would otherwise be drawn under, marked `data-over-water`
  // (the time, the greeting, the box's hint, the sites' names): its tiles are
  // opaque, and a shark passing under a line takes it under 4.5:1 while it
  // is there. Measured here, in one place, so nothing has to be threaded
  // through Home or Sites; again when the page lays itself out anew (sites
  // arrive late, a widget is turned off, the window changes size).
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!content || prefs.backdrop !== 'ocean') return
    const measure = () => {
      // Room for a body: a shark is steered by its snout, so a line only as
      // tall as its glyphs is one its flank can still sweep.
      drawnAreas.text.current = [...content.querySelectorAll<HTMLElement>('[data-over-water]')]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 1 && r.height > 1)
        .map((r) => ({ x: r.left - ROOM, y: r.top - ROOM, w: r.width + ROOM * 2, h: r.height + ROOM * 2 }))
    }
    measure()
    const layout = new ResizeObserver(measure)
    layout.observe(content)
    const changes = new MutationObserver(measure)
    changes.observe(content, { subtree: true, childList: true, characterData: true })
    window.addEventListener('resize', measure)
    return () => {
      layout.disconnect()
      changes.disconnect()
      window.removeEventListener('resize', measure)
      drawnAreas.text.current = []
    }
  }, [content, drawnAreas, prefs.backdrop])
  // Bing's picture of the day, or a link's: fetched once (Bing once a day) and
  // shown as the backdrop, without holding the first paint for it.
  useEffect(() => {
    if (prefs.backdrop !== 'picture') return
    if (prefs.picture.source === 'upload' || prefs.picture.source === 'library') return
    void store.getState().refreshPicture()
  }, [prefs.backdrop, prefs.picture.source, prefs.picture.link, store])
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
  // The platforms being asked, as ASCII like the water's: inverted with it in
  // a light theme. The water swims around them.
  const invertMarks = resolvedTheme === 'light' && !picture
  // The tiles under the box: the sites' row and the history's are one
  // component's (a tile each), on when either is; the bookmarks keep their
  // own view beside them.
  const rowOn = (id: string) => prefs.rows.find((row) => row.id === id)?.on ?? false
  const tilesOn = rowOn('sites') || rowOn('history')

  // The settings column sits outside the page's right edge before it slides
  // in; clipping the root keeps it from widening the document, which would
  // otherwise show a horizontal scrollbar for the length of the slide.
  // The room the column takes is the top bar's and the footer's too, so it
  // never covers them.
  const roomStyle = settingsRoom ? { paddingRight: settingsRoom } : undefined
  return (
    <div data-zen={zen} data-backdrop={prefs.backdrop} data-theme-mode={resolvedTheme} className="new-tab relative flex h-full flex-col overflow-hidden bg-background">
      {alpine ? (
        <div aria-hidden className="mountain-view absolute inset-0">
          <img src={resolvedTheme === 'dark' ? '/alpine-night.webp' : '/alpine.webp'} alt="" fetchPriority="high" className="size-full object-cover" />
        </div>
      ) : prefs.backdrop === 'blobs' ? (
        <Boundary name="backdrop">
          <BlobBackdrop palette={prefs.blobPalette} dark={resolvedTheme === 'dark'} />
        </Boundary>
      ) : (
        prefs.backdrop !== 'plain' && (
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
                  keepOut={drawnAreas.all}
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

      <header
        className="relative z-10 flex items-center justify-between gap-3 px-6 pt-5 transition-[padding] duration-250 ease-out motion-reduce:transition-none"
        style={roomStyle}
      >
        <span className="brand-lockup flex items-center gap-2 font-semibold tracking-tight" data-over-water="">
          <Layers className="size-6" strokeWidth={2.3} /> Baseplate
        </span>
        <div className="sky-buttons flex gap-2">
          <button type="button" title={zen ? '退出专注' : '专注模式'} aria-pressed={zen} onClick={() => setZen(!zen)}>
            {zen ? <Minimize /> : <Maximize />}
          </button>
          <button type="button" title={resolvedTheme === 'dark' ? '浅色模式' : '深色模式'}
            onClick={() => void store.getState().update({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' })}>
            {resolvedTheme === 'dark' ? <Sun /> : <Moon />}
          </button>
          <button type="button" title={alpine ? '切换为光斑' : '切换为山湖'}
            onClick={() => void store.getState().update({ backdrop: alpine ? 'blobs' : 'alpine' })}>
            {alpine ? <Image /> : <Mountain />}
          </button>
          {prefs.backdrop === 'blobs' && (
            <button
              type="button"
              title="切换背景氛围"
              aria-label="切换背景氛围"
              onClick={() => void store.getState().update({ blobPalette: (prefs.blobPalette + 1) % BLOB_PALETTES.length })}
            >
              <Image className="size-4" />
            </button>
          )}
          <button
            type="button"
            title="设置"
            aria-label="设置"
            onClick={() => setSettings(true)}
          >
            <Settings className="size-4" />
          </button>
        </div>
      </header>

      {/* Settings: a column on the right, opened by the top bar's settings
          button (and the /settings command), its width dragged, with the new
          tab still drawn beside it — a change shows as it is made. */}
      <EdgeSidebar
        open={settings}
        onOpenChange={setSettings}
        width={prefs.sidebarWidth}
        onWidth={(px) => void store.getState().update({ sidebarWidth: px })}
        onRoom={setSettingsRoom}
        title="设置"
      >
        <Boundary name="settings" fallback={(error) => <Crashed error={error} className="flex-1" />}>
          <SettingsContent platforms={state.platforms} favicons={state.favicons} />
        </Boundary>
      </EdgeSidebar>

      {/* "/help": what the box can do besides ask, on the page itself. */}
      <Sheet open={help} onOpenChange={setHelp}>
        <SheetContent side="right" className="gap-0 bg-background p-0 sm:max-w-[420px]">
          <SheetHeader className="page-gutter border-b py-3">
            <SheetTitle className="text-sm">输入框能做什么</SheetTitle>
          </SheetHeader>
          <BoxHelp />
        </SheetContent>
      </Sheet>

      {/* The page itself: the box (Home owns its arrangement), so nothing here
          forces a display on it. The room the settings column takes comes and
          goes with it, one slide at a time. */}
      <div
        ref={setContent}
        data-on-image={onImage}
        className="relative flex min-h-0 min-w-0 flex-1 transition-[padding] duration-250 ease-out motion-reduce:transition-none"
        style={roomStyle}
      >
        <Home
          platforms={platforms}
          favicons={state.favicons}
          draft={draft}
          context={prefs.box.tabs ? api.context : undefined}
          recent={wantHistory ? api.recentHistory : undefined}
          pins={!zen && rowOn('sites') ? prefs.customSites : []}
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
          // One platform with a site is answered on that site's own page, in
          // front; several open a tiled window each, its new chat typed and
          // sent there. Nothing of it is rendered or kept here.
          onStart={(asked, text, extras) => {
            setPanelFailures([])
            if (asked.length > 1) {
              void api
                .askInPanels({ platforms: asked, text, ...extras })
                .then((failed) => setPanelFailures(failed))
                .catch((err: unknown) =>
                  setPanelFailures(asked.map((platform) => ({ platform, error: err instanceof Error ? err.message : String(err) }))),
                )
              return
            }
            // One platform: its own page comes to the front and the question
            // is typed and sent there. A page that will not take it says so.
            void api.askInSite({ platforms: asked, text, ...extras }).catch(() => false).then((onSite) => {
              if (!onSite) setPanelFailures([{ platform: asked[0], error: '没能在这个平台的页面上提问' }])
            })
          }}
          // The marks sit on the time's row, either side of it: the first
          // chosen on its right, the next on its left, and so on outward —
          // joined, when the box is aimed at a site or engine, by that
          // target's own mark, made in the page from its shipped icon.
          header={
            prefs.widgets.clock
              ? (chosen, site) => (
                  <motion.div
                    initial={still ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, ease: 'easeOut' }}
                  >
                    <Boundary name="clock">
                      <Clock
                        onImage={onImage && !alpine}
                        scenic={alpine}
                        prefs={prefs.clock}
                        line={prefs.dayLine}
                        left={!alpine && (
                          <AsciiMarks
                            ids={chosen.filter((_, i) => i % 2 === 1)}
                            invert={invertMarks}
                            keepOut={drawnAreas.left}
                            className="font-mono"
                          />
                        )}
                        right={alpine ? null : (
                          // The box's aim leads here: aimed at a site or
                          // engine, its mark alone; aimed at the platforms,
                          // theirs. One thing on the water's right at a time.
                          site ? (
                            <div className="inline-block w-[5ch] align-bottom">
                              <AsciiSiteMark faviconUrl={site.icon} seedKey={site.key} />
                            </div>
                          ) : (
                            <AsciiMarks
                              ids={chosen.filter((_, i) => i % 2 === 0)}
                              invert={invertMarks}
                              keepOut={drawnAreas.right}
                              align="start"
                              className="font-mono"
                            />
                          )
                        )}
                      />
                    </Boundary>
                  </motion.div>
                )
              : undefined
          }
          footer={
            <div className="flex flex-col items-center">
              {/* A platform whose page would not take the question: named
                  here, since its own window is the one in front. */}
              {panelFailures.length > 0 && (
                <p role="alert" className="my-2 rounded-md bg-glass-strong px-3 py-2 text-sm text-destructive">
                  {panelFailures
                    .map((f) => `${platforms.find((p) => p.id === f.platform)?.name ?? f.platform}：${f.error}`)
                    .join('；')}
                </p>
              )}
            </div>
          }
          drawer={!zen && <div className="flex w-full flex-col items-center">
              {/* The things under the box, in the order Settings put them: a
                  row turned off is not drawn and its source not read. */}
              {prefs.rows.map((row) => {
                if (!row.on) return null
                if (row.id === 'bookmarks')
                  return (
                    <Boundary key={row.id} name={row.id}>
                      <Bookmarks api={api} store={store} />
                    </Boundary>
                  )
                if (row.id === 'sites' || (row.id === 'history' && !rowOn('sites')))
                  return tilesOn ? (
                    <Boundary key={row.id} name={row.id}>
                      <Sites api={api} store={store} onImage={false} />
                    </Boundary>
                  ) : null
                // history: drawn by Sites, which is already out when it is on.
                return null
              })}
            </div>
          }
          // With no clock to sit beside, the marks go over the box's right
          // end: the platforms' own traced ones, and a site's or engine's mark
          // made in the page from its shipped icon.
          aboveBox={alpine ? undefined : (chosen, site) => (
            <Boundary name="marks">
              {site ? (
                <div className="mb-2">
                  <AsciiSiteMark faviconUrl={site.icon} seedKey={site.key} />
                </div>
              ) : (
                <AsciiMarks ids={chosen} invert={invertMarks} keepOut={drawnAreas.over} className="mb-2 font-mono" />
              )}
            </Boundary>
          )}
        />
      </div>

      <footer className="relative flex items-center justify-between px-6 pb-4 text-xs" style={roomStyle}>
        <button className="flex items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-over-fill" onClick={() => setHelp(true)}>
          <Keyboard className="size-4" /> 快捷键
        </button>
        <span className="hidden items-center gap-4 sm:flex">
          <span><Kbd>Alt ↓</Kbd> 抽屉</span>
          <span><Kbd>@</Kbd> 引用或切换</span>
          <span><Kbd>⇧ Enter</Kbd> 换行</span>
          <span><Kbd>{withMod('Enter')}</Kbd> 搜索</span>
        </span>
      </footer>
    </div>
  )
}
