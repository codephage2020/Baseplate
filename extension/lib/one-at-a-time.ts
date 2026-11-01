// The worker keeps several records in browser storage that more than one
// call changes (the replies it follows, sign-ins, a site's tokens). Each
// change reads the record and writes it back; two overlapping changes would
// each write back what they read, and the later one would drop the other's.
// Changes to one record go through its queue instead, one at a time.

const queues = new Map<string, Promise<unknown>>()

/** Runs `work` once the earlier work queued under `name` has settled. */
export function oneAtATime<T>(name: string, work: () => Promise<T>): Promise<T> {
  const next = (queues.get(name) ?? Promise.resolve()).then(work)
  const settled = next.catch(() => {})
  queues.set(name, settled)
  // A queue with nothing left in it goes, so names don't pile up.
  void settled.then(() => {
    if (queues.get(name) === settled) queues.delete(name)
  })
  return next
}
