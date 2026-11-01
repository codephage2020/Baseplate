// Saves an anonymized copy of a site's page as a test fixture
// (test/fixtures/<platform>.html), for when a site changes its markup.
//
//   1. In Chrome, open a conversation on the site once its messages show,
//      with the sidebar's list drawn. In DevTools' Elements panel, right-click
//      <html> → Copy → Copy outerHTML, and save it to a file.
//   2. node scripts/capture-fixture.mjs <platform> <saved.html>
//
// The copy keeps the page's structure (tags, classes, data-/aria- attributes)
// and drops scripts, styles, media and URLs. Text is replaced with filler of the
// same shape, except programming language names such as "Rust" or "python",
// which code block toolbars use as language labels. Conversation content does
// not survive. The saved page is yours: delete it afterwards.
import fs from 'node:fs'
import path from 'node:path'
import { JSDOM } from 'jsdom'

const root = path.join(import.meta.dirname, '..')
const selectorSet = JSON.parse(fs.readFileSync(path.join(root, 'selectors.json'), 'utf8'))
const [platform, saved] = process.argv.slice(2)
const URLS = {
  claude: 'https://claude.ai/',
  deepseek: 'https://chat.deepseek.com/',
  kimi: 'https://www.kimi.com/',
  chatgpt: 'https://chatgpt.com/',
  doubao: 'https://www.doubao.com/',
  tongyi: 'https://www.qianwen.com/',
  yuanbao: 'https://yuanbao.tencent.com/',
}
if (!selectorSet.platforms[platform] || !saved) {
  console.error(`usage: node scripts/capture-fixture.mjs <${Object.keys(selectorSet.platforms).join('|')}> <saved.html>`)
  process.exit(1)
}

const dom = new JSDOM(fs.readFileSync(saved, 'utf8'), { url: URLS[platform] ?? 'https://example.test/' })
// A page copied before it drew makes a fixture that fails the tests for the wrong reason.
const selectors = selectorSet.platforms[platform]
const messages = dom.window.document.querySelectorAll(selectors.message).length
// A list of rows rather than links (Doubao, Qianwen, Yuanbao) counts its rows.
const links =
  dom.window.document.querySelectorAll(selectors.historyLink ?? 'a[href]').length +
  (selectors.historyItem ? dom.window.document.querySelectorAll(selectors.historyItem).length : 0)
if (!(messages > 0 && links > 0)) {
  console.error(`${platform}: the saved page has no messages (${messages}) or sidebar links (${links}); copy it once the conversation shows`)
  process.exit(1)
}

/** The page, kept to its structure: what the selectors look for, none of its words. */
const snapshot = ({ document, location, NodeFilter }) => {
  const KEEP_ATTR = /^(class|id|role|type|name|placeholder|contenteditable|disabled|tabindex|href|aria-[\w-]+|data-[\w-]+)$/
  // Language names stay so code-block toolbar labels still work as labels.
  const KEEP_WORD = /^(bash|c|c\+\+|cpp|c#|css|diff|go|html|java|javascript|js|json|kotlin|markdown|plaintext|python|rust|ruby|sh|shell|sql|swift|text|toml|ts|tsx|typescript|xml|yaml|zsh)$/i
  const filler = (text) =>
    text.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu, '字').replace(/[A-Za-z0-9]/g, 'x')
  const root = document.documentElement.cloneNode(true)
  // An <img> stays, its src dropped below with every other URL: a signed-in
  // marker can be the avatar (Qianwen's).
  root.querySelectorAll('script, style, link, meta, noscript, iframe, video, audio, canvas, source, picture').forEach((e) => e.remove())
  root.querySelectorAll('svg').forEach((svg) => svg.replaceChildren())
  const cjk = (text) =>
    text.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu, '字')
  for (const el of root.querySelectorAll('*')) {
    for (const attr of [...el.attributes]) {
      if (!KEEP_ATTR.test(attr.name)) el.removeAttribute(attr.name)
      // Labels, and any value with spaces (prose, not an id), carry content
      // such as conversation titles: replace all of it. Elsewhere only CJK
      // text, so ids and class names that selectors use survive.
      else if (
        /^(aria-label|aria-description|data-title|placeholder)$/.test(attr.name) ||
        (attr.name !== 'class' && /\s/.test(attr.value.trim()))
      )
        el.setAttribute(attr.name, filler(attr.value))
      else el.setAttribute(attr.name, cjk(attr.value))
    }
    if (el.tagName === 'TEXTAREA') el.textContent = ''
    // Same-site link paths stay (conversation ids, no content) for the listing tests.
    const href = el.tagName === 'A' ? el.getAttribute('href') : null
    if (href) {
      const url = URL.parse(href, location.href)
      if (url?.hostname === location.hostname) el.setAttribute('href', url.pathname)
      else el.removeAttribute('href')
    }
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent
    if (!text.trim() || KEEP_WORD.test(text.trim())) continue
    n.textContent = filler(text)
  }
  root.querySelector('title')?.replaceChildren('fixture')
  return '<!doctype html>\n' + root.outerHTML
}

const html = snapshot(dom.window)
const file = path.join(root, 'test', 'fixtures', `${platform}.html`)
fs.writeFileSync(file, html)
console.log(`${file}: ${(html.length / 1024).toFixed(0)} KB`)
