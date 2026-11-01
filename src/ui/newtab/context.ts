import { createContext, useContext } from 'react'
import type { NewTabApi } from '../../shared/newtab'
import type { NewTabStore } from './store'

/** The browser's own features and the new tab's settings, around every page that has the shell. */
export const NewTabContext = createContext<{ api: NewTabApi; store: NewTabStore } | null>(null)

export function useNewTab(): { api: NewTabApi; store: NewTabStore } {
  const value = useContext(NewTabContext)
  if (!value) throw new Error('useNewTab outside NewTabContext')
  return value
}
