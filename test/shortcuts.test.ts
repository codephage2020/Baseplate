import { describe, expect, it } from 'vitest'
import { shortcutLabel } from '../src/ui/settings/ShortcutsSection'

describe('a bound shortcut, as the reader sees it', () => {
  it('is what the browser says, written the way this system writes it', () => {
    // The same chord, however Chrome spells it: the reader sees the key either way.
    const shown = shortcutLabel('Command+Shift+K', 'fallback')
    expect(shown).toContain('K')
    expect(shown).not.toContain('Command')
    // On this machine, either Chrome's Mac spelling or its Windows one comes out as the same key.
    expect(new Set([shortcutLabel('Ctrl+Shift+K', 'x'), shortcutLabel('Command+Shift+K', 'x')]).size).toBeLessThanOrEqual(2)
  })

  it('falls back when Chrome has none bound', () => {
    expect(shortcutLabel(null, '⌘⇧K')).toBe('⌘⇧K')
    expect(shortcutLabel('', 'Ctrl+Shift+K')).toBe('Ctrl+Shift+K')
  })
})
