// Where the platform panels go. One window per platform, tiled over the
// screen the question came from: real pages in real windows, so a site
// behaves as it does in a tab of its own.

/** A screen's work area (or a window's place), in DIP: what `chrome.system.display` and `chrome.windows` report. */
export interface Area {
  left: number
  top: number
  width: number
  height: number
}

/** How many panels share a row: up to three stand in one, more make a grid two deep. */
export function columnsOf(count: number): number {
  if (count <= 0) return 0
  return count <= 3 ? count : Math.ceil(count / 2)
}

/**
 * The bounds of `count` panels over `area`, in reading order (left to right,
 * then the next row). Every panel is whole pixels and together they cover
 * the area: the edges are rounded once and a panel's size is the distance to
 * the next edge, so no gap or overlap is left between neighbours.
 */
export function tile(count: number, area: Area): Area[] {
  if (count <= 0) return []
  const columns = columnsOf(count)
  const rows = Math.ceil(count / columns)
  const edgeLeft = (column: number) => area.left + Math.round((area.width * column) / columns)
  const edgeTop = (row: number) => area.top + Math.round((area.height * row) / rows)
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns)
    const column = index % columns
    const left = edgeLeft(column)
    const top = edgeTop(row)
    return { left, top, width: edgeLeft(column + 1) - left, height: edgeTop(row + 1) - top }
  })
}

/** Whether `point` falls inside `area`. */
export function within(area: Area, point: { x: number; y: number }): boolean {
  return point.x >= area.left && point.x < area.left + area.width && point.y >= area.top && point.y < area.top + area.height
}
