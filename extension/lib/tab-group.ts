// The sites' tabs the extension opens, in one collapsed tab group named
// Baseplate, opened only when needed: when a platform is asked on its site,
// or a chat can't be read through its endpoints. Lists, chats and sign-in are
// read through the sites' endpoints, so no site is opened ahead of time.
// Chrome may unload (discard) them like any idle tab; a discarded one is
// loaded again when it is needed (adapter-host.ts). A tab the user opened
// stays where it is: only the extension's own go in the group.
import { browser } from 'wxt/browser'

const TITLE = 'Baseplate'

/** The window's Baseplate group, if it has one. */
async function groupIn(windowId: number): Promise<number | undefined> {
  const [group] = await browser.tabGroups.query({ windowId, title: TITLE })
  return group?.id
}

/** Puts one of the extension's site tabs in its window's Baseplate group. */
export async function adoptTab(tabId: number): Promise<void> {
  const tab = await browser.tabs.get(tabId)
  if (tab.incognito || tab.windowId === undefined) return
  const existing = await groupIn(tab.windowId)
  if (existing !== undefined) {
    if (tab.groupId !== existing) await browser.tabs.group({ groupId: existing, tabIds: [tabId] })
    return
  }
  const groupId = await browser.tabs.group({ tabIds: [tabId], createProperties: { windowId: tab.windowId } })
  // A group holding the tab in front can't be folded away; Chrome would unfold it.
  await browser.tabGroups.update(groupId, { title: TITLE, color: 'cyan', collapsed: !tab.active })
}
