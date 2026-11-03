# Architecture

Baseplate is a Chrome extension (WXT, MV3): an AI-era new tab page. Where a
new tab has a search box, it has one box that asks the web chat sites
(Claude, DeepSeek, Kimi, ChatGPT, 豆包, 千问, 元宝); it also opens a typed
address and searches the web, and it has what new tab pages have. It sends
through each site's own signed-in page: what the user sees in the original
page is what it types into, and where the answer is. Baseplate keeps no
conversation, no list and no sign-in state of its own — the sites do, as
they do when the user asks there. (It began as an Electron desktop app,
retired once the extension covered it.)

This page says what each part is responsible for, where its truth lives, and
how it fails. Before changing a part, read its section and the source it
links; [LESSONS.md](../LESSONS.md) has what went wrong before.

```
 Extension pages (React, src/ui)               new tab, settings, command bar
   │  window.baseplate (extension/lib/api.ts), runtime messages
 Service worker (extension/entrypoints/background.ts)   calls, sends, panels
   │                                            │  adapter messages (extension/lib/adapter-bridge.ts)
   │                                            Content script in a site's tab: DOM work (src/page)
 The site, signed in by the browser's own session
```

`npm run build` writes the extension to `out-extension/chrome-mv3`; load
that folder unpacked in Chrome.

## Pages

