// A site's page that has no script of ours in it: reloading the extension in
// chrome://extensions leaves the open site tabs as they were, and a rebuilt
// extension is loaded that way. Asking such a page used to fail with
// "the page did not answer" (the Kimi column said so); the worker now loads
// the page again, script and all, and the question goes through.
//
// The extension is loaded a second time over the running one (the same thing
// chrome://extensions' ↻ does), then a question is asked of the site whose
// tab was open before, and the reply must arrive.
//
//   npm run build && node scripts/dev/ext-recover.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright'
import { fakeDeepSeekPage, withoutKeptTabs } from './stand-ins.mjs'

const extension = path.resolve(import.meta.dirname, '../../out-extension/chrome-mv3')
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'baseplate-ext-recover-'))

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
  args: [
    `--disable-extensions-except=${extension}`,
    `--load-extension=${extension}`,
    // Extensions.loadUnpacked needs it (DevTools protocol, this profile only).
    '--enable-unsafe-extension-debugging',
  ],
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
  await site.waitForTimeout(1500)

  // The same extension, loaded again over itself: every open page loses its
  // content script, as after a rebuild.
  const cdp = await context.browser().newBrowserCDPSession()
  const loaded = await cdp.send('Extensions.loadUnpacked', { path: extension }).catch((e) => ({ error: e.message }))
  if (loaded.error) throw new Error(`could not load the extension again: ${loaded.error}`)
  await new Promise((r) => setTimeout(r, 2000))
  const again = context.serviceWorkers().at(-1)
  const before = await again
    .evaluate(async () => {
      const [t] = await chrome.tabs.query({ url: 'https://chat.deepseek.com/*' })
      try {
        return await chrome.tabs.sendMessage(t.id, { kind: 'adapter-ping' })
      } catch (e) {
        return `no script: ${e.message}`
      }
    })
    .catch((e) => `worker: ${e.message}`)

  // Asking the site now: the worker has to load its page again and type there.
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`newtab: ${e.message}`))
  await page.goto(`chrome-extension://${id}/newtab.html?focus`)
  await page.waitForTimeout(800)
  const started = Date.now()
  const asked = await page
    .evaluate(() =>
      window.newtab.askInSite({ platforms: ['deepseek'], text: '换了脚本还认得我吗' }).catch((e) => `failed: ${e.message}`),
    )
    .catch((e) => `failed: ${e.message}`)
  const answered = await (async () => {
    const until = Date.now() + 90_000
    while (Date.now() < until) {
      for (const p of context.pages()) {
        if (p.url().startsWith('https://chat.deepseek.com/') && (await p.locator('text=收到：换了脚本还认得我吗').count().catch(() => 0))) {
          return true
        }
      }
      await page.waitForTimeout(250)
    }
    return false
  })()
  const elapsed = Date.now() - started

  const result = {
    beforeReloadingPage: before,
    asked,
    answered,
    seconds: Math.round(elapsed / 1000),
    errors,
  }
  console.log(JSON.stringify(result, null, 1))
  if (!answered || errors.length) process.exitCode = 1
} finally {
  await context.close()
  fs.rmSync(profile, { recursive: true, force: true })
}
