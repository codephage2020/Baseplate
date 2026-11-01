// Sends a prompt through the built extension against a stand-in DeepSeek
// page served at chat.deepseek.com: the new tab asks one platform, that
// site's own tab comes to the front, and the question is typed and sent
// there — Baseplate keeps nothing of it and draws no page of its own. A
// second send carries a file, which must reach the page's upload input with
// its bytes. The real sites need a sign-in; this proves the path without one.
//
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

  // The way a user asks: the new tab names one platform, and the question is
  // typed and answered on that site's own page, in front.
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
  // The way a user asks: "@" opens the platforms, DeepSeek is picked, and the
  // question is typed and answered on that site's own page, in front.
  await page.locator('textarea').fill('@')
  await page.getByTitle(/^DeepSeek/).click()
  await page.locator('textarea').fill('潮水几点退')
  await page.locator('textarea').press('Enter')
  await onSite('收到：潮水几点退')

  // A file goes through the page's own upload input; the stand-in echoes its name and size.
  await page.evaluate(() =>
    window.newtab.askInSite({
      platforms: ['deepseek'],
      text: '看看附件',
      attachments: [{ name: 'note.txt', type: 'text/plain', data: new TextEncoder().encode('暗号：蓝鲸') }],
    }),
  )
  await onSite('收到：看看附件 [附件:note.txt(15B)]')

  const live = () => context.serviceWorkers()[0] ?? worker
  const siteTabActive = await live()
    .evaluate(async () => (await chrome.tabs.query({ url: 'https://chat.deepseek.com/*' })).some((t) => t.active))
    .catch(() => false)
  const answerTabs = context.pages().filter((p) => p.url().includes('/chat.html')).length
  const backHome = /\/newtab\.html(\?focus)?$/.test(page.url())
  const result = { id, flow: { siteTabActive, answerTabs, backHome }, errors }
  console.log(JSON.stringify(result, null, 1))
  // The question was answered on the site, in front, not in Baseplate.
  if (!siteTabActive || answerTabs !== 0 || !backHome || errors.length) process.exitCode = 1
} finally {
  await context.close()
  fs.rmSync(profile, { recursive: true, force: true })
}
