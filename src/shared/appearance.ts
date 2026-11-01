// Light, dark or the system. Saved with the new tab's prefs and applied on
// every extension page before it paints (extension/public/theme-boot.js).

export type ThemeChoice = 'system' | 'dark' | 'light'

export const THEME_CHOICES: { id: ThemeChoice; label: string }[] = [
  { id: 'system', label: '跟随系统' },
  { id: 'dark', label: '深色' },
  { id: 'light', label: '浅色' },
]

export const THEME_KEY = 'baseplate.theme'

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === 'system' || value === 'dark' || value === 'light'
}

/** A page's root element: `document` here, or the document handed in (a worker has none). */
type Root = { documentElement: { dataset: Record<string, string | undefined> } }

/** Puts the choice where the stylesheet reads it, and remembers it for the next page. */
export function applyTheme(theme: ThemeChoice) {
  const page = globalThis as unknown as { document?: Root; localStorage?: Storage }
  const root = page.document?.documentElement
  if (root) {
    if (theme === 'system') delete root.dataset.theme
    else root.dataset.theme = theme
  }
  try {
    page.localStorage?.setItem(THEME_KEY, theme)
  } catch {
    // A page that cannot store still shows the choice for this visit.
  }
}

// The theme is applied before the first paint by
// extension/public/theme-boot.js, a file each page's head loads: an extension
// page's CSP refuses inline scripts.
