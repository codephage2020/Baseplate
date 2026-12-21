# Front end

The extension's pages (`src/ui`) are built from one chosen library per job.
Reuse them before writing anything; add nothing that does a job one of them
already does. `npm run check:deps` enforces it (see below).

## Principles

- **Reuse mature libraries** before writing a component, a hook or CSS of
  your own.
- **Own the component source.** shadcn/ui components are copied into
  `src/ui/components/ui` and are ours to read and change; their
  shadcn CSS is vendored too (`styles/shadcn.css`).
- **One design language.** shadcn/ui's Nova style on Base UI, Lucide icons,
  Radix UI Colors. No hand-rolled buttons, menus, dialogs or icons.
- **Strictly no duplicate dependencies.** One library per job, one version of
  it in the tree, and the UI imports only the list below.

## The stack

| Job | Library | Notes |
|---|---|---|
| Components | [shadcn/ui](https://ui.shadcn.com) `base-nova` (Base UI) | `components.json`; add with the CLI, below |
| Styling | Tailwind CSS v4 | tokens in `index.css`; `cn` (shadcn's) for class names, `class-variance-authority` for variants |
| Icons | [Lucide](https://lucide.dev) (`lucide-react`) | |
| Animation | [Motion](https://motion.dev) (`motion/react`) | honour `useReducedMotion` |
| Drag and drop | [dnd-kit](https://dndkit.com) | reordering platforms in Settings; file drops from the system stay native |
| State | [Zustand](https://zustand.docs.pmnd.rs) | |

Everything the UI bundles is a devDependency: WXT (Vite) bundles it, and the
extension ships no `node_modules`. (`shadcn add` puts new packages under
`dependencies`; move them.)

## Colour

Text, lines and the three meanings are **[Radix UI Colors](https://www.radix-ui.com/colors)**
(`styles/radix.css`, generated from `@radix-ui/colors` 3.0.0, values and steps
unchanged): the neutral `gray` scale, and `red`, `amber`, `violet` for the
three meanings. They are used as Radix's guide uses them — **11** low-contrast
text, **12** high-contrast text, **3** a meaning's surface. `index.css` maps
those steps to the shadcn tokens, and components use the tokens
(`text-muted-foreground`, `text-foreground`, `bg-destructive-surface`…),
never a step and never a raw colour. Only meaning has its own scale
(`destructive` red, `warning` amber, `relay` violet); the brand accent is the
one decor exception, below.

**Surfaces are glass, not steps.** The backdrop — the drifting colour blobs,
or a picture — is meant to be seen through what floats on it, so a surface is
the glass contract in `index.css`: `--glass-bg`, `--glass-bg-strong`,
`--glass-border` and the shadow depths, painted once by slot
(`[data-slot='panel']`, `'composer'`, `'popover-content'`, the menus and
dialogs): translucent, blurred, one bright edge, one soft shadow. A component
never draws its own surface, and never builds a tint of a token
(`bg-card/70`, `bg-glass/60`): the glass value already is the tint.

Contrast is Radix's: 11 on 1–2 is 4.5:1 or more, 12 on 1–3 is 12:1 or more.
`test/style.test.ts` holds the contract together.

Over a picture (`data-on-image` on the new tab) the page's steps no longer
mean anything, so the widgets take the `over-*` colours instead: `text-over`,
`text-over-dim`, `bg-over-fill`, `border-over-line`, `bg-over-scrim`, and the
picture's own darkening `bg-over-shade`/`bg-over-shade-soft`. The slotted
surfaces stay strong glass there; a widget that can sit over a picture is a
two-state one (`onImage ? … : …`), never a tint of `card`.

**The brand accent** is indigo decor, not meaning, so it keeps no step scale
and no name of its own among the meanings — four values in `index.css`, each
measured: `--brand` (#4F6EF7 on light, brightened to #7B92FA on dark where it
is 6.0:1 on the ground), `--brand-mate` (#9B6EF7: the violet end of the
brand's gradients — the send button, the brand mark, the progress bar),
`--brand-text` (text and icons: #3B55D9 on light, 6.0:1 on white; the
brightened original on dark), and `--brand-fill` (a solid that carries white
text: #4F6EF7, 4.3:1, on both themes). The original on white is 4.3:1, which
is why text on light is `--brand-text` instead.

The current target's own colour rides on top of this: `--target-color` and
friends tint the box's focus halo, the send button's gradient and the jump
scrim while it is on its way (`index.css`, `.target-composer` /
`.target-send` / `.transition-scrim`). The halo is confined to the active
field, never a resting card.

## Lines, corners, motion

- **A glass edge is 1px** (`--default-border-width`), light and bright so it
  survives the blur behind it. Dividers inside a surface stay hairlines
  (the `.hairline` utilities, 0.5px): an edge separates the glass from the
  world, a divider separates two rows of one thing.
- **Radius by role**, bound in `index.css` so Tailwind's steps cannot drift:
  `sm` (11px) a mark or an icon tile, `md` (14px) a card or a control,
  `lg` (22px) every surface — the box, a popover, a panel — and `2xl` (24px)
  the one hero card (the jump card). Tailwind's larger steps are bound to
  these, so a stray `rounded-3xl` cannot draw a bigger arc. Round in full
  only what is round: a dot, a chip, a badge, a count — not a button that
  happens to be one. A nested box is **concentric**: the `.concentric`
  utility takes the outer radius minus `--inset`.
- **Shadows are three depths, each with one job**: `shadow-glass` rests (the
  box), `shadow-float` opens above the page (a popover, a menu, a dialog,
  the toast), `shadow-lift` is a tile answering the pointer. They are tokens,
  painted by the slot rule or named outright; a component never invents a
  shadow of its own.
- **What is chosen looks the same everywhere**: `.is-chosen` (the soft brand
  fill and a brand edge) and `.is-hoverable:hover`. A layout, a settings
  section, a platform or a suggestion row does not invent its own ring or
  fill.
- **Focus is one ring**, drawn once in `index.css`: 2px in the brand's text
  colour, 2px clear of the edge, the same on a picture. Every control
  inherits it — a raw `<button>`, a vendored one, a row in a list. A row at
  the edge of a list that clips its corners takes `.focus-inset`, which turns
  the ring inward. A menu item is the exception: its highlight is the focus.
  `test/style.test.ts` keeps a `focus-visible:ring-*` from creeping back in.
- **Motion is one thing, with a spring for what answers**: 250ms `ease-out`
  is the default (`--default-transition-duration`). What moves because it is
  arriving (the clock, the settings sidebar) is that; what answers the
  pointer — a tile's hover lift, the mark's swap, the send button's arrival —
  may take the spring, `ease-spring` (`cubic-bezier(0.34, 1.56, 0.64, 1)`).
  Everything honours `useReducedMotion`; the blobs hold still for it.

## Parts

A box on a page is [`Panel`](../src/ui/Panel.tsx): glass, one edge, one
radius, one padding, optionally a title with a note and a one-line hint. A
settings row, a list with a heading and a half-width box are all `Panel`
(`Field` in Settings is one). The box the user typed into is
[`OmniBox`](../src/ui/newtab/OmniBox.tsx); a key or a prefix is
[`Kbd`](../src/ui/Kbd.tsx); a question before it is acted on is
[`Confirm`](../src/ui/Confirm.tsx). A second shape of any of these is a bug.

[OmniStage](../src/ui/newtab/OmniStage.tsx) keeps the 一家 / 多家 switch
on the box. The target picker groups search engines, sites and platforms.
Use @ for context sources and platform matches. Shift+Tab cycles platforms.

The page's measure is `--measure` (760px) and its gutter `--gutter` (24px),
read as `.page-measure` (centred) or `.page-column` (from its parent's edge,
Settings beside its list) and `.page-gutter`: the new tab and Settings take
them, so no page runs a line the width of
a wide monitor.

## Type

**Six sizes by role**, and nothing between them: 11px (eyebrow labels and
key caps — the floor; nothing in the interface is smaller), 12px (labels,
metadata, small print), 13px (body and controls), 14px (a row's title), 16px
(a section's title), 18px (the greeting under the clock). The clock keeps its
own sizes, set with it. They are set as elements in `index.css` (`h1`–`h3`,
`small`, `input`…), so a heading's rank is its size step, weight and colour,
never a seventh size. No `text-[11px]`, no `text-[0.8rem]`, nothing above
`text-lg`.

## Copy

- **No `·` as a separator**: `，`, `：` or a line break. (The rule came from the
  product owner; `思考·低` is now `低`, `来源 · 3` is `来源 3`.)
- **No explanatory text the label already says.** A hint stays only when it
  carries a fact the user cannot see (where a file is kept, what a setting
  costs); otherwise it is noise on a page that already says what it is.
- **Write for the person using it**: short, concrete, the vocabulary the sites
  themselves use. Not chatty, not coined.

## One style

There is one way the interface is drawn: glass over the backdrop, radius by
role, three shadow depths, Radix steps for text and meaning, the indigo
brand (the rules above). An ASCII style was once
offered as a choice in Settings → 外观; it has been removed, along with
`[data-style]`, `STYLES` and `applyStyle`. ASCII 动画 is a background option.
The target picker uses the service artwork credited in
[brand-assets.txt](../extension/public/brand-assets.txt).

## Adding a shadcn component

The CLI isn't a dependency. This machine's npm config passes `allow-scripts`,
which `npx`'s child installs reject, so run it with npm's environment cleared:

```sh
env $(env | grep -i '^npm_config' | cut -d= -f1 | sed 's/^/-u /') npx -y shadcn@latest add <component> -y
```

Then move any new package to devDependencies, run `npm run check:deps`, and
delete components you stop using.

## The new tab

[NewTabShell](../src/ui/newtab/NewTabShell.tsx) coordinates the clock,
settings, overlay and reply round. [Home](../src/ui/Home.tsx) composes
OmniStage with AmbientDock and DrawerLayer. The webpage command frame
also uses OmniStage. Keep intent, keyboard handling and source chips in
the shared component.

- Keep the box compact at rest. Preserve the draft across target changes.
  The home row uses the first six visible sites. Share size and radius
  between its icons, the drawer and the Settings preview. Let the drawer
  fit columns to its own width.
- Preview the three layouts and six backgrounds in the selected theme.
  光韵 is the default. Keep the backdrop at full brightness during desktop
  preview. Use `data-on-image` for picture-specific contrast.
- At 640 px and above, the stage and workspace share the width left by
  Settings. [SettingsResizeHandle](../src/ui/newtab/SettingsResizeHandle.tsx)
  updates `--settings-width` during a drag and saves on release. Left and
  Right adjust by 16 px, Home and End select the limits, and double-click
  restores 360 px. Keep wheel and Escape handling local to the focused pane.
  Below 640 px the full-screen sheet owns focus.
- Keep reply states in ReplyStage. Surface incomplete reads, timeout
  recovery and clipboard failures beside the results. Enable review only
  when all participants have finished.

Each widget sits in its own [`Boundary`](../src/ui/Boundary.tsx) (no
fallback): one that throws while drawing goes, and the box stays. Each
page's root has one too, with `pageCrashed` (what failed and 重新加载),
and so does the settings panel, with `Crashed`. A new widget gets a
boundary of its own.

## State

[`store.ts`](../src/ui/store.ts) is the shell's Zustand store: the worker's
state (the platforms, which are on, their health) and the events that change
it. The new tab's own prefs are [`newtab/store.ts`](../src/ui/newtab/store.ts).
Each `App` creates its own (`createShell`), so tests
start clean; views get what they need as props and stay easy to test.

## Conventions

- Tests find things by role and name (what a user sees), not by class.
  Base UI selects open and choose with `userEvent` (`chooseFrom` in
  `test/ui/fake-api.ts`).

Looking for a direction, or where a look already exists elsewhere, start
from [design-references.md](design-references.md): other sites read as what
to take, what does not translate into a new tab, and what is already here.
