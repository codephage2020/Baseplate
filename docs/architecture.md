# Architecture

Baseplate is a Manifest V3 extension built with WXT and React. The
new tab and webpage command bar share an input component. The worker sends
questions through signed-in site tabs. The new tab can display and compare
current replies. Each site owns its sessions and persistent chat history.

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
  The shell coordinates focus mode, settings, the command overlay and
  the current round. [Home](../src/ui/Home.tsx) refreshes source metadata
  on focus and composes two instances of [OmniStage](../src/ui/newtab/OmniStage.tsx).
  Cmd/Ctrl+K toggles an overlay with an independent draft. Cmd/Ctrl+, toggles Settings.

  [AmbientDock](../src/ui/newtab/AmbientDock.tsx) shows up to six visible
  shortcuts with the saved icon size and radius. A matching open chat takes
  priority over a history link. The active group can be summarized directly.

  [DrawerLayer](../src/ui/newtab/DrawerLayer.tsx) opens with Alt+Down,
  the trigger or a downward scroll. 全部站点 holds sites and recent history,
  精选书签 holds the bookmark view, and 快捷工具 contains JSON formatting,
  notes and enabled AI tools. Notes persist in `localStorage` under
  `baseplate.notes`. JSON lives in component state. The grid respects the
  saved site count and fits columns to its width.

  Layouts are 居中, 靠左 and 分栏. The default background is 光韵 (`wave`).
  山湖, 光斑, ASCII 动画, 纯色 and 图片 are alternatives. The ocean's fish,
  surface and splash levels update through `newtab.ocean`.

  Settings open in a right-hand sheet from the settings button or
  `/settings`. The page makes room for a live preview. Drag the left edge
  or focus it and use the arrow keys to resize the sheet. The width stays
  local (`sidebarWidth`, 360px by default, 280–560px up to half the viewport).
  Double-click the edge to reset it. The workspace drawer fits beside the
  sheet and resizes with it. Escape closes the pane with keyboard focus.
  Below 640px the sheet fills the screen.
- **The box** uses `boxIntent` in [box-query.ts](../src/shared/box-query.ts)
  for plain single-AI drafts. Addresses and matching shortcuts take priority.
  Question cues, line breaks and text longer than 18 characters favour AI.
  Short keywords favour search. Scopes, attachments, tools, mentions and
  multiple recipients have separate handling. Shift+Enter asks the AI when
  search is offered. Cmd/Ctrl+Enter searches a plain draft. A full-width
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
  (`aria-activedescendant`), so a screen reader follows the arrows. Tab pins a
  recognized prefix. Backspace on an empty draft removes the pin.
  The chip and placeholder show which scope is active. The prefixes are data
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
  (`suggestionsFor`'s `only`). Enter takes the selected result or the first local
  match. An empty local result keeps the page open.
  A box starting with `/` is the page's own verbs, not a search
  ([`commands.ts`](../src/shared/commands.ts)): `/settings`, `/layout`
  (each layout a row; `/layout sp` narrows them), `/new`, `/theme` (light, dark, system — it
  opens Settings), `/help` (a sheet saying what the box does). A command
  answers to a Han word too (`/设置`), the rows are the only rows (no pages,
  no engine's suggestions), and nothing is sent anywhere: an unknown `/…`
  and a refusal both end in Enter doing nothing. Tab pins a recognized prefix before cycling
  enabled platform pairs. Shift+Tab cycles individual platforms. 一家 / 多家
  controls recipients. Model and effort choices load separately per site.
  The last target and selection live in localStorage.

- **Context and quick tools** use separate reading paths.
  [context-harvester.ts](../extension/lib/context-harvester.ts) lists HTTP(S)
  tabs and groups in the current window. Selecting an @ source adds a removable
  chip. On submission, `harvest` validates tab identity and URL, tries script
  injection and falls back to the top-frame content script. It checks the
  returned URL and rejects empty text. Each block carries a title, full URL
  and up to 12,000 characters. Clipboard text is read when selected and capped
  at 12,000 characters. `contextPrompt` quotes the material before the question.
  [QuickTools](../src/ui/newtab/QuickTools.tsx) requests `read-page`
  for one summary page or two to four comparison pages. The user can edit
  excerpts of up to 8,000 characters per page before adding them to a question.
  Engine suggestions pause while tools or context chips are active.

- **The clock** uses [StageClock](../src/ui/newtab/StageClock.tsx) for the
  compact header and focus mode. Clicking the time enters focus mode with
  seconds, a lunar date and the selected face, size, font and weight.
  Clicking again or pressing Escape restores the regular layout.
  StageMasthead supplies the greeting and lunar date.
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
  **bar** (the first level in the drawer, a folder opening its pages in place,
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
  one sub-card while the clock is shown —, the day's line, AI tools, workspace
  visibility and bookmark layout),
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
  2.6 MiB in all, 620 KiB in one JS file or 80 KiB in a content script — the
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
- **The webpage command bar** loads on demand. The
  [launcher](../extension/entrypoints/command-bar.content.ts) mounts
  `command.html` inside a closed shadow root on supported top-level pages.
  Cmd/Ctrl+Shift+K is the rebindable Chrome command. The launcher also
  handles Cmd/Ctrl+K. A MessageChannel connects the frame to the launcher.
  The worker supplies `command-bar-pages`, checks selected tabs and enabled
  platforms, and routes `bar-submit` to single or tiled sending.
  Closing the bar restores the previous focus.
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
  brings it forward for the send. The new-tab API returns focus to the
  stage after a successful tracked send. Failures appear under the box.
- **Several platforms at once: the panels**
  ([`panel-windows.ts`](../extension/lib/panel-windows.ts)). One real popup
  window each — never an iframe: a site embedded in another page would be a
  second origin to sign in to, and may refuse to be framed at all. The
  windows are tiled over the work area of the screen the asking window is on
  ([`panels.ts`](../src/shared/panels.ts) divides it: up to three side by
  side, more in a grid two deep), and each site's own composer is typed into
  and sent in turn (`askInSite` with the panel's `tabId`). The window group is remembered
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
- **Current replies and review.** The shell assigns a UUID to each send
  and ignores late results from older sends. On success,
  [ReplyStage](../src/ui/newtab/ReplyStage.tsx) requests `panelReplies`
  every 750 ms until all rows finish or the five-minute deadline passes.
  A failed read can be retried. The worker looks up `singleRound` or
  `reviewRound` in `storage.session`, reads snapshots from the referenced
  tabs, then checks the round again. Records contain identifiers and tab
  references. Reply text stays in the live pages and UI state.

  `reviewPanels` serializes access with panel sends. It requires the latest
  multi-platform round, an enabled judge and a complete response from each
  participant. A request from a site tab must belong to that round. The
  worker quotes the named responses in a new chat on the judge's site and
  registers its tab for polling. Each repeat creates another chat.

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
the new tab, attachment delivery, edited comparison excerpts and focus
returning to the originating tab with the matching reply), `ext-panels` (two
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
- The sites retain chats and login state. A new-tab round can display
  current replies. Review explicitly forwards them to the chosen judge.
