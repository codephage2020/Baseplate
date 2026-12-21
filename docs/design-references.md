# Design references

Sites worth copying from, read as a critique rather than a template: what
they do that Baseplate should, what does not survive translation into a
Chrome extension's new tab, and what we already have. Read
[frontend.md](frontend.md) first; nothing here overrides the stack or the
Radix colour steps, and no rule here licenses a second library for a job one already
does.

## Current implementation

Use the [prototype](redesign-prototype.tsx) to understand the original visual
ideas. For the shipped layout, compare [Home](../src/ui/Home.tsx) with
[NewTabShell](../src/ui/newtab/NewTabShell.tsx). The compact input, six
shortcuts and bottom workspace adapt to a resizable settings pane. Review
design changes in each layout with both panes open and at compact width.
[Frontend conventions](frontend.md) describe the current controls.

The notes below record earlier decisions. 光韵 is the current default.
The picker uses [bundled brand artwork](../extension/public/brand-assets.txt).

## Nova Tab mockup (2026-10-30)

A self-contained HTML mockup ("Nova Tab · 智能新标签页") became the page's
design language: glass surfaces over drifting colour blobs, radius by role,
three shadow depths, an indigo brand with a violet gradient mate, and a
spring for what answers the pointer. The whole interface — new tab, Settings,
Options, the vendored shadcn parts — was restyled onto it, and the rules
above (frontend.md, `test/style.test.ts`) were rewritten to hold it.

Taken from it: the blob backdrop (the default at adoption; the ASCII water and the
picture remain choices), the glass box that lifts and takes the current
target's halo while typed in, the platform panel's grouped grid with kind
badges, suggestion rows as icon + title + detail + action chip, dial tiles
with a staggered pop-in, bookmark chips as pills, the jump card, the dark
toast pill, the clock in a thin gradient face with a blinking colon, and the
top bar (brand mark, wallpaper cycle, settings) with the kbd footer.

