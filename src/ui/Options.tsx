import { useEffect, useState } from 'react'
import type { ShellState } from '../shared/ipc'
import { SettingsContent } from './SettingsView'
import { useStore } from 'zustand'
import { applyTheme } from '../shared/appearance'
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
  const loaded = useStore(newtab.store, (s) => s.loaded)
  const theme = useStore(newtab.store, (s) => s.prefs.theme)
  useEffect(() => {
    if (loaded) applyTheme(theme)
  }, [loaded, theme])

  useEffect(() => void newtab.store.getState().load(), [newtab])
  useEffect(() => {
    void window.baseplate.getState().then(setState, () => {})
  }, [])

  if (!loaded || !state) return <div className="h-full bg-background" />
  return (
    <NewTabContext.Provider value={newtab}>
      <div className="flex h-full flex-col bg-background">
        <header className="page-gutter hairline-b py-3">
          <h1 className="text-sm font-semibold">设置</h1>
        </header>
        <SettingsContent platforms={state.platforms} favicons={state.favicons} />
      </div>
    </NewTabContext.Provider>
  )
}
