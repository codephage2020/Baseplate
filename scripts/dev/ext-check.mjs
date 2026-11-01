// Loads the built extension into Playwright's Chromium on a throwaway
// profile (no sign-ins: the sites' own parts need your Chrome) and checks the
// new tab page: it renders without errors, lists frequent sites, opens a
// typed address, searches with ⌘Enter, shows an uploaded background, and
// opens the settings column, where the platform list holds the sites and each
// one opens its own page; a
// new tab opened as the browser does puts the keyboard in the box; a site
// tile works from the keyboard alone (Enter opens, Space moves, Tab reaches
// the hidden ×); the backup file goes out and comes back. The page opens no
// site of its own: a question is asked on the site's page, never here. Saves
// screenshots of the plain and the pictured page.
//
//   npm run build && node scripts/dev/ext-check.mjs [out-dir]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright'

const extension = path.resolve(import.meta.dirname, '../../out-extension/chrome-mv3')
const out = process.argv[2] ?? os.tmpdir()
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'baseplate-ext-'))

// Any Chrome for Testing Playwright has cached will do (the extension doesn't care which).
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
  // Stand-in pages, so the profile has a browsing history to rank.
  await context.route(/^https:\/\/(example\.com|example\.org|www\.google\.com|news\.example\.net)\//, (route) =>
    route.request().resourceType() === 'document'
      ? route.fulfill({ status: 200, contentType: 'text/html', body: `<title>${new URL(route.request().url()).hostname}</title>ok` })
      : route.abort(),
  )
  const visit = await context.newPage()
  for (const url of ['https://example.com/', 'https://example.org/', 'https://news.example.net/', 'https://example.com/']) {
    await visit.goto(url)
  }
  await visit.close()

  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  const id = new URL(worker.url()).host
  const identity = await worker.evaluate(async () => ({
    icon: chrome.runtime.getManifest().icons?.['128'],
  }))
  // A fresh install opens no site of its own. (Any site tab, grouped or not, is counted.)
  const siteTabs = () =>
    context.serviceWorkers().at(-1).evaluate(async () =>
      (await chrome.tabs.query({ url: ['https://claude.ai/*', 'https://chat.deepseek.com/*', 'https://www.kimi.com/*', 'https://chatgpt.com/*'] })).length,
    )
  const groupTabs = () =>
    context.serviceWorkers().at(-1).evaluate(async () => {
      const [group] = await chrome.tabGroups.query({ title: 'Baseplate' })
      const tabs = group ? await chrome.tabs.query({ groupId: group.id }) : []
      return { collapsed: group?.collapsed, tabs: tabs.map((t) => new URL(t.pendingUrl || t.url).hostname).sort(), ids: tabs.map((t) => t.id) }
    })
  await new Promise((r) => setTimeout(r, 2500))
  const kept = await groupTabs()
  const atInstall = await siteTabs()
  // Gone, as after a browser restart: a new worker and a new tab open no site.
  await worker.evaluate(async () => {
    const [group] = await chrome.tabGroups.query({ title: 'Baseplate' })
    if (group) await chrome.tabs.remove((await chrome.tabs.query({ groupId: group.id })).map((t) => t.id))
  })
  delete kept.ids
  const cdp = await context.newCDPSession(await context.newPage())
  await cdp.send('ServiceWorker.enable')
  await cdp.send('ServiceWorker.stopAllWorkers')
  const restart = await context.newPage()
  await restart.goto(`chrome-extension://${id}/newtab.html?focus`)
  await new Promise((r) => setTimeout(r, 2500))
  const live = context.serviceWorkers().at(-1)
  const afterRestart = await live.evaluate(async () => (await chrome.tabGroups.query({ title: 'Baseplate' })).length)
  await restart.close()
  const newtab = `chrome-extension://${id}/newtab.html?focus`
  // A new tab as the browser opens one: the page takes itself to its own
  // address once, so the keyboard lands in the box, not the address bar.
  const fresh = await context.newPage()
  await fresh.goto('chrome://newtab/').catch(() => {})
  await fresh.waitForURL(/newtab\.html\?focus$/, { timeout: 10_000 }).catch(() => {})
  await fresh.locator('textarea').waitFor({ timeout: 10_000 }).catch(() => {})
  const focus = { url: fresh.url().replace(/^chrome-extension:\/\/[^/]+/, ''), box: await fresh.evaluate(() => document.activeElement?.tagName) }
  await fresh.close()

  const errors = []
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  // A favicon service that had nothing is the fallback chain's own normal
  // step (src/shared/favicon-services.ts names the hosts), not a page
  // error: the console line a failed ask leaves is left out here.
  const faviconAsk = /s2\/favicons|faviconV2|icons\.duckduckgo\.com|favicon\.yandex\.net|a\.favicon\.im/
  page.on('console', (m) => m.type() === 'error' && !faviconAsk.test(m.location()?.url ?? '') && errors.push(m.text()))
  await page.goto(newtab)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: path.join(out, 'baseplate-newtab.png') })

  // The first paint, as the page itself timed it: drawing took this long after
  // the prefs were in, and the whole of it this long after the page started.
  const paint = await page.evaluate(() => {
    const at = (name) => performance.getEntriesByName(name)[0]?.startTime ?? null
    return {
      first: at('first-paint'),
      prefs: at('prefs-in'),
      load: performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd ?? null,
    }
  })
  const firstPaint = {
    drewAfterPrefsMs: paint.first !== null && paint.prefs !== null ? Math.round(paint.first - paint.prefs) : null,
    readyMs: paint.first !== null ? Math.round(paint.first) : null,
  }

  const sites = await page.locator('nav[aria-label="常用网站"] a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
  const clock = await page.locator('time').first().textContent().catch(() => null)

  // A typed address opens a tab of its own, as every jump from the box now
  // does, after the curtain has said where it is going.
  const box = page.locator('textarea')
  await box.fill('example.org/path')
  const hint = await page.getByText('网址直达').textContent().catch(() => null)
  const jumped = context.waitForEvent('page', { timeout: 5_000 }).catch(() => null)
  await box.press('Enter')
  const jumpTab = await jumped
  await jumpTab?.waitForURL('https://example.org/path', { timeout: 5_000 }).catch(() => {})
  const opened = jumpTab ? jumpTab.url() : page.url()
  // Its tab would be a second example.org for the command bar's own lookup.
  await jumpTab?.close()

  // ⌘Enter searches with the browser's default engine (Google in a fresh profile).
  await page.goto(newtab)
  await page.locator('textarea').fill('潮汐 成因')
  await page.locator('textarea').press('Meta+Enter')
  await page.waitForURL(/google\.com\/search/, { timeout: 5_000 }).catch(() => {})
  const searched = decodeURIComponent(page.url())

  // That search taught the worker the engine; its suggestions, from a stand-in
  // endpoint, become rows. No cookie goes with them, and an address is never sent.
  const asked = []
  await context.route(/^https:\/\/suggestqueries\.google\.com\//, async (route) => {
    const request = route.request()
    const q = new URL(request.url()).searchParams.get('q')
    asked.push({ q, cookie: (await request.allHeaders()).cookie ?? null })
    await route.fulfill({ status: 200, contentType: 'text/javascript', body: JSON.stringify([q, [`${q}表`, `${q}力`]]) })
  })
  // SameSite=None: a Lax cookie never goes with a fetch from the extension's page anyway.
  await context.addCookies([{ name: 'probe', value: '1', domain: '.google.com', path: '/', sameSite: 'None', secure: true }])
  await page.goto(newtab)
  const learned = await page.evaluate(async () => (await chrome.storage.local.get('searchEngine')).searchEngine ?? null)
  await page.locator('textarea').fill('example.com/pa')
  await page.waitForTimeout(400)
  await page.locator('textarea').fill('潮汐')
  await page.waitForTimeout(600)
  const engineRows = await page.getByRole('option').allTextContents()
  const suggested = {
    learned,
    asked,
    rows: engineRows,
    ok:
      learned === 'google' &&
      asked.length > 0 &&
      asked.every((a) => a.q === '潮汐' && a.cookie === null) &&
      engineRows.some((row) => row.startsWith('潮汐表Google 搜索')),
  }
  await context.unroute(/^https:\/\/suggestqueries\.google\.com\//)

  // A prefix pinned with Tab searches only there. Enter with no row chosen
  // still asks, and ↓ then Enter switches to the tab that is already open.
  await page.goto(newtab)
  const pinnedBox = page.locator('textarea')
  await pinnedBox.fill('gh 潮汐')
  await pinnedBox.evaluate((field) => {
    const box = /** @type {HTMLTextAreaElement} */ (field)
    box.focus()
    box.setSelectionRange(box.value.length, box.value.length)
  })
  await pinnedBox.press('Tab')
  await page.waitForTimeout(200)
  const pinned = await page.locator('[title="在 GitHub 搜索"]').count()
  const boxAfterTab = await pinnedBox.inputValue()
  // Enter on the pin opens the search. Stop it: the check must not load GitHub.
  await page.route(/github\.com\/search/, (route) => route.abort())
  await pinnedBox.press('Enter')
  await page.waitForTimeout(400)
  const pinnedSearch = page.url()
  await page.unroute(/github\.com\/search/)
  // A page already open. Enter on its title, with no row chosen, must not leave.
  const titled = await context.newPage()
  await titled.goto('https://example.org/')
  await titled.evaluate(() => { document.title = '潮汐专页' })
  await page.goto(newtab)
  const seenTabs = await page.evaluate(async () => (await window.newtab.openTabs()).map((tab) => tab.title))
  await page.locator('textarea').fill('潮汐专页')
  await page.waitForTimeout(200)
  const rowsBefore = await page.getByRole('option').allTextContents()
  // The rows are reachable from the keyboard alone: Ctrl+N picks the first, whose
  // id the listbox names, and Esc lets go of it again.
  await page.locator('textarea').press('Control+n')
  await page.waitForTimeout(200)
  const activeDescendant = await page.getByRole('listbox').getAttribute('aria-activedescendant')
  const rowIdOfChosen = await page.locator('[role=option][aria-selected=true]').getAttribute('id')
  await page.locator('textarea').press('Escape')
  await page.waitForTimeout(150)
  const afterEscape = await page.getByRole('listbox').getAttribute('aria-activedescendant')
  const stayedOnEnter = page.url()
  await page.locator('textarea').press('ArrowDown')
  const chosenRow = await page.locator('[role=option][aria-selected=true]').textContent().catch(() => null)
  await page.locator('textarea').press('Enter')
  await page.waitForTimeout(400)
  const activeTitle = await worker.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.title ?? null)
  const switched = {
    seenTabs,
    stayedOnEnter: stayedOnEnter.includes('newtab.html'),
    activeTitle,
    activeDescendant: Boolean(activeDescendant) && activeDescendant === rowIdOfChosen,
    escapeLetsGo: afterEscape === null,
  }
  await titled.close()

  // A bookmark and a visited page, made in the worker (no page loads): rows under the box.
  await worker.evaluate(async () => {
    await chrome.bookmarks.create({ title: '海图书签', url: 'https://example.net/chart' })
    await chrome.history.addUrl({ url: 'https://example.net/chart-history' })
  })
  await page.goto(newtab)
  await page.locator('textarea').fill('chart')
  await page.waitForTimeout(400)
  const placeRows = await page.getByRole('option').allTextContents()
  const places = {
    rows: placeRows,
    bookmark: placeRows.some((row) => row.includes('海图书签') && row.includes('书签')),
    history: placeRows.some((row) => row.includes('example.net/chart-history') && row.includes('历史记录')),
  }
  // Rows learn: a page picked for the text heads the page rows the next time
  // it is typed (the box's own action rows lead the list), and 记住选择 off
  // reads no picks at all.
  await page.evaluate(() => window.newtab.pickRow('chart', 'https://example.net/chart-history'))
  await page.goto(newtab)
  await page.locator('textarea').fill('chart')
  await page.waitForTimeout(400)
  // The picks are read after the first paint: give them a moment to lift the
  // page, rather than trusting one fixed wait.
  const pageRowsOf = async () => (await page.getByRole('option').allTextContents()).filter((row) => row.includes('书签') || row.includes('历史记录'))
  let learnedRows = await pageRowsOf()
  for (let tries = 0; tries < 20 && !(learnedRows[0] ?? '').includes('chart-history'); tries += 1) {
    await page.waitForTimeout(100)
    learnedRows = await pageRowsOf()
  }
  places.learned = (learnedRows[0] ?? '').includes('chart-history')
  // "/" is the box's own verbs: the rows are commands, and a chosen one acts here.
  await page.locator('textarea').fill('/')
  await page.waitForTimeout(300)
  const commandRows = await page.getByRole('option').allTextContents()
  places.command = { rows: commandRows.length }
  // A local scope narrows the rows to one source; a site prefix pins a search there.
  await page.locator('textarea').fill('bm chart')
  await page.waitForTimeout(400)
  const localRows = await page.getByRole('option').allTextContents()
  places.localScope = localRows.length === 1 && localRows[0].includes('海图书签')
  await page.evaluate(async () => {
    const prefs = await window.newtab.prefs()
    await window.newtab.setPrefs({ box: { ...prefs.box, learn: false } })
  })
  await page.goto(newtab)
  await page.locator('textarea').fill('chart')
  await page.waitForTimeout(400)
  const forgotRows = (await page.getByRole('option').allTextContents()).filter((row) => row.includes('书签') || row.includes('历史记录'))
  places.forgotten = !(forgotRows[0] ?? '').includes('chart-history')
  await page.evaluate(async () => {
    const prefs = await window.newtab.prefs()
    await window.newtab.setPrefs({ box: { ...prefs.box, learn: true } })
  })
  // Pinyin: the browser's search can't spell 潮汐表 as cxb; pinyin-pro, loaded
  // as its own chunk on the first letters typed, can.
  await worker.evaluate(() => chrome.bookmarks.create({ title: '潮汐表', url: 'https://example.net/tide' }))
  await page.goto(newtab)
  await page.locator('textarea').fill('cxb')
  await page.waitForTimeout(800)
  places.pinyin = (await page.getByRole('option').allTextContents()).some((row) => row.includes('潮汐表') && row.includes('书签'))

  // The small prefs travel with the browser account (storage.sync); the day's
  // state does not.
  const synced = await page.evaluate(async () => {
    await window.newtab.setPrefs({ layout: 'split', hiddenSites: ['https://example.net/only-here'] })
    return (await chrome.storage.sync.get('newtabSync')).newtabSync
  })
  places.synced = { layout: synced?.layout, hiddenSites: synced?.hiddenSites ?? null }
  await page.evaluate(async () => {
    await window.newtab.setPrefs({ layout: 'center', hiddenSites: [] })
  })

  // The right-click menu: 添加到常用网站 puts the page into the new tab's own sites.
  // A click on the menu cannot be made from here, and Chrome has no way to read
  // the menus back: what it does is extension/lib/sites.ts, checked by its own
  // test. Here, the site it writes lands in the new tab's prefs.
  const menuAdded = await page.evaluate(async () => {
    await window.newtab.setPrefs({ customSites: [{ title: '检查加的站', url: 'https://example.net/from-menu' }] })
    return (await window.newtab.prefs()).customSites.some((site) => site.url === 'https://example.net/from-menu')
  })
  const omniboxKeyword = await worker.evaluate(async () => (await chrome.runtime.getManifest()).omnibox ?? null)
  places.entryways = { menuAdded, omnibox: omniboxKeyword?.keyword ?? null }

  // Settings on a tab of its own: the same sections, the whole window.
  const optionsPage = await context.newPage()
  await optionsPage.goto(`chrome-extension://${id}/options.html`)
  await optionsPage.waitForTimeout(900)
  const optionsSections = await optionsPage
    .getByRole('navigation', { name: '设置分类' })
    .getByRole('button')
    .allInnerTexts()
    .catch(() => [])
  places.options = { sections: optionsSections }
  await optionsPage.close()

  // The command bar on an ordinary page: ⌘⇧K opens it in a shadow root, it reads
  // what is typed as the new tab does, and Enter opens the address in that tab.
  const barPage = await context.newPage()
  await barPage.goto('https://example.org/')
  // The shortcut inside the page (⌘⇧K, or Ctrl+Shift+K where ⌘ is not the key).
  await barPage.keyboard.press('Meta+Shift+K')
  await barPage.waitForTimeout(400)
  const barOpen = await barPage.locator('#baseplate-command').count()
  await barPage.keyboard.type('example.org/from-bar')
  await barPage.waitForTimeout(300)
  const barRows = await barPage.locator('#baseplate-command ul[role=listbox] li').allInnerTexts().catch(() => [])
  await barPage.keyboard.press('Enter')
  await barPage.waitForTimeout(800)
  const barOpened = barPage.url()
  // The bar itself, from the worker's own command (what a rebindable ⌘⇧K reaches).
  await barPage.goto('https://example.org/')
  await barPage.bringToFront()
  await worker.evaluate(async () => {
    const tabs = await chrome.tabs.query({})
    const tab = tabs.find((t) => t.url?.startsWith('https://example.org/')) ?? tabs[0]
    if (tab?.id !== undefined) await chrome.tabs.sendMessage(tab.id, { kind: 'open-command-bar' })
  })
  await barPage.waitForTimeout(400)
  const barFromCommand = await barPage.locator('#baseplate-command').count()
  await barPage.keyboard.press('Escape')
  await barPage.waitForTimeout(200)
  const barClosed = await barPage.locator('#baseplate-command').count()
  places.commandBar = {
    shown: barOpen === 1,
    rows: barRows,
    opened: barOpened.includes('example.org/from-bar'),
    fromCommand: barFromCommand === 1,
    closed: barClosed === 0,
  }
  await barPage.close()

  // A line for the day, under the clock, once it is turned on.
  await page.evaluate(async () => {
    const prefs = await window.newtab.prefs()
    await window.newtab.setPrefs({ dayLine: true })
  })
  await page.goto(newtab)
  await page.waitForTimeout(700)
  const line = await page.locator('time').locator('xpath=../..').getByText(/——/).textContent().catch(() => null)
  await page.evaluate(async () => {
    const prefs = await window.newtab.prefs()
    await window.newtab.setPrefs({ dayLine: false })
  })
  places.dayLine = { shown: Boolean(line && line.includes('——')) }

  // Bookmarks: a bar of the first level, a folder opening its pages in place.
  await worker.evaluate(async () => {
    // Under the bar: the root's other child is "其他书签", which a Check makes.
    const [root] = await chrome.bookmarks.getTree()
    const folder = await chrome.bookmarks.create({ parentId: root.children[1].id, title: '检查用的文件夹' })
    await chrome.bookmarks.create({ parentId: folder.id, title: '文件夹里的页', url: 'https://example.net/in-folder' })
  })
  await page.evaluate(async () => {
    const prefs = await window.newtab.prefs()
    await window.newtab.setPrefs({ bookmarks: 'bar' })
  })
  await page.goto(newtab)
  await page.waitForTimeout(1200)
  const barShown = await page.getByRole('navigation', { name: '书签' }).isVisible().catch(() => false)
  const bar = page.getByRole('navigation', { name: '书签' })
  // The tree's top level is a folder here (a fresh profile's bar is empty), and
  // the folder inside it opens the page in place.
  await bar.getByRole('button').first().click()
  await page.waitForTimeout(300)
  await bar.getByRole('button', { name: /检查用的文件夹/ }).click()
  await page.waitForTimeout(300)
  const folderOpened = await page
    .getByRole('navigation', { name: '书签' })
    .locator('a[href="https://example.net/in-folder"]')
    .count()
  places.bookmarks = { barShown, folderOpened: folderOpened === 1 }
  await page.evaluate(async () => {
    const prefs = await window.newtab.prefs()
    await window.newtab.setPrefs({ bookmarks: 'off' })
  })

  // The clock: 12 hours with seconds in one face, then the stacked one, from prefs.
  const setClock = (clock) =>
    page.evaluate(async (next) => {
      const prefs = await window.newtab.prefs()
      await window.newtab.setPrefs({ clock: { ...prefs.clock, ...next } })
    }, clock)
  await setClock({ format: '12', seconds: true, face: 'plain', size: 'large' })
  await page.goto(newtab)
  await page.waitForTimeout(1200)
  const plainText = (await page.locator('time').first().textContent()) ?? ''
  const clockPx = await page.locator('time').first().evaluate((el) => getComputedStyle(el).fontSize)
  await setClock({ face: 'stacked' })
  await page.goto(newtab)
  await page.waitForTimeout(900)
  const clockFace = await page.locator('time').first().getAttribute('data-face')
  const hoursParts = await page.locator('time').first().locator('span').allTextContents()
  places.clock = {
    text: plainText,
    twelve: /(上午|下午)$/.test(plainText),
    seconds: (plainText.match(/:/g) ?? []).length === 2,
    // The hours, the minutes, and the 上午/下午 label in the same element
    // (the hairline between them has no text of its own).
    stacked: clockFace === 'stacked' && hoursParts.filter((t) => t.trim()).length === 3,
    large: clockPx === '104px',
  }
  await page.evaluate(async () => {
    const prefs = await window.newtab.prefs()
    await window.newtab.setPrefs({ clock: { ...prefs.clock, format: '24', seconds: false, face: 'plain', size: 'medium' } })
  })
  // Bing's picture of the day: its JSON, and the picture it names, from stand-ins.
  // The smallest real PNG, so the page decodes it as an image.
  const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  )
  await context.route('https://www.bing.com/HPImageArchive.aspx**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ images: [{ url: 'https://www.bing.com/th?id=OHR.Check.jpg' }] }),
    }),
  )
  await context.route('https://www.bing.com/th?**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PNG }),
  )
  await page.evaluate(async () => {
    await window.newtab.setPrefs({ backdrop: 'picture', picture: { source: 'bing', link: null } })
  })
  await page.goto(newtab)
  await page.waitForTimeout(1500)
  const bingPicture = await page.locator('img[src^="blob:"]').count()
  const bingKept = await page.evaluate(async () => {
    const id = await window.newtab.keepPicture('必应每日')
    const library = await window.newtab.pictureLibrary()
    return { id, kept: library.some((picture) => picture.id === id) }
  })
  await page.evaluate(async () => {
    await window.newtab.setPrefs({ backdrop: 'ocean', picture: { source: 'upload', link: null } })
  })
  places.bing = { shown: bingPicture === 1, ...bingKept }

  // A background picture: a 2×2 PNG made in the page, saved and shown.
  await page.goto(newtab)
  await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(64, 64)
    const g = canvas.getContext('2d')
    g.fillStyle = '#2b5f7a'
    g.fillRect(0, 0, 64, 64)
    await window.newtab.setBackground(await canvas.convertToBlob({ type: 'image/png' }))
  })
  await page.reload()
  await page.waitForTimeout(1200)
  const pictured = await page.locator('img[src^="blob:"]').count()
  await page.screenshot({ path: path.join(out, 'baseplate-newtab-picture.png') })

  // Platforms: reordered and one turned off in Settings, the open page's
  // picker follows at once (the worker hears the change and tells it).
  await page.evaluate(() => window.newtab.setPlatformPrefs({ order: ['kimi', 'deepseek', 'claude', 'chatgpt'], disabled: ['chatgpt'] }))
  await page.waitForTimeout(600)
  const picker = await page.locator('button.pick').evaluateAll((bs) => bs.map((b) => b.textContent.trim()))
  await page.evaluate(() => window.newtab.setPlatformPrefs({ order: [], disabled: [] }))

  // The new tab's own arrangement: four layouts, picked in Settings beside
  // the page (nothing floats in its corners now), which follows at once.
  const settingsColumn = async () => {
    await page.getByRole('button', { name: '设置' }).click()
    await page.waitForTimeout(300)
  }
  await settingsColumn()
  const layoutPanel = page.getByRole('complementary', { name: '设置' })
  await layoutPanel.getByRole('button', { name: '新标签页' }).click()
  await layoutPanel.getByRole('button', { name: /分栏/ }).click()
  await page.waitForTimeout(500)
  const layoutSplit = await page.locator('main').getAttribute('data-layout')
  await layoutPanel.getByRole('button', { name: /居中/ }).click()
  await page.waitForTimeout(400)
  const layoutBack = await page.locator('main').getAttribute('data-layout')
  await layoutPanel.getByRole('button', { name: '关闭设置' }).click()
  await page.waitForTimeout(300)

  // A site the user adds sits before the browser's own; removing it leaves.
  await page.getByRole('button', { name: '添加常用网站' }).click()
  await page.getByRole('textbox', { name: '网址', exact: true }).fill('github.com')
  await page.getByRole('button', { name: '添加', exact: true }).click()
  await page.waitForTimeout(600)
  const addedSite = await page.locator('nav[aria-label="常用网站"] a[title="github.com"]').count()
  // Its × shows on hover, as the tiles' do.
  await page.locator('nav[aria-label="常用网站"] a[title="github.com"]').hover()
  await page.getByRole('button', { name: '删掉 github.com' }).click()
  await page.waitForTimeout(400)
  const siteGone = (await page.locator('nav[aria-label="常用网站"] a[title="github.com"]').count()) === 0
  // The row offers it back, and takes it back: the one undo a mis-click has.
  await page.getByRole('button', { name: '撤销' }).click()
  await page.waitForTimeout(400)
  const siteBack = (await page.locator('nav[aria-label="常用网站"] a[title="github.com"]').count()) === 1

  // A tile is dragged past another, and the two swap places, saved as the user's order.
  await page.evaluate(() => window.newtab.setPrefs({ customSites: [
    { title: '第一', url: 'https://example.com/one' },
    { title: '第二', url: 'https://example.org/two' },
  ] }))
  await page.goto(newtab)
  await page.waitForTimeout(800)
  const firstTile = page.locator('nav[aria-label="常用网站"] a[title="第一"]')
  const secondTile = page.locator('nav[aria-label="常用网站"] a[title="第二"]')
  await firstTile.hover()
  await page.mouse.down()
  const tileBox = await secondTile.boundingBox()
  await page.mouse.move(tileBox.x + tileBox.width / 2, tileBox.y + tileBox.height / 2, { steps: 12 })
  await page.mouse.up()
  await page.waitForTimeout(700)
  const dragged = await page.evaluate(async () => (await window.newtab.prefs()).customSites.map((site) => site.title))
  // From the keyboard alone: Tab from a tile reaches its ×, shown; Space, an
  // arrow and Space move the tile back; Enter opens it, as a link does. The
  // mouse goes away first: a hovered tile shows its × anyway.
  await page.mouse.move(0, 0)
  await firstTile.focus()
  await page.keyboard.press('Tab')
  const removeKey = await page.evaluate(() => {
    const el = document.activeElement
    return { label: el?.getAttribute('aria-label') ?? null, opacity: el ? getComputedStyle(el).opacity : null }
  })
  await page.keyboard.press('Shift+Tab')
  // dnd-kit listens for the arrows only after the pick-up has been measured.
  for (const key of ['Space', 'ArrowLeft', 'Space']) {
    await page.keyboard.press(key)
    await page.waitForTimeout(250)
  }
  await page.waitForTimeout(700)
  const keyed = await page.evaluate(async () => (await window.newtab.prefs()).customSites.map((site) => site.title))
  await firstTile.focus()
  await page.keyboard.press('Enter')
  const enterOpened = await page.waitForURL('https://example.com/one', { timeout: 5_000 }).then(() => true, () => false)
  await page.goto(newtab)
  await page.waitForTimeout(600)

  // How many sites show and in how many columns, from Settings.
  await page.evaluate(async () => {
    const prefs = await window.newtab.prefs()
    await window.newtab.setPrefs({ siteRow: { ...prefs.siteRow, count: 4, columns: 5, size: 'small' } })
  })
  await page.goto(newtab)
  await page.waitForTimeout(600)
  const rowColumns = await page.locator('nav[aria-label="常用网站"]').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)
  const sitesRow = { siteBack, dragged, removeKey, keyed, enterOpened, rowColumns }
  await page.evaluate(async () => {
    const prefs = await window.newtab.prefs()
    await window.newtab.setPrefs({ siteRow: prefs.siteRow }) // keep the size, restore nothing else
  })

  // Beside the greeting, a step quieter: the day in the Chinese calendar,
  // as a tail to the sentence rather than a line of its own.
  const greeting = await page
    .locator('p')
    .filter({ hasText: /^(夜深了|早上好|中午好|下午好|晚上好)，/ })
    .first()
    .evaluate((el) => {
      const tail = [...el.querySelectorAll('span')].find((s) => (s.textContent ?? '').startsWith('农历'))
      return {
        text: el.textContent ?? '',
        tail: tail?.textContent ?? null,
        smaller: tail ? getComputedStyle(tail).fontSize !== getComputedStyle(el).fontSize : false,
      }
    })

  // Settings open as a column on the right, a quarter of the window, with the
  // new tab still drawn beside it: a list of sections on the left of the
  // column, one section at a time — the page itself never goes away.
  // A button in the corner opens it (the edge trigger is gone).
  await page.getByRole('button', { name: '设置' }).click()
  await page.waitForTimeout(400)
  const panel = page.getByRole('complementary', { name: '设置' })
  const settingsOpened = await panel.getByRole('navigation', { name: '设置分类' }).isVisible().catch(() => false)
  const settingsPanel = await panel.getByRole('navigation', { name: '设置分类' }).isVisible().catch(() => false)
  const panelWidth = await panel.boundingBox().then((box) => Math.round(box?.width ?? 0))
  // The grip on its left edge drags it wider, and the width is kept.
  const grip = await panel.getByRole('separator', { name: '调整设置的宽度' }).boundingBox()
  if (grip) {
    await page.mouse.move(grip.x + 1, 300)
    await page.mouse.down()
    await page.mouse.move(grip.x - 79, 300, { steps: 6 })
    await page.mouse.up()
    await page.waitForTimeout(400)
  }
  const draggedWidth = await panel.boundingBox().then((box) => Math.round(box?.width ?? 0))
  // The page beside it is still the new tab, and narrower by the column.
  const besideStillHome = (await page.locator('time').count()) > 0
  const sections = await panel.getByRole('navigation', { name: '设置分类' }).getByRole('button').allInnerTexts().catch(() => [])
  // A section opens in place; the appearance one has the theme.
  await panel.getByRole('button', { name: '外观' }).click()
  const theme = await panel.getByRole('button', { name: '深色' }).isVisible().catch(() => false)
  // The platform section lists the seven sites, and each one's settings open
  // its own page. Nothing is added or configured here: no provider of the
  // user's own, no API to set up.
  await panel.getByRole('button', { name: 'AI 平台' }).click()
  // The list is read from the worker: wait for its rows before counting them.
  await panel.getByRole('button', { name: /DeepSeek 的设置/ }).waitFor({ timeout: 5_000 }).catch(() => {})
  const platformRows = await panel.getByRole('button', { name: /的设置$/ }).count()
  await panel.getByRole('button', { name: /DeepSeek 的设置/ }).click().catch(() => {})
  const usage = await panel.getByRole('button', { name: '打开网页' }).first().isVisible().catch(() => false)
  const noSiteApi = (await panel.getByText('使用方式').count()) === 0
  const noProvider = (await panel.getByRole('button', { name: /新增提供商|使用 magpie/ }).count()) === 0
  const stillHome = await page.locator('time').count()

  // The backup (Settings → 关于): the prefs and the settings in one file,
  // nothing secret, and importing it again leaves the same prefs here.
  const backup = await page.evaluate(async () => {
    const text = await (await window.newtab.exportBackup()).text()
    const data = JSON.parse(text)
    const file = new File([text], 'backup.json', { type: 'application/json' })
    const before = await window.newtab.prefs()
    await window.newtab.importBackup(file)
    const after = await window.newtab.prefs()
    return {
      format: data.format,
      secrets: 'apiKeys' in data.settings || 'providers' in data.settings,
      theme: data.prefs?.theme ?? null,
      same: after.theme === before.theme && after.layout === before.layout,
    }
  })
  const backedUp = backup.format === 'baseplate-backup' && !backup.secrets && backup.theme !== null && backup.same

  console.log(
    JSON.stringify(
      {
        id,
        title: await page.title(),
        clock,
        firstPaint,
        sites,
        hint,
        openedAddress: opened,
        searched,
        suggested,
        boxAfterTab,
        pinned: pinned === 1,
        pinnedSearch,
        rowsBefore,
        chosenRow,
        switched,
        places,
        pictured,
        layout: { split: layoutSplit, back: layoutBack, addedSite, siteGone },
        sitesRow,
        greeting,
        settingsPanel,
        sections,
        theme,
        usage: usage && noSiteApi,
        panelWidth,
        draggedWidth,
        openedByButton: settingsOpened,
        besideStillHome,
        platformRows,
        noProvider,
        stillHome,
        focus,
        picker,
        identity,
        kept,
        siteTabsAtInstall: atInstall,
        afterRestart,
        backup,
        errors,
        out,
      },
      null,
      1,
    ),
  )
  // No site opens on its own: not at install, not for the list. The settings'
  // list holds exactly the seven sites, each with its own page. The backup
  // goes out and comes back.
  if (atInstall !== 0 || errors.length || platformRows !== 7 || !noProvider || !usage || !noSiteApi || !backedUp || !places.bookmark || !places.history || !places.pinyin || !places.learned || !places.forgotten || !places.localScope || places.command.rows < 5 || !switched.activeDescendant || !switched.escapeLetsGo || !places.clock.twelve || !places.clock.seconds || !places.clock.stacked || !places.clock.large ||
    !sitesRow.siteBack || sitesRow.dragged[0] !== '第二' || sitesRow.removeKey.label !== '删掉 第一' || sitesRow.removeKey.opacity !== '1' || sitesRow.keyed[0] !== '第一' || !sitesRow.enterOpened ||
    sitesRow.rowColumns !== 5 || !places.dayLine.shown ||
    !(greeting.tail ?? '').startsWith('农历') || !greeting.smaller || !places.options.sections.includes('快捷键') || !places.entryways.menuAdded || firstPaint.drewAfterPrefsMs === null || firstPaint.drewAfterPrefsMs > 500 || firstPaint.readyMs > 4000 || places.synced.layout !== 'split' || places.synced.hiddenSites !== null || places.entryways.omnibox !== 'bp' || !places.commandBar.shown || !places.commandBar.opened || !places.commandBar.fromCommand || !places.commandBar.closed || !places.bing.shown || !places.bing.kept || !places.bookmarks.barShown || !places.bookmarks.folderOpened || !suggested.ok || panelWidth !== 360 || draggedWidth !== 440 || !settingsOpened || !besideStillHome ) process.exitCode = 1
} finally {
  await context.close()
  fs.rmSync(profile, { recursive: true, force: true })
}
