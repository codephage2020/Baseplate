# Verification

Use Node.js 24 and `npm ci`. Record commands, outcomes and skipped checks.
For documentation-only changes run step 1, `git diff --check` and verify
relative links, commands and UI labels against source. Steps 2–7 apply
to changes affecting the corresponding behavior.

1. **The build and the suite.** `npm run typecheck` (the shared code, UI
   and tests, then the extension on WXT's config), `npm test`,
   `npm run check:deps`, `npm run build` and `npm run check:size` (the
   build within its budget, 2.6 MiB in all, 620 KiB per JS file, 80 KiB a content
   script) pass. Run the whole suite, not the tests you think you touched.

2. **A test that fails without the change.** Put the old code back, run the
   new test, and see it fail on the behavior it names (not a compile
   error). Then restore the change and see it pass. Say which test failed
   and how.

3. **The browser checks.** After building, run the relevant Playwright
   scripts against stand-in pages with disposable profiles. Inspect both
   the exit status and the reported errors.

   | Command | Area |
   | --- | --- |
   | `npm run ext:check` | Rendering, search, shortcuts, settings, preferences and backup |
   | `npm run ext:send` | Single-site delivery and attachments |
   | `npm run ext:panels` | Tiling, reuse and replacement of closed windows |
   | `npm run ext:health` | Broken selectors and fallback |
   | `npm run ext:recover` | Recovery after extension reload |
   | `npm run ext:relay` | Forwarding a question between sites |

   **Focus assertion in ext:send.** [The script](../scripts/dev/ext-send.mjs)
   verifies delivery on the stand-in site and waits for the corresponding
   reply on the originating new tab. Both the initial question and the webpage
   comparison must leave that tab active in a focused window. The attachment
   check calls the API directly without a round ID and verifies the upload.

   For live replies and context, also inspect
   [panel review](../test/extension/panel-review.test.ts),
   [page extraction](../test/extension/context-harvester.test.ts) and
   [new-tab interactions](../test/ui/newtab.test.tsx). Use the
   [manual checklist](acceptance.md) for focus, real replies and review.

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

Follow [AGENTS.md](../AGENTS.md). Push the checked commit with
`git push origin HEAD:main`, fetch again and compare HEAD with origin/main.
Check worktree status. In the primary checkout, run `git pull --ff-only`
and `npm run build`, then verify `out-extension/chrome-mv3/manifest.json`.

GitHub runs step 1 again on every push to `main`
([`.github/workflows/check.yml`](../.github/workflows/check.yml)). A red run
is fixed before the next change goes on top of it.
