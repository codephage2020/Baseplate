import { Circle, Square, Squircle, X } from 'lucide-react'
import { useStore } from 'zustand'
import { DEFAULT_SITES, SITE_COUNTS, SITE_RADII, SITE_SIZES, type NewTabApi } from '../../shared/newtab'
import { Button } from '@/components/ui/button'
import { Panel } from '../Panel'
import { AddSite } from '../newtab/AddSite'
import { SiteIcon } from '../newtab/SiteIcon'
import { visibleSites } from '../newtab/sites-order'
import type { NewTabStore } from '../newtab/store'
import { Choice } from './Choice'
import { Field, Section, SwitchRow } from './Section'

/** The corner a radius draws as: the icon is the shape itself. */
const RADIUS_ICONS = { sharp: Square, soft: Squircle, round: Circle } as const

/** The sites row: how many show, how the tiles look, and the sites of the user's own. */
export function SitesSection({ api, store }: { api: NewTabApi; store: NewTabStore }) {
  const { prefs } = useStore(store)
  const update = store.getState().update
  const sites = visibleSites(prefs.customSites, prefs.hiddenSites)
  const preview = (sites.length ? sites : DEFAULT_SITES).slice(0, 3)

  return (
    <Section title="常用网址">
      <Field label="最多显示" hint="在抽屉的「全部站点」中拖动网站可排序。">
        <Choice
          label="常用网站的个数"
          value={String(prefs.siteRow.count)}
          options={SITE_COUNTS.map((count) => ({ id: String(count), label: String(count) }))}
          onValueChange={(count) => void update({ siteRow: { ...prefs.siteRow, count: Number(count) } })}
        />
      </Field>
      <Field label={sites.length ? '图标预览' : '图标示例'}>
        <div role="group" aria-label="图标预览" className="flex w-full justify-evenly gap-2 rounded-md border bg-background px-2 py-3">
          {preview.map((site) => (
            <div key={site.url} className="flex min-w-0 max-w-24 flex-1 flex-col items-center gap-1.5" title={site.title}>
              <div className="grid h-14 place-items-center">
                <SiteIcon site={site} size={prefs.siteRow.size} radius={prefs.siteRow.radius} />
              </div>
              {prefs.siteRow.showNames && <span className="max-w-full truncate text-xs">{site.title}</span>}
            </div>
          ))}
        </div>
      </Field>
      <Field label="图标大小">
        <Choice label="图标大小" value={prefs.siteRow.size} options={SITE_SIZES.map(({ id, label }) => ({ id, label }))}
          onValueChange={(size) => void update({ siteRow: { ...prefs.siteRow, size } })} />
      </Field>
      <Field label="图标形状">
        <Choice
          label="图标形状"
          value={prefs.siteRow.radius}
          options={SITE_RADII.map(({ id, label }) => ({ id, label, icon: RADIUS_ICONS[id] }))}
          onValueChange={(radius) => void update({ siteRow: { ...prefs.siteRow, radius } })}
        />
      </Field>
      <SwitchRow label="显示网站名称" on={prefs.siteRow.showNames}
        onCheckedChange={(showNames) => void update({ siteRow: { ...prefs.siteRow, showNames } })} />

      <Panel
        title="自定义网站"
        note={prefs.customSites.length > 0 ? `${prefs.customSites.length} 个` : undefined}
      >
        {prefs.customSites.length > 0 && (
          <ul className="mb-2 flex flex-col gap-1">
            {prefs.customSites.map((site) => (
              <li key={site.url} className="flex items-center gap-2 rounded-lg border px-2 py-1.5 text-sm">
                <img src={api.favicon(site.url, 32)} alt="" className="size-4" />
                <span className="min-w-0 flex-1 truncate">{site.title}</span>
                <span className="hidden min-w-0 max-w-[40%] truncate text-xs text-muted-foreground @[480px]:block">{site.url}</span>
                <button
                  className="rounded-sm p-1 text-muted-foreground hover:text-destructive"
                  aria-label={`删掉 ${site.title}`}
                  title={`删掉 ${site.title}`}
                  onClick={() => void update({ customSites: prefs.customSites.filter((s) => s.url !== site.url) })}
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <AddSite compact added={prefs.customSites} onAdd={(site) => void update({ customSites: [...prefs.customSites, site] })} />
      </Panel>

      {prefs.hiddenSites.length > 0 && (
        <Field label="隐藏的内置网站" hint={`隐藏了 ${prefs.hiddenSites.length} 个，恢复后回到原来的位置。`}>
          <Button variant="outline" size="sm" onClick={() => void update({ hiddenSites: [] })}>
            全部恢复
          </Button>
        </Field>
      )}
    </Section>
  )
}
