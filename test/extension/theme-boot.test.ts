// Extension pages run under a CSP that blocks inline scripts, so a theme
// choice saved in localStorage can only paint before React through an
// external file. An inline boot script is silently refused and the page
// flashes the wrong theme; this keeps every page on the external one.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

const entrypoints = join(__dirname, '../../extension/entrypoints')
const pages = readdirSync(entrypoints, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => join(entrypoints, d.name, 'index.html'))

describe('theme boot', () => {
  it('every extension page boots the theme from the external file, never inline', () => {
    for (const page of pages) {
      const html = readFileSync(page, 'utf8')
      expect(html, page).toContain('<script src="/theme-boot.js"></script>')
      const inline = html.match(/<script(?![^>]*\bsrc=)[^>]*>/g) ?? []
      expect(inline, page).toEqual([])
    }
  })

  it('the boot file reads the same key the pages save under, and only takes dark or light', () => {
    const boot = readFileSync(join(__dirname, '../../extension/public/theme-boot.js'), 'utf8')
    expect(boot).toContain('baseplate.theme')
    expect(boot).toContain("t === 'dark'")
    expect(boot).toContain("t === 'light'")
    expect(boot).toContain('document.documentElement.dataset.theme')
  })
})
