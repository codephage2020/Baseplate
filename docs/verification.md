# Verification

A change is committed only when it shows each of the following. Say which
were run and what they printed; a check that wasn't run is listed as not
run, never left out.

1. **The build and the suite.** `npm run typecheck` (the shared code, UI
   and tests, then the extension on WXT's config), `npm test`,
   `npm run check:deps`, `npm run build` and `npm run check:size` (the
   build within its budget, 2.6 MB in all, 620 kB a chunk, 80 kB a content
   script) pass. Run the whole suite, not the tests you think you touched.

2. **A test that fails without the change.** Put the old code back, run the
   new test, and see it fail on the behavior it names (not a compile
   error). Then restore the change and see it pass. Say which test failed
   and how.

3. **The browser checks.** After `npm run build`, the checks that cover the
   change, each `node scripts/dev/<name>.mjs` (or `npm run ext:<name>`):
   `ext-check` (the pages render; no site opens on its own; Settings lists
   the seven platforms, offers 打开网页 for one and no 新增提供商; the rows
   list a bookmark and a visited page, pinyin finds one, a page picked for
   the text heads the page rows (the box's own action rows lead the list)
   until 记住选择 is turned off, a local prefix (`bm`)
   lists only its own source, "/" lists the commands, and ⌃N then Esc reach
   and let go of a row by keyboard alone, and the clock reads 12 hours with
   seconds, stacked and large from prefs, a removed tile comes back from the
   row's undo, a tile dragged past another swaps and is saved, and the row's
   count and columns follow prefs; Settings opens from the page's own button
   (the corner one, no edge trigger) and the day in the Chinese calendar rides
   beside the greeting, a step smaller than it; a bookmark bar shows the
   first level and opens a folder's pages in place; Bing's picture of the day
   is fetched from a stand-in and can be kept; the day's line shows only once
   turned on; the command bar opens on an ordinary page with ⌘⇧K, lists rows,
   opens a typed address and closes on Esc; options.html shows the same
   sections in a tab of its own; a site added from the menu's own prefs lands
   first, and the omnibox keyword is "bp"; the small prefs reach storage.sync
   and the day's state does not),
   `ext-send` (a question typed on the new tab for one platform is typed into
   the stand-in site's own page, in front, with no answer page opened and the
   new tab left in place; a file reaches the page's upload input),
   `ext-panels` (two platforms at once: a tiled popup window each on a
   stand-in site, the question in both, the same windows reused by the next
   question and one made again after it is closed), `ext-health` (a broken
   selector set, the fallback), `ext-recover` (a site tab left without its
   script by reloading the extension, loaded again and asked) and `ext-relay`
   (the 「换一家问」 row under a stand-in site's last answer: it names the
   platforms, carries the question to the one clicked, which comes to the
   front and is asked there; the switch hides it). They use throwaway
   profiles and never sign in. Each exits non-zero when it fails; read its
   `errors` too. `ext-check` also waits for the box's pickers: with the
   choices remembered, they are there without a site read.

4. **The real sites.** A change to the DOM adapter (`src/page`), the
   selectors, the panels, sending or the relay is also checked on the real
   sites, in the user's own Chrome, signed in: build, reload the extension at
   chrome://extensions, and go through the part of
   [acceptance.md](acceptance.md) it touches. That is the user's to run; ask
   for it and say what to look at. Don't drive a real signed-in browser with
   `--remote-debugging-port` (it wakes claude.ai's Cloudflare check).

5. **Nothing sent without asking.** A check that sends a message to a
   site, creating a conversation in your account, is run only after you
   agree to it, and its conversations are named in the report.

6. **Fixtures stay true.** When a site's markup changes, copy its page
   from Chrome (a conversation open, its messages and sidebar drawn;
   DevTools → Elements → `<html>` → Copy outerHTML, saved to a file) and run
   `node scripts/capture-fixture.mjs <platform> <saved.html>`, which writes
   an anonymized `test/fixtures/<platform>.html`. Run the suite, fix
   `selectors.json`, bump its `revision`. Fixtures keep structure only;
   check none of your words survive (`grep` a few titles) before committing
   them, and delete the saved page.

7. **Every call has a failure path.** A change that adds or moves a call
   from a page (to the worker, `navigator.clipboard`, `fetch`) shows what
   happens when it rejects: a test makes the fake reject and sees the page
   say why or fall back, not hang, spin or claim success. Whatever reads
   the result of a write waits for the write first. Each
   `void window.baseplate…` the change touches has a rejection handler
   (`.catch`, or `.then`'s second argument); `grep -rn "void window.baseplate" src`
   lists them.

## Commits

One goal per commit. The message says what changed and why, what was run
(the checks above), and what was broken by hand to prove the tests. No AI
attribution lines.

Commit straight to `main` and push it (`git push origin main`) once the
change is done and checked. No branches, no pull requests: the remote is
where the work lives between sessions.

GitHub runs step 1 again on every push to `main`
([`.github/workflows/check.yml`](../.github/workflows/check.yml)). A red run
is fixed before the next change goes on top of it.
