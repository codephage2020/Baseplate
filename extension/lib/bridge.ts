// The new tab page and the service worker talk through runtime messages:
// calls go to the worker by name and come back with a result; events go
// out from the worker to every page listening.

/** A call from a page to the worker. */
export interface Call {
  kind: 'call'
  method: string
  args: unknown[]
}

/** What a call returns: its value, or why it failed. */
export type Answer = { ok: true; value: unknown } | { ok: false; error: string }

/** An event from the worker to the pages. */
export interface Broadcast {
  kind: 'event'
  name: string
  value: unknown
}

export const isCall = (m: unknown): m is Call => (m as Call | undefined)?.kind === 'call'
export const isBroadcast = (m: unknown): m is Broadcast => (m as Broadcast | undefined)?.kind === 'event'
