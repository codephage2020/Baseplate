import { Blocks, Globe, Info, Keyboard, LayoutGrid, Palette, Search, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import type { Platform, PlatformId } from '../shared/platforms'
import { cn } from '@/lib/utils'
import { useNewTab } from './newtab/context'
import { AboutSection } from './settings/AboutSection'
import { AppearanceSection } from './settings/AppearanceSection'
import { NewTabSection } from './settings/NewTabSection'
import { PlatformsSection } from './settings/PlatformsSection'
import { SearchSection } from './settings/SearchSection'
import { ShortcutsSection } from './settings/ShortcutsSection'
import { SitesSection } from './settings/SitesSection'

interface Props {
  platforms: readonly Platform[]
  favicons: Partial<Record<PlatformId, string>>
}

type SectionId = 'appearance' | 'newtab' | 'sites' | 'search' | 'platforms' | 'keys' | 'about'

interface Entry {
  id: SectionId
  name: string
  icon: LucideIcon
}

/** The sections, in the order the page itself is read: how it looks, what is
 *  on it, the sites under the box, what the box asks, the AIs it asks, and
 *  the rest. Each names a thing the user came to change, in the user's own
 *  word for it — not the part of the code that answers. */
const SECTIONS: Entry[] = [
  { id: 'appearance', name: '外观', icon: Palette },
  { id: 'newtab', name: '新标签页', icon: LayoutGrid },
  { id: 'sites', name: '常用网址', icon: Globe },
  { id: 'search', name: '搜索', icon: Search },
  { id: 'platforms', name: 'AI 平台', icon: Blocks },
  { id: 'keys', name: '快捷键', icon: Keyboard },
  { id: 'about', name: '关于', icon: Info },
]

export function SettingsContent({ platforms, favicons }: Props) {
  const newtab = useNewTab()
  const [current, setAt] = useState<SectionId>('appearance')
  const entry = SECTIONS.find((e) => e.id === current) ?? SECTIONS[0]
  return (
    // A narrow column (Settings' sidebar) gets a row of tabs on top; a wide
    // one keeps the list on the left. One row per setting, never a stack of
    // half-width boxes.
    <div className="@container h-full min-h-0">
      <div className="flex h-full flex-col @[620px]:flex-row">
        <nav
          aria-label="设置分类"
          className="flex shrink-0 gap-0.5 overflow-x-auto hairline-b p-2 @[620px]:w-[148px] @[620px]:flex-col @[620px]:overflow-y-auto @[620px]:hairline-e @[620px]:border-b-0 @[620px]:p-2"
        >
          {SECTIONS.map((item) => (
            <button
              key={item.id}
              aria-current={current === item.id ? 'page' : undefined}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm whitespace-nowrap transition-colors duration-250 ease-out',
                current === item.id ? 'is-chosen font-medium' : 'is-hoverable text-muted-foreground hover:text-foreground',
              )}
              onClick={() => setAt(item.id)}
            >
              <item.icon className="size-4 shrink-0" />
              {item.name}
            </button>
          ))}
        </nav>
        <div key={current} className="@container min-h-0 min-w-0 flex-1 overflow-y-auto">
          {/* The column has the page's measure, as every page does: on a wide
              window a setting's control stops at a readable line instead of
              drifting to the far edge of a box that spans the whole screen. */}
          <div className="page-column page-gutter py-4 @[620px]:py-5">
            {/* The column's one title. The sections under it do not name
                themselves again, and nothing explains what the name says. */}
            <header className="mb-4">
              <h2 className="text-base font-semibold">{entry.name}</h2>
            </header>
            {current === 'appearance' && <AppearanceSection store={newtab.store} api={newtab.api} />}
            {current === 'newtab' && <NewTabSection store={newtab.store} />}
            {current === 'sites' && <SitesSection api={newtab.api} store={newtab.store} />}
            {current === 'search' && <SearchSection store={newtab.store} />}
            {current === 'platforms' && <PlatformsSection platforms={platforms} favicons={favicons} prefsApi={newtab.api} />}
            {current === 'keys' && <ShortcutsSection />}
            {current === 'about' && <AboutSection />}
          </div>
        </div>
      </div>
    </div>
  )
}
