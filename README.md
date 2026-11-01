# Baseplate

[English](README.md) | [中文](README.zh-CN.md)

An AI-era new tab page for Chrome. Where a new tab has a search box,
Baseplate has one box that asks Claude, DeepSeek, Kimi, ChatGPT, 豆包,
千问 or 元宝 — through each site's own signed-in page. It opens a typed
address and searches the web too, and carries what a new tab page has: the
clock with the Chinese date beside its greeting, frequent sites, bookmarks,
a background.

There is no account, no proxy and no server of its own. The extension types
into the pages your browser is already signed in to, and the answers stay
there: Baseplate keeps no chat history, no list of conversations and no
sign-in state of its own.

## What it does

- **One box.** Enter sends a question to the platforms you chose. Text that
  is an address opens in the tab; ⌘Enter (Ctrl+Enter) searches the web with
  your browser's engine. Under the box: open tabs, bookmarks, history,
  frequent sites, the engine's suggestions, and pinyin matches — Tab locks a
  prefix (`gh `, `bd `) to search one source only.
- **Several at once.** Ask more than one platform and each gets its own real
  window, tiled over the screen with the new chat open and the question
  typed and sent there. The same windows come back for the next question.
- **The new tab.** Clock (12 or 24 hours, seconds, two faces, three sizes)
  with the lunar date beside its greeting; frequent sites, your own pinned
  first and draggable; bookmarks as a bar or a grid; a line for the day; and
  a background — the ASCII ocean, a plain colour, or a picture from Bing's
  day, a link, an upload, or a kept library. Three layouts.
- **Settings** live in a sidebar on the right edge: appearance, the new tab,
  the platforms and their order, the shortcuts, and backup/restore.
- **Anywhere in the browser.** ⌘⇧K opens the same box as a command bar on
  any page, `bp` in the address bar opens the new tab with the question
  already in the box (an address typed there opens it), and a site's own
  answer carries a 「换一家问」 row that asks the same question of another
  platform.

Signing in happens on each site, in your own Chrome. Baseplate only types
into that signed-in page; it never asks for an API key.

## Privacy

Nothing is sent anywhere you did not ask it to go. Every host the code
reaches is named in [test/no-tracking.test.ts](test/no-tracking.test.ts),
and the suite fails on one that is not — including analytics, crash
reporting and font CDNs. Your settings and pictures stay in this browser's
storage; the conversations stay on the sites, and the backup file in
Settings → 关于 is the only copy that leaves, and only when you export it.

## Install

```bash
npm install
npm run build
```

Open `chrome://extensions`, turn on Developer mode, choose **Load
unpacked**, and pick `out-extension/chrome-mv3`. A new tab opens the page.

The interface is Chinese only. You need signed-in sessions on the AI sites
you want to ask — Baseplate types into those sessions, it does not hold
accounts of its own.

## Develop

```bash
npm run dev         # WXT, rebuilds as you edit
npm run typecheck
npm test
npm run check:deps  # one library per job, one version each
npm run check:size  # bundle budgets
```

Browser checks drive real Chrome with the built extension against stand-in
pages — no sign-in, and nothing sent to the AI sites:

| command | what it shows |
| --- | --- |
| `npm run ext:check` | the pages draw, no site opens on its own, Settings lists the seven sites |
| `npm run ext:send` | a question typed on the new tab is asked on the stand-in site's own page, in front |
| `npm run ext:panels` | several platforms at once, one tiled window each, reused next time |
| `npm run ext:relay` | one site's page carrying its question to another |
| `npm run ext:health` | a site's selectors stop matching, and the bundled revision takes over |
| `npm run ext:recover` | a site tab reloaded without its content script |

## Where things live

| path | what |
| --- | --- |
| `src/ui` | the pages' React UI (`@` is this directory) |
| `src/page` | the DOM work a content script does inside a site's page |
| `src/shared` | what the UI, the content scripts and the worker all use: platforms, selectors, box logic, types |
| `extension/` | the service worker, content scripts, page entries and the extension's own libraries |
| `scripts/dev` | the browser checks above |
| `test/` | the suite (`test/ui` for the UI, `test/extension` for `extension/lib`) |

Before changing a part, read [docs/architecture.md](docs/architecture.md)
for what it is responsible for and how it fails,
[LESSONS.md](LESSONS.md) for what went wrong before,
[docs/verification.md](docs/verification.md) for the checks a change shows
before it is committed, and [docs/frontend.md](docs/frontend.md) before
touching the UI. [PRODUCT.md](PRODUCT.md) says what Baseplate is for.

## Notes

An open-source personal project: developed in one person's Chrome, loaded
unpacked, not published to the Chrome Web Store. It began as an Electron
desktop app, retired once the extension covered it.

## License

[MIT](LICENSE)
