// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
const get = vi.fn()
const executeScript = vi.fn()
const sendMessage = vi.fn()
vi.mock('wxt/browser', () => ({ browser: { tabs: { get, sendMessage }, scripting: { executeScript } } }))
const { extractPage, harvest } = await import('../../extension/lib/context-harvester')

it('keeps code indentation, omits navigation, ads and private fields, and caps each page', () => {
  document.body.innerHTML = '<p>外部</p><main><nav>导航</nav><aside>侧栏</aside><textarea>草稿</textarea><div class="ad">广告</div><div hidden>私密</div><article>正文<pre><code>  x()\n  y()</code></pre></article><footer>页脚</footer></main>'
  const result = extractPage()
  expect(result.text).toContain('正文')
  expect(result.text).toContain('  x()\n  y()')
  expect(result.text).not.toMatch(/外部|导航|侧栏|草稿|广告|私密|页脚/)
  document.body.innerHTML = '<main>' + '文'.repeat(13000) + '</main>'
  expect(extractPage().text).toHaveLength(12000)
})

const page = { id: 9, url: 'https://github.com/apache/arrow-rs/issues/11775', title: 'Issue #11775' }
const reply = { title: page.title, url: page.url, text: 'json_to_variant' }

it('reads an already open GitHub issue without a resident content script', async () => {
  get.mockResolvedValueOnce(page)
  executeScript.mockResolvedValueOnce([{ result: reply }])
  expect(await harvest([page])).toEqual([reply])
  expect(executeScript).toHaveBeenCalledWith({ target: { tabId: page.id }, func: extractPage })
  expect(sendMessage).not.toHaveBeenCalled()
})

it('uses the main frame listener when injection is unavailable or yields no result', async () => {
  get.mockResolvedValue(page)
  executeScript.mockRejectedValueOnce(new Error('missing host permission')).mockResolvedValueOnce([])
  sendMessage.mockResolvedValue(reply)
  expect(await harvest([page])).toEqual([reply])
  expect(await harvest([page])).toEqual([reply])
  expect(sendMessage).toHaveBeenCalledWith(page.id, { kind: 'extract-context' }, { frameId: 0 })
})

it('distinguishes inaccessible, navigated and empty pages without forwarding their content', async () => {
  get.mockResolvedValue(page)
  executeScript.mockRejectedValueOnce(new Error('access denied'))
    .mockResolvedValueOnce([{ result: { ...reply, url: page.url + '/other' } }])
    .mockResolvedValueOnce([{ result: { ...reply, text: '  ' } }])
  sendMessage.mockRejectedValueOnce(new Error('no listener'))
  await expect(harvest([page])).rejects.toThrow('无法访问 github.com')
  await expect(harvest([page])).rejects.toThrow('页面已变化')
  await expect(harvest([page])).rejects.toThrow('暂无可读正文')
})
