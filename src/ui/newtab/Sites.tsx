import { bundledSiteIcon, monogram } from './AmbientDock'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Plus, X } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { SITE_RADII, SITE_SIZES, DEFAULT_SITES, type NewTabApi, type SiteRow, type Site } from '../../shared/newtab'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { AddSite } from './AddSite'
import { Favicon } from './Favicon'
import { reorderSites } from './sites-order'
import type { NewTabStore } from './store'

/** How long the row that was undone stays offered. */
const UNDO_MS = 6_000

/**
 * The rows under the box: 常用网址 (the ones the user added first, in the
 * order they put them, dragged; then the built-in list) and 历史网址 (the
 * browser's newest pages, one tile a site). A tile taken off the row can
 * be put back from the row itself, for a few seconds. Which rows show, and in
 * what order, is Settings → 新标签页; how many show, in how many columns and
 * how large is there too.
 */
export function Sites({ api, store, onImage }: { api: NewTabApi; store: NewTabStore; onImage: boolean }) {
  const hidden = useStore(store, (s) => s.prefs.hiddenSites)
  const custom = useStore(store, (s) => s.prefs.customSites)
  const row = useStore(store, (s) => s.prefs.siteRow)
  const rows = useStore(store, (s) => s.prefs.rows)
  const update = store.getState().update
  const [recent, setRecent] = useState<Site[] | null>(null)
  const [adding, setAdding] = useState(false)
  // The tiles just taken off, in turn, and where each stood among the user's own, for the row's own undo.
  const [undone, setUndone] = useState<{ site: Site; custom: boolean; at: number }[]>([])
  useEffect(() => {
    void api.recentHistory().then(setRecent, () => setRecent([]))
  }, [api])
  useEffect(() => {
    if (!undone.length) return
    const timer = setTimeout(() => setUndone([]), UNDO_MS)
    return () => clearTimeout(timer)
  }, [undone])

  // Everything the row may show, in the order it shows it: the user's own (as
  // they arranged them), then the built-in ones they have not hidden or added.
  const customUrls = new Set(custom.map((site) => site.url))
  const ranked = DEFAULT_SITES.filter((site) => !hidden.includes(site.url) && !customUrls.has(site.url))
  const all = [...custom, ...ranked]

  /** A drag either rearranges the user's own sites or takes one of the built-in ones into them. */
  const reorder = (from: Site, to: Site) => void update({ customSites: reorderSites(custom, from, to) })

  const takeOff = (site: Site, mine: boolean) => {
    // Taken off while another is offered back: both are.
    setUndone((before) => [...before, { site, custom: mine, at: custom.findIndex((s) => s.url === site.url) }])
    if (mine) void update({ customSites: custom.filter((s) => s.url !== site.url) })
    else void update({ hiddenSites: [...hidden, site.url] })
  }

  /** The last taken off first, so each goes back to where it stood. */
  const putBack = () => {
    let mine = custom
    for (const u of undone.toReversed()) if (u.custom) mine = mine.toSpliced(Math.min(u.at, mine.length), 0, u.site)
    const shownAgain = new Set(undone.filter((u) => !u.custom).map((u) => u.site.url))
    void update({ customSites: mine, hiddenSites: hidden.filter((url) => !shownAgain.has(url)) })
    setUndone([])
  }

  const size = SITE_SIZES.find((option) => option.id === row.size) ?? SITE_SIZES[1]
  const on = (id: string) => rows.find((r) => r.id === id)?.on ?? false
  const historyOn = on('history')

  return (
    <div className="sites-dock @container mx-auto mt-7 flex w-full max-w-[880px] flex-col items-center gap-2">
      {on('sites') && (
        <Tiles
          aria="常用网站"
          sites={all.slice(0, row.count)}
          size={size}
          columns={row.columns}
          radius={row.radius}
          showNames={row.showNames}
          api={api}
          onImage={onImage}
          onReorder={reorder}
          onRemove={takeOff}
          mineOf={(site) => customUrls.has(site.url)}
          adding={
            <Popover open={adding} onOpenChange={setAdding}>
              <PopoverTrigger
                render={
                  <button
                    className={cn(
                      'col-span-full mx-auto inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs',
                      'transition-[transform,background-color,color] duration-250 ease-spring',
                      'hover:-translate-y-1 hover:scale-[1.04] hover:bg-glass active:scale-95',
                      onImage ? 'text-over-dim' : 'text-muted-foreground hover:text-foreground',
                    )}
                    title="添加一个常用网站"
                    aria-label="添加常用网站"
                  />
                }
              >
                <Plus className="size-4" />
                {row.showNames && <span data-over-water="">添加网站</span>}
              </PopoverTrigger>
              <PopoverContent align="center" className="w-[320px]">
                <AddSite
                  added={custom}
                  onAdd={(site) => {
                    void update({ customSites: [...custom, site] })
                    setAdding(false)
                  }}
                />
              </PopoverContent>
            </Popover>
          }
        />
      )}
      {historyOn && <HistoryTiles recent={recent} hidden={hidden} onImage={onImage} />}
      {/* A tile taken off can come back: it is the only undo there is for a mis-click. */}
      {undone.length > 0 && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status" aria-label="已移除">
          已移除 {undone.map((u) => u.site.title).join('、')}
          <Button variant="ghost" size="sm" onClick={putBack}>
            撤销
          </Button>
        </p>
      )}
    </div>
  )
}

