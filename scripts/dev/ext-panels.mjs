// Several platforms at once, from the new tab: one real window each, tiled on
// the screen, its new chat typed into and sent. Nothing is rendered or kept
// here, and the same windows are reused by the next question.
//
// The panels are opened by the extension itself, so Playwright's own routing
// never sees their first request: the stand-in sites are served through a
// local proxy instead, and Chrome is told to trust its certificate.
//
//   npm run build && node scripts/dev/ext-panels.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import tls from 'node:tls'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
import { fakeDeepSeekPage, strictEditorKimiPage } from './stand-ins.mjs'

const extension = path.resolve(import.meta.dirname, '../../out-extension/chrome-mv3')
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'baseplate-ext-'))

/** The Chromium Playwright downloaded for its own runs, wherever it unpacked it. */
function downloaded(root, depth = 5) {
  if (depth < 0 || !fs.existsSync(root)) return undefined
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const full = path.join(root, entry.name)
    if (entry.isFile() && entry.name === 'Google Chrome for Testing') return full
    if (entry.isDirectory()) {
      const found = downloaded(full, depth - 1)
      if (found) return found
    }
  }
  return undefined
}

const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright')
const engine = fs.existsSync(cache)
  ? fs.readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()
      .map((d) => downloaded(path.join(cache, d)))
      .find(Boolean)
  : undefined

