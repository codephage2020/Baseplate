// The new tab's own settings (which widgets show, hidden sites)
// and its background picture, kept by the extension. One store per page,
// created when the page has window.newtab.
import { createStore } from 'zustand/vanilla'
import { DEFAULT_PREFS, type NewTabApi, type NewTabPrefs } from '../../shared/newtab'

export interface NewTabState {
  prefs: NewTabPrefs
  /** The background picture's object URL; null shows the brand tint. */
  background: string | null
  /** The saved prefs and the picture are in: the page can be drawn as it will stay. */
  loaded: boolean
  /** Reads them once; a second call waits for the first. */
  load(): Promise<void>
  update(change: Partial<NewTabPrefs>): Promise<void>
  setBackground(file: Blob | null): Promise<void>
  /** Fetches the prefs' picture source (Bing's day, a link) and shows what it brought; says why when it brought nothing. */
  refreshPicture(): Promise<{ ok: boolean; error?: string }>
}

/** Waits for a picture to be decoded, a second at most: a slow disk still gets a page. */
function decoded(url: string, ms = 1000): Promise<void> {
  if (typeof Image === 'undefined') return Promise.resolve()
  const image = new Image()
  image.src = url
  if (typeof image.decode !== 'function') return Promise.resolve()
  return Promise.race([image.decode().catch(() => {}), new Promise<void>((done) => setTimeout(done, ms))])
}

export function createNewTabStore(api: NewTabApi) {
  let loading: Promise<void> | null = null
  /** Counts the changes made: only the latest one's saved copy is shown. */
  let changes = 0
  return createStore<NewTabState>()((set) => ({
    prefs: DEFAULT_PREFS,
    background: null,
    loaded: false,
    load() {
      loading ??= (async () => {
        try {
          const [prefs, background] = await Promise.all([api.prefs(), api.background()])
          // Decoded first, so the picture comes in with everything else.
          if (prefs.backdrop === 'picture' && background) await decoded(background)
          set({ prefs, background, loaded: true })
        } catch {
          // Unreadable: the defaults, rather than a page that never comes.
          set({ loaded: true })
        }
      })()
      return loading
    },
    async update(change) {
      // Show it at once; the saved copy follows. A copy saved before a newer
      // change would take that change back off the screen: the newer one's follows.
      const mine = ++changes
      set((s) => ({ prefs: { ...s.prefs, ...change } }))
      const saved = await api.setPrefs(change)
      if (mine === changes) set({ prefs: saved })
    },
    async setBackground(file) {
      await api.setBackground(file)
      const background = await api.background()
      const { backdrop } = await api.prefs()
      set((s) => ({ background, prefs: { ...s.prefs, backdrop } }))
    },
    async refreshPicture() {
      const result = await api
        .refreshPicture()
        .catch((err: unknown) => ({ ok: false, error: err instanceof Error ? err.message : String(err) }))
      set({ background: await api.background() })
      return result
    },
  }))
}

export type NewTabStore = ReturnType<typeof createNewTabStore>
