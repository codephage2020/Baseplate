// From a site's own page to the worker: carry the question asked there to
// another platform, which opens its page (in front) and asks it there, as the
// new tab does for one platform.
import type { PlatformId } from '../../src/shared/platforms'

export interface RelayFromSite {
  kind: 'relay-from-site'
  /** The question, after the conversation that led to it (src/shared/site-relay). */
  text: string
  targets: PlatformId[]
}

export const relayFromSite = (m: unknown): m is RelayFromSite =>
  (m as RelayFromSite | undefined)?.kind === 'relay-from-site' &&
  typeof (m as RelayFromSite).text === 'string' &&
  Array.isArray((m as RelayFromSite).targets)
