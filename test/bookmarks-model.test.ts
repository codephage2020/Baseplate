import { describe, expect, it } from 'vitest'
import { barEntries, gridEntries, openable, wantsBookmarks } from '../src/ui/newtab/bookmarks-model'
import type { BookmarkNode } from '../src/shared/newtab'

const folder = (title: string, children: BookmarkNode[]): BookmarkNode => ({ id: `f-${title}`, title, children })
const page = (title: string): BookmarkNode => ({ id: `p-${title}`, title, url: `https://${title}.example/` })

const tree: BookmarkNode[] = [
  page('one'),
  folder('工作', [page('docs'), folder('旧', [page('old')]), folder('空', [])]),
  page('two'),
]

describe('the bookmark bar', () => {
  it('shows the first level in order, pages and folders alike', () => {
    expect(barEntries(tree).map((node) => node.title)).toEqual(['one', '工作', 'two'])
  })

  it('stops at the limit, so a big tree is still a bar', () => {
    const many = Array.from({ length: 40 }, (_, i) => page(`p${i}`))
    expect(barEntries(many, 24)).toHaveLength(24)
  })
})

describe('the bookmark grid', () => {
  it('flattens every page under the folders, in order', () => {
    expect(gridEntries(folder('root', tree)).map((node) => node.title)).toEqual(['one', 'docs', 'old', 'two'])
  })

  it('leaves out an empty folder, and a folder holding only empty ones', () => {
    expect(openable(tree[1].children).map((node) => node.title)).toEqual(['docs', '旧'])
  })

  it('stops at a depth, so a pathological tree does not recurse away', () => {
    let deep = folder('deep', [page('leaf')])
    for (let i = 0; i < 12; i++) deep = folder(`l${i}`, [deep])
    const pages = gridEntries(deep)
    expect(pages.length).toBeLessThanOrEqual(1)
  })

  it('is read only when a view is on', () => {
    expect(wantsBookmarks('off')).toBe(false)
    expect(wantsBookmarks('bar')).toBe(true)
    expect(wantsBookmarks('grid')).toBe(true)
  })
})
