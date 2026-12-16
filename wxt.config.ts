import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'wxt'
import { COMMAND_BAR_KEYS } from './src/shared/command-bar'
import { FAVICON_ORIGINS } from './src/shared/favicon-services'
import { SITE_PLATFORMS } from './src/shared/platforms'
import { SUGGEST_ORIGINS } from './src/shared/search-engines'

// The Chrome extension: a new tab page and its UI, the sites' own pages
// driven by content scripts, and a service worker in between.
export default defineConfig({
  // WXT points '@' at srcDir and won't let config change it; the UI's components
  // import from '@/', so srcDir is the UI and the extension's own entrypoints
  // live beside it.
  srcDir: 'src/ui',
  entrypointsDir: '../../extension/entrypoints',
  publicDir: 'extension/public',
  outDir: 'out-extension',
  // No auto-imports: srcDir holds the UI's components and hooks, not WXT's.
  imports: false,
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Baseplate',
    description: 'AI 时代的新标签页：一个框问 Claude、DeepSeek、Kimi、ChatGPT、豆包、千问、元宝，也能搜索和打开网址。',
    // favicon: the sites' icons through chrome-extension://…/_favicon/.
    // alarms: list sync and selector downloads survive the worker's idle suspension.
    // topSites and search: the new tab's frequent sites, and searching with
    // the browser's own default engine.
    // contextMenus: 添加到常用网站 on a page's right-click menu.
    // tabGroups: the sites' tabs the extension keeps, in one collapsed group.
    // bookmarks and history: rows under the new tab's box, read in the page.
    // system.display: the screen's work area, so the platform panels are tiled
    // inside it (read only; no site is told anything).
    permissions: ['storage', 'scripting', 'tabs', 'favicon', 'alarms', 'topSites', 'search', 'contextMenus', 'tabGroups', 'bookmarks', 'history', 'system.display'],
    // No toolbar button: the new tab is the way in, and the command bar the
    // way from any page (⌘⇧K; the user can rebind it at
    // chrome://extensions/shortcuts).
    commands: {
      // The command bar on any page: the new tab's box where the user is.
      'open-command-bar': {
        suggested_key: { default: COMMAND_BAR_KEYS.other, mac: COMMAND_BAR_KEYS.mac },
        description: '在任何网页上打开命令栏',
      },
    },
    web_accessible_resources: [{ resources: ['command.html'], matches: ['<all_urls>'] }],
    host_permissions: [
      // GitHub tabs opened before installation have no command-bar listener.
      // Allow on-demand extraction without reloading a draft issue or review.
      'https://github.com/*',
      ...SITE_PLATFORMS.map((p) => `${new URL(p.url).origin}/*`),
      // Bing's picture of the day (its JSON and the picture it names), fetched
      // without cookies. A link's picture asks for its host when it is saved.
      'https://www.bing.com/*',
      // The search engines' suggestion endpoints, fetched without cookies.
      ...SUGGEST_ORIGINS,
      // The favicon services the page asks when the browser's own cache has
      // no icon for a site (src/shared/favicon-services.ts), fetched without
      // cookies or a referrer.
      ...FAVICON_ORIGINS,
    ],
    // "bp" in the address bar: the new tab's box, without opening one first.
    omnibox: { keyword: 'bp' },
  },
  vite: () => ({
    plugins: [tailwindcss()],
    build: {
      rollupOptions: {
        output: {
          // Motion is one big library shared by every page that moves; its own
          // chunk keeps any single file from carrying the whole of it.
          advancedChunks: { groups: [{ name: 'motion', test: /node_modules[\\/]motion/ }] },
        },
      },
    },
  }),
})
