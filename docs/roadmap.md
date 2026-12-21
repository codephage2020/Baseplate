# Roadmap

This checklist records shipped work and earlier product decisions. See
[PRODUCT.md](../PRODUCT.md) for scope and [verification.md](verification.md)
for checks. The project ships a Chinese-language unpacked Chrome extension.

## Current workflows

- [x] Route plain drafts among direct navigation, keyword search and AI.
      Reuse OmniStage in the new-tab overlay and webpage command bar.
- [x] Attach tab, group or clipboard context with @. Offer editable excerpts
      for webpage summaries and comparisons.
- [x] Display current replies, copy individual results and request a separate
      cross-review from an enabled platform.
- [x] Pair the workspace drawer with desktop Settings. Preview theme-aware
      backgrounds, layouts and site icons. Keep JSON formatting and notes local.

## 0. Groundwork

- [x] CI: typecheck, the suite, `check:deps` and the build on every push.
- [x] Export and import in Settings → 关于: the new tab's prefs and the
      settings as one JSON file; importing asks before it replaces anything.
      (Changed 2026-10-29: the archive is gone with the history, so there is
      no longer a conversation to carry in the file.)
- [x] Copy that names four platforms where there are seven (the history's
      empty state, 关于); acceptance A4's shortcut.
- [x] A new tab drawn complete at once: the last prefs and the picture read
      before the first render, nothing shown until they are in.

## 1. The box

- [x] Bookmarks and history as rows (`bookmarks`, `history` permissions).
- [x] The default engine's suggestions as rows; an address-like query or a
      `/` command is never sent, nor cookies.
- [x] Pinyin matching (full, initials, mixed) of titles and addresses.
- [x] Rows learn: what was picked for a query ranks first next time.
- [x] Scopes as data, about thirty sites, and the user's own (a template
      and aliases) in Settings; local scopes for tabs, bookmarks, history.
- [x] Slash commands: `/settings`, `/layout`, `/new`.
- [x] Keys: Cmd/Ctrl plus a number picks its row, Ctrl+N/P move, Esc closes one layer at a
      time; `aria-activedescendant` for the chosen row.

## 2. The new tab

- [x] Sites support drag, removal and undo. The drawer adapts its column
      count and the home row shows up to six shortcuts.
- [x] Bookmarks as a bar or a grid, folders opening in place.
- [x] Clock: 12 or 24 hours, seconds, two faces, size.
- [x] Pictures: Bing's of the day, a link, a kept library, all cached in
      IndexedDB. (Not yet: the box and text following the picture's tone —
      text over a picture is always white, with a shadow under it.)
- [x] A line for the day (off unless chosen).
- [x] The day in the Chinese calendar, beside the clock's greeting.
      (Removed 2026-10-29, by the owner's decision: the 日历, 天气, 倒数日 and
      便签 cards under the sites' row, and the city and location the weather
      needed. The Chinese date was the only one of the four a phone's own
      calendar would not give, so it stayed and moved onto the greeting.
      Not taken: the hot-list, stock and currency cards iTab shows — each
      would be a third party watched from the new tab, and nothing is sent
      without asking; see `test/no-tracking.test.ts`.)

## 3. Ways in

- [x] A webpage command bar (⌘⇧K) sends directly to the selected platforms.
- [x] Settings as an options page of its own.
- [x] Right-click 添加到常用网站; an omnibox keyword (`bp <question>`, which
      opens the new tab with the question in its box).
- [x] 快捷键 opens chrome://extensions/shortcuts.

## 4. Select to ask — removed

- [x] The pill only for a selection worth asking about (not a stopword,
      a button's label, an address, too short or too long).
- [x] Actions with prompts the user can edit: 翻译, 解释, 总结, 搜索.

**Removed 2026-10-29**, by the owner's decision: the pill, its actions, the
browser's side panel and the toolbar button that opened it. The current
workflow lets users select a page in 总结网页 and edit its excerpt.

## 5. Data

- [x] Small prefs (layout, appearance, sites) in `storage.sync`; the picture
      stays local.
- **WebDAV sync: not taken.** The small prefs already travel with the browser
  account (`storage.sync`), and the settings export and import as one file
  (Settings → 关于). There is no archive to sync: the conversations stay on
  their sites. If a larger state is ever wanted, that is the shape it takes.

## 6. Upkeep

- [x] A bundle size budget in CI (`npm run check:size`).
- [x] A test that no usage-tracking code exists.
- [x] The new tab's first paint measured (User Timing, read by `ext:check`).
- [x] Welcome page, removed 2026-10-29: the platforms, their order and the
      switches are in Settings → AI 平台, and the first run no longer has a
      sign-in state to walk through (the sites show their own).

## Not taken

Opening a site and typing the question as the only way to ask (Baseplate's
is stronger); auto picture-in-picture, web clips and the Alt+Q tab
switcher (not a new tab's job); WebGL picture effects and liquid glass
(cost for little); progress cards for shows and novels (kept as an idea).
