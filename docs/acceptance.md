# Acceptance on the real sites

The automated checks (`npm run ext:*`) drive stand-in pages: they prove the
extension's own paths, not that Claude, DeepSeek, Kimi, ChatGPT, 豆包,
千问 and 元宝 still look the way the selectors expect. This list is run by
hand in your own Chrome, signed in, after a change to how a site is driven,
and before each store release. Note each result as ✅, ❌ (with what you saw) or — (not tried).

## Setup

1. `npm run build`
2. `chrome://extensions` → 开发者模式 → 加载已解压的扩展程序 →
   `out-extension/chrome-mv3` (or press ↻ on the Baseplate card after a rebuild).
3. Site tabs that were open before are loaded again by the extension
   itself when it needs them (a page without its script is reloaded once).
4. Sign in to each site in a normal tab.

## Once

| # | Check | Expected |
|---|---|---|
| A1 | Open a new tab (⌘T) and type straight away | The text lands in Baseplate's box, not the address bar |
| A2 | Type `github.com`, press Enter | The tab opens github.com |
| A3 | Type a question, press ⌘Enter | The selected search engine searches it |
| A3b | Type `gh `, press Tab, type a word, press Enter | The tab opens GitHub's search for that word |
| A3c | Type a short keyword, then a question such as `如何整理书签？` | The action changes from search to AI with one AI selected |
| A4 | On a supported webpage press ⌘⇧K or Ctrl+Shift+K | The command bar opens and Esc restores focus |
| A5 | Settings → AI 平台, reorder and disable a platform | The picker reflects both changes |
| A6 | Settings → AI 平台 → 打开网页 | The selected site opens |
| A7 | Press Alt+↓, select 快捷工具, then Cmd/Ctrl+, on desktop | Both panes remain usable. Scroll Settings and close it with Esc. The tools tab stays selected |
| A8 | Resize Settings, double-click the separator, then narrow the viewport below 640 px | Desktop width resets to 360 px. Compact Settings fills the viewport |
| A9 | Change background, layout, site size and shape | Theme previews follow the selected theme. The home shortcuts and drawer match the icon preview |
| A10 | Type a draft, open Cmd/Ctrl+K, then press Esc | The original draft survives |
| A11 | Choose a test tab with @, then remove the chip | The source disappears before submission |
| A12 | Open 总结网页 on a harmless test page with selected text | The selection is editable before adding it to the draft |

## Per site

Use only approved test material. Review sends replies to a new chat on the chosen judge. Run each row on Claude, DeepSeek, Kimi, ChatGPT, 豆包, 千问 and 元宝.

| # | Check | Expected |
|---|---|---|
| S1 | Submit a short question to one site | The site receives it in a new chat and focus returns to the new tab |
| S2 | Keep the site open and wait for completion | The current reply appears on the new tab. Compare the copied text with the site |
| S3 | Pick a model / thinking strength before asking (one platform) | The site's own menu shows that choice on the chat |
| S4 | Attach an image and a text file, ask about them | The site received both; the answer mentions them |
| S5 | Turn the box's 一家 / 多家 switch to 多家 (the platform panel opens), pick a second platform | One real window per platform, tiled over the screen, each on its new chat with the question typed and sent; no iframe |
| S6 | Ask the same platforms again | The same windows come back, on their new chats; one you closed is made again |
| S7 | On a site's own answer, click a 「换一家问」 target | The other platform's page comes to the front and asks the same question there |
| S8 | Sign out of the site, ask it from the new tab | The site's own sign-in page is what comes to the front; Baseplate says why it could not ask if the page refuses |
| S9 | Open a site whose selectors stopped matching (a bot check, a redesign), ask it | The line under the box says what failed; nothing waits forever |

## Multi-platform review

1. After S5, wait for all replies. Confirm the review button becomes available.
2. Choose an enabled judge and click 一键交叉评审. Check that its new chat
   contains the named replies and the review appears above the originals.
3. Click 返回首页. Verify that the original site chats remain accessible.

These send real messages: use a throwaway question named
`Baseplate 测试：请回复 OK`, and delete the resulting chats on the sites
themselves afterwards — Baseplate keeps no copy and cannot delete them.

## Reporting

For a ❌, say which row and site, what you saw, and if you can, open the
site's tab → DevTools console and copy any `[adapter]`, `[selectors]` or
`[relay]` lines, and the service worker's console
(`chrome://extensions` → Baseplate → service worker). A failing selector
usually means the site changed: the fix goes in `selectors.json` (bump
`revision`).
