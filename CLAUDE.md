# Baseplate

An AI-era new tab page for Chrome: one box that asks Claude, DeepSeek, Kimi,
ChatGPT, 豆包, 千问 or 元宝 through each site's own signed-in page (one
platform on its site's tab, several in tiled real windows), opens an address
or searches the web, with the things new tab pages have (clock and greeting,
with the Chinese date beside it, frequent sites, a background). The answers
stay on the sites: Baseplate keeps no history, no chat list and no API of its
own. A Chrome extension (WXT, MV3), TypeScript, React, MIT-licensed. (The
earlier Electron desktop app was retired once the extension covered it.)

Before changing code, read:

- [docs/architecture.md](docs/architecture.md): what each part does, where
  its truth lives, how it fails.
- [LESSONS.md](LESSONS.md): what went wrong before and the rule that
  catches it. Add a lesson (or a count) when a fix had to be made again.
- [docs/verification.md](docs/verification.md): the checks every change
  shows before it is committed.
- [docs/frontend.md](docs/frontend.md) before touching the UI: one library
  per job (shadcn/ui Nova on Base UI, Lucide, Motion,
  react-resizable-panels, dnd-kit, Zustand, Tailwind), the brand tint scale,
  no duplicate dependencies.

## Design Context

The rules are [docs/frontend.md](docs/frontend.md), guarded by
`test/style.test.ts`. In short:

- **Users**: a Chinese-language Chrome, already signed in to the AI sites.
  The new tab opens hundreds of times a day, often mid-thought; the job is
  "I want to ask" → "it is asked" in one action.
- **Personality**: quiet, precise, own. The interface steps back behind the
  box; delight lives in the content (the ASCII ocean, the marks), never in
  the chrome. Copy is short, concrete, in the sites' own vocabulary.
- **Look**: one design language — glass surfaces over a living backdrop
  (translucent, blurred, one bright edge, one of three shadow depths), radius
  by role, one chosen state, Radix steps for text and meaning; the indigo
  brand accent is decor in four measured values, never a second meaning.
  Motion is 250ms ease-out, with one spring (`ease-spring`) reserved for what
  answers the pointer. The current target's own colour still rides on top: a
  focus halo on the field, a gradient on the send button, a frosted curtain
  while a jump is on its way. This language was adopted 2026-10-30 from the
  Nova Tab mockup (see [docs/design-references.md](docs/design-references.md));
  what it did not bring in: the `·` separator, a hardcoded user name, demo
  data.
- **Principles**: the box is what the eye reaches first, and the page may grow
  denser beside it (one saved action buys one resident thing); one of each,
  once (a new shape enters the doc before the code); a surface is glass, not
  a step and a hairline; the person using it names things, and a feature gets
  a Settings switch only where the answer is genuinely theirs; nothing floats
  when a part can fail (Boundary per widget).

When a change is done and checked, commit it on `main` and push it
(`git push origin main`). Never open a pull request: the remote is where
the work lives between sessions.

Layout: `src/ui` the pages' React UI (WXT's `srcDir`, the `@` alias),
`src/page` the DOM work a content script does in a site's page,
`src/shared` what both and the worker use (platforms, selectors, box logic,
types), `extension/` the worker, content scripts, page entries and
the extension's own libraries, `scripts/dev` the browser checks, `test/`
the suite (`test/ui` for the UI, `test/extension` for `extension/lib`).

Commands: `npm run dev` (WXT, reloading), `npm run build` (to
`out-extension/chrome-mv3`; load it unpacked), `npm run zip`,
`npm run typecheck`, `npm test`, `npm run check:deps`. Browser checks on
stand-in pages, no sign-in: `npm run ext:check` (renders, opens no site,
Settings lists the seven sites), `ext:send` (one platform asked on its own
page, in front), `ext:health` (a broken selector set and the fallback),
`ext:panels` (several platforms at once; a tiled real window each, reused by
the next question), `ext:recover` (a site tab left without its script by
reloading the extension), and `ext:relay` (a site's own page carrying its
question to another). Which to run:
[docs/verification.md](docs/verification.md).
