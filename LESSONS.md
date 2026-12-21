# Lessons

What earlier work got wrong, and the rule that would have caught it. Read
this before changing code. Each lesson is a rule, then why, then the
evidence (commits). A lesson seen again goes up a count; one seen three
times belongs in [docs/verification.md](docs/verification.md) as a standing
check.

## What this product is

**A new tab should not re-create a platform's chat management.** Baseplate
once kept its own archive of every conversation, listed it, rendered answers
on an answer page, watched replies for a hidden tab, read the sites'
endpoints for saved chats, offered a side panel and select-to-ask, and let
the user add OpenAI-compatible providers. Each part worked; together they
made a second client that had to be kept in step with seven sites, and the
new tab — the thing the user actually opens — was the smallest part of it.
The archive was removed in October 2026. The current
[reply stage](src/ui/newtab/ReplyStage.tsx) displays one round and reads
fresh snapshots from the sites. Keep round records limited to identifiers
and tab references. Check that a stale round cannot submit another review
([panel review tests](test/extension/panel-review.test.ts)).

**Keep keyboard and wheel handling local to each pane.** Desktop Settings
and the workspace can both be open. Scrolling Settings must leave the drawer
alone. Escape closes the focused pane and the active workspace tab survives
a Settings toggle. The compact sheet owns focus below 640 px. Seen once in
`dc6d43a`. See [new-tab tests](test/ui/newtab.test.tsx).

**An iframe of a site is a second account, not a panel.** The first plan for
asking several platforms at once was iframes side by side on one page.
Partitioned storage gives an embedded site its own cookie jar: the user would
have been signed out inside the panel and asked to sign in again, and several
sites refuse framing outright. The panels are real popup windows, tiled over
the screen and reused (2026-10-29). Embedding is the cheap-looking option
that costs the user their session; a window that is actually the site costs a
window.

## Platform pages

**Click the site's own send button.** A synthetic Enter was dropped while
the page's window wasn't focused; a click isn't. Seen 1: the first time the box asked several platforms at once.

**A remote debugging port wakes Cloudflare.** With `--remote-debugging-port`,
claude.ai stayed at "请稍候…". Never drive a signed-in browser through one;
the browser checks run stand-ins on throwaway profiles. Seen 2: the first
launch checks, twice.

**A site's controls lag its composer, and its send button may not wait.**
Right after a load, Claude's model button and menu fill in late (one
model, then four); ChatGPT's 思考 switch renders after the composer; Kimi
and ChatGPT accept a click on send while files still upload, and send
without them; files from a send that never went stay in Kimi's draft and
go out with the next; 元宝's send button takes a message before the page
has made its conversation, clears the composer, and sends it later without
one. Wait for what you need, wait for uploads by the site's own markers,
and clear the draft first. Seen 2: site choices, then 元宝's "消息没有发出去"
on a slow load.

**Events made in the isolated world aren't all the same as the page's.**
Kimi's and Claude's strength submenus opened on a synthetic `mouseenter`
MouseEvent, not on PointerEvents. Send each event as its real type. Seen 1:
site choices.

**Sites change their markup; selectors are data.** ChatGPT moved from a
textarea to a contenteditable editor once signed in, and dropped
`data-message-author-role`. Selectors live in `selectors.json`, are tested
against fixtures, and broken ones are reported at run time. Seen 2:
the ChatGPT sign-in marker, and a page still filling in.

**A broken-looking page may only be loading.** Several pages loading at
once, ChatGPT's list looked broken for a moment. Look again before
calling an adapter broken. Seen 1: ChatGPT's list, mid-load.

**What a page shows is not what its text says.** DeepSeek's citation "1"
reads "-1" (an invisible spacer), Kimi's has no text at all (only a
`data-site-name`), Claude's ends in an icon-font glyph (U+E015), and labels
can be the mark ("1") rather than the page. Look at a live page's
characters and attributes, not only its look. Seen 2: sources, deleting.

**A part selector that matches nothing reads the whole message.** 豆包
renamed its reply's Markdown class, and the reply was read whole: the
questions it suggests asking next came along, and nothing failed. A fixture
check that marks the page's own chrome near the reply catches it. Seen 1:
豆包's suggestions in its replies.

## Data

