import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Options } from '@/Options'
import { Boundary, pageCrashed } from '@/Boundary'
import '@/index.css'
import { createApi } from '../../lib/api'
import { createNewTabApi } from '../../lib/newtab-api'

// The options page: Settings on a tab of its own. It reaches the worker the
// way the new tab does, and reads the new tab's prefs the same way.
window.baseplate = createApi()
const newtab = createNewTabApi()
window.newtab = newtab
document.documentElement.dataset.page = 'options'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boundary name="options" fallback={pageCrashed}>
      <Options />
    </Boundary>
  </StrictMode>,
)
