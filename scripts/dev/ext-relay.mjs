// Loads the built extension against stand-in pages served at the sites'
// addresses: DeepSeek's, with a conversation already on it, and Kimi's own
// (its Lexical-like composer). The 「换一家问」 row must appear under the last
// answer once the site has finished writing it, name the other platforms, and
// carry the conversation's question to the one clicked — whose page comes to
// the front and is asked there. The switch turns the row off.
//
//   npm run build && node scripts/dev/ext-relay.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright'
import { fakeDeepSeekPage, savedKimiPage, withoutKeptTabs } from './stand-ins.mjs'

const extension = path.resolve(import.meta.dirname, '../../out-extension/chrome-mv3')
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'baseplate-ext-relay-'))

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
  for (const [origin, page] of [
    ['https://chat.deepseek.com', fakeDeepSeekPage],
    ['https://www.kimi.com', savedKimiPage],
  ]) {
    await context.route(`${origin}/**`, (route) =>
      route.request().resourceType() === 'document'
        ? route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: page })
        : route.abort(),
    )
  }
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  await withoutKeptTabs(worker)
  const id = new URL(worker.url()).host
  const live = () => context.serviceWorkers()[0] ?? worker

  const errors = []
  const site = await context.newPage()
  site.on('pageerror', (e) => errors.push(`site: ${e.message}`))
  // A saved conversation on DeepSeek's stand-in: a question, and its answer.
  await site.goto('https://chat.deepseek.com/a/chat/s/known?t=' + encodeURIComponent('潮汐的成因'))
  await site.waitForTimeout(2_500)

  // The row: under the last answer, naming the platforms it can carry to.
  const row = site.locator('#baseplate-relay .row')
  await row.waitFor({ timeout: 10_000 })
  const label = (await row.locator('.label').textContent()) ?? ''
  const offered = await row.locator('.target').allInnerTexts()
  const underAnswer = await site.evaluate(() => {
    const host = document.getElementById('baseplate-relay')
    const answer = [...document.querySelectorAll('.ds-message')]
      .filter((el) => !el.matches('.ds-message:not(:has(.ds-markdown, .ds-think-content))'))
      .at(-1)
    return Boolean(host && answer && answer.nextElementSibling === host)
  })

  // Kimi's page is open on its stand-in (a tab the worker may use); clicking
  // the row's Kimi button must carry the question there and bring it forward.
  // (Kimi's stand-in has no Kimi tab yet, so its own list read is quiet.)
  const kimi = await context.newPage()
  kimi.on('pageerror', () => {})
  await kimi.goto('https://www.kimi.com/')
  await kimi.waitForLoadState()
  await row.locator('.target', { hasText: 'Kimi' }).click()
  await kimi.waitForTimeout(4_000)
  const carried = await kimi.evaluate(() => ({
    asked: [...document.querySelectorAll('.chat-content-item-user .segment-content-box')].map((el) => el.textContent),
  }))
  const targetActive = await live().evaluate(async () =>
    (await chrome.tabs.query({ url: 'https://www.kimi.com/*' })).some((t) => t.active),
  )
  // The question is carried with the conversation that led to it.
  const carriedQuestion = carried.asked.some((text) => text?.includes('说说 CodeBlock 功能') || text?.includes('潮汐的成因'))

  const result = { label, offered, underAnswer, carried, targetActive, turnedOff: null, errors }

  // The switch: turned off, the row goes away.
  const page = await context.newPage()
  await page.goto(`chrome-extension://${id}/newtab.html`)
  await page.waitForTimeout(800)
  await page.evaluate(() => window.newtab.setPlatformPrefs({ relayOnSite: false }))
  // (The page this reloads is DeepSeek's; its stand-in draws only a saved
  // chat, and a reload of the new tab address keeps it from doing so.)
  await site.goto('https://chat.deepseek.com/a/chat/s/known?t=' + encodeURIComponent('潮汐的成因'))
  await site.waitForTimeout(3_000)
  result.turnedOff = await site.locator('#baseplate-relay').count()

  console.log(JSON.stringify(result, null, 1))
  if (!underAnswer || !carriedQuestion || !targetActive || result.turnedOff !== 0 || errors.length) process.exitCode = 1
} finally {
  await context.close()
  fs.rmSync(profile, { recursive: true, force: true })
}
