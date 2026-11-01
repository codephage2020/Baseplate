// Baseplate sends nothing about its user anywhere it was not asked to. The
// places it does reach are named here: the AI platforms' own pages, the search
// engine's suggestions, Bing's picture of the day, the favicon services a
// tile asks for a site the browser's own cache has no icon for, and a picture
// link the user typed. Anything else — analytics, crash reports, a font CDN,
// a tracking pixel — is a failure of this test.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..')

/** Every source file the extension is built from. */
function sources(): { path: string; text: string }[] {
  const dirs = ['src', 'extension']
  const files: string[] = []
  const walk = (dir: string) => {
    for (const entry of readdir(dir)) {
      const full = join(dir, entry)
      if (stat(full).isDirectory()) walk(full)
      else if (/\.(ts|tsx|js|css|html|json)$/.test(entry) && !full.includes('vendor/ascii-sharks')) files.push(full)
    }
  }
  for (const dir of dirs) walk(join(root, dir))
  return files.map((path) => ({ path: path.replace(`${root}/`, ''), text: readFileSync(path, 'utf8') }))
}

const readdir = readdirSync
const stat = statSync

/** A host the extension may reach, and why. */
const ALLOWED = [
  // The AI platforms' own pages (host_permissions in wxt.config.ts).
  /(^|\.)claude\.ai$/,
  /(^|\.)deepseek\.com$/,
  /(^|\.)kimi\.com$/,
  /(^|\.)moonshot\.cn$/,
  /(^|\.)chatgpt\.com$/,
  /(^|\.)doubao\.com$/,
  /(^|\.)qianwen\.com$/,
  /(^|\.)yuanbao\.tencent\.com$/,
  // The search engines' suggestion endpoints.
  /(^|\.)google\.com$/,
  /(^|\.)bing\.com$/,
  /(^|\.)baidu\.com$/,
  /(^|\.)duckduckgo\.com$/,
  // The favicon services the new tab asks for a site the browser's own cache
  // has no icon for (src/shared/favicon-services.ts), fetched without cookies
  // or a referrer: nothing goes to them but the host itself.
  /(^|\.)gstatic\.com$/,
  /(^|\.)yandex\.net$/,
  /(^|\.)favicon\.im$/,
  // The selector fixes pushed to the repository (extension/lib/selector-store.ts).
  /^raw\.githubusercontent\.com$/,
  // Named in comments (where a vendored file comes from, how an address is
  // written); nothing is fetched from it.
  /^github\.com$/,
]

/**
 * Hosts a file *opens* rather than fetches: the search scopes' own search
 * pages and the sites row's built-in tiles, which the browser goes to on the
 * user's Enter or click, and nothing in them runs until it does. Named apart,
 * because they are links, not requests.
 */
const LINKED = /(search-scopes|newtab)\.ts$/

/** A host that is not a request at all: a placeholder written in a comment or a form. */
const PLACEHOLDER = /(example|your-|localhost|placeholder|invalid)/

describe('nothing is sent to a host that is not named', () => {
  it('names every host a request goes to, and nothing else in code', () => {
    const hosts = new Set<string>()
    for (const file of sources()) {
      if (LINKED.test(file.path)) continue
      for (const match of file.text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) hosts.add(match[1].toLowerCase())
    }
    const unknown = [...hosts].filter((host) => !ALLOWED.some((allowed) => allowed.test(host)) && !PLACEHOLDER.test(host))
    expect(unknown, `unnamed hosts: ${unknown.join(', ')}`).toEqual([])
  })

  it('carries no analytics or crash-reporting library', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
    const tracking = names.filter((name) =>
      /analytics|sentry|bugsnag|rollbar|datadog|mixpanel|amplitude|posthog|segment|gtag|umami|plausible|matomo|hotjar|fullstory|logrocket/i.test(name),
    )
    expect(tracking).toEqual([])
  })

  it('has no telemetry call in its code', () => {
    const calls = /\b(gtag|ga\(|analytics\.|mixpanel|amplitude|posthog|Sentry|dataLayer|fbq\()/
    const hits = sources()
      .filter((file) => calls.test(file.text))
      .map((file) => file.path)
    expect(hits).toEqual([])
  })
})
