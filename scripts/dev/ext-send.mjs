// Send through the stand-in site's composer, then check that tracked sends
// return to the originating new tab with the matching reply. Also verify
// attachment bytes and the edited excerpts from the workspace drawer.
//   npm run build && node scripts/dev/ext-send.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright'
import { fakeDeepSeekPage, withoutKeptTabs } from './stand-ins.mjs'

const extension = path.resolve(import.meta.dirname, '../../out-extension/chrome-mv3')
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'baseplate-ext-'))

const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright')
const cached = fs.existsSync(cache)
  ? fs.readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()
      .map((d) => path.join(cache, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
      .find((p) => fs.existsSync(p))
  : undefined

const context = await chromium.launchPersistentContext(profile, {
  executablePath: process.env.BASEPLATE_CHROMIUM ?? cached,
  headless: true,
  viewport: { width: 1280, height: 800 },
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
})
try {
  await context.route('https://chat.deepseek.com/**', (route) =>
    route.request().resourceType() === 'document'
      ? route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fakeDeepSeekPage })
      : route.abort(),
  )
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  const id = new URL(worker.url()).host
  await withoutKeptTabs(worker)

  const errors = []
  const site = await context.newPage()
  site.on('pageerror', (e) => errors.push(`site: ${e.message}`))
  await site.goto('https://chat.deepseek.com/')
  await site.waitForTimeout(1200)

  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`newtab: ${e.message}`))
  // A favicon service that had nothing is the fallback chain's own normal
  // step (src/shared/favicon-services.ts names the hosts), not a page
  // error: the console line a failed ask leaves is left out here.
  const faviconAsk = /s2\/favicons|faviconV2|icons\.duckduckgo\.com|favicon\.yandex\.net|a\.favicon\.im/
  page.on('console', (m) => m.type() === 'error' && !faviconAsk.test(m.location()?.url ?? '') && errors.push(`newtab: ${m.text()}`))
  await page.goto(`chrome-extension://${id}/newtab.html?focus`)
  await page.waitForTimeout(800)

  const onSite = async (text) => {
    const until = Date.now() + 60_000
    while (Date.now() < until) {
      for (const p of context.pages()) {
        if (!p.url().startsWith('https://chat.deepseek.com/')) continue
        const there = await p.locator(`text=${text}`).count().catch(() => 0)
        if (there) return p
      }
      await page.waitForTimeout(250)
    }
    throw new Error(`the site page never showed ${text}`)
  }
  const checkReturn = async (text) => {
    await page.getByRole('region', { name: '模型回复' }).getByRole('article').getByText(text).waitFor()
    return page.evaluate(async () => {
      const tab = await chrome.tabs.getCurrent()
      return tab.active && (await chrome.windows.get(tab.windowId)).focused
    })
  }

  await page.locator('textarea').fill('@')
  await page.getByTitle(/^DeepSeek/).click()
  await page.locator('textarea').fill('潮水几点退？')
  await page.locator('textarea').press('Enter')
  await onSite('收到：潮水几点退？')
  const firstReturn = await checkReturn('收到：潮水几点退？')
  await page.getByRole('button', { name: '返回首页' }).click()

  // A file goes through the page's own upload input; the stand-in echoes its name and size.
  await page.evaluate(() =>
    window.newtab.askInSite({
      platforms: ['deepseek'],
      text: '看看附件',
      attachments: [{ name: 'note.txt', type: 'text/plain', data: new TextEncoder().encode('暗号：蓝鲸') }],
    }),
  )
  await onSite('收到：看看附件 [附件:note.txt(15B)]')

  // A pair of real content scripts supply only selected content to the draft.
  await context.route('https://example.com/**', (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: route.request().url().includes('first')
      ? '<title>甲地潮汐</title><article>早潮六点<span hidden>隐藏文字</span></article>'
      : '<title>乙地潮汐</title><main><p>晚潮七点</p>无关段落</main>',
  }))
  const first = await context.newPage()
  await first.goto('https://example.com/first?key=private')
  const second = await context.newPage()
  await second.goto('https://example.com/second')
  await second.locator('p').evaluate((p) => getSelection().selectAllChildren(p))
  await page.bringToFront()
  await page.locator('textarea').fill('')
  await page.getByRole('button', { name: '展开抽屉' }).click()
  await page.getByRole('button', { name: '快捷工具' }).click()
  await page.getByRole('button', { name: '对比网页' }).click()
  await page.getByRole('button', { name: /甲地潮汐/ }).click()
  await page.getByRole('button', { name: /乙地潮汐/ }).click()
  // Finish both asynchronous reads before editing the first excerpt.
  if (await page.getByLabel('编辑 乙地潮汐').inputValue() !== '晚潮七点') errors.push('unexpected selection text')
  const preview = page.getByLabel('编辑 甲地潮汐')
  if (await preview.inputValue() !== '早潮六点') errors.push('unexpected article text')
  await page.locator('details').filter({ has: preview }).locator('summary').click()
  await preview.fill('早潮六点半')
  await page.getByRole('button', { name: /加入提问/ }).click()
  if (await site.getByText(/早潮六点半/).count()) errors.push('page text sent before submit')
  await page.locator('textarea').press('Enter')
  const answer = await onSite('收到：用中文对照')
  const response = await answer.locator('.ds-markdown').last().innerText()
  if (!response.includes('早潮六点半') || !response.includes('晚潮七点') ||
      /无关段落|隐藏文字|key=private/.test(response)) errors.push('page context differs from the preview')

  const comparisonReturn = await checkReturn('早潮六点半')
  const answerTabs = context.pages().filter((p) => p.url().includes('/chat.html')).length
  const backHome = /\/newtab\.html(\?focus)?$/.test(page.url())
  const result = { id, flow: { firstReturn, comparisonReturn, answerTabs, backHome }, errors }
  console.log(JSON.stringify(result, null, 1))
  if (!firstReturn || !comparisonReturn || answerTabs !== 0 || !backHome || errors.length) process.exitCode = 1
} finally {
  await context.close()
  fs.rmSync(profile, { recursive: true, force: true })
}
