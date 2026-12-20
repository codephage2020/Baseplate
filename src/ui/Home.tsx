import { CommandLayer } from './newtab/CommandLayer'
import { useEffect, useState, type ReactNode } from 'react'
import type { ContextSource } from '../shared/ipc'
import type { Site, SiteRow } from '../shared/newtab'
import { OmniStage, type StageProps } from './newtab/OmniStage'
import { AmbientDock } from './newtab/AmbientDock'
import { DrawerLayer } from './newtab/DrawerLayer'
import { QuickTools } from './newtab/QuickTools'

export type { NewChat } from './newtab/OmniStage'

type Props = Omit<StageProps, 'dock' | 'sourcesOpen'> & {
  commandOpen?: boolean
  closeCommand?: () => void
  drawer?: ReactNode
  bookmarks?: ReactNode
  siteRow?: Pick<SiteRow, 'size' | 'radius'>
  recent?: () => Promise<Site[]>
}

export function Home({ commandOpen, closeCommand, drawer, bookmarks, pins = [], siteRow, recent, ...stage }: Props) {
  const { context, tools, web } = stage
  const [sourcesOpen, setSourcesOpen] = useState<ContextSource[]>([])
  useEffect(() => {
    if (!context) { setSourcesOpen([]); return }
    let live = true
    const refresh = () => context.list().then(items => { if (live) setSourcesOpen(items) }, () => { if (live) setSourcesOpen([]) })
    refresh()
    window.addEventListener('focus', refresh)
    return () => { live = false; window.removeEventListener('focus', refresh) }
  }, [context])

  return <>
    {commandOpen && closeCommand && <CommandLayer close={closeCommand}>
      <OmniStage {...stage} layout="center" draft="" header={null} footer={null} sourcesOpen={sourcesOpen}
        overlay={{ close: closeCommand }} pins={pins} dock={() => null}
        onStart={(...args) => { closeCommand(); stage.onStart(...args) }}/>
    </CommandLayer>}
    <div className="flex min-w-0 flex-1" inert={commandOpen}>
    <OmniStage {...stage} pins={pins} sourcesOpen={sourcesOpen}
    dock={({ summarize, recipients, selectTask, toolsAvailable }) => !stage.zen && (drawer || bookmarks || tools || pins.length > 0) && (
      <AmbientDock recipients={recipients} recent={recent} sources={sourcesOpen} pins={pins} siteRow={siteRow} resume={web?.switchTab} summarize={summarize}>
        <DrawerLayer sites={drawer} bookmarks={bookmarks}>{close => <>
          {tools && toolsAvailable && <QuickTools reader={tools.reader} onChoose={next => { selectTask(next); close() }} />}
        </>}</DrawerLayer>
      </AmbientDock>
    )}
  />
  </div></>
}