- **The new tab** ([`newtab/NewTabShell.tsx`](../src/ui/newtab/NewTabShell.tsx)).
  Does only what a new tab does: no list of conversations, nothing of a
  site's content. On the home screen
  the clock and greeting, the box, the sites under them, the layout and the
  settings in the sidebar on the right edge, over the user's picture,
  the ASCII ocean (`vendor/ascii-sharks`) or a plain tint. The ocean is as
  the user sets it under Settings → 外观 (`newtab.ocean`, each a level 0–3,
  2 as made, `OCEAN_SCALES` turning it into a multiplier): 鱼群 (how many
  fish, the sharks with them), 水面 (how much what swims and the
  pointer ripple the surface) and 点击效果 (how far and hard a click
  splashes); a change reaches the swimming water without starting it over
  (`OceanEngine.setOptions`). Either side of the time and the greeting,
  their bottoms on the greeting's, the chosen platforms' marks in ASCII, one per platform asked: the first chosen
  on the time's right, the next on its left, and so on outward
  ([`AsciiMarks.tsx`](../src/ui/newtab/AsciiMarks.tsx), drawn cell by cell
  the way the ocean draws a shark's hide by
  [`marks.ts`](../src/ui/newtab/marks.ts); the art in `marks-art.ts` is
  traced from each logo by `node scripts/dev/ascii-marks.mjs <svg dir>`.
  The drawing itself is shared ([`ascii-art.ts`](../src/ui/newtab/ascii-art.ts)):
  a search site the box would open (the picker's target, not a typed prefix)
  shows a mark made in the page from the site's icon
  ([`AsciiSiteMark.tsx`](../src/ui/newtab/AsciiSiteMark.tsx); `imageToArt`
  samples the icon cell by cell — a near-white inside a coloured icon
  (`isPaper`, YouTube's play triangle) counts as empty when the icon's own
  colour outnumbers it, so a knocked-out shape is a hole and not a tile in
  the tint — `tintOfImage` takes its colour, the mark is
  kept for the session, and an icon the browser has not cached draws
  nothing).
  With the clock widget off they sit over the box's
  right end instead, the first chosen rightmost. Their canvases are no
  taller than the time, so picking platforms never moves the clock or the
  box, and they are inverted with the water in a light theme. The areas the
  marks are drawn in are handed to the ocean as keep-out areas (`keepOut`,
  refs `NewTabShell` shares between them): fish are pushed out of them and
  sharks steer around them from a little ahead, so nothing swims over or
  under a mark. Every line of text the page draws over the water is handed
  in the same way, marked `data-over-water` and measured in one place by the
  shell (the time, the greeting, the box's hint, the sites' names), each with 10px of room for a body around it: a shark is
  steered by its snout, and a line only as tall as its glyphs is one its
  flank still sweeps. A shark passing under a line took it below 4.5:1 for
  as long as it was there, and the water's tiles are opaque, so nothing is
  drawn under text. Under the box are the rows (`newtab.rows`, in
  [`newtab.ts`](../src/shared/newtab.ts)): 常用网址, 历史网址 and 书签, each
  with its switch, their order set in Settings → 新标签页 (框下面排什么); a
  row turned off is not drawn and its source never read. The 常用网址 row is
  the sites the user added first, then a built-in list of the everyday ones
  (`DEFAULT_SITES`), not the browser's most visited — the 历史网址 row is
  already that (the newest pages, one tile a site, `recentHistory`); the
  书签 row shows the
  view Settings picks (a bar or a grid, below). The tiles' `+` opens a
  small form for an address, and removing a tile hides a built-in site or
  deletes an added one (`newtab.customSites`). A tile is
  dragged past another to reorder (`sites-order.ts`): it rearranges the
  user's own, or takes one of the built-in ones into them (dropped on one of
  the user's, where that one is; dropped on a built-in one, at the end). A
  tile
  taken off is offered back by the row for six seconds. How many show, the
  columns they wrap to (4, 5, 6, 8), the tile size, the icon ground's corner
  (方角, 圆角, 圆形) and whether the names show under the icons are
  `newtab.siteRow` (8 tiles, 4 columns, medium, 圆角, named as made), set in
  Settings → 常用网址. A tile wears no frame of its own: the icon's ground
  is the surface, and a quiet glass shows only under the pointer — as the
  history pills and the bookmark chips. A drag that ends does not open the
  site: dnd-kit
  stops such a click only by propagation, so the row refuses, at the
  document's own capture layer, any click that lands farther from where its
  pointer went down than the sensor's activation distance
  (`Sites.tsx`, `DRAG_CLICK_PX`). A tile's icon is the browser's favicon
  where the cache has it — and the cache serves 32px at most, so a tile
  drawing more than that also asks the favicon services and shows their
  sharper answer (`faviconOnline`, a data
  URL remembered for the session; the services are
  [favicon-services.ts](../src/shared/favicon-services.ts)), else the host's
  first letter (`Favicon.tsx`). The
  arrangement is one of three (`newtab.layout`, [`Home.tsx`](../src/ui/Home.tsx)):
  居中, 靠左 and 分栏 (the clock one side, the box the other) — picked in
  Settings → 新标签页; hiding the clock is 显示什么's single
  switch, not a fourth layout. The box itself holds its size: what a target
  adds (a platform's model and strength pickers) unfolds in a strip of the
  target's colour under it, and folds away when the target does not add
  anything. Its send button is there from the first paint, named for what
  the target does (提问, 搜索, 站内搜), and disabled while the box is empty.
  Settings are a
  sidebar on the right (`EdgeSidebar`), opened by the page's settings button
  in the corner (or the /settings command) — touching the page's right edge
  no longer opens it — with its width dragged
  by its left border and kept (`sidebarWidth`, 280–720px, 360 as made); a click
  outside always closes it. It slides in from the edge while the page
  beside it, so a change shows as it is picked. Nothing floats in
  the page's corners: the layout is picked in Settings.
- **The box** ([`Home.tsx`](../src/ui/Home.tsx) with `web`): Enter asks the
  chosen AI; text that is an address (`urlOf` in
  [`shared/newtab.ts`](../src/shared/newtab.ts): a scheme, or one word
  shaped like a host, not a file name) opens in the tab instead; ⌘Enter
  searches with the browser's default engine (`chrome.search`). A full-width
  stop is a dot only when the host is then a plain domain
  (`normalizeHostDots`). Rows under the box come from open tabs, bookmarks,
  frequent sites and the history, in that order, each page once
  (`box-query.ts`). Bookmarks and history are searched in the page
  (`chrome.bookmarks`, `chrome.history` from its first visit, web pages
  only) each time the text changes, and a reply for older text is dropped.
  The last three rows are the search engine's suggestions, which search
  when chosen. Which engine that is, is the user's to name (Settings →
  搜索 → 默认搜索引擎, prefs `searchEngine`): named, the box opens that
  engine's results page itself, in this tab, and asks it for the
  suggestions. As made it is 浏览器默认 — and Chrome never says which
  engine that is, so the search marks its tab in `storage.session` and
  the worker, seeing where that tab
  lands within ten seconds, keeps the engine (Google, 必应, 百度 or
  DuckDuckGo; storage.local `searchEngine`,
  [`search-engines.ts`](../src/shared/search-engines.ts)); until the first
  such search there are no suggestions. They are fetched from the page
  after a pause in the typing, without cookies or a referrer, and only for
  text `suggestable` allows: no address or host being typed, no `/`
  command, nothing wider than 40 (a CJK character counts two: longer is a
  question for the AI), nothing while a scope is pinned or files are added.
  Each source has a switch in Settings → 搜索 (prefs `box`, all on by
  default); the shell hands Home nothing for one turned off, so it is
  never read and the engine is never asked.
  Pinyin finds Han titles (全拼 "chaoxi", 首字母 "cx", or the two mixed;
  the last character may be half typed), and a short Han word finds an
  address by its spelling ("百度" for baidu.com) ([`pinyin.ts`](../src/shared/pinyin.ts)).
  The readings come from pinyin-pro, its own chunk, imported the first time
  such text is typed ([`extension/lib/pinyin.ts`](../extension/lib/pinyin.ts)).
  Chrome's own search reads only what is written, so for pinyin the page
  also scans every bookmark and the 5,000 most recent history entries, read
  again after a minute, and adds what they match after Chrome's rows. There
  is no switch: it only ever adds rows, and it reads nothing off the machine.
  A page picked from the rows (an open tab, a bookmark, a frequent site or a
  history entry; not the engine's suggestions, which are not pages) is kept
  for the text it was picked for, in `storage.local` `boxPicks`: by the words
  typed (case and spacing ignored), then by page, how often and when last.
  Typed again, that page heads the rows — after the pinned scope and a typed
  address, which stay where they are; each pick lifts more than the last
  (a recent pick more than an old one), and a pick is forgotten after 45
  days, 12 pages kept a text and 80 texts (`recordPick` in
  [`box-query.ts`](../src/shared/box-query.ts)). Its switch, 记住选择, turns
  off both the reading and the writing.
  ↓↑ (and ⌃N/⌃P) choose one and Enter opens it, or switches to the tab when
  that page is already open; ⌘1–⌘8 take a row outright (a plain digit stays
  text, for "chatgpt4"); Esc takes back one layer — the chosen row, then the
  pinned scope. The listbox names the chosen row
  (`aria-activedescendant`), so a screen reader follows the arrows. Nothing
  is chosen on its own, so the first row never takes Enter. Tab after a known prefix
  pins that place: later text searches only there, and Backspace on an empty
  box takes the pin off. The pin sits left of the text, inside the box, and
  changes the box with it: the placeholder says where the words go
  (`在 GitHub 里搜，Esc 取消`), and a pinned site takes the clock's right
  side for its own ASCII mark, in place of the platforms'. The prefixes are data
  ([`search-scopes.ts`](../src/shared/search-scopes.ts)): about thirty sites
  as made (`gh`, `bd`, `bi`, `gg`, `zh`, `bili`, `yt`, `wiki`, `npm`, `xhs`,
  `tb`, `jd`, `dict`, `tr`…), each with aliases and a `{query}` template,
  and the user's own added in Settings → 搜索 (prefs `scopes`; a key of
  theirs wins over a made one of the same name, `sourcesOf`, `checkSource`
  keeps a token, a name, an `http(s)` template with `{query}`, and aliases).
  Three more prefixes are not sites but the browser's own things —
  `tabs`, `bm`, `hist` (and 标签, 书签, 历史) — and they *narrow* the rows
  instead of searching: the box asks bookmarks and history for the words
  after the prefix (not the whole text) and lists only that source's matches;
  a typed address and the engine's suggestions are left out under them
  (`suggestionsFor`'s `only`). A pin searches nothing on them: Enter opens
  the chosen row, and with nothing chosen the question stands.
  A box starting with `/` is the page's own verbs, not a search
  ([`commands.ts`](../src/shared/commands.ts)): `/settings`, `/layout`
  (each layout a row; `/layout sp` narrows them), `/new`, `/theme` (light, dark, system — it
  opens Settings), `/help` (a sheet saying what the box does). A command
  answers to a Han word too (`/设置`), the rows are the only rows (no pages,
  no engine's suggestions), and nothing is sent anywhere: an unknown `/…`
  and a refusal both end in Enter doing nothing. Whom a question goes to is
  not a row of buttons: the box carries the switch between one platform and
  several (一家 / 多家, on the box itself, so the thing the page exists for is
  not found in a panel's foot), and the platforms are a popover under it — `@`
  opens it narrowed by the word after it (Enter takes the first match and
  leaves the box empty for the question), turning the switch to 多家 opens it
  for the picking, and ⇧Tab walks them round — Tab keeps its prefix. Turning
  the switch to 多家 makes the platforms the aim; from a site or an engine the
  first chosen platform takes it, and the panel opens to pick the rest. Asked
  of several platforms, the box shows a row per platform with its own model
  and thinking strength; each row is there from the first moment and fills in
  as its platform answers, and a platform with nothing to choose loses its
  row. The first row under the box is the box's own — it names every platform
  the question reaches, and taking it asks them all: only a row naming another
  target re-aims. A pinned site scope takes Enter away from the platform (it
  searches the site), so the box's switch and the platform's strip fold while
  one is pinned: no model or strength to pick, no files to attach, back when
  the pin is gone.
- **The clock.** [`newtab/Clock.tsx`](../src/ui/newtab/Clock.tsx) reads the
  prefs in [`clock.ts`](../src/shared/clock.ts): 24 hours (with a leading
  zero) or 12 (with 上午/下午), seconds or not (ticking every second when
  they show, else on the minute), a face (`plain` one line, `stacked` the
  hours over the minutes at 0.62 of the size), one of five sizes
  (40, 56, 76, 104 and 132px — the type scale's clock step is the middle
  one), a font (the interface's own, the system's serif stack for digits, or
  the mono) and a weight (thin 200 as made, regular, bold).
  Settings → 新标签页 has all six, and only while the clock is shown.
  Beside the greeting, a step quieter, the day in the Chinese calendar
  (`lunarDate` in [`shared/calendar.ts`](../src/shared/calendar.ts), from
  `Intl`'s own `zh-CN-u-ca-chinese`; a runtime that cannot say it draws no
  tail rather than a guess). It is a tail to the greeting's sentence, not a
  line of its own, so the clock stays two lines tall.
- **A line for the day.** Off as made (`newtab.dayLine`); Settings →
  新标签页 → 每日一句 turns it on, and the clock draws a sentence under the
  greeting. The sentence is the same all day and another tomorrow, picked by
  the date from a fixed list of thirty in
  [`lines.ts`](../src/shared/lines.ts) (`lineOfDay` counts days since the
  epoch and takes it modulo the list): no network, nothing sent, nothing
  stored. It is marked `data-over-water` like the rest of the clock.
- **The picture.** With the picture backdrop, the image comes from one of
  four sources (`newtab.picture`, [`pictures.ts`](../src/shared/pictures.ts)):
  Bing's picture of the day (its JSON at `HPImageArchive` with no cookies,
  the picture itself fetched once a day), a link (fetched when saved, and
  again only when the link changes), an upload, or one of the library's.
  `pictureFrom` in storage.local names what fetched the picture shown
  (`bing:<day>`, `link:<url>`); an upload or a library pick clears it, so
  going back to Bing or a link fetches again. The bytes live in IndexedDB (`background` is the one shown,
  `library:<at>:<title>` the kept ones, 12 at most, oldest dropped first);
  the page fetches non-upload sources itself after the first paint
  (`store.refreshPicture`, never for an upload) and draws what came. Settings
  → 外观 has the four, the library with 用它 and 删掉, and 留在图库. The
  host permission is `https://www.bing.com/*`; a link's host is asked for
  when it is saved.
- **Bookmarks on the new tab.** Off as made, by the 书签 row's switch; the
  row on, Settings → 新标签页 picks a
  **bar** (the first level under the box, a folder opening its pages in place,
  and a folder inside that opening itself) or a **grid** (every page under the
  folders, flattened, at most 120). The tree comes from
  `window.newtab.bookmarkTree` (`chrome.bookmarks.getTree`, web pages only,
  empty folders dropped) and is read only while a view is on; what is shown
  and how deep it goes is [`bookmarks-model.ts`](../src/ui/newtab/bookmarks-model.ts).
  A folder is never opened in another tab: it opens where it is.
- **Keyboard focus.** Chrome gives a new tab's focus to the address bar,
  never to the page, but a page the extension navigates to gets it. So
  `newtab.html` takes itself to `newtab.html?focus` once (its entry, before
  rendering) and the box's autofocus holds the cursor; the address bar
  then shows the extension's address. A setting turns it off
  (`focusBoxWanted`, in localStorage so it is read before anything renders).
  Playwright pages always report focus, so the check shows the redirect and
  the focused box, not the address bar letting go.
- **Settings on its own page.** `options.html` ([`Options.tsx`](../src/ui/Options.tsx),
  the manifest's `options_ui` with `open_in_tab`, from the HTML's
  `manifest.open_in_tab` meta tag) draws the same sections the new tab's panel
  does, over the whole window and with no page under them; 快捷键's 在标签页里
  打开设置 opens it (`chrome.runtime.openOptionsPage`). Its 快捷键 section
  reads the command bar's key as the browser has it bound now
  (`commandShortcut`) and its to-chrome://extensions/shortcuts
  button opens the browser's own page for changing it — a page an extension
  cannot draw itself.
- **Settings** (`SettingsView.tsx`, `settings/`): a list of sections on the
  left (a row of tabs on top when the column is narrow: the layout is a
  container query, `@[620px]`), one on show beside it, its name once in the
  column's own header — each section a thing the user came to change, named
  the user's own word for it. A section is one Panel
  ([`Field`](../src/ui/settings/Section.tsx) rows inside it, a hairline
  between neighbours, the name and its one line of how-it-works on the left
  and the control on the right): one surface per section, not a card per
  setting. Three shapes of control, and only these: a
  [Switch](../src/ui/components/ui/switch.tsx) for what is on or off (its
  thumb springs across; no checkbox pairs a word with a tick), a
  [Choice](../src/ui/settings/Choice.tsx) for picking one of a few (one
  segmented control; the chosen segment's soft fill springs to it —
  `layoutId`, reduced-motion honoured — and its options say themselves with
  an icon or a swatch where the picture says it clear: layouts, faces,
  themes, corners), and a typed field where typing is the job (links, new
  sites). A section whose extra settings answer to one switch unfolds them
  under it (`AnimatePresence`, the clock's sub-card). The sections:
  外观 (the theme, the backdrop and its own
  settings: the blobs' palette, the water's levels, the picture and its
  library), 新标签页 (the layout, the clock — its own settings grouped in
  one sub-card while the clock is shown —, the day's line, the rows under
  the box with the bookmarks' bar-or-grid on the bookmarks row itself),
  常用网址 (how many sites show and how the tiles look, the sites of the
  user's own, the hidden ones back), 搜索 (which engine a plain Enter
  asks, the rows the box lists, the prefixes of the user's own, where the
  cursor lands), AI 平台 (the seven sites: their order, which are on, and
  a 打开网页 for each), 快捷键 (the command bar's key as Chrome binds it
  now), and 关于 (version, where the data lives, backup). There is no list
  of providers of the user's own: a site is asked on its site, and nothing
  is asked through an API.
- **Appearance** (`appearance.ts`, Settings → 外观): follow the system,
  dark, or light, saved with the new tab's prefs and applied on every
  extension page (`data-theme`). There is one interface style (rounded, the
  system face); the ASCII style that was once a choice is gone. The choices
  reach the page before the first paint from
  `extension/public/theme-boot.js`, a file each page's head loads with a
  plain `<script src>`: an extension page's CSP refuses inline scripts, so a
  script written into the page only logged a CSP error and left the theme
  to flash light first.
- **Held to its size, its silence and its speed.** `npm run check:size`
  ([`scripts/check-size.mjs`](../scripts/check-size.mjs)) fails a build over
  2.6 MB in all, 620 kB in one chunk or 80 kB in a content script — the
  content scripts run on every page. `test/no-tracking.test.ts` names every
  host the code reaches (the platforms, the search engines' suggestions,
  Bing, the repository's `selectors.json`) and fails on one that
  is not named, on a tracking or crash-reporting package, and on a telemetry
  call. The new tab marks `prefs-in` and `first-paint` (User Timing), and
  `ext-check` reads them: drawn within 500 ms of the prefs being in, ready
  within 4 s (11 ms and 84 ms when last run).
- **Ways in from the browser.** 添加到常用网站 is on the right-click menu for
  a page or a link (`contextMenus`, `siteFromMenu` in
  [`lib/sites.ts`](../extension/lib/sites.ts)): the address goes first into
  the new tab's own sites (`customSites`), once. The omnibox keyword `bp`
  (`omnibox: { keyword: 'bp' }`) reads what is typed with the box's own rules:
  an address opens in a new tab, anything else opens the new tab with the
  question already in its box (`askInNewTab`), one Enter from the platform
  the user picks there.
- **The command bar** ([`command-bar.content.ts`](../extension/entrypoints/command-bar.content.ts)):
  the new tab's box on any page, ⌘⇧K (Ctrl+Shift+K; the manifest's
  `open-command-bar`, rebindable at chrome://extensions/shortcuts, or the key
  caught in the page itself). It is a `position: fixed` host in a shadow root
  ([`shared/command-bar.ts`](../src/shared/command-bar.ts): size, place, the
  shortcut's test), so the page's styles cannot reach it; a click outside or
  Esc closes it. What is typed is read by the same `box-query.ts` the new tab
  uses — a typed address or a chosen open tab, a search (⌘Enter), a pinned
  prefix with Tab, a question — but a content script has no `tabs` or
  `topSites`: the worker answers those (`command-bar-pages`). An address opens
  in that tab, a search goes to the browser's engine, and a question opens the
  new tab with it in the box (`command-bar` in
  [`lib/command-bar.ts`](../extension/lib/command-bar.ts)). Slash commands do
  nothing there: the bar has no settings of its own.
- **On a site's own page** ([`relay.content.ts`](../extension/entrypoints/relay.content.ts)):
  once a reply there has finished (no streaming mark, no stop button), a
  「换一家问」 row sits under it, naming the other platforms the user has on.
  A click carries the question asked there, after the turns
  that led to it (`src/shared/site-relay.ts`), to the one clicked: its page
  comes to the front and is asked there (`askInSite`). The row lives in a
  shadow root and never touches the
  site's transcript; a page whose selectors no longer fit simply shows none.
  Settings → AI 平台 turns it off (`settings.relayOnSite`).
- **What syncs.** The new tab's prefs live in `storage.local` `newtab`, and
  the small choices — 版面, 时间, 主题, the water, the rows under the box
  (their order and switches), the engine a search asks, bookmarks, the sites row, the day's line, the user's own sites and
  prefixes — are copied to `storage.sync` `newtabSync` as well
  ([`lib/synced-prefs.ts`](../extension/lib/synced-prefs.ts)), so another
  machine signed in to the same account starts with them. The day's state
  stays here: the picture and its library, hidden sites, the sidebar's
  width, and the backdrop (the picture itself is bytes in IndexedDB). This
  machine's copy wins where it has a value; the account's
  fills in the rest, which is what a fresh install on a second machine reads.
  A full sync quota leaves the change saved here and tries again next time.
  The platforms' settings and what the sites' menus offer are the
  extension's own and stay on this machine.
- **Each page's own data** goes through `window.newtab`
  ([`newtab-api.ts`](../extension/lib/newtab-api.ts)), which a page calls
  directly (an extension page may): prefs in `storage.local`, the
  picture in IndexedDB. Everything else is the worker's, through
  `window.baseplate` ([`api.ts`](../extension/lib/api.ts): one runtime
  message per call; calls that only read are asked again once if Chrome
  stopped the worker mid-answer).
- **Who may ask.** The content scripts run on every page, and a page whose
  renderer is compromised can send whatever its content script could. So
  the worker answers `window.baseplate`'s calls only from the extension's
  own pages, and the pages hear events only from the worker (`fromExtension`
  in [`trust.ts`](../extension/lib/trust.ts): the sender's address is this
  extension's); a site's report (the 「换一家问」 row's question) counts only
  from a tab on that site (`fromSite`).
- **The first paint**: the new tab draws nothing but the theme's colour
  until the shell's state, the prefs and the picture (decoded, a second at
  most) are all in
  ([`App.tsx`](../src/ui/App.tsx), [`store.ts`](../src/ui/newtab/store.ts)),
  so the default layout, widgets and tint never show first and then
  change.

## Sending: the sites' pages

- **One platform: its site's page, in front.**
  [`sender.ts`](../extension/lib/sender.ts) opens the platform's new chat in
  the tab it already has (else a new one, adopted into the collapsed
  「Baseplate」 tab group, [`tab-group.ts`](../extension/lib/tab-group.ts)) and
  brings it to the front (`askInSite`): the user asked for that page, and the
  answer is read there. Nothing is rendered or kept by Baseplate. A question
  typed on a site's own page by the 「换一家问」 row is asked the same way. A
  failure says why under the box
  (`没能在这个平台的页面上提问`, or the adapter's own reason) instead of
  waiting; the site's page is in front, so the user sees it too.
- **Several platforms at once: the panels**
  ([`panel-windows.ts`](../extension/lib/panel-windows.ts)). One real popup
  window each — never an iframe: a site embedded in another page would be a
  second origin to sign in to, and may refuse to be framed at all. The
  windows are tiled over the work area of the screen the asking window is on
  ([`panels.ts`](../src/shared/panels.ts) divides it: up to three side by
  side, more in a grid two deep), and each site's own composer is typed into
  and sent in turn (`askInSite` with the panel's `tabId`). Answers stay on
  the sites; nothing is rendered or kept here. The window group is remembered
  in `storage.session` (`panels`), so the next question sends the same
  windows to their new chats and puts them back in place — a window the user
  closed is made again, and one whose platform was not asked for this time is
  left alone. A panel already sitting on its new-chat page is not navigated:
  the question goes into the page it shows and a draft is not thrown away;
  one showing an older chat is sent to the new chat, and an unsent draft
  there goes with it — the user pressed send, so the draft is the accepted
  cost of reusing the window. A question reaches the windows one at a
  time, so a second question waits for the first (`oneAtATime`); a platform
  that would not take it is named in a line under the box, and its window
  comes back in front.
- **New-chat choices.** `chatChoices` tells the composer what a platform
  offers as it is reached now: what the site's own controls offer. The answer
  is remembered in `storage.local` (`choices:<platform>:<model>`, rules in
  [`choices-cache.ts`](../extension/lib/choices-cache.ts)) and shown as it
  was last read, whatever its age: the box never reads a site while it
  draws. A platform is read again only when it is opened — its tab finishes
  loading (`refreshChoices`) — and the new set is broadcast as `choices`,
  which the box takes without a second click. Nothing remembered yet: the
  site's selectors answer at once (a list of models, a thinking switch,
  whether it has an upload input), and the real read fills them in. Reading
  again for a model picked is skipped: a site's strengths come with its
  models. Only a site with a model menu is worth driving its page for: the
  items are not in the DOM until the menu opens, so a tab already open on the
  site is asked, never one opened for it (`CHOICES_READ_MS`,
  `readChoicesNow`).
- **Attachments** travel with the send ([`shared/files.ts`](../src/shared/files.ts)
  carries them): the page's own upload input takes them (`attachEncoded`:
  files cross the runtime bridge as base64, since Chrome serializes messages
  as JSON), and the page waits until they finish before sending. A site that
  has no upload input says so by not offering files.
- **Following a reply is the site's.** Baseplate does not watch, read or
  keep the answer: the site writes it on its own page, which is where the
  user is (one platform) or in the tiled window they can see (several). A
  hidden tab, a slow site, a bot check — each shows itself where it happens.
  When a page stops matching its selectors, the ask itself fails and says
  why under the box (`health`, below).

## The DOM adapter and selectors

The DOM work a content script does in a site's page is in `src/page`:
[`dom.ts`](../src/page/dom.ts) (composer, send button, diagnosis) and
[`choices.ts`](../src/page/choices.ts) (models, strength, files). It is
plain DOM, so the tests run it against saved page snapshots
(`test/fixtures`).

- **Operations** ([`shared/adapter.ts`](../src/shared/adapter.ts) and
  [`adapter-bridge.ts`](../extension/lib/adapter-bridge.ts)):
  `diagnose`, `focusComposer`, `submit`, `choices`, `choose`, `attach`,
  `clearAttachments`, and the extension's own `type`, `attachEncoded`.
- **Selectors are data.** [`selectors.json`](../selectors.json) holds, per
  platform, the composer, send button, the site's menu and model items, its
  thinking switch and label, its upload input, what marks a reply still
  streaming or a stop button (the relay row waits for both to go), the
  message and reply elements the relay row reads a question from, and what
  shows while a page is still setting up (`pageLoading`: 元宝's composer
  takes a message before the page has made its conversation, then loses it,
  so typing waits for it to go, up to 15 s).
  [`shared/selectors.ts`](../src/shared/selectors.ts) validates it.
  [`selector-store.ts`](../extension/lib/selector-store.ts) serves each
  platform the bundled set, or a newer `selectors.json` downloaded from
  GitHub every 6 hours (`chrome.alarms`; kept in `storage.local`), and every
  adapter call carries the selectors in use, so a page needs no reload.
  Bump `revision` with every change.
- **Health.** After a failed call [`health.ts`](../extension/lib/health.ts)
  diagnoses the tab ([`shared/health.ts`](../src/shared/health.ts)): a bot
  check or a signed-out page is said as such; a signed-in page still
  missing what the selectors look for 8 s later is broken, and the platform
  falls back to the newest earlier revision that differs
  ([`shared/selector-revisions.ts`](../src/shared/selector-revisions.ts)).
  A later success clears it; the states are broadcast to the pages and kept
  in `storage.session`, since the worker is suspended when idle. What the
  user sees of a failure is the line under the box saying why the question
  didn't go in.
- **Typing into a site.** The content script puts the question in the
  composer by the first way the composer keeps, checked a moment after
  (an editor undoes what it didn't make): `execCommand('insertText')`
  (needs focus), a synthetic paste, a `beforeinput` insertText (both taken
  by framework editors such as Kimi's Lexical), then the value or text set
  directly. Each replaces what is there. A type or submit that times out in
  a background tab is tried once more with the tab shown for the moment,
  the user's tab put back (`withTabShown`).
- **Calling a site's page.** [`adapter-host.ts`](../extension/lib/adapter-host.ts)
  finds a tab open on the platform, pings until its content script answers
  (a loading tab has none; each ping gets two seconds, so a stuck tab ends
  in "the page did not answer" instead of a send that waits forever), then
  sends one operation under its own timeout. The content script
  ([`adapter.content.ts`](../extension/entrypoints/adapter.content.ts)) runs
  the operation with the DOM work above. A page that has no script of ours
  in it is loaded again: reloading the extension (a rebuilt one, or ↻ in
  chrome://extensions) leaves every open page without it, and without this
  it answered nothing (`waitReady`, checked by `npm run ext:recover`).
- **Background tabs.** A hidden tab stops its animation frames and runs
  timers at most once a second; most sites still write their reply into the
  page, some may pause. A one-platform ask brings the site's tab to the
  front, so this is the panels' case: their windows are visible, and a
  window the user moved behind another is still a page the browser draws.
- **The site's own controls.** A new chat on a site offers what the site's
  composer does, read on its new-chat page. Claude and Kimi: a model menu
  with a strength submenu (opened by hover: synthetic `mouseenter`, which
  the isolated world needs); DeepSeek and ChatGPT: a thinking switch found
  by its label. Sending picks them before typing, clears files a failed send
  left in the draft, types, then hands the files to the page's file input
  and waits until no upload marker shows (ChatGPT's progress bar), one
  "attached" card per file (Kimi, whose send button doesn't wait) and an
  enabled send button. Selectors hold the site's UI language (移除…).
- **Fixtures.** When a site's markup changes, copy its page from Chrome
  and anonymize it into `test/fixtures` with
  [`capture-fixture.mjs`](../scripts/capture-fixture.mjs) (it keeps the
  structure, none of the words); see [verification.md](verification.md).

## Checks

The scripts in [`scripts/dev`](../scripts/dev) load the built extension into
Chromium on a throwaway profile, with stand-in site pages, and never sign in;
[verification.md](verification.md) says which to run.
`ext-check` (the pages render, no site opens on its own, Settings lists the
seven sites and offers 打开网页 for one), `ext-send` (one platform asked from
the new tab is typed into the stand-in site's own page, in front, with no
answer page opened and the new tab left in place), `ext-panels` (two
platforms at once: a tiled popup window each, the question in both, the same
windows reused by the next question and one made again after it is closed),
`ext-health` (a broken selector set, the fallback, the next send),
`ext-recover` (a page left without its script) and `ext-relay` (a site's own
page carrying its question to another). The real sites need the user's own
Chrome ([acceptance.md](acceptance.md)).

## Constraints

- One message per platform per user click. No background sending of its
  own accord, no headless pages.
- Sending goes through the site's page, as the user would. Nothing reads or
  copies the browser's cookies, and no request is made to a site's own
  endpoints.
- Baseplate keeps no conversation. There is no archive, no list of chats, no
  answer page and no sign-in state of its own: the sites hold all of it.
- A new tab never re-creates a platform's chat management. What the sites do
  well stays theirs; the box does the one thing they can't, putting the same
  question into several of them at once.
