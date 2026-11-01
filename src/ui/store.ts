// The shell's state: what the worker reports (platforms, health). It keeps no
// conversations — those live on their own sites — and no screens: the new tab
// is the only page. One store per App (not a module singleton), so tests start
// clean.
import { createStore } from 'zustand/vanilla'
import type { ShellState } from '../shared/ipc'
import type { PlatformId } from '../shared/platforms'
import { readState } from './lib/read-state'

export interface Shell {
  /** The worker's state; null until it arrives. */
  state: ShellState | null
  /** Why the state hasn't arrived, while it is asked for again; null once it has. */
  unreachable: string | null
  /** Listens to the worker; returns the way to stop. */
  connect(): () => void
}

export function createShell() {
  return createStore<Shell>()((set) => {
    const patch = (next: Partial<ShellState>) => set((s) => (s.state ? { state: { ...s.state, ...next } } : {}))
    const reread = () => void window.baseplate.getState().then((state) => set({ state }), () => {})
    return {
      state: null,
      unreachable: null,

      connect() {
        const stopReading = readState(
          (state) => set({ state, unreachable: null }),
          (unreachable) => set({ unreachable }),
        )
        const offs = [
          // The platforms on, in the user's order. Their order can change in
          // Settings, so the list itself is asked for again.
          window.baseplate.onEnabled((enabled: PlatformId[]) => {
            reread()
            patch({ enabled })
          }),
          window.baseplate.onHealth((health) => patch({ health })),
        ]
        return () => {
          stopReading()
          offs.forEach((off) => off())
        }
      },
    }
  })
}

export type ShellStore = ReturnType<typeof createShell>
