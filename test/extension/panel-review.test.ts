import { beforeEach, expect, it, vi } from 'vitest'
import type { AdapterHost } from '../../extension/lib/adapter-host'

const panels = [{ platform: 'claude', tabId: 1 }, { platform: 'deepseek', tabId: 2 }]
const create = vi.fn(async () => ({ id: 3 }))
const send = vi.fn()
const read = vi.fn(async (id: number): Promise<string | null> => '答案' + id)
const host = { latestReply: read, ready: vi.fn() } as unknown as AdapterHost
vi.mock('wxt/browser', () => ({ browser: {
  tabs: { create },
  storage: { session: { set: vi.fn(), get: async () => ({ reviewRound: { id: 'current', panels } }) } },
} }))
vi.mock('../../extension/lib/settings', () => ({ readSettings: async () => ({}), enabledOf: () => ['kimi'] }))
vi.mock('../../extension/lib/sender', () => ({ askInSite: send }))
const { reviewPanels } = await import('../../extension/lib/panel-windows')

beforeEach(() => vi.clearAllMocks())

it('reviews only this round, in a new judge tab, with both attributed answers', async () => {
  await reviewPanels(host, 1, 'current', 'kimi')
  expect(create).toHaveBeenCalledWith({ url: 'https://www.kimi.com/', active: true })
  expect(send).toHaveBeenCalledWith(host, 'kimi', expect.stringMatching(/分歧.*幻觉.*综合方案[\s\S]*Claude\n> 答案1[\s\S]*DeepSeek\n> 答案2/), { tabId: 3 })
})

it('identifies a missing answer and never forwards a partial review', async () => {
  read.mockResolvedValueOnce(null)
  expect(await reviewPanels(host, 2, 'current', 'kimi')).toContain('Claude')
  expect(create).not.toHaveBeenCalled()
  expect(send).not.toHaveBeenCalled()
})

it('rejects stale rounds, unrelated tabs and disabled judges before reading', async () => {
  await reviewPanels(host, 1, 'stale', 'kimi')
  await reviewPanels(host, 7, 'current', 'kimi')
  await reviewPanels(host, 1, 'current', 'claude')
  expect(read).not.toHaveBeenCalled()
  expect(send).not.toHaveBeenCalled()
})
