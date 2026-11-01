// The build's size, held to a budget: the extension is a new tab page and a
// service worker, not an app, and a dependency that doubles the download is
// argued for, not slipped in.
//
//   npm run build && npm run check:size
//
// Budgets are in bytes, total and for the largest chunk, with room to grow:
// raise one on purpose, in the same commit that grows the build.
import fs from 'node:fs'
import path from 'node:path'

const out = path.resolve(import.meta.dirname, '../out-extension/chrome-mv3')
const BUDGET = {
  /** The whole unpacked build: JS, CSS, icons, HTML. */
  total: 2.6 * 2 ** 20,
  /** One file, so no single chunk grows into the page's whole cost. */
  chunk: 620 * 2 ** 10,
  /** The content scripts run on every page: they must stay small. */
  contentScript: 80 * 2 ** 10,
}

if (!fs.existsSync(out)) {
  console.error(`check:size: no build at ${out} — run npm run build first`)
  process.exit(1)
}

/** Every file under `dir`, with its size. */
function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? files(full) : [{ path: full, size: fs.statSync(full).size }]
  })
}

const all = files(out)
const total = all.reduce((sum, file) => sum + file.size, 0)
const js = all.filter((file) => file.path.endsWith('.js'))
const largest = js.reduce((big, file) => (file.size > big.size ? file : big), { path: '', size: 0 })
const scripts = js.filter((file) => file.path.includes(`${path.sep}content-scripts${path.sep}`))
const largestScript = scripts.reduce((big, file) => (file.size > big.size ? file : big), { path: '', size: 0 })

const kb = (bytes) => `${(bytes / 1024).toFixed(0)} kB`
const problems = []
if (total > BUDGET.total) problems.push(`the build is ${kb(total)}, over its ${kb(BUDGET.total)} budget`)
if (largest.size > BUDGET.chunk) problems.push(`${path.relative(out, largest.path)} is ${kb(largest.size)}, over ${kb(BUDGET.chunk)}`)
if (largestScript.size > BUDGET.contentScript) {
  problems.push(`${path.relative(out, largestScript.path)} is ${kb(largestScript.size)}, over ${kb(BUDGET.contentScript)}`)
}

console.log(
  `check:size: ${kb(total)} in all (of ${kb(BUDGET.total)}), largest ${path.relative(out, largest.path)} ${kb(largest.size)} (of ${kb(BUDGET.chunk)}), content scripts ${kb(largestScript.size)} (of ${kb(BUDGET.contentScript)})`,
)
if (problems.length) {
  for (const problem of problems) console.error(`check:size: ${problem}`)
  process.exit(1)
}
