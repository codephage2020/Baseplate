import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { browser } from 'wxt/browser'
import { App } from '@/App'
import { Boundary, pageCrashed } from '@/Boundary'
import '@/index.css'
import { focusBoxWanted } from '../../../src/shared/newtab'
import { createApi } from '../../lib/api'
import { createNewTabApi } from '../../lib/newtab-api'

// Chrome gives a new tab's keyboard focus to the address bar, never to the
// page. A page the extension navigates to does get it: so, unless the user
// turned it off, this page reloads itself at its own address (marked, so it
// does it once) and the box takes the focus. The address bar then shows the
// extension's address instead of being empty.
const focusing = !new URLSearchParams(location.search).has('focus') && focusBoxWanted()
if (focusing) {
  void browser.tabs.getCurrent().then((tab) => {
    if (tab?.id !== undefined) void browser.tabs.update(tab.id, { url: browser.runtime.getURL('/newtab.html?focus' as '/newtab.html') })
  })
} else {
  // The UI was written against window.baseplate; here it reaches the service worker.
  window.baseplate = createApi()
  // What only a new tab has: frequent sites, search, the background.
  window.newtab = createNewTabApi()

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Boundary name="newtab" fallback={pageCrashed}>
        <App />
      </Boundary>
    </StrictMode>,
  )
}
