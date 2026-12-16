import bundled from '../../selectors.json'
import { SITE_PLATFORM_IDS, type SitePlatformId } from './platforms'

/**
 * DOM selectors per platform, kept as data in selectors.json at the repo
 * root so a site redesign means editing strings, not adapter logic. The app
 * ships with that file and also fetches the latest copy from GitHub, so a fix
 * pushed there reaches installed apps without a release.
 */
export interface Selectors {
  /** The message input: a textarea or a contenteditable editor. */
  composer: string
  /** The send button, looked up in the composer's surroundings. */
  send: string
  /**
   * Present while the page is still setting up, for sites whose composer
   * shows before they can send (Yuanbao takes a message then, clears the
   * composer, and loses it): typing waits for it to go.
   */
  pageLoading?: string
  /** Every message in the conversation, user and assistant alike. */
  message: string
  /** Which of the `message` elements are the user's. */
  user: string
  /** Text inside a user message; the whole message when omitted. */
  userText?: string
  /**
   * Reply text inside an assistant message, leaving out reasoning, tool calls
   * and buttons; the whole message when omitted.
   */
  assistantText?: string
  replyFallback?: string
  /**
   * The model names a site offers, in the order its menu shows them, with
   * the one a new chat starts on first: what the composer can offer without
   * reading the site's menu (which needs its page open). Read off the live
   * page, where it is known; a site whose list is not known is read from its
   * menu instead.
   */
  models?: string[]
  /** Matches an assistant message while it is still being generated. */
  streaming?: string
  /**
   * The button that stops a reply being written. Without it, the send
   * button is clicked while the composer is empty: most sites turn it into
   * a stop button while they answer.
   */
  stop?: string
  /** Present only when signed in. */
  loggedIn?: string
  /** Present only when signed out (while the composer is on screen). */
  loggedOut?: string

  // New-chat choices, driven through the site's own controls.
  /** Opens the model menu. */
  menu?: string
  /** A model in the open menu (selectable ones only). */
  model?: string
  /** The model's name inside its item; the item's first line by default. */
  modelName?: string
  /** The item in the model menu that opens the thinking-strength submenu. */
  effortMenu?: string
  /** Text that item starts with, when several items match `effortMenu`. */
  effortMenuLabel?: string
  /** A thinking strength in that submenu. */
  effort?: string
  /** A thinking on/off switch beside the composer (sites without a menu). */
  thinkingToggle?: string
  /** The switch's label, when several controls match `thinkingToggle`. */
  thinkingLabel?: string
  /** Matches the switch while it is on. */
  thinkingOn?: string
  /** The page's file input for attachments. */
  fileInput?: string
  /** Present while an attachment is still uploading. */
  uploading?: string
  /**
   * An attachment that has finished uploading, for sites whose send button
   * doesn't wait for uploads (Kimi): sending waits for one per file.
   */
  attached?: string
  /** Removes a file left in the composer's draft, so an old one isn't sent along. */
  attachmentRemove?: string
}

export interface SelectorSet {
  /** Bumped on every change; the highest revision available wins. */
  revision: number
  /** One entry per platform. */
  platforms: Record<SitePlatformId, Selectors>
}

const REQUIRED = ['composer', 'send', 'message', 'user'] as const
const OPTIONAL = [
  'pageLoading',
  'stop',
  'userText',
  'assistantText',
  'replyFallback',
  'streaming',
  'loggedIn',
  'loggedOut',
  'menu',
  'model',
  'modelName',
  'effortMenu',
  'effortMenuLabel',
  'effort',
  'thinkingToggle',
  'thinkingLabel',
  'thinkingOn',
  'fileInput',
  'uploading',
  'attached',
  'attachmentRemove',
] as const

/** Checks untrusted JSON (a download, a cache file); null if anything is off. */
export function parseSelectorSet(value: unknown): SelectorSet | null {
  if (typeof value !== 'object' || value === null) return null
  const { revision, platforms } = value as { revision?: unknown; platforms?: unknown }
  if (!Number.isInteger(revision) || typeof platforms !== 'object' || platforms === null) return null
  const out = {} as Record<SitePlatformId, Selectors>
  for (const id of SITE_PLATFORM_IDS) {
    const raw = (platforms as Record<string, unknown>)[id]
    if (typeof raw !== 'object' || raw === null) return null
    const entry = raw as Record<string, unknown>
    const selectors = {} as Selectors
    for (const key of REQUIRED) {
      if (typeof entry[key] !== 'string' || !entry[key]) return null
      selectors[key] = entry[key]
    }
    for (const key of OPTIONAL) {
      if (entry[key] === undefined) continue
      if (typeof entry[key] !== 'string') return null
      selectors[key] = entry[key]
    }
    // A list of names, not a selector (a site's own models).
    if (entry.models !== undefined) {
      const models = entry.models
      if (!Array.isArray(models) || !models.every((m) => typeof m === 'string' && m)) return null
      selectors.models = models
    }
    out[id] = selectors
  }
  return { revision: revision as number, platforms: out }
}

export const BUNDLED_SELECTORS: SelectorSet = parseSelectorSet(bundled)!