**Never make data up; unknown is unknown.** Listed conversations got times
spaced by rank, presented as fact. Dates come only from real use and the
site's own headings. Seen 1: the sidebar's conversation times.

**A loader that picks known fields drops new ones.** A settings loader
copies each setting it knows (`readSettings` does); a new one
(`sidebarWidth`, in the desktop app) was saved but never read back, so every
start reset it, and saved the reset. Add a field to the loader with the
type, and test a save-and-reload. Seen 1: the sidebar width.

**A secret left in storage is still a secret.** Settings used to keep API
keys and providers of the user's own. Ignoring those keys when reading would
have left them readable in `storage.local` forever; `readSettings` deletes
them and writes the cleaned record back. When a feature that stored a secret
goes, remove the bytes, don't stop looking at them. Seen 1: providers out
(2026-10-29).

## Tests and fixtures

**A fixture caught before the page rendered tests the wrong thing.** Twice
a snapshot had no messages and failed for the wrong reason. The capture
waits for messages and links, and refuses without them. Seen 2: the first
conversation-list snapshot, and a settings capture.

**Anonymizing text is not enough.** `aria-label` and attributes such as
`data-morph-key` carried conversation titles. Any attribute value with
spaces is treated as content. Seen 1: the first page snapshot.

**Filler text makes string checks lie.** Anonymized text is all "字", so
"this text isn't in the reply" matched by accident. Mark the element
instead. Seen 1: the same snapshot run again.

**A test only counts once it has failed.** Each new test is run against the
old code and must fail there. Seen in every P0/P1 change:
the crash-cut state file, the not-ready adapter, the shell UI tests.

**Fake timers that fake requestAnimationFrame kill the frame loop for the
rest of the file.** `vi.useFakeTimers()` fakes rAF too, and a window that
closes while a frame is pending leaves jsdom's frames dead: every later
test's `AnimatePresence` exit waits forever, and the failure lands on tests
that never touched timers — passing alone, failing in the file run. Fake
only what the test waits on (`toFake: ['setTimeout', 'clearTimeout',
'Date']` for the jump's 900ms), and treat "passes alone, fails in the file"
as a clock someone earlier broke. Seen 1: the picker's tests after the box
lost its start button.

## The browser extension

**Chrome's runtime messages are JSON.** A `Uint8Array` sent from the new tab
page to the worker arrived as an object without its bytes, so an attachment
was empty by the time it reached a site. Carry bytes as base64 across the
bridge and decode them in the content script. Seen 1: attachments.

**A framework editor undoes text it didn't type.** Kimi's composer is
Lexical: it keeps its own text and reverts DOM changes, so setting the text
looked typed for a moment and an empty message was sent; and execCommand
needs focus a background tab doesn't have. Type by paste or beforeinput
too, and check the composer a moment later, not at once. The stand-in
checks only had a textarea. Seen 1: comparing DeepSeek and Kimi.

**Tabs the extension opens itself escape a check's stand-ins.** Playwright
doesn't route tabs an extension opens, so the kept site tabs loaded the
real sites, and the extension used them instead of the stand-in pages:
sends waited forever. The stand-in checks turn kept tabs off and close them,
waiting until the worker's start stops opening them (closing once raced it).
Seen 1: the Baseplate tab group.

**Check the browser runs the build you made.** A reload from the new tab
page ran into the page's own redirect and never happened, so the test
window went on with the old worker, and a check on the real sites tested
the old code; a reload without developer mode left the extension off. Reload
from the worker and confirm its code is the build on disk before trusting a
real-site check. Seen 1: 豆包's suggestions "still there" after the fix.

**A content script has no tabs API.** The selection panel tried to open the
new tab page with `browser.tabs.create`; the object exists in the typings
but the call is not available in a page. Send a message and let the worker
open it. Seen 1: extension select-to-ask.

**Reading a site's menus is slow; remember what they said.** The model and
strength pickers waited for each site's page to be driven — seconds per
platform, all of them before anything showed. Show a remembered set at once
and read again behind it, and let each row appear before its platform
answers. Seen 1: the multi-platform pickers.

**A ping is answered by the page that is leaving.** A tab loaded with a chat
answered `adapter-ping` from the document still being navigated away from;
the call went to that document and died with it ("adapter: no answer").
Wait for `status === 'complete'` before asking anything of a tab that was
just loaded. Seen 1: opening a chat whose archive copy was empty.

**A wrapper's child selector outranks the child's own class.** A layout that
draws itself as a grid lost to the screen wrapper's `[&>main]:flex` (a
descendant selector with higher specificity), so a two-column page laid
itself out as one column and looked like a CSS mistake in the layout code.
Let the screen own its arrangement, or out-specify the wrapper. Seen 1: the
分栏 layout of the new tab.

