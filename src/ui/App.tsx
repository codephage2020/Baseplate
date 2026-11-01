import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import { NewTabContext } from './newtab/context'
import { NewTabShell } from './newtab/NewTabShell'
import { createNewTabStore } from './newtab/store'
import { createShell } from './store'

/**
 * The new tab page: the shell's state, connected to the extension's worker,
 * around the new tab's frame. It is the only page the extension draws.
 */
export function App() {
  const [shell] = useState(createShell)
  const [newtab] = useState(() => ({ api: window.newtab, store: createNewTabStore(window.newtab) }))
  const state = useStore(shell, (s) => s.state)
  const unreachable = useStore(shell, (s) => s.unreachable)
  const loaded = useStore(newtab.store, (s) => s.loaded)

  useEffect(() => shell.getState().connect(), [shell])
  useEffect(() => void newtab.store.getState().load(), [newtab])

  // A worker that doesn't answer is asked again (read-state.ts); saying why
  // beats a blank page that looks like the new tab never drew.
  if (!state && unreachable) {
    return (
      <div role="status" className="grid h-full place-items-center bg-background p-6 text-sm text-muted-foreground">
        连不上扩展：{unreachable}
      </div>
    )
  }
  // Nothing until the page can be drawn as it will stay: no default layout,
  // widgets or tint shown first and then changed.
  if (!state || !loaded) return <div className="h-full bg-background" />
  mark('prefs-in')
  return (
    <NewTabContext.Provider value={newtab}>
      <NewTabShell shell={shell} />
    </NewTabContext.Provider>
  )
}

/**
 * A mark the browser check reads: when the new tab first drew itself as it
 * will stay (`first-paint`), and when it had the prefs to do it with
 * (`prefs-in`). Both are performance marks, so the check measures the page
 * rather than guessing at waits.
 */
function mark(name: string): void {
  if (typeof performance === 'undefined' || typeof performance.mark !== 'function') return
  try {
    performance.mark(name)
  } catch {
    // A browser with no User Timing: the check falls back to its own clock.
  }
}
