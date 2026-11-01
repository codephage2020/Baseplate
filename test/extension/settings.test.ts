// The settings the worker keeps in storage.local: the order the platforms
// appear in, which of them are on, and the 「换一家问」 row.
import { beforeEach, describe, expect, it, vi } from 'vitest'

let stored: Record<string, unknown> = {}
const local = {
  get: vi.fn(async (key: string) => (key in stored ? { [key]: stored[key] } : {})),
  set: vi.fn(async (items: Record<string, unknown>) => void (stored = { ...stored, ...items })),
}
vi.mock('wxt/browser', () => ({ browser: { storage: { local } } }))

const { enabledOf, readSettings, updateSettings } = await import('../../extension/lib/settings')

beforeEach(() => {
  stored = {}
  vi.clearAllMocks()
})

describe('the platform order', () => {
  it('puts the platforms the user ordered first, each once, then the rest', async () => {
    stored.settings = { order: ['kimi', 'claude', 'kimi'] }
    expect((await readSettings()).order).toEqual(['kimi', 'claude', 'deepseek', 'chatgpt', 'doubao', 'tongyi', 'yuanbao'])
  })

  it('drops an id no platform has (one since removed)', async () => {
    stored.settings = { order: ['gone', 'chatgpt'] }
    const settings = await readSettings()
    expect(settings.order).not.toContain('gone')
    expect(settings.order[0]).toBe('chatgpt')
  })

  it('has every platform on until one is turned off', async () => {
    stored.settings = { disabled: ['kimi', 'gone'] }
    const settings = await readSettings()
    expect(settings.disabled).toEqual(['kimi'])
    expect(enabledOf(settings)).not.toContain('kimi')
    expect(enabledOf(settings)).toContain('claude')
  })

  it('saves a change, and reads it back', async () => {
    await updateSettings((s) => (s.relayOnSite = false))
    expect(local.set).toHaveBeenCalled()
    expect((await readSettings()).relayOnSite).toBe(false)
  })
})

describe('what an older version kept for providers of its own', () => {
  it('is deleted from storage, not just ignored: a key is a secret', async () => {
    stored.settings = {
      order: ['claude', 'custom-test'],
      providers: [{ id: 'custom-test', name: '我的', baseUrl: 'https://api.example.com/v1', model: 'm' }],
      apiKeys: { 'custom-test': 'sk-test', deepseek: 'sk-deepseek' },
      backends: { 'custom-test': { mode: 'api', model: 'm' } },
      customBaseUrl: 'https://api.example.com/v1',
    }
    const settings = await readSettings()
    expect(settings).toEqual({
      order: ['claude', 'deepseek', 'kimi', 'chatgpt', 'doubao', 'tongyi', 'yuanbao'],
      disabled: [],
      relayOnSite: true,
    })
    await new Promise((r) => setTimeout(r))
    const saved = stored.settings as Record<string, unknown>
    for (const key of ['providers', 'apiKeys', 'backends', 'customBaseUrl']) expect(saved, key).not.toHaveProperty(key)
    expect(JSON.stringify(saved)).not.toContain('sk-')
  })
})
