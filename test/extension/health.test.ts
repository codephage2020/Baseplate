// When a call to a site's page fails, the page is diagnosed: a bot check or a
// signed-out page is said as such; a signed-in page missing what the
// selectors look for, still missing a moment later, is broken, and the
// platform falls back to an earlier selector revision.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Diagnosis } from '../../src/shared/adapter'

let stored: Record<string, unknown> = {}
// Storage answers a moment later, as the browser's does, so calls can overlap,
// and with a copy of what it keeps.
const later = () => new Promise((r) => setTimeout(r))
const session = {
  get: vi.fn(async (key: string) => (await later(), key in stored ? { [key]: structuredClone(stored[key]) } : {})),
  set: vi.fn(async (items: Record<string, unknown>) => void (await later(), (stored = { ...stored, ...items }))),
}
vi.mock('wxt/browser', () => ({ browser: { storage: { session } } }))

const { Health } = await import('../../extension/lib/health')

const fine: Diagnosis = { challenge: false, loggedIn: true, composer: true, send: true }

function setup(
  diagnosis: Partial<Diagnosis>,
  { fallBackTo = 2 as number | null, later = diagnosis as Partial<Diagnosis> } = {},
) {
  const changes: unknown[] = []
  const selectors = { revisionOf: vi.fn(async () => 3), fallBack: vi.fn(async () => fallBackTo) }
  // The first diagnosis, then what a second look a little later finds.
  const send = vi.fn().mockResolvedValueOnce({ ...fine, ...diagnosis }).mockResolvedValue({ ...fine, ...later })
  const host = { openTab: vi.fn(async () => 7), send }
  const health = new Health(host as never, selectors as never, (s) => changes.push(s), 0)
  return { health, selectors, changes, send }
}

beforeEach(() => {
  stored = {}
})

describe('Health', () => {
  it('says a bot check is a bot check, without falling back', async () => {
    const { health, selectors } = setup({ challenge: true, composer: false })
    await health.failed('kimi', 'composer')
    expect((await health.snapshot()).kimi).toEqual({ state: 'challenge' })
    expect(selectors.fallBack).not.toHaveBeenCalled()
  })

  it('says a signed-out page is signed out, without falling back', async () => {
    const { health, selectors } = setup({ loggedIn: false, composer: false })
    await health.failed('kimi', 'composer')
    expect((await health.snapshot()).kimi).toEqual({ state: 'signed-out' })
    expect(selectors.fallBack).not.toHaveBeenCalled()
  })

  it('calls a signed-in page missing the composer broken, and falls back', async () => {
    const { health, selectors } = setup({ composer: false })
    await health.failed('kimi', 'composer')
    expect((await health.snapshot()).kimi).toEqual({ state: 'broken', missing: ['输入框'], revision: 3, fellBackTo: 2 })
    expect(selectors.fallBack).toHaveBeenCalledWith('kimi')
  })

  it('says when there is nothing older to fall back to', async () => {
    const { health } = setup({ composer: false }, { fallBackTo: null })
    await health.failed('kimi', 'composer')
    expect((await health.snapshot()).kimi).toMatchObject({ state: 'broken', missing: ['输入框'], fellBackTo: null })
  })

  it('leaves a failure alone when what was missed is on the page now', async () => {
    const { health, selectors } = setup({})
    await health.failed('kimi', 'composer')
    expect((await health.snapshot()).kimi).toBeUndefined()
    expect(selectors.fallBack).not.toHaveBeenCalled()
  })

  it('does not call a page that was still loading broken', async () => {
    const { health, selectors, send } = setup({ composer: false }, { later: { composer: true } })
    await health.failed('kimi', 'composer')
    expect(send).toHaveBeenCalledTimes(2)
    expect((await health.snapshot()).kimi).toBeUndefined()
    expect(selectors.fallBack).not.toHaveBeenCalled()
  })

  it('clears a platform once a call succeeds', async () => {
    const { health, changes } = setup({ send: false })
    await health.failed('kimi', 'send')
    await health.ok('kimi')
    expect(await health.snapshot()).toEqual({})
    expect(changes).toHaveLength(2)
  })

  it('keeps both platforms of a question asked of two that failed at once', async () => {
    const { health } = setup({ composer: false })
    await Promise.all([health.failed('kimi', 'composer'), health.failed('deepseek', 'composer')])
    expect(Object.keys(await health.snapshot()).sort()).toEqual(['deepseek', 'kimi'])
  })

  it('keeps a platform that failed while another one recovered', async () => {
    const { health } = setup({ composer: false })
    await health.failed('kimi', 'composer')
    await Promise.all([health.ok('kimi'), health.failed('deepseek', 'composer')])
    expect(Object.keys(await health.snapshot())).toEqual(['deepseek'])
  })
})