/** A drag that ends still sends the browser's click: this far from where the
 *  pointer went down, a click is a drag coming back up, not a visit. The
 *  number is the PointerSensor's activation distance below. */
const DRAG_CLICK_PX = 5

/** A grid of tiles, dragged past one another (the sites' own row). */
function Tiles(props: {
  aria: string
  sites: Site[]
  size: (typeof SITE_SIZES)[number]
  columns: number
  radius: SiteRow['radius']
  showNames: boolean
  api: NewTabApi
  onImage: boolean
  onReorder(from: Site, to: Site): void
  onRemove(site: Site, mine: boolean): void
  /** Whether a tile is one the user added (a taken-off one is deleted, not hidden). */
  mineOf(site: Site): boolean
  adding?: React.ReactNode
}) {
  const { aria, sites, size, columns, radius, showNames, api, onImage, onReorder, onRemove, mineOf, adding } = props
  // dnd-kit stops the click that ends a drag it took, but only with
  // stopPropagation — and it stops it at the document, before React or the
  // tile's own capture handler ever see it, while the link's default (opening
  // the site) still runs, because nothing cancels the event. So the row keeps
  // its own score, on the document itself where dnd-kit listens: a click far
  // from where its pointer went down is a drag coming back up, not a visit.
  // (stopPropagation does not stop the other listeners of the same node, so
  // dnd-kit's own capture listener is no obstacle.)
  const down = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => {
    const wasDown = (e: PointerEvent) => {
      if (e.button === 0) down.current = { x: e.clientX, y: e.clientY }
    }
    const refuse = (e: MouseEvent) => {
      // Enter on the focused tile synthesizes a click with detail 0 and no
      // pointer behind it: never a drag coming back up, and never the click
      // that owns the pending pointerdown (the next real press does).
      if (e.detail === 0) return
      const from = down.current
      down.current = null
      if (!from) return
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > DRAG_CLICK_PX) e.preventDefault()
    }
    document.addEventListener('pointerdown', wasDown, { capture: true })
    document.addEventListener('click', refuse, { capture: true })
    return () => {
      document.removeEventListener('pointerdown', wasDown, { capture: true })
      document.removeEventListener('click', refuse, { capture: true })
    }
  }, [])
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_CLICK_PX } }),
    // Enter follows the link, as on any page; Space picks a tile up to move it with the arrows.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter', 'Tab'] },
    }),
  )
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = sites.find((site) => site.url === active.id)
    const to = sites.find((site) => site.url === over.id)
    if (from && to) onReorder(from, to)
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={sites.map((site) => site.url)} strategy={rectSortingStrategy}>
        <nav
          aria-label={aria}
          className="site-grid grid w-full justify-center gap-x-2 gap-y-1"
          data-columns={columns}
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, ${Math.max(76, size.tile + 52)}px))` }}
        >
          {sites.map((site, index) => (
            <SortableTile
              key={site.url}
              site={site}
              mine={mineOf(site)}
              api={api}
              onImage={onImage}
              size={size}
              radius={radius}
              showName={showNames}
              /** Where the tile stands in the row: the entrance staggers by it. */
              index={index}
              onRemove={() => onRemove(site, mineOf(site))}
            />
          ))}
          {adding}
        </nav>
      </SortableContext>
    </DndContext>
  )
}

/** The history row: the newest pages, one pill a site, no dragging, no add.
 *  As the tiles above: nothing at rest but the icon and the word, a quiet
 *  glass only under the pointer. */
function HistoryTiles({ recent, hidden, onImage }: { recent: Site[] | null; hidden: string[]; onImage: boolean }) {
  const sites = (recent ?? []).filter((site) => !hidden.includes(site.url))
  if (!recent) return null
  if (sites.length === 0) return null
  return (
    <nav aria-label="历史网址" className="flex max-w-full flex-wrap items-center justify-center gap-1">
      {sites.map((site) => (
        <a
          key={site.url}
          href={site.url}
          aria-label={site.title}
          title={site.title}
          className={cn(
            'flex min-w-0 max-w-[200px] items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs',
            'transition-[transform,background-color,color] duration-250 ease-spring',
            'hover:-translate-y-0.5 hover:bg-glass active:scale-95',
            onImage ? 'text-over' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Favicon url={site.url} size={16} />
          <span data-over-water="" className={cn('min-w-0 truncate', onImage && '[text-shadow:0_1px_6px_var(--color-over-shade)]')}>
            {site.title}
          </span>
        </a>
      ))}
    </nav>
  )
}

/** The corner a tile's icon ground carries, by the row's radius setting. */
const RADIUS_CLASS: Record<SiteRow['radius'], string> = { sharp: 'rounded-sm', soft: 'rounded-md', round: 'rounded-full' }

/** The icon's ground: crisp shipped site icon, cached favicon, or monogram fallback. */
function IconGround({ site, size, radius }: { site: Site; size: (typeof SITE_SIZES)[number]; radius: SiteRow['radius']; onImage: boolean }) {
  const [broken, setBroken] = useState(false)
  const key = bundledSiteIcon(site.url)
  return (
    <span
      aria-hidden="true"
      data-has-img={key && !broken ? 'true' : undefined}
      className={cn('site-icon-plate grid shrink-0 place-items-center overflow-hidden bg-(--wash) font-mono text-xs font-bold', RADIUS_CLASS[radius])}
      style={{ width: size.tile, height: size.tile }}
    >
      {key && !broken ? (
        <img
          src={`/sites/${key}.png`}
          alt=""
          width={size.icon}
          height={size.icon}
          draggable={false}
          className="object-contain"
          style={{ width: size.icon, height: size.icon }}
          onError={() => setBroken(true)}
        />
      ) : (
        monogram(site.title)
      )}
    </span>
  )
}

function SortableTile(props: {
  site: Site
  mine: boolean
  api: NewTabApi
  onImage: boolean
  size: (typeof SITE_SIZES)[number]
  radius: SiteRow['radius']
  /** Where the tile stands in the row: the entrance staggers by it. */
  index: number
  showName: boolean
  onRemove(): void
}) {
  const { site, mine, api, onImage, size, radius, index, showName, onRemove } = props
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: site.url })
  const still = useReducedMotion()
  // The tile stays a link to a screen reader, not a "sortable" button.
  const { role: _role, 'aria-roledescription': _description, ...dragAttributes } = attributes
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('group relative min-w-0', isDragging && 'z-10 opacity-80')}
    >
      {/* The pop-in is motion's, on a wrapper: dnd-kit owns this node's transform. */}
      <motion.div
        initial={still ? false : { opacity: 0, y: 14, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={still ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 24, delay: index * 0.03 }}
      >
        {/* A real link: middle-click and ⌘-click open it in a new tab as usual.
            Dragging starts from the tile too, but a click (or Enter) still opens —
            never the click that ends a drag (that one the row itself refuses).
            The tile wears no frame of its own: the icon's ground is the surface,
            and a quiet glass shows only under the pointer. */}
        <a
          href={site.url}
          aria-label={site.title}
          title={site.title}
          className={cn(
            'flex flex-col items-center gap-2 rounded-md px-1.5 pt-3 pb-2.5 text-xs',
            'transition-[transform,background-color] duration-250 ease-spring',
            'hover:-translate-y-1 hover:scale-[1.04] hover:bg-glass active:scale-95',
          )}
          onDragStart={(e) => {
            // The browser's own link drag would take the gesture from dnd-kit
            // and still open the page: this row drags with dnd-kit only.
            e.preventDefault()
          }}
          {...dragAttributes}
          {...listeners}
        >
          <IconGround site={site} size={size} radius={radius} onImage={onImage} />
          {showName && (
            <span data-over-water="" className={cn('w-full truncate text-center font-semibold', onImage ? 'text-over [text-shadow:0_1px_6px_var(--color-over-shade)]' : 'text-muted-foreground')}>
              {site.title}
              <small className="block truncate font-mono text-2xs font-normal opacity-50">{URL.parse(site.url)?.hostname}</small>
            </span>
          )}
        </a>
      </motion.div>
      <button
        // Faded, not gone, until the tile is hovered or focused: Tab reaches it.
        className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full border border-glass-border bg-glass-strong text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-foreground"
        title={mine ? `删掉 ${site.title}` : `不再显示 ${site.title}`}
        aria-label={mine ? `删掉 ${site.title}` : `不再显示 ${site.title}`}
        onClick={onRemove}
      >
        <X className="size-3" />
      </button>
    </div>
  )
}
