import type { BaseplateApi } from '../shared/ipc'
import type { NewTabApi } from '../shared/newtab'

declare global {
  interface Window {
    baseplate: BaseplateApi
    /** The browser's own features (frequent sites, search, the new tab's settings). */
    newtab: NewTabApi
  }
}
