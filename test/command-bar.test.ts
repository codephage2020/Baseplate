import { describe, expect, it } from 'vitest'
import { BAR_EDGE, BAR_WIDTH, barBox, barKey, isBarShortcut, withScope } from '../src/shared/command-bar'

describe('the command bar', () => {
  it('opens on ⌘⇧K (Ctrl+Shift+K) and on nothing else', () => {
    const key = (over: Partial<Parameters<typeof isBarShortcut>[0]>) => ({ key: 'k', metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...over })
    expect(isBarShortcut(key({ metaKey: true, shiftKey: true }))).toBe(true)
    expect(isBarShortcut(key({ ctrlKey: true, shiftKey: true }))).toBe(true)
    expect(isBarShortcut(key({ metaKey: true, shiftKey: true, key: 'K' }))).toBe(true)
    // ⌘K is the page's own, a plain K is typing, and ⌘⌥⇧K is something else.
    expect(isBarShortcut(key({ metaKey: true }))).toBe(false)
    expect(isBarShortcut(key({}))).toBe(false)
    expect(isBarShortcut(key({ metaKey: true, shiftKey: true, altKey: true }))).toBe(false)
  })

  it('closes on Esc, and takes no other key', () => {
    expect(barKey('Escape')).toBe('close')
    expect(barKey('Enter')).toBeNull()
    expect(barKey('k')).toBeNull()
  })

  it('sits centred near the top, clear of the page’s edges', () => {
    expect(barBox({ width: 1400, height: 900 })).toEqual({ left: (1400 - BAR_WIDTH) / 2, top: 96, width: BAR_WIDTH })
    // A narrow window shrinks it and keeps a margin either side.
    const narrow = barBox({ width: 400, height: 900 })
    expect(narrow.width).toBe(400 - BAR_EDGE * 2)
    expect(narrow.left).toBe(BAR_EDGE)
    // A short window keeps it from the very top.
    expect(barBox({ width: 1400, height: 200 }).top).toBeLessThanOrEqual(96)
    expect(barBox({ width: 1400, height: 200 }).top).toBeGreaterThanOrEqual(BAR_EDGE)
  })

  it('puts a pinned scope’s prefix back on the text it sends', () => {
    expect(withScope('gh', '潮汐')).toBe('gh 潮汐')
    expect(withScope(null, '潮汐')).toBe('潮汐')
  })
})