// A certificate for the stand-ins, made for this run.
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${work}/key.pem`, '-out', `${work}/cert.pem`, '-days', '1', '-subj', '/CN=stand-in'], { stdio: 'ignore' })
const secure = tls.createSecureContext({ key: fs.readFileSync(`${work}/key.pem`), cert: fs.readFileSync(`${work}/cert.pem`) })

const SITES = { 'chat.deepseek.com': fakeDeepSeekPage, 'www.kimi.com': strictEditorKimiPage }
const hits = []
const sites = http.createServer((request, response) => {
  const host = String(request.headers.host ?? '').split(':')[0]
  hits.push(`${host}${request.url}`)
  const body = SITES[host]
  response.writeHead(body ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' })
  response.end(body ?? 'no stand-in here')
})
// Every https request Chrome makes is tunnelled to us; inside the tunnel it is
// plain HTTP/1.1, which the stand-in server above answers by Host.
const proxy = http.createServer((_request, response) => {
  response.writeHead(400)
  response.end()
})
proxy.on('connect', (_request, socket) => {
  socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
  const tunnel = new tls.TLSSocket(socket, { isServer: true, secureContext: secure })
  tunnel.on('error', () => {})
  sites.emit('connection', tunnel)
})
await new Promise((ready) => proxy.listen(0, '127.0.0.1', ready))

const context = await chromium.launchPersistentContext(`${work}/profile`, {
  executablePath: process.env.BASEPLATE_CHROMIUM ?? engine,
  headless: true,
  viewport: null,
  args: [
    `--disable-extensions-except=${extension}`,
    `--load-extension=${extension}`,
    `--proxy-server=127.0.0.1:${proxy.address().port}`,
    '--ignore-certificate-errors',
  ],
})
const errors = []

/** Waits for `check` to hold, and says whether it did. */
const until = async (check, ms = 25_000) => {
  const deadline = Date.now() + ms
  while (Date.now() < deadline) {
    if (await check().catch(() => false)) return true
    await new Promise((r) => setTimeout(r, 250))
  }
  return false
}

try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  const id = new URL(worker.url()).host

  /** The panel windows, as the browser has them. */
  const panels = () =>
    worker.evaluate(async () => {
      const windows = await chrome.windows.getAll({ populate: true })
      return windows
        .filter((w) => w.type === 'popup')
        .map((w) => ({ id: w.id, left: w.left, top: w.top, width: w.width, height: w.height, tabs: w.tabs?.map((t) => t.url) ?? [] }))
    })
  /** What the stand-in pages say they were sent, by host. */
  const wordsAt = async (host) => {
    const page = context.pages().find((p) => p.url().startsWith(`https://${host}`))
    return page ? page.locator('body').innerText().catch(() => '') : ''
  }
  const reached = (text) => async () => (await wordsAt('chat.deepseek.com')).includes(text) && (await wordsAt('www.kimi.com')).includes(text)

  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`newtab: ${e.message}`))
  await page.goto(`chrome-extension://${id}/newtab.html?focus`)

  /** The box's panel open, naming several platforms at once. */
  const openBox = async () => {
    await page.bringToFront()
    if ((await page.getByRole('listbox', { name: '选择平台' }).count()) === 0) {
      await page.locator('textarea').fill('@')
    }
    // The panel's foot shows one button or the other for the mode it is in.
    if ((await page.getByRole('button', { name: '只问一个' }).count()) === 0) {
      await page.getByRole('button', { name: '同时问多个' }).click()
    }
  }
  /** The panel put away, the platforms it named kept. */
  const closeBox = async () => {
    await page.locator('textarea').press('Escape')
    await page.waitForTimeout(150)
  }
  const askAll = async (text) => {
    await page.bringToFront()
    await page.locator('textarea').fill(text)
    await page.locator('textarea').press('Enter')
  }

  // Two platforms, one window each.
  await openBox()
  await page.getByTitle(/^DeepSeek/).click()
  await page.getByTitle(/^Kimi/).click()
  await page.getByTitle(/^Claude/).click() // off: just the two
  await closeBox()
  await askAll('多模态模型的发展')
  const opened = await until(async () => (await panels()).length === 2)
  if (!opened) errors.push(`the question made ${(await panels()).length} panel windows, not 2`)
  if (!(await until(reached('多模态模型的发展')))) errors.push('a panel did not get the question')

  const first = await panels()
  const area = (await worker.evaluate(async () => (await chrome.system.display.getInfo())[0].workArea)) ?? {}
  const hosts = first.flatMap((w) => w.tabs.map((url) => new URL(url).host)).sort()
  if (hosts.join() !== 'chat.deepseek.com,www.kimi.com') errors.push(`the panels are on ${hosts.join(', ') || 'nothing'}`)

  // Tiled: side by side, the same height, together the screen's own work area.
  const [left, right] = first
  if (left && right) {
    const overlap = left.left < right.left + right.width && right.left < left.left + left.width && left.top < right.top + right.height && right.top < left.top + left.height
    if (overlap) errors.push('the two panels overlap')
    if (Math.abs(left.top - right.top) > 1) errors.push(`the panels start at ${left.top} and ${right.top}`)
    if (Math.abs(left.width - right.width) > 2) errors.push(`the panels are ${left.width} and ${right.width} wide`)
    if (Math.abs(left.left - area.left) > 2 || Math.abs(right.left - (area.left + left.width)) > 2) errors.push(`the panels are at ${left.left} and ${right.left}`)
    if (Math.abs(left.top - area.top) > 2 || Math.abs(left.height - area.height) > 2) errors.push(`the panels are ${left.height} high at ${left.top}`)
  }

  // The new tab stayed where it was: no answer page, nothing rendered here.
  if (!page.url().includes('/newtab.html')) errors.push(`the new tab went to ${page.url()}`)
  if (context.pages().some((p) => p.url().includes('/chat.html'))) errors.push('an answer page opened')

  // Asked again, the same windows are reused and re-tiled, not multiplied.
  // This time through the box's own first row — the row that names the
  // platforms asked — which must ask them all, not quietly keep one.
  await page.bringToFront()
  await page.locator('textarea').fill('第二个问题')
  await page.getByRole('listbox', { name: '输入建议' }).getByRole('option').first().click()
  if (!(await until(reached('第二个问题')))) errors.push('the second question did not reach a panel')
  const second = await panels()
  if (second.length !== 2) errors.push(`the second question made ${second.length} windows, not 2`)
  if (second.map((w) => w.id).sort().join() !== first.map((w) => w.id).sort().join()) errors.push('the second question made new windows instead of reusing them')

  // A window the user closed is made again; the other one is kept.
  await worker.evaluate((windowId) => chrome.windows.remove(windowId), second[0].id)
  await until(async () => (await panels()).length === 1)
  await askAll('第三个问题')
  const back = await until(async () => (await panels()).length === 2)
  const third = await panels()
  if (!back) errors.push(`after closing one, ${third.length} windows, not 2`)
  const kept = second.map((w) => w.id).filter((x) => third.some((w) => w.id === x))
  if (kept.length !== 1) errors.push(`the remaining window was not kept (${kept.length} of the old ones are still there)`)

  console.log(JSON.stringify({ panels: first.map((w) => [w.left, w.top, w.width, w.height]), area, reused: second.length, remade: third.length, asked: hits.length, errors }, null, 1))
  if (errors.length) process.exitCode = 1
} finally {
  await context.close()
  proxy.close()
  sites.close()
  fs.rmSync(work, { recursive: true, force: true })
}
