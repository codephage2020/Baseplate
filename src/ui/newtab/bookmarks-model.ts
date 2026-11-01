// Bookmarks on the new tab: a bar of the first level under the box, or a grid
// of the pages that matter. Folders open in place. The data is the browser's
// tree (window.newtab.bookmarkTree); this decides what is shown and how many.

import type { BookmarkNode } from '../../shared/newtab'
import type { BookmarksView } from '../../shared/newtab'

/**
 * The pages a bar shows: the first level of the tree, in order, folders kept
 * as folders. A bar narrower than its levels shows the first `limit` entries.
 */
export function barEntries(tree: readonly BookmarkNode[], limit = 24): BookmarkNode[] {
  const level: BookmarkNode[] = []
  for (const node of tree) {
    if (node.url) level.push(node)
    else if (node.children?.length) level.push(node)
  }
  return level.slice(0, limit)
}

/** The pages a grid shows: everything a grid can reach, one row each, folders as their own plate. */
export function gridEntries(node: BookmarkNode, out: BookmarkNode[] = [], depth = 0): BookmarkNode[] {
  if (depth > 6) return out
  if (node.url) {
    out.push(node)
    return out
  }
  for (const child of node.children ?? []) gridEntries(child, out, depth + 1)
  return out
}

/**
 * A folder's children that a tab can open: pages, and folders that hold any.
 * Used by the grid, where a folder opens in place and its empty branches are
 * not shown.
 */
export function openable(children: readonly BookmarkNode[] = []): BookmarkNode[] {
  return children.filter((child) => (child.url ? true : gridEntries(child).length > 0))
}

/** How many bookmarks a view may read before the row stops looking: a grid of hundreds is not a new tab. */
export const BOOKMARK_LIMIT = 120

/** Whether a bookmark view is drawn at all, and so whether the tree is read. */
export function wantsBookmarks(view: BookmarksView): boolean {
  return view !== 'off'
}
