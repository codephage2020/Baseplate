# Product

## Platform

Chrome extension (Manifest V3), distributed as an unpacked build.

## Users

Built for a Chinese-language Chrome, for readers already signed in to Claude,
DeepSeek, Kimi, ChatGPT, 豆包, 千问 and 元宝, who open a new tab hundreds of
times a day, usually mid-thought; the job is "I want to ask" → "it is asked"
in one action. The same box opens an address or searches the web, and one
question can go to several of those sites at once, each in its own window.

The interface is Chinese only (no translations), and it ships as an unpacked
extension, not a store listing. New work avoids decisions that assume one
particular machine or Chrome profile: copy that only makes sense on this
machine, permissions nobody else could read.

## Product Purpose

Use one input for opening a site, searching the web and asking a question.
Show the intended action before Enter. Let the user bring in a tab, a group,
clipboard text or an edited excerpt, then choose who receives it.

## Positioning

Baseplate uses the user's signed-in AI websites. A single question can reach
several sites, and the new tab displays their current replies together.
The user can ask an enabled platform to review the completed answers in a
fresh chat. The sites own long-term history and account management.

## Operating Context

- macOS; Chrome MV3, built to `out-extension/chrome-mv3` and loaded unpacked;
  `npm run dev` reloads while working, `npm run build` is what the user runs.
- The interface is Chinese because the user's Chrome and the sites are.
- Checks run on stand-in pages with no sign-in (`scripts/dev/ext-*.mjs`,
  Playwright, driven by the worker); the real sites are the user's own test,
  which no script stands in for.
- Preferences ride `chrome.storage`: the ones that describe the page sync with
  the account; the picture and its library stay on the machine. Settings →
  关于 exports and imports the new tab's prefs and the settings as one JSON
  file (the picture is too big for it, and the conversations are on the sites).
- What exists: the new tab, the settings page, the command bar on any page, a
  row on the sites' own pages, and the worker that types into those pages.

## Capabilities and Constraints

The project's razor: **a switch only where the answer is the user's to
give.** A feature that changes what the product is — a backdrop, the water's
behaviour, the day's line, which rows the box reads — ships with a switch in
the same commit and a test that turning it off turns it off. Standard
behaviour has none: a click outside closes the sidebar, pinyin matching is
on, the layout is three arrangements and no fourth that only repeats the
widgets' own switches.

What the code does today, held as invariants rather than promises:

- The user chooses AI recipients. Group summaries, relay and cross-review
  can share material across sites. Make those destinations visible.
- Search suggestions can transmit keywords during typing. Respect source
  settings and suppress suggestions while working with attached material.
- Each platform uses its existing browser session. The extension keeps
  session references for live results and leaves persistent chats on the sites.
- Several platforms at once are several real windows, tiled — never iframes,
  which would be a second origin to sign in to inside the site's own page.
- Chrome extension only; the Electron desktop app was retired early in the
  project's life.

Constraints: WXT, MV3, TypeScript, React; `chrome.storage.sync`'s 8 KB per
item, which `extension/lib/synced-prefs.ts` splits around; one library per job
(`npm run check:deps`); bundle budgets (`npm run check:size`); every change
shows the checks in `docs/verification.md` before it is committed.

## Brand Commitments

- The name is Baseplate.
- Copy is short, concrete, in the sites' own vocabulary; never chatty, never
  coined; no `·` as a separator. The rest of the voice and the whole visual
  language are `docs/frontend.md` (design rules) — this file does not restate
  them.
- Keep the compact input and frequent sites visible across layouts. The
  workspace holds longer lists and tools. Settings previews share the page
  on desktop. Focus mode gives priority to the clock.
- References the user pointed at: **iTab** (an Edge add-on) as the shape of a
  new tab that carries 小组件, and **Lumno** as a mature new tab extension to
  measure against.

## Evidence on Hand

See the [user guide](README.md) for shipped workflows, the
[verification guide](docs/verification.md) for automated coverage and
[real-site acceptance](docs/acceptance.md) for checks requiring sign-in.
Use the current Vitest report for suite counts.

Absent, and not to be invented: other users, testimonials, customers,
benchmarks, pricing, analytics of any kind, a store listing, screenshots of
anyone else's usage.

## Product Principles

1. **One action wins.** Anything that adds a step between "I want to ask" and
   "it is asked" is wrong, whatever else it brings.
2. **The user's own sign-in is the account.** The product stays the hand that
   types, not a middleman that sees the question.
3. **Nothing is forced on the person using it.** A feature arrives with a
   switch, and the switch is tested.
4. **The page may get denser; it must not get loud.** Each new resident thing
   earns its place with an action it saves — not with a slot that could be
   filled.
5. **One truth per thing.** A list, a width, a shape is set in one place, and
   that place is where a change goes.

## Accessibility & Inclusion

Written for a Chinese-reading interface; no external standard was required.
What holds today: Radix step contrast (11 on 1–2 at 4.5:1 or
more, 12 on 1–3 at 12:1 or more), one focus ring on every control, the single
animation rule honouring `useReducedMotion`, the sites' row draggable by
keyboard as well as by mouse, and a `Boundary` per widget so a failure costs
one part rather than the page. A wider audience would need this read again,
not assumed.
