import { browser } from 'wxt/browser'
import { createRoot } from 'react-dom/client'
import { CommandLayer } from '@/newtab/CommandLayer'
import { OmniStage } from '@/newtab/OmniStage'
import { SITE_PLATFORMS } from '../../../src/shared/platforms'
import { isBarShortcut, type BarPages } from '../../../src/shared/command-bar'
import '@/index.css'

// No extension API or privileged data is exposed to the embedding page.
// The closed shadow host supplies one private port, only on the first load.
window.addEventListener('message', async (event: MessageEvent<BarPages>) => {
  const port = event.ports[0]
  if (event.source !== parent || !port || window === parent) return
  const verified = await browser.runtime.sendMessage({ kind: 'verify-command', nonce: event.data.nonce }).catch(() => false)
  if (!verified) return port.postMessage({ kind: 'close' })
  const { sources, tabs, sites, enabled, readings, theme } = event.data
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.body.style.background = 'transparent'
  const close = () => port.postMessage({ kind: 'close' })
  const initial = sources.find(s => s.current && !s.group)
  window.addEventListener('keydown', e => {
    if (isBarShortcut(e) || (e.key === 'Escape' && !e.defaultPrevented)) {
      e.preventDefault()
      close()
    }
  })
  createRoot(document.getElementById('root')!).render(
    <div className="new-tab" data-theme-mode={dark ? 'dark' : 'light'} style={{ background: 'transparent' }}>
      <CommandLayer close={close}>
        <OmniStage platforms={enabled.flatMap(id => SITE_PLATFORMS.filter(p => p.id === id))} favicons={{}}
          sourcesOpen={sources} dock={() => null} onStart={() => {}}
          overlay={{ close, initial: initial && { ...initial, title: '当前页' },
            submit: (platforms, text, sources, clipboard) => new Promise((_, reject) => {
              port.onmessage = e => reject(Error(e.data))
              port.postMessage({ kind: 'bar-submit', platforms, text, sources, clipboard })
            }) }}
          web={{
            open: url => port.postMessage({ kind: 'command-bar', ask: { kind: 'open', url } }),
            search: text => port.postMessage({ kind: 'command-bar', ask: { kind: 'search', text } }),
            switchTab: tabId => port.postMessage({ kind: 'bar-switch', tabId }),
            suggest: async () => ({ tabs, sites, hidden: [] }),
            readings: async () => c => readings[c] ?? [],
          }}/>
      </CommandLayer>
    </div>,
  )
}, { once: true })
