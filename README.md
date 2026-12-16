# Baseplate

[English](README.md) | [中文](README.zh-CN.md)

Baseplate is a Chrome extension that replaces the new tab page with one box.
Type a question and it is asked on Claude, DeepSeek, Kimi, ChatGPT, 豆包, 千问
or 元宝 — on each site's own signed-in page, not through an API. Type an
address and it opens; press ⌘Enter (Ctrl+Enter) and the web is searched. The
rest of the page is what a new tab page has: a clock and greeting with the
Chinese calendar date beside it, frequent sites, bookmarks, history, and a
background.

There is no account, no proxy, no server and no API key. The extension types
into pages your browser is already signed in to, and the answers stay on those
sites. Baseplate keeps no chat history, no conversation list and no sign-in
state of its own.

The whole interface is in Chinese. It is built with WXT (Manifest V3), React,
TypeScript and Tailwind CSS; the extension's worker and content scripts live
beside the UI in the same repository.

## What it does

### One box

- **Enter** asks the selected platform. If the text is an address
  (`example.com`, `localhost:3000`, an `http(s)://` URL), Enter opens it
  directly. An exact match switches to the existing tab. **⌘Enter / Ctrl+Enter** searches the web with the browser's search
  engine.
- Under the box, as you type: open tabs, bookmarks, history, frequent sites,
  the search engine's suggestions, and pages you picked before for the same
  text. Pinyin works too — letters find a Han title, and a Han word finds an
  address (`百度` → `baidu.com`).
- Type a prefix and press **Tab** to pin it: `gh ` searches GitHub, `bd `
  searches 百度, `bm ` lists bookmarks, `hist ` lists history, `tabs ` lists
  open tabs. In those three local scopes, Enter opens the first match and
  stays on the page when there are no results. Add prefixes in Settings.
- Click the platform icon to switch targets and keep your draft. **Shift+Enter**
  adds a line and the box grows as you type.
