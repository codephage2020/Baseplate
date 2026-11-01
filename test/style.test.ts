// @vitest-environment jsdom
// The interface is glass over a living backdrop: translucent surfaces, soft
// shadows, radius by role, an indigo brand with one violet mate. Text, lines
// and the three meanings still come from Radix UI Colors (styles/radix.css),
// step by step as Radix's guide uses them. These tests hold the language
// together; docs/frontend.md is the prose half.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '../src/ui')
const css = readFileSync(join(root, 'index.css'), 'utf8')
const radix = readFileSync(join(root, 'styles/radix.css'), 'utf8')

describe('Radix UI Colors', () => {
  it('carries the neutral scale and the three meanings, light and dark', () => {
    for (const name of ['gray', 'red', 'amber', 'violet']) {
      for (let step = 1; step <= 12; step += 1) expect(radix, `${name}-${step}`).toContain(`--${name}-${step}:`)
    }
    expect(radix.match(/--gray-1: #111111/)).toBeTruthy() // the dark block
  })

  it('maps the text and line tokens to a step, not to a tint of one', () => {
    const tokens = css.match(/--(foreground|card-foreground|popover-foreground|muted-foreground|input|destructive|warning|relay):[^;]+;/g) ?? []
    expect(tokens.length).toBeGreaterThan(8)
    for (const token of tokens) expect(token, token).toMatch(/var\(--(gray|red|amber|violet)-\d+\)/)
  })

  it('keeps no tint scale of its own: no oklch, no brand steps, no palettes', () => {
    const declarations = css.split('\n').filter((line) => line.includes('oklch(') && !/^\s*(\/\*|\*)/.test(line))
    expect(declarations).toEqual([])
    // The brand accent is a four-value contract (the indigo, its violet
    // gradient mate, the text colour, the fill), never a step scale.
    expect(css).not.toMatch(/--brand-\d/)
    const brand = css.match(/--brand(-mate|-text|-fill)?:/g) ?? []
    expect(new Set(brand)).toEqual(new Set(['--brand:', '--brand-mate:', '--brand-text:', '--brand-fill:']))
    expect(css).not.toContain('data-palette')
  })
})

describe('the glass contract', () => {
  it('defines the three glass values and the three shadow depths', () => {
    for (const token of ['--glass-bg:', '--glass-bg-strong:', '--glass-border:', '--shadow-rest:', '--shadow-above:', '--shadow-hover:']) {
      expect(css).toContain(token)
    }
  })

  it('paints glass by slot once, so no component draws its own surface', () => {
    for (const slot of ['composer', 'panel', 'popover-content']) {
      expect(css).toContain(`[data-slot='${slot}']`)
    }
    expect(css).toMatch(/backdrop-filter:\s*blur\(/)
  })
})

describe('the type scale', () => {
  it('is six named sizes, 11px the smallest', () => {
    expect(css).toMatch(/--text-2xs: 11px/)
    expect(css).toMatch(/--text-xs: 12px/)
    expect(css).toMatch(/--text-sm: 13px/)
    expect(css).toMatch(/--text-md: 14px/)
    expect(css).toMatch(/--text-base: 16px/)
    expect(css).toMatch(/--text-lg: 18px/)
  })
})

// One of each shape (docs/frontend.md): the interface drifted because the same
// box, bubble, key and spacing were drawn at a different size in each file.
const ui = new Map(
  readdirSync(join(root), { recursive: true, encoding: 'utf8' })
    // readdirSync hands back the platform's separator, so both are written out:
    // the vendored primitives are held to the focus rule alone, in `vendored`.
    .filter((file) => file.endsWith('.tsx') && !/components[\\/]ui|vendor/.test(file))
    .map((file) => [file, readFileSync(join(root, file), 'utf8')] as const),
)

const vendored = new Map(
  readdirSync(join(root, 'components/ui'), { encoding: 'utf8' })
    .filter((file) => file.endsWith('.tsx'))
    .map((file) => [file, readFileSync(join(root, 'components/ui', file), 'utf8')] as const),
)

describe('one of each shape', () => {
  it('drew radius by role, never a number of its own', () => {
    // rounded-sm a mark (11px), rounded-md a card (14px), rounded-lg a
    // surface (22px), rounded-2xl the hero card (24px). A literal radius is
    // always a bug.
    for (const [file, text] of ui) {
      expect(text, file).not.toMatch(/rounded-\[/)
      // A dot is round, and a chip or a badge is a pill (it carries a fill or
      // horizontal padding); a thin track (a progress bar) reads as a line,
      // not a capsule. What is left wearing rounded-full is a control
      // pretending to be a dot.
      const capsules = (text.match(/className="[^"]*\brounded-full\b[^"]*"/g) ?? []).filter(
        (one) =>
          !/\bsize-\d/.test(one) &&
          !/\bp[xytlr]?-\S+/.test(one) &&
          !/rounded-full[^"]*\bbg-\S+/.test(one) &&
          !/\bh-(?:0\.5|1|1\.5|full)\b/.test(one),
      )
      expect(capsules, file).toEqual([])
    }
  })

  it('cast a shadow only from the three depths, never one of its own', () => {
    for (const [file, text] of ui) {
      const shadows = text.match(/\b(?:[a-z-]+:)*shadow-(?!glass\b|float\b|lift\b|none\b)\S+/g) ?? []
      expect(shadows, file).toEqual([])
    }
  })

  it('built no tint of a token: the value already means what was wanted', () => {
    for (const [file, text] of ui) {
      const tints = text.match(/\b(?:bg|text|border|ring|outline)-(?:card|muted|muted-foreground|accent|background|foreground|primary|border|ring|glass|glass-strong|glass-border|brand|brand-fill|brand-mate)\/[0-9]+/g) ?? []
      expect(tints, file).toEqual([])
    }
  })

  it('wrote no size outside the six', () => {
    for (const [file, text] of ui) {
      expect(text, file).not.toMatch(/\btext-\[[0-9.]+(?:px|rem)\]|\btext-(?:xl|2xl|3xl|4xl)\b/)
    }
  })

  it('draws focus once, in the brand’s colour: a control does not paint its own', () => {
    // One rule in index.css answers the Tab key for every control, raw or
    // vendored. A component that draws a ring of its own is a second answer,
    // so the vendored ones were emptied of theirs. The resize handle keeps
    // one: it is a hairline, and a ring around a hairline is the only place
    // to put it.
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--brand-text\)/)
    for (const [file, text] of ui) {
      expect(text, file).not.toMatch(/focus-visible:(?:ring|outline|border)-/)
    }
    for (const [file, text] of vendored) {
      if (file === 'resizable.tsx') continue
      expect(text, file).not.toMatch(/focus-visible:(?:ring|border-ring)/)
    }
  })

  it('drew one box, one bubble and one key: the parts, not copies of them', () => {
    for (const [file, text] of ui) {
      if (file === 'Panel.tsx' || file === 'Bubble.tsx' || file === 'Kbd.tsx' || file === 'Empty.tsx') continue
      // A box drawn by hand is the Panel's own string; a row that says it is a
      // panel (its slot) is the Panel, drawn where it stands in a grid.
      if (!/data-slot="panel"/.test(text)) {
        expect(text, file).not.toMatch(/rounded-lg border bg-card px-[0-9.]+ py-[0-9.]+/)
      }
      expect(text, file).not.toMatch(/\bbubble[^'"`]*whitespace-pre-wrap|<kbd/)
    }
  })
})
