// Renders extension/icon/icon.svg to the PNG sizes Chrome uses
// (extension/public/icon/<size>.png, which WXT puts in the manifest).
//
//   node scripts/build-ext-icon.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright'

const root = path.resolve(import.meta.dirname, '..')
const svg = fs.readFileSync(path.join(root, 'extension/icon/icon.svg'), 'utf8')
const out = path.join(root, 'extension/public/icon')
fs.mkdirSync(out, { recursive: true })

const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright')
const executablePath = fs.existsSync(cache)
  ? fs.readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse()
      .map((d) => path.join(cache, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'))
      .find((p) => fs.existsSync(p))
  : undefined

const browser = await chromium.launch({ executablePath })
try {
  for (const size of [16, 32, 48, 128]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`)
    await page.screenshot({ path: path.join(out, `${size}.png`), omitBackground: true })
    await page.close()
  }
} finally {
  await browser.close()
}
console.log(`extension/public/icon/{16,32,48,128}.png`)