- **↑ / ↓** choose a row, **⌘1–⌘8 / Ctrl+1–8** runs one, **Shift+Tab** cycles
  the AI platforms, **@** opens the platform picker, **/** focuses the box,
  **Esc** clears or steps back.
- Slash commands: `/settings`, `/layout` (`/layout split` applies immediately),
  `/theme`, `/new`, `/help`. Settings is where everything else lives.
- For one platform the box can choose a model, a thinking strength and
  attachments (text, images, documents). The choices are read from the site's
  own menus; files go through the site's own upload control. What a platform
  cannot take is said before the question is sent.

### AI shortcuts

Choose one open page to summarize or two to four to compare. Baseplate reads the
selection or the main text, up to 8,000 characters per page. Review and edit
the excerpts locally, then add them to the box. Press Enter to send the
titles, hostnames, excerpts and optional question to the selected platforms.
Restricted pages may require pasting the text manually.

Translation and rewriting use the text in the box. Search suggestions pause
in tool mode. Disable shortcuts in Settings → 新标签页. Turning off open tabs
under 搜索 also hides both page tools.

### One platform, or several

- **One platform:** its own site comes to the front, a new chat is opened and
  the question is typed and sent there. The answer is read on the site.
- **Several platforms:** each gets a real popup window, tiled over the screen
  the question came from, with its new chat open and the question sent. The
  same windows are reused for the next question. A platform whose page would
  not take the question is named under the box.
- While a question is on its way, a short transition names the destination and
  shows the address it is going to. Nothing of the conversation is rendered or
  kept by Baseplate.

### The new tab page

- **Clock and greeting:** 12- or 24-hour time, optional seconds, five sizes,
  two faces (plain or stacked), three fonts, three weights; the date, a
  greeting for the hour, and the lunar date beside it. An optional 「每日一句」
  line comes from a fixed local list.
- **Three layouts:** centred, left-aligned, or split (clock on one side, box
  and sites on the other).
- **Backgrounds:** offline sunrise and aurora scenes follow the theme, alongside drifting colour blobs (four palettes), the ASCII ocean
  (fish, surface ripples and click splashes, each off to strong), a plain
  colour, or a picture — Bing's picture of the day, an image link, an upload
  (15 MB at most), or one kept in a 12-picture library. The ocean is inverted
  for the light theme and keeps clear of text and platform marks.
- **Sites row:** your own sites first, then the built-in list; drag to reorder,
  remove a tile and undo it for a few seconds, add a site from the page or from
  a page's right-click menu. Count, columns, tile size, corner radius and names
  are set in Settings. The history row shows the newest pages, one tile per
  site.
- **Bookmarks:** off, a bar under the box, or a grid of plates.
- **Settings:** a resizable column on the right edge, opened from the top bar
  or `/settings`, with the new tab still visible beside it. The same sections
  open on their own page (`options.html`).

### Around the browser

- **Command bar:** ⌘⇧K (Ctrl+Shift+K) on any page opens the same box in a
  shadow root. An address opens in that tab, a search searches with the
  browser's engine, and a question opens the new tab with it already in the
  box. The shortcut can be rebound at `chrome://extensions/shortcuts`.
- **Address bar:** type `bp`, then a question or an address. An address opens;
  anything else opens the new tab with the question in the box.
- **Right-click menu:** 「添加到常用网站」 on a page or a link adds it to the
  sites row.
- **「换一家问」:** after a site finishes answering, a small row under the last
  answer carries the question and the last six messages of the conversation to
  another platform, which opens in front and is asked there. It can be turned
  off in Settings.
- Tabs Baseplate opens on AI sites are kept in one collapsed tab group named
  Baseplate, and are reused rather than duplicated.

## Platforms

| Platform | Site | New chat |
| --- | --- | --- |
| Claude | `claude.ai` | `claude.ai/new` |
| DeepSeek | `chat.deepseek.com` | `chat.deepseek.com` |
| Kimi | `www.kimi.com` | `www.kimi.com` |
| ChatGPT | `chatgpt.com` | `chatgpt.com` |
| 豆包 | `www.doubao.com` | `www.doubao.com/chat/` |
| 千问 | `www.qianwen.com` | `www.qianwen.com` |
| 元宝 | `yuanbao.tencent.com` | `yuanbao.tencent.com/chat/` |

Each platform has its own plugin (name, address, new-chat address) and its own
selector set in [`selectors.json`](selectors.json). A selector change is a data
change, not an adapter change. The bundled set is updated from the repository
every six hours; if a platform's newest selectors stop matching its live page,
that platform falls back to the newest earlier revision that differs. The
worker diagnoses a failed call as a bot check, a signed-out page, or broken
selectors, so a page still loading is not reported as broken.

## Settings

| Section | What is there |
| --- | --- |
| 外观 | Theme (system, dark, light), background, blob palette, ocean levels, picture source and library |
| 新标签页 | Layout, clock on/off and its format, face, size, font and weight, daily line, the rows under the box and their order, bookmark view |
| 常用网址 | Tile count, columns, size, corner radius, names; your own sites; restore hidden built-in sites |
| 搜索 | Default search engine (browser default or Google/必应/百度/DuckDuckGo), what the box lists, remembered picks, custom prefixes, focus-the-box-on-open |
| AI 平台 | Drag to reorder, switch platforms on/off, the 「换一家问」 row, open a platform's site |
| 快捷键 | The keys, and the links to rebind the command bar and open Settings in a tab |
| 关于 | Version, where conversations and accounts live, export/import a backup |

Small appearance and behaviour choices sync with the browser account. The
picture, hidden sites, the settings column's width and the backdrop choice stay
on this computer. A backup file holds the preferences and platform settings;
the background picture is not in it.

## Privacy and data

Baseplate reaches only the hosts its job needs: the seven AI sites, Bing for
its picture of the day, the four search engines' suggestion endpoints, the
favicon services used when the browser's own cache has no icon, and the
repository for selector updates. Suggestion, picture and favicon requests are
made without cookies and without a referrer. The command bar's content script
runs on every page, but it only draws the bar and reads what you type; it does
not read the page.

There is no analytics, crash reporting, telemetry or font CDN.
[`test/no-tracking.test.ts`](test/no-tracking.test.ts) fails if the code names a
host that is not on its list, if a tracking library is added, or if a telemetry
call appears. Settings saved by an older version that carried provider keys or
API keys are cleaned when read, rather than left in storage.

Where things are kept:

| Storage | Contents |
| --- | --- |
| `storage.local` | New tab preferences, platform settings, downloaded selectors, model/effort cache, learned search engine, remembered row picks |
| `storage.sync` | The small preferences that travel with the browser account |
| `storage.session` | Panel window registry, adapter health, selector fallbacks, an in-flight search marker, this session's favicon answers |
| IndexedDB (`baseplate-newtab`) | The background picture and the kept picture library |
| Backup file (exported by hand) | Preferences and platform settings, no pictures |

## Install

You need Chrome and signed-in sessions on the AI sites you want to ask. For
development, Node.js 24 and npm (the CI workflow uses Node 24).

```bash
npm install
npm run build
```

Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked**,
and select `out-extension/chrome-mv3`. A new tab then opens Baseplate.

## Develop

```bash
npm run dev         # WXT, rebuilds while you edit
npm run typecheck   # both tsconfigs
npm test            # Vitest
npm run check:deps  # one library per job, one version each
npm run check:size  # bundle size budgets
npm run zip         # a packaged build
```

The browser checks drive a real Chromium through Playwright against stand-in
pages. They need no sign-in and send nothing to the AI sites:

| Command | What it shows |
| --- | --- |
| `npm run ext:check` | the pages render, no site opens by itself, Settings lists the seven platforms, the backup round-trips |
| `npm run ext:send` | a question typed in the new tab is put into a stand-in site's own page, in front |
| `npm run ext:panels` | several platforms at once, one tiled window each, reused next time |
| `npm run ext:relay` | one site's page carrying its question to another |
| `npm run ext:health` | a broken selector set, and the fallback revision taking over |
| `npm run ext:recover` | a site tab left without its content script and loaded again |

The unit suite also runs the DOM adapter against saved HTML from the seven
sites (`test/fixtures`), so selector work is checked without opening a browser.

## Project layout

| Path | What |
| --- | --- |
| `src/ui` | The React UI for the new tab and Settings; `@` points here |
| `src/page` | The plain-DOM work a content script does inside a site's page |
| `src/shared` | Code shared by the UI, content scripts and worker: platforms, selectors, box logic, preferences, types |
| `extension/entrypoints` | The service worker, content scripts, new tab and options entries |
| `extension/lib` | The worker's own libraries: adapters, panels, sender, settings, storage, backup |
| `extension/public` | Icons, platform marks, site icons, the theme boot script |
| `selectors.json` | Per-platform selectors, revisioned |
| `scripts/dev` | The browser checks |
| `test/` | Vitest suite (`test/ui` for the UI, `test/extension` for `extension/lib`) |

## License

[MIT](LICENSE)
