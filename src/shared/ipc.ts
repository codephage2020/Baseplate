import type { AttachmentInfo } from './adapter'
import type { Choice, Platform, PlatformId } from './platforms'

export interface ShellState {
  platforms: readonly Platform[]
  /** Platforms the user has on; the others are hidden. */
  enabled: PlatformId[]
  /** Site favicon URLs, for the settings list. */
  favicons: Partial<Record<PlatformId, string>>
  /** Platforms that aren't working right now, and why. */
  health: Partial<Record<PlatformId, AdapterHealthState>>
}

/** A file to send with a message. */
export interface Attachment extends AttachmentInfo {
  data: Uint8Array
}

/** Model and thinking strength for a chat; each platform's default when left out. */
export interface ChatOptions {
  model?: string
  effort?: string
}

/** What a new chat on a platform can choose, as its own page offers them. */
export interface ChatChoices {
  models: Choice[]
  model?: string
  efforts: Choice[]
  effort?: string
  /** Whether files can be sent with a message: text and images, and documents (PDF, Word…) too. */
  files: boolean
  documents: boolean
}

/** One question asked of several platforms at once, each in its own panel window. */
export interface AskPanelsRequest {
  roundId?: string
  /** The window the question came from: the screen it is on is the one the panels are tiled over. */
  windowId?: number
  platforms: PlatformId[]
  text: string
  options?: Partial<Record<PlatformId, ChatOptions>>
  /** Sent to every platform asked. */
  attachments?: Attachment[]
}

/** A platform whose page would not take the question. */
export interface PanelFailure {
  platform: PlatformId
  error: string
}

/** Why a platform isn't working, when it isn't. */
export type AdapterHealthState =
  | { state: 'challenge' }
  | { state: 'signed-out' }
  | {
      state: 'broken'
      /** What the page lacks that the selectors look for ("输入框", "消息"…). */
      missing: string[]
      /** The selector revision that failed. */
      revision: number
      /** The earlier revision now in use instead, if there was one. */
      fellBackTo: number | null
    }

/**
 * What the UI asks of the extension's worker, on `window.baseplate`
 * (extension/lib/api.ts carries each call there as a runtime message).
 */
export interface BaseplateApi {
  getState(): Promise<ShellState>
  /** Shows a platform's own page, on `url` when one is given. */
  openInWeb(platform: PlatformId, url: string): void
  onEnabled(listener: (enabled: PlatformId[]) => void): () => void
  onHealth(listener: (health: Partial<Record<PlatformId, AdapterHealthState>>) => void): () => void
  /**
   * A platform's choices were read again behind the composer (the box was
   * open showing what was remembered): replace them without asking.
   */
  onChoices(listener: (update: { platform: PlatformId; model: string | null; choices: ChatChoices }) => void): () => void

  /**
   * What a new chat on the platform can choose: models, thinking strengths,
   * files. `model` picks that model first (its strengths follow it).
   */
  chatChoices(platform: PlatformId, model?: string): Promise<ChatChoices>
}

export interface ContextPage {
  id: number
  title: string
  url: string
  favicon?: string
}
export interface ContextSource {
  key: string
  title: string
  pages: ContextPage[]
  current?: boolean
  group?: boolean
}
export interface ContextBlock { title: string; url: string; text: string }
export interface ContextApi {
  list(): Promise<ContextSource[]>
  read(pages: ContextPage[]): Promise<ContextBlock[]>
}
