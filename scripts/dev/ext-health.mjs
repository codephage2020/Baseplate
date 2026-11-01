// Selector failure and fallback, end to end against the DeepSeek stand-in:
// the worker is given a newer selectors.json whose DeepSeek composer matches
// nothing (as a bad download would be). A send then fails, the page is
// diagnosed as signed in but missing its composer, DeepSeek falls back to the
// bundled revision, and the next send goes through with it.
//
//   npm run build && node scripts/dev/ext-health.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright'
import { fakeDeepSeekPage, withoutKeptTabs } from './stand-ins.mjs'

const root = path.resolve(import.meta.dirname, '../..')
const extension = path.join(root, 'out-extension/chrome-mv3')
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'baseplate-ext-'))
const bundled = JSON.parse(fs.readFileSync(path.join(root, 'selectors.json'), 'utf8'))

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

  // A newer revision with a DeepSeek composer selector that matches nothing.
  const broken = structuredClone(bundled)
  broken.revision = bundled.revision + 1
  broken.platforms.deepseek.composer = 'textarea.no-such-composer'
  const adopted = await worker.evaluate((text) => globalThis.baseplateDebug.selectors.adopt(text), JSON.stringify(broken))

  const errors = []
  const site = await context.newPage()
  site.on('pageerror', (e) => errors.push(`site: ${e.message}`))
  await site.goto('https://chat.deepseek.com/')
  await site.waitForTimeout(1000)

  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`newtab: ${e.message}`))
  await page.goto(`chrome-extension://${id}/newtab.html?focus`)

  const result = await page.evaluate(async () => {
    const health = []
    window.baseplate.onHealth((h) => health.push(h))
    const ask = (text) => window.newtab.askInSite({ platforms: ['deepseek'], text }).catch(() => false)
    await ask('第一次')
    // Diagnosis waits a few seconds to be sure the page isn't still loading.
    for (let i = 0; i < 40 && !health.length; i++) await new Promise((r) => setTimeout(r, 500))
    const second = await ask('第二次')
    const state = await window.baseplate.getState()
    return { health, second, healthAfter: state.health }
  })
  // The second ask goes through on the bundled revision: the stand-in answers.
  const answered = await (async () => {
    const until = Date.now() + 30_000
    while (Date.now() < until) {
      for (const p of context.pages()) {
        if (p.url().startsWith('https://chat.deepseek.com/') && (await p.locator('text=收到：第二次').count().catch(() => 0))) {
          return true
        }
      }
      await page.waitForTimeout(250)
    }
    return false
  })()
  const revisionNow = await worker.evaluate(() => globalThis.baseplateDebug.selectors.revisionOf('deepseek'))
  console.log(JSON.stringify({ id, adopted, bundled: bundled.revision, ...result, answered, revisionNow, errors }, null, 1))
} finally {
  await context.close()
  fs.rmSync(profile, { recursive: true, force: true })
}
