import { useEffect, useState, type ReactNode } from 'react'
import type { ContextSource } from '../shared/ipc'
import type { Site } from '../shared/newtab'
import { OmniStage, type StageProps } from './OmniStage'
import { AmbientDock } from './newtab/AmbientDock'
import { DrawerLayer } from './newtab/DrawerLayer'
import { QuickTools } from './newtab/QuickTools'

export type { NewChat } from './OmniStage'

type Props = Omit<StageProps, 'dock' | 'sourcesOpen'> & { drawer?: ReactNode; pins?: Site[]; recent?: () => Promise<Site[]> }

export function Home({ drawer, pins = [], recent, ...stage }: Props) {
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

  return <OmniStage {...stage} sourcesOpen={sourcesOpen}
    dock={({ summarize, recipients, selectTask, toolsAvailable }) => (drawer || tools) && (
      <AmbientDock recipients={recipients} recent={recent} sources={sourcesOpen} pins={pins} resume={web?.switchTab} summarize={summarize}>
        <DrawerLayer>{close => <>
          {tools && toolsAvailable && <QuickTools reader={tools.reader} onChoose={next => { selectTask(next); close() }} />}
          {drawer}
        </>}</DrawerLayer>
      </AmbientDock>
    )}
  />
}
