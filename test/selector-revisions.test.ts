// Which selectors each platform uses: the newest revision, unless that one
// was found broken on the live site, when the platform falls back to the
// newest earlier revision whose selectors for it differ.
import { beforeEach, describe, expect, it } from 'vitest'
import { SelectorRevisions } from '../src/shared/selector-revisions'
import { BUNDLED_SELECTORS, type SelectorSet } from '../src/shared/selectors'

function newer(revision: number, change: (s: SelectorSet) => void): SelectorSet {
  const set = structuredClone(BUNDLED_SELECTORS)
  set.revision = revision
  change(set)
  return set
}

describe('SelectorRevisions', () => {
  let revisions: SelectorRevisions
  beforeEach(() => {
    revisions = new SelectorRevisions()
    // A download with a broken Kimi composer and an unchanged Claude.
    revisions.adopt(newer(BUNDLED_SELECTORS.revision + 1, (s) => (s.platforms.kimi.composer = '.gone')))
  })

  it('serves the newest revision by default', () => {
    expect(revisions.current.platforms.kimi.composer).toBe('.gone')
    expect(revisions.revisionOf('kimi')).toBe(BUNDLED_SELECTORS.revision + 1)
  })

  it('falls back one platform to the newest earlier revision that differs', () => {
    expect(revisions.fallBack('kimi')).toBe(BUNDLED_SELECTORS.revision)
    expect(revisions.current.platforms.kimi.composer).toBe(BUNDLED_SELECTORS.platforms.kimi.composer)
    // Other platforms stay on the newest revision.
    expect(revisions.revisionOf('claude')).toBe(BUNDLED_SELECTORS.revision + 1)
  })

  it('has nothing to fall back to when no earlier revision differs', () => {
    expect(revisions.fallBack('claude')).toBeNull()
    expect(revisions.fallBack('kimi')).toBe(BUNDLED_SELECTORS.revision)
    expect(revisions.fallBack('kimi')).toBeNull()
  })

  it('takes only a newer set, and a new one is a new attempt at every platform', () => {
    revisions.fallBack('kimi')
    expect(revisions.adopt(newer(BUNDLED_SELECTORS.revision, () => {}))).toBe(false)
    expect(revisions.adopt(newer(BUNDLED_SELECTORS.revision + 2, () => {}))).toBe(true)
    expect(revisions.fallbacks).toEqual({})
  })
})
