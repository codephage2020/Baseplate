import { ChevronRight, Folder } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import type { BookmarksView, BookmarkNode, NewTabApi } from '../../shared/newtab'
import { cn } from '@/lib/utils'
import { barEntries, gridEntries, openable, BOOKMARK_LIMIT } from './bookmarks-model'
import { Favicon } from './Favicon'
import type { NewTabStore } from './store'

/** A bar chip: quiet words and the page's icon, nothing at rest — the glass
 *  pill every chip wears shows only under the pointer, as the sites' tiles. */
const chip =
  'inline-flex max-w-[200px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-muted-foreground transition-[transform,background-color,color] duration-250 ease-spring hover:-translate-y-0.5 hover:bg-glass hover:text-foreground active:scale-95'

/**
 * The new tab's bookmarks: a bar of the first level under the box (a folder
 * opens its pages in place), or a grid of plates. Which view, Settings →
 * 新标签页; whether the row shows at all is the rows' switch, so the tree is
 * only read while both are for it.
 */
export function Bookmarks({
  api,
  store,
}: {
  api: NewTabApi
  store: NewTabStore
}) {
  const view = useStore(store, (s) => s.prefs.bookmarks)
  const rowOn = useStore(store, (s) => s.prefs.rows.find((row) => row.id === 'bookmarks')?.on ?? false)
  const [tree, setTree] = useState<BookmarkNode[] | null>(null)
  const want = view !== 'off' && rowOn
  useEffect(() => {
    if (!want) return
    void api.bookmarkTree().then(setTree, () => setTree([]))
  }, [api, want])
  if (!want || !tree) return null
  return view === 'bar' ? <Bar tree={tree} /> : <Grid tree={tree} />
}

/** The bar: the first level, a folder opening its pages under itself. */
function Bar({ tree }: { tree: BookmarkNode[] }) {
  const entries = barEntries(tree)
  const [open, setOpen] = useState<string | null>(null)
  if (entries.length === 0) return null
  return (
    <nav aria-label="书签" className="mx-auto mt-6 flex max-w-[min(94vw,880px)] flex-wrap items-center justify-center gap-2 text-xs">
      {entries.map((node) =>
        node.url ? (
          <a key={node.id} href={node.url} title={node.title} className={chip}>
            <Favicon url={node.url} size={14} className="size-3.5 rounded-full" />
            <span className="truncate">{node.title}</span>
          </a>
        ) : (
          <div key={node.id} className="relative">
            <button type="button" aria-expanded={open === node.id} className={chip} onClick={() => setOpen(open === node.id ? null : node.id)}>
              <Folder className="size-3.5" />
              <span className="truncate">{node.title || '文件夹'}</span>
              <ChevronRight className={cn('size-3 transition-transform duration-250 ease-out', open === node.id && 'rotate-90')} />
            </button>
            {open === node.id && (
              // In place: under the folder, not over the page.
              <div
                className="mt-1 flex w-[220px] flex-col gap-0.5 rounded-md border border-glass-border bg-glass-strong p-1.5 text-left shadow-float"
                role="group"
                aria-label={node.title || '文件夹'}
              >
                {openable(node.children).map((child) =>
                  child.url ? (
                    <a key={child.id} href={child.url} title={child.title} className="is-hoverable flex items-center gap-1.5 truncate rounded-sm px-1.5 py-1 text-foreground">
                      <Favicon url={child.url} size={14} className="size-3.5 rounded-full" />
                      <span className="truncate">{child.title}</span>
                    </a>
                  ) : (
                    <FolderBranch key={child.id} node={child} depth={1} />
                  ),
                )}
              </div>
            )}
          </div>
        ),
      )}
    </nav>
  )
}

/** A folder inside an opened one: another line that opens itself. */
function FolderBranch({ node, depth }: { node: BookmarkNode; depth: number }) {
  const [open, setOpen] = useState(false)
  if (depth > 3) return null
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        className="is-hoverable flex w-full items-center gap-1 truncate rounded-sm px-1.5 py-1 text-left text-foreground"
        onClick={() => setOpen(!open)}
      >
        <Folder className="size-3 shrink-0" />
        <span className="truncate">{node.title || '文件夹'}</span>
      </button>
      {open && (
        <div className="ml-3 flex flex-col gap-0.5 border-l pl-1.5">
          {openable(node.children).map((child) =>
            child.url ? (
              <a key={child.id} href={child.url} title={child.title} className="is-hoverable flex items-center gap-1.5 truncate rounded-sm px-1.5 py-1 text-foreground">
                <Favicon url={child.url} size={14} className="size-3.5 rounded-full" />
                <span className="truncate">{child.title}</span>
              </a>
            ) : (
              <FolderBranch key={child.id} node={child} depth={depth + 1} />
            ),
          )}
        </div>
      )}
    </div>
  )
}

/** The grid: plates of the pages, folders among them, each opening its own. */
function Grid({ tree }: { tree: BookmarkNode[] }) {
  const pages = tree.flatMap((node) => gridEntries(node)).slice(0, BOOKMARK_LIMIT)
  if (pages.length === 0) return null
  return (
    <nav aria-label="书签" className="mx-auto mt-6 grid max-w-[min(94vw,880px)] grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
      {pages.map((page) => {
        if (!page.url) return null
        return (
          <a
            key={page.id}
            href={page.url}
            title={page.title}
            className="flex min-w-0 items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-semibold text-muted-foreground transition-[transform,background-color,color] duration-250 ease-spring hover:-translate-y-0.5 hover:bg-glass hover:text-foreground active:scale-95"
          >
            <Favicon url={page.url} size={14} className="size-3.5 rounded-full" />
            <span className="truncate">{page.title}</span>
          </a>
        )
      })}
    </nav>
  )
}
