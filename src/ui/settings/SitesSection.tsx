import { Circle, Square, Squircle, X } from 'lucide-react'
import { useStore } from 'zustand'
import { SITE_COLUMNS, SITE_COUNTS, SITE_RADII, SITE_SIZES, type NewTabApi } from '../../shared/newtab'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Panel } from '../Panel'
import { AddSite } from '../newtab/AddSite'
import type { NewTabStore } from '../newtab/store'
import { Choice } from './Choice'
import { Field, Section } from './Section'

/** The corner a radius draws as: the icon is the shape itself. */
const RADIUS_ICONS = { sharp: Square, soft: Squircle, round: Circle } as const

/** The sites row: how many show, how the tiles look, and the sites of the user's own. */
export function SitesSection({ api, store }: { api: NewTabApi; store: NewTabStore }) {
  const { prefs } = useStore(store)
  const update = store.getState().update

  return (
    <Section title="常用网址">
      <Field label="个数和每行" hint="拖动新标签页上的图标可以换位置。">
        <div className="flex flex-wrap items-center gap-1.5">
          <Choice
            label="常用网站的个数"
            value={String(prefs.siteRow.count)}
            options={SITE_COUNTS.map((count) => ({ id: String(count), label: String(count) }))}
            onValueChange={(count) => void update({ siteRow: { ...prefs.siteRow, count: Number(count) } })}
          />
          <Choice
            label="每行几个"
            value={String(prefs.siteRow.columns)}
            options={SITE_COLUMNS.map((columns) => ({ id: String(columns), label: String(columns) }))}
            onValueChange={(columns) => void update({ siteRow: { ...prefs.siteRow, columns: Number(columns) } })}
          />
        </div>
      </Field>

      <Field label="图标" hint="大小和圆角；名字显示在图标下面。">
        <div className="flex flex-wrap items-center gap-1.5">
          <Choice
            label="图标大小"
            value={prefs.siteRow.size}
            options={SITE_SIZES.map((option) => ({ id: option.id, label: option.label }))}
            onValueChange={(size) => void update({ siteRow: { ...prefs.siteRow, size } })}
          />
          <Choice
            label="图标的圆角"
            value={prefs.siteRow.radius}
            options={SITE_RADII.map((option) => ({
              id: option.id,
              icon: RADIUS_ICONS[option.id],
              title: option.label,
            }))}
            onValueChange={(radius) => void update({ siteRow: { ...prefs.siteRow, radius } })}
          />
        </div>
      </Field>

      <Field label="名字" hint="显示在图标下面。">
        <Switch
          aria-label="显示图标的名字"
          checked={prefs.siteRow.showNames}
          onCheckedChange={(on) => void update({ siteRow: { ...prefs.siteRow, showNames: on === true } })}
        />
      </Field>

      <Panel
        title="自己添加的"
        note={prefs.customSites.length > 0 ? `${prefs.customSites.length} 个` : '还没有'}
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
