// What a platform's composer offers — its models, how hard it thinks — is
// remembered in storage.local and shown as it was last read. Reading a site's
// menus means driving its page: it is read when the platform is opened, never
// while the box is drawing.
import type { ChatChoices } from '../../src/shared/ipc'
import type { PlatformId } from '../../src/shared/platforms'

export const choicesKey = (platform: PlatformId, model?: string): string => `choices:${platform}:${model ?? ''}`

/** What was remembered, with when it was read. */
export interface Remembered {
  at: number
  choices: ChatChoices
}

/**
 * The choices to answer with: what was remembered, however old. Age is not a
 * reason to read something again here — a platform is read when it is opened
 * (`refreshChoices` in the worker), and its remembered set is the last word
 * until then.
 */
export function answerFrom(entry: Remembered | undefined): ChatChoices | null {
  return entry?.choices ?? null
}

/** Nothing to choose, and no files: a platform nothing is known about yet. */
export const NOTHING: ChatChoices = { models: [], efforts: [], files: false, documents: false }