Not taken: its demo data (the platform list, the fake history, the hardcoded
user name — the box's targets keep coming from the platform/engine system);
the `·` separator (the copy rule stands); its fixed sizes as literals (they
landed as named tokens and roles instead).

The old language (hairlines, no shadows, one radius, Radix steps for
surfaces, the teal accent) was replaced by the current one and is no longer
in the code.

## ASCII Magic (ascii-magic.com)

A browser image/video → ASCII art editor (Next.js, dark-only, no signup).
Both the marketing page (server-rendered HTML + one 93 KB hand-written
stylesheet) and the editor (`/app`) share one design language. Its
[ASCII water and per-platform ASCII marks](../src/ui/vendor/ascii-sharks)
are already in Baseplate's new tab; this note is about the rest of the
language around them.

### What it does well

**A strict grid, drawn as rules.** Nothing floats: a 1728 px artboard with
`--side-pad` (129 px) gutters, a `--content-w` between them, two 2 px
vertical rails at 10% opacity running the whole page, and 1 px hairlines
between cards that share edges (no gaps, so the grid reads as a table of
pictures rather than a set of tiles). Sections are told apart by spacing
and a `/EYEBROW`, not by more borders.

**One display face, in mono, for numbers and labels.** Headings and
eyebrows are GeistPixel-Square (a pixel/terminal face, self-hosted woff2),
body is Satoshi. Weight is fixed at 400 *everywhere* — `*{font-weight:400
!important}` — so hierarchy comes only from size, tracking and opacity.
Two faces, one weight, no exceptions; it is why the page never looks like
it was assembled from parts.

**Square corners as a decision.** `--r-control`, `--r-card`, `--r-tile`,
`--r-pill` all 0. Not "no design": the ASCII marks, tiles and card grid are
rectangles, so every control is too, and the eye reads glyphs not chrome.

**Type scale by `clamp`, sizes that never jump.** Eyebrow 11→16 px,
section heading 24→48 px, hero 32→64 px, all linear in viewport. Only three
sizes carry a page; a fourth (11 px, letterspaced, 40% opacity,
uppercase) is the label that names each section.

**Opacity is the palette.** `--text`, `--text-80/70/50/40` on `#FFFFFF`
over `#040406`. One hue, five weights of it. Nothing else has colour except
meaning.

**Media that moves only on hover.** Cards hold a still; on hover the
before/after pair cross-fades and the image scales 1.04 over 0.5 s. One
transition per card, doing all the work.

**The interaction is the demonstration.** The hero is the product: a
before/after slider between a photo and its ASCII render, with a real
`role="slider"` handle. Nothing needs to be explained in a screenshot.

**Performance as visible craft.** `preconnect` to the two origins every
visit touches, phone half of the fonts split by `media` so desktop never
downloads them (Latin-only copies, 16 KB vs 25 KB), the hero mp4's `src`
attached only after load/idle so a 1.9 MB clip never competes with the
poster, and a returning-visitor cookie that bounces straight to the editor
from a synchronous script at the top of `<head>` (no flash of the landing).

### What does not translate

- **The rails and the 129 px gutters** assume a 1728 px artboard. The new
  tab is a widget page that must work at 1280×720 and on a laptop's half
  window; the same idea (one measured column, hairlines rather than floating
  cards) is worth keeping, the numbers are not.
- **Fixed 400 weight** suits a pixel display face. Baseplate's heading face
  is the system sans (PingFang on macOS); flattening its weight would read
  as unstyled, not as system.
- **Zero radius everywhere** conflicts with shadcn Nova's `--radius` and
  with the rounded bars, site tiles and marks the new tab already has. If
  some of it is worth adopting, it is the *tiles* going square, not every
  control.
- **A cookie redirect** is a marketing-page trick. `index.html` (the new
  tab) is already the destination; there is nothing to short-circuit.
- **Hover-driven motion** has no meaning on a page you look at for two
  seconds and leave. Motion here belongs on arrival (the clock and marks
  already fade and fill in) and on nothing else.
- **A second self-hosted font** is a new dependency with a network fetch on
  every new tab. The placeholders in `index.css` (`--font-sans` is a system
  stack, `--font-mono` is `ui-monospace`) are deliberate; changing that is
  its own decision, not a styling detail.

### What this means for Baseplate

Already there, keep it: ASCII as the page's own motif (`vendor/ascii-sharks`,
`newtab/marks.ts`), labels before sections, fluid type on a small scale,
`font-mono` for the marks and the ocean, motion gated on
`useReducedMotion`.

Taken from it: **art never sits under text.** ASCII Magic's hero band paints
`--bg` over the rails behind its title, and its CTA panel puts a
`linear-gradient` mask (`--bg` at 0.95 → 0) between the media and the words.
The new tab's water paints opaque tiles under everything, so the text it
carries was measured against it: at 鱼群 适中 and 多 a shark passing under a
line took it below 4.5:1 for 17–42 % of its box (worst 58 %), in both themes.
Every line the page draws over the water is now marked `data-over-water` and
handed to the same keep-out the marks use, and the water swims around it.
Where the reference fades the art, this swims it around — the same rule, in
the page's own vocabulary.

| Idea | Where it would land | Effort |
|---|---|---|
| Square tiles and cards on the new tab (`rounded-xl` → `rounded-none` on `Sites` tiles, `Bar` → rectangle) | `newtab/Sites.tsx`, `newtab/NewTabShell.tsx` | small, but it fights the current rounded bars — needs one page-wide decision, not one component |
| Hairlines instead of ring shadows on cards (done: 0.5px borders, no shadows, `index.css`) | `index.css` tokens, shadcn `card` | done |
| Section eyebrows (`/设置`, `/对话`) in mono, 11 px, tracking-widest, 40% opacity | `SettingsView`, `Sidebar` headers | small |
| Tighter type scale: one 11 px label size, one heading size | `index.css`, `Sidebar`, `SettingsView` | medium: touches every view |
| A before/after reveal for the backdrop preview in Settings | Settings → 外观 | medium: new control, no library needed |

Nothing here is a bug or a promise; it is a written-down comparison so the
next change to the new tab's look starts from a decision instead of a taste.
