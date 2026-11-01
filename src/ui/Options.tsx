import { useEffect, useState } from 'react'
import type { ShellState } from '../shared/ipc'
import { SettingsContent } from './SettingsView'
import { ThemeSync } from './newtab/ThemeSync'
import { NewTabContext } from './newtab/context'
import { createNewTabStore } from './newtab/store'

/**
 * Settings on a page of its own (`options.html`): the same sections the new
 * tab shows in a panel, with the whole window and no page under them. It keeps
 * its own store, so a change here shows on the new tab at once (they share
 * the prefs the extension keeps, and the pages hear the change).
 */
export function Options() {
  const [newtab] = useState(() => ({ api: window.newtab, store: createNewTabStore(window.newtab) }))
  const [state, setState] = useState<ShellState | null>(null)
  const loaded = useNewTabStoreLoaded(newtab.store)

  useEffect(() => void newtab.store.getState().load(), [newtab])
  useEffect(() => {
    void window.baseplate.getState().then(setState, () => {})
  }, [])

  if (!loaded || !state) {
    return (
      <div className="h-full bg-background">
        <ThemeSync api={newtab.api} />
      </div>
    )
  }
  return (
    <NewTabContext.Provider value={newtab}>
      <div className="flex h-full flex-col bg-background">
        <ThemeSync api={newtab.api} />
        <header className="page-gutter hairline-b py-3">
          <h1 className="text-sm font-semibold">设置</h1>
        </header>
        <SettingsContent platforms={state.platforms} favicons={state.favicons} />
      </div>
    </NewTabContext.Provider>
  )
}

/** Whether the new tab's prefs are in: Settings needs them to draw its controls. */
function useNewTabStoreLoaded(store: ReturnType<typeof createNewTabStore>): boolean {
  const [loaded, setLoaded] = useState(() => store.getState().loaded)
  useEffect(() => store.subscribe((s) => setLoaded(s.loaded)), [store])
  return loaded
}