**An extension page runs no inline script.** The theme was set before the
first paint by an inline `<script>` in each page's head; the CSP refused it,
so the only sign was a console error — and the page painted light first,
which is exactly what the boot script was for. Put boot code in a file under
`extension/public/` and load it with `<script src>`; read the console, not
only the pixels. Seen 1: the appearance setting.

**Reloading the extension leaves open pages without its script.** ↻ in
chrome://extensions (or loading a rebuilt extension, which is how every
change is checked) replaces the content scripts; the site tabs stay as they
were, answer nothing, and every call fails with "the page did not answer:
is it still loading?" — a message that blames the site for what the reload
did (the Kimi column said it while DeepSeek answered). A page that finished
loading and still has no script is loaded again, and the message names the
platform. Seen 1: asking Kimi after a rebuild.

**A page's call is awaited, and its failure goes somewhere.** A call to the
worker, the clipboard or a weather server was fired and forgotten: the sync
button spun a fixed four seconds, a switch's settings were read back before
the switch was saved, a chat list that failed to read left the page waiting
on nothing, a refused copy still said 已复制, a reply opened before it was
saved found nothing, and a weather read with no network left a dash with no
reason. What follows a call waits for it, and a rejection either shows its
reason or falls back to something named. Seen 6: the sync spinner, a switch read back too
early, a read that never settled, a refused copy that said 已复制, a reply
opened before it was saved, a weather read with no network; now a standing check in
[docs/verification.md](docs/verification.md).

**A record read and written back changes through its queue.** The worker's
health states, the replies it follows, the sites' sign-ins and the values
their pages hand over were each read from storage, changed and written
back; two platforms failing together, two replies ending together, or
every list read at once each wrote back what they had read, and one lost
the other's change. A change to a shared record goes through
`oneAtATime(name, …)` (extension/lib/one-at-a-time.ts), and a test of it
uses storage that answers a task later with a copy, as the browser's does.
Seen 3: both platforms' health lost on a shared failure, a reply dropped
when two ended at once, and the sign-ins and site values.

## The new tab's look

**A row that repeats the box's action must not re-aim the box.** The box's
first suggestion row is the question going where the box is aimed; it carried
the current target, and taking it also did what a *cross* row does — re-aim
and keep one platform — so after one multi-platform question the box silently
asked a single platform from then on, and clicking the top row sent only one.
A row that names another target re-aims; the box's own row only asks, and says
whom. The same report: the switch to several platforms was drawn only while
the box was aimed at an AI platform, so a box left aimed at a search engine
(a remembered target) could not reach it at all; a mode's switch is offered
from wherever the user may want it, and turning it on sets the aim it needs.
Seen 1: asking several platforms.

**A switch for the box's own behaviour belongs on the box.** 同时问多个 sat in
the foot of the platform panel — under the seven AI platforms and the thirty
site searches, past the fold of a panel that scrolls. Every part worked and
nobody found it: the owner, told to type `@` and scroll, said it was too
hidden. The panel is for picking *which*; *one or several* is the box's own
choice and shows on the box, 一家 / 多家, a click away from the first paint.
A control's position says how often it is meant to be used.

**A callback built in render undoes what it reports.** The box hands its picks
back through `setPicks`, and an effect re-reads them whenever the function
that reads them changes: built inline in `NewTabShell`, a new function each
render re-read the empty store over the pick just made, and the row the user
clicked left the top of the list until the next page load. The browser check
passed anyway, because it typed and read, never clicked. Anything the box
hands in (places, picks, the pick itself) is a `useCallback` over `api`.
Seen 1: 记住选择.

