// Telling a broken adapter from a site that is just not ready, from what the
// page shows after a call failed (extension/lib/health.ts keeps the result).
import type { Diagnosis } from './adapter'
import type { AdapterHealthState } from './ipc'

/** What an adapter call was doing when it came back empty-handed. */
export type Failure = 'composer' | 'send'

/**
 * What the page says about a failure: a bot check or a signed-out page as
 * such; a signed-in page missing what the call looked for is broken (its
 * revision and fallback are filled in by the caller); null when what the
 * call missed is on the page now (it was early, not broken).
 */
export function judge(d: Diagnosis, failure: Failure, signedOut: boolean): AdapterHealthState | null {
  if (d.challenge) return { state: 'challenge' }
  if (d.loggedIn === false || signedOut) return { state: 'signed-out' }
  const missing = [
    ...(failure === 'composer' && !d.composer ? ['输入框'] : []),
    ...(failure === 'send' && !d.send ? ['发送按钮'] : []),
  ]
  if (missing.length === 0) return null
  return { state: 'broken', missing, revision: 0, fellBackTo: null }
}
