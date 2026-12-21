# Baseplate

[English](README.md) | [中文](README.zh-CN.md)

Baseplate replaces Chrome’s new tab with a Chinese-language search and AI box.
Ask Claude, DeepSeek, Kimi, ChatGPT, 豆包, 千问 or 元宝 through your signed-in
browser tabs. You can compare their replies on the new tab and choose a platform
to review them. Each site manages its own account and chat history.

[Install](#install) · [Architecture](docs/architecture.md) · [Verification](docs/verification.md)

## What it does

### Search, navigate or ask

With one AI selected and a plain draft, **Enter** opens an address, searches
short keywords, or sends a question to the AI. Check the action shown before
sending. An exact URL match switches to the existing tab. A frequent site's
name prefix can also trigger direct navigation.

| Key | Action |
| --- | --- |
| ⌘/Ctrl + Enter | Search the web |
| Shift + Enter | Ask the AI when the suggested action is search. Otherwise insert a line break in the draft. |
| ↑ / ↓ or Ctrl + P / N | Highlight a suggestion. Enter runs it. |
| ⌘/Ctrl + 1–8 | Run a numbered suggestion |
| Tab | Pin a recognized prefix, otherwise cycle available AI pairs such as Claude + DeepSeek |
| Shift + Tab | Cycle AI platforms |
| @ | Choose a platform or attach a source |
| / | Focus the box from elsewhere on the page |
| Esc | Dismiss the active layer or clear the draft |

Try `gh ` for GitHub or `bd ` for Baidu. Pin `bm `, `hist ` or `tabs ` to
search bookmarks, history or open tabs locally. Enter opens the first match
and stays put on an empty result. Suggestions support pinyin and remembered
choices. Commands include `/settings`, `/layout split`, `/theme`, `/new` and `/help`.

### Bring material into a question

- **@** lets you choose a tab or group from the current window. At submission,
  the selected platforms receive the title, full URL and up to 12,000 characters
  of body text per page. Choosing the clipboard reads up to 12,000 characters
  of text. Remove a source by clicking its chip before sending.
- **Alt + ↓ → 快捷工具** offers 总结网页 for one page and 对比网页 for two to
  four. Review and edit the selection or main text (up to 8,000 characters
  per page), then choose 加入提问. Enter sends the titles, hostnames, excerpts
  and your question. Paste manually for restricted pages. Translation and
  rewriting use your own text.
- Search suggestions pause for attached context and tools. Settings → 搜索 →
  打开的标签页 controls tab sources and both webpage tools on the new tab.
  Settings → 新标签页 controls AI shortcuts.

### Compare answers

Choose 一家 for a site tab or 多家 for reusable tiled windows. The target
picker keeps your draft. Model, reasoning and file support depend on each
site's controls. After successful delivery, Baseplate returns to the new tab
and displays the current replies. Keep the source tabs open. Use 重新读取
after a read timeout, or 返回首页 to leave the results.

After all replies finish, choose 裁判模型 and click **一键交叉评审**.
This sends the named replies to a new chat on that platform. Repeating the
review creates another chat. Check the material before sharing across sites.

### Customize the new tab

- Click the header clock for focus mode. Click again or press Esc to return.
  The optional daily line comes from a local list.
- **Alt + ↓** toggles the workspace. Reorder sites in 全部站点, open a bookmark
  bar or grid in 精选书签, or format JSON and write local notes in 快捷工具.
  The home row shows up to six shortcuts. Drawer columns adapt to available space.
- **⌘/Ctrl + ,** opens Settings. Preview 居中, 靠左 or 分栏 and six backgrounds
  (光韵 by default, 山湖, 光斑, ASCII 动画, 纯色 or 图片). Pictures can come
  from Bing, a URL, an upload up to 15 MB or the 12-image library.
- On desktop, resize Settings by dragging its left edge or focusing it and
  pressing the arrow keys. Double-click to restore 360 px. The workspace
  stays usable alongside it. Below 640 px Settings fills the screen.

### Around the browser

- **⌘/Ctrl + K** opens a separate command box on the new tab. Esc restores
  the original draft. **⌘/Ctrl + Shift + K** opens the command bar on supported
  webpages. It can submit directly to one or several platforms. Rebind it at
  `chrome://extensions/shortcuts`.
- Type `bp` in the address bar followed by an address or question. Addresses
  open directly and questions become new-tab drafts.
- Right-click a link or page to add it to frequent sites.
- On AI sites, 「换一家问」 forwards the question and up to six recent messages
  to another platform. Disable it under AI 平台.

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
| 新标签页 | Layout, clock on/off and its format, face, size, font and weight, daily line, workspace visibility and AI tools, bookmark view |
| 常用网址 | Tile count, live preview, size, corner radius, names; your own sites; restore hidden built-in sites |
| 搜索 | Default search engine (browser default or Google/必应/百度/DuckDuckGo), what the box lists, remembered picks, custom prefixes, focus-the-box-on-open |
| AI 平台 | Drag to reorder, switch platforms on/off, the 「换一家问」 row, open a platform's site |
| 快捷键 | The keys, and the links to rebind the command bar and open Settings in a tab |
| 关于 | Version, where conversations and accounts live, export/import a backup |

Small appearance and behaviour choices sync with the browser account. The
picture, hidden sites, the settings column's width and the backdrop choice stay
on this computer. A backup file holds the preferences and platform settings;
the background picture is not in it.

## Privacy and data

The extension uses the AI sites, search suggestions, favicons, selector
updates and optional remote pictures. Search suggestions can send typed
keywords to the engine. Disable them under 搜索 to keep drafts local while
typing. The page script supports the command bar and reads page text on
request. AI adapters read current replies for display, relay and review.
The extension keeps round identifiers and tab references in session storage.
Chat history lives on the sites. Backups exclude notes and reply text.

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
| `storage.session` | Round IDs and tab references, panel window registry, adapter health, selector fallbacks, an in-flight search marker, this session's favicon answers |
| `localStorage` | Notes, last target and platform selection, focus preference |
| IndexedDB (`baseplate-newtab`) | The background picture and the kept picture library |
| Backup file (exported by hand) | Preferences and platform settings, no pictures |

## Install

You need Chrome and signed-in sessions on the AI sites you want to ask. For
development, Node.js 24 and npm (the CI workflow uses Node 24).

```bash
npm ci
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
| `npm run ext:send` | single-site delivery and attachments (see the [focus check](docs/verification.md)) |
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
