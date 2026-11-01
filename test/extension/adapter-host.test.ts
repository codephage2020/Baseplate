// The worker's way into a site's tab: a tab Chrome discarded (Memory Saver)
// has no script to answer, so it is loaded again before it is used; and a
// page that finished loading without a script (it was loaded while the
// extension was being reloaded) is loaded again too, as it can't be driven
// otherwise.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const tabs = {
  get: vi.fn(),
  reload: vi.fn(async () => {}),
  sendMessage: vi.fn(),
  query: vi.fn(async (): Promise<{ id: number; url: string; active?: boolean }[]> => [{ id: 7, url: 'https://chat.deepseek.com/' }]),
  create: vi.fn(async () => ({ id: 8, url: 'https://chat.deepseek.com/' })),
  update: vi.fn(async () => ({})),
}
// A tab that has finished loading, where a test doesn't say otherwise.
const loadedTab = (over: Record<string, unknown> = {}) => ({ id: 7, url: 'https://chat.deepseek.com/', status: 'complete', discarded: false, ...over })
const session = { get: vi.fn(async () => ({})), set: vi.fn(async () => {}), remove: vi.fn(async () => {}) }
vi.mock('wxt/browser', () => ({
  browser: {
    tabs,
    runtime: { onMessage: { addListener: () => {} } },
    storage: { session },
    windows: { update: vi.fn(async () => ({})), getLastFocused: vi.fn(async () => ({ id: 1 })) },
    tabGroups: { query: vi.fn(async () => []), update: vi.fn(async () => {}) },
  },
}))

const { AdapterHost } = await import('../../extension/lib/adapter-host')

const answering = async (_id: number, m: { kind: string }) =>
  m.kind === 'adapter-ping' ? 'adapter-pong' : { kind: 'adapter-answer', id: 1, ok: true, value: [] }

beforeEach(() => vi.clearAllMocks())

describe('AdapterHost', () => {
  it('loads a discarded tab again before asking it anything', async () => {
    tabs.get.mockResolvedValue(loadedTab({ discarded: true }))
    tabs.sendMessage.mockImplementation(answering)
    await new AdapterHost().call('deepseek', 'focusComposer', [])
    expect(tabs.reload).toHaveBeenCalledWith(7)
  })

  it('leaves a loaded tab alone', async () => {
    tabs.get.mockResolvedValue(loadedTab())
    tabs.sendMessage.mockImplementation(answering)
    await new AdapterHost().call('deepseek', 'focusComposer', [])
    expect(tabs.reload).not.toHaveBeenCalled()
  })

  it('loads a loaded page again when no script of ours is in it', async () => {
    // Reloading the extension in chrome://extensions leaves the open pages
    // without its script: they answer nothing, ever, until they are loaded again.
    vi.useFakeTimers()
    let reloaded = false
    tabs.get.mockResolvedValue(loadedTab({ url: 'https://www.kimi.com/' }))
    tabs.reload.mockImplementation(async () => {
      reloaded = true
    })
    tabs.sendMessage.mockImplementation(async (_id, m: { kind: string }) => {
      if (m.kind !== 'adapter-ping') return { kind: 'adapter-answer', id: 1, ok: true, value: [] }
      if (!reloaded) throw new Error('Could not establish connection. Receiving end does not exist.')
      return 'adapter-pong'
    })
    const call = new AdapterHost().call('kimi', 'focusComposer', [])
    await vi.advanceTimersByTimeAsync(10_000)
    await expect(call).resolves.toEqual([])
    expect(tabs.reload).toHaveBeenCalledWith(7)
    vi.useRealTimers()
  })

  it('gives up on a ping the page never answers instead of holding the call forever', async () => {
    vi.useFakeTimers()
    tabs.get.mockResolvedValue(loadedTab())
    tabs.sendMessage.mockReturnValue(new Promise(() => {}))
    const call = new AdapterHost().call('deepseek', 'focusComposer', [])
    const failed = expect(call).rejects.toThrow('DeepSeek 的页面没有响应')
    await vi.advanceTimersByTimeAsync(60_000)
    await failed
    vi.useRealTimers()
  })

  it('waits out a page still loading instead of loading it again, then says so by name', async () => {
    vi.useFakeTimers()
    tabs.get.mockResolvedValue(loadedTab({ url: 'https://www.kimi.com/', status: 'loading' }))
    tabs.sendMessage.mockRejectedValue(new Error('Could not establish connection. Receiving end does not exist.'))
    const call = new AdapterHost().call('kimi', 'focusComposer', [])
    const failed = expect(call).rejects.toThrow('Kimi 的页面没有响应')
    // The wait for the load, then the wait for the page to answer.
    await vi.advanceTimersByTimeAsync(45_000)
    await failed
    expect(tabs.reload).not.toHaveBeenCalled()
    vi.useRealTimers()
  })
})