**Text over the water is kept clear the way the marks are.** The ocean paints
opaque tiles, and only the marks were kept out of it: a shark crossing under
the time took the greeting under 4.5:1 for as long as it passed — measured at
17–42 % of the greeting's own box at 鱼群 适中 and 多, in both themes, worst
58 % — and the same under the box's hint, the 同时问多个 label and the sites'
names. Text the page draws over the water is marked `data-over-water` and
measured in one place (`NewTabShell`'s keep-out, the list the marks already
hand in), with 10px of room around each line — a shark is steered by its
snout, and its flank still swept a bare 16px-tall strip. Anything else drawn
there does the same. Seen 1: the greeting.

**A control shown on hover is faded, not hidden.** A site tile's × was
`hidden` and a todo's delete `invisible` until hovered, each with a
`focus-visible:` rule to show it: neither can take focus, so the rule never
fired and Tab went past them. Fade it (`opacity-0`, shown on
`group-hover` and `group-focus-within`). A tile is a link, too: dnd-kit's
attributes made it a button and its keyboard sensor took Enter for a
pick-up; Space alone picks a tile up. `ext-check` tabs to both with the
mouse moved away (a hovered tile shows its × anyway). Seen 2: Sites, Todos.

**A dialog's action button closes nothing.** `AlertDialogAction` is a plain
button, unlike `AlertDialogCancel`: a confirm that worked only looked closed
because what it deleted unmounted it. When the delete failed, the question
stayed up — under the failure dialog for the thing it could not delete. Ask
through `Confirm`, which closes itself before acting; a test of a
failed confirm waits for the question to go. Seen 3: DeleteButton,
RemoveProvider, Confirm's first draft.

## Working on the code

**An edit script checks its anchor matched.** A replacement keyed on the
wrong indentation silently did nothing and the build passed. Assert the old
text is there before replacing it. Seen 1: the macOS look edit script.

**Look at what `git add -A` will take after changing `.gitignore`.**
Dropping a stale `out/` line let an old build's output, left on disk, into
a commit; and `git commit --fixup` takes the whole index, so moves staged
for the next commit went into the one being fixed. Run `git status` after
touching `.gitignore`, and stage only what a commit is for. Seen 1: retiring
the desktop app.

**A 0.5px border is 1px in computed styles.** Chromium snaps `border-width`
below 1px up to its thinnest line, so a hairline cannot be proved by reading
`getComputedStyle`: the rule is the declaration (0.5px, once, in the theme),
not what the property reports back.

**`@theme inline` writes the value, not the variable.** Tailwind v4's inline
theme puts the family (or colour) into the utility itself at build time, so
setting `--font-sans` under a selector changes nothing where a utility class
already carries the old value — and no error says so. Override the elements
in a rule as well, and check the computed style, not the tokens. (Found while
an alternate interface style silently did nothing; that style is gone, the
trap is not.)

**zsh does not split `$var` into words.** A loop passed six PIDs as one
argument and measured nothing. Run such scripts with `bash`. Seen 1:
memory comparison during the GPUI evaluation.

**A check that only reads the list can miss the click.** `ext-check` typed
and compared the rows under the box; the pick that was written and then
immediately re-read wrong showed only when a row was clicked, which no check
did. A browser check for a row's behaviour clicks the row.

**A push goes out with the suite green, not after it.** The sync commit was
built, run through the browser check and pushed while `npm test` was already
red: the new `storage.sync` read reached the backup tests' fake browser, which
had no `sync`, and five of them threw. The browser check passed because a real
browser has the API the fake one lacked — which is exactly the gap the suite
is for. Run the suite first; when a mock grows a dependency, the mock grows
with it.

**A probe that resolves its build against the caller's cwd loads nothing.**
The checks anchor `out-extension/…` to `import.meta.dirname`; the two probes
resolved it against the cwd instead, so run from anywhere but the repo root
`--load-extension` pointed at a directory that did not exist: no extension
loaded, no worker ever started, and the probes' waits hung forever with no
sign of what had gone missing. Anchor every script's paths to its own file,
the way the checks do. Seen 1: the target and favicon probes.

**A control that changes its role takes its checks with it.** 同时问多个
went from a checkbox to a pressed button, the unit tests were updated, and
`ext-compare` went on looking for a checkbox: it failed from then on, and
no one ran it until the next change to the comparison. When a control's
role or name changes, `grep -rn` its name in `scripts/dev` too. Seen 2:
the ten-rules rollout, and the box's start button (平台：X) leaving for the "@"
filter — four scripts clicked a button that was no longer there.
