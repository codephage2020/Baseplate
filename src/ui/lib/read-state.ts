import type { ShellState } from '../../shared/ipc'

/** The wait before asking again after the n-th failure (from 0): 1 s, 2 s, 4 s… at most 15 s. */
const retryIn = (n: number) => Math.min(1000 * 2 ** n, 15_000)

/**
 * Asks the worker for the shell's state until it answers. A page draws
 * nothing without it, so a worker that didn't answer (starting, or thrown)
 * is asked again rather than leaving the page blank, and each failure is
 * reported with its reason. Returns the way to stop.
 */
export function readState(
  onState: (state: ShellState, retried: boolean) => void,
  onFail: (reason: string) => void,
): () => void {
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const attempt = (n: number) =>
    void window.baseplate.getState().then(
      (state) => {
        if (!stopped) onState(state, n > 0)
      },
      (err: unknown) => {
        if (stopped) return
        onFail(err instanceof Error ? err.message : String(err))
        timer = setTimeout(() => attempt(n + 1), retryIn(n))
      },
    )
  attempt(0)
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
