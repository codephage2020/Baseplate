// What the theme choice means right now: 'system' defers to the OS.
// Renderer-side: matchMedia and document are not seen by the Node-side
// typecheck of src/shared.
import { useSyncExternalStore } from 'react'
import type { ThemeChoice } from '../../shared/appearance'

const dark = () => window.matchMedia('(prefers-color-scheme: dark)')

export function useResolvedTheme(choice: ThemeChoice): 'light' | 'dark' {
  const system = useSyncExternalStore(
    (notify) => {
      const m = dark()
      m.addEventListener('change', notify)
      return () => m.removeEventListener('change', notify)
    },
    () => dark().matches,
    () => false,
  )
  return choice === 'system' ? (system ? 'dark' : 'light') : choice
}
