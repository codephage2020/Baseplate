// Pages that are not the new tab still follow the saved theme.
import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import { applyTheme } from '../../shared/appearance'
import type { NewTabApi } from '../../shared/newtab'
import { createNewTabStore } from './store'

export function ThemeSync({ api }: { api: NewTabApi }) {
  const [store] = useState(() => createNewTabStore(api))
  const theme = useStore(store, (s) => s.prefs.theme)
  useEffect(() => void store.getState().load(), [store])
  useEffect(() => applyTheme(theme), [theme])
  return null
}
