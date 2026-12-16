// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
vi.mock('wxt/browser', () => ({ browser: {} }))
const { extractPage } = await import('../../extension/lib/context-harvester')

it('keeps code indentation, omits navigation, ads and private fields, and caps each page', () => {
  document.body.innerHTML = '<p>外部</p><main><nav>导航</nav><aside>侧栏</aside><textarea>草稿</textarea><div class="ad">广告</div><div hidden>私密</div><article>正文<pre><code>  x()\n  y()</code></pre></article><footer>页脚</footer></main>'
  const result = extractPage()
  expect(result.text).toContain('正文')
  expect(result.text).toContain('  x()\n  y()')
  expect(result.text).not.toMatch(/外部|导航|侧栏|草稿|广告|私密|页脚/)
  document.body.innerHTML = '<main>' + '文'.repeat(13000) + '</main>'
  expect(extractPage().text).toHaveLength(12000)
})
