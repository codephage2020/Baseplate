import { useState } from 'react'
import { DEFAULT_SITES, SITE_SIZES, type Site, type SiteRow } from '../../shared/newtab'
import { cn } from '@/lib/utils'
import { Favicon } from './Favicon'

function monogram(title: string) {
  const known: Record<string, string> = { 知乎: 'ZH', 哔哩哔哩: 'BL', 少数派: 'SP', 掘金: 'JJ', 淘宝: 'TB' }
  if (Object.hasOwn(known, title)) return known[title]
  return (title.match(/[A-Z0-9]/g)?.join('').slice(0, 2) || title.slice(0, 2)).toUpperCase()
}

/** Built-in icon key for a known everyday site, served locally from /sites/<key>.png. */
function bundledSiteIcon(url: string): string | undefined {
  return DEFAULT_SITES.find((s) => s.url === url)?.icon
}

/** The corner a tile's icon ground carries, by the row's radius setting. */
const RADIUS_CLASS: Record<SiteRow['radius'], string> = { sharp: 'rounded-sm', soft: 'rounded-md', round: 'rounded-full' }

/** Draw the same icon at its actual size on the home page, in the drawer and in settings. */
export function SiteIcon({ site, size, radius, favicon = false }: {
  site: Site
  size: SiteRow['size']
  radius: SiteRow['radius']
  /** Only homepage shortcuts look up favicons for sites without bundled artwork. */
  favicon?: boolean
}) {
  const { tile, icon } = SITE_SIZES.find((option) => option.id === size) ?? SITE_SIZES[1]
  const [broken, setBroken] = useState(false)
  const key = bundledSiteIcon(site.url)
  return (
    <span
      aria-hidden="true"
      data-has-img={key && !broken ? 'true' : undefined}
      className={cn('site-icon-plate grid shrink-0 place-items-center overflow-hidden font-mono text-xs font-bold', RADIUS_CLASS[radius])}
      style={{ width: tile, height: tile }}
    >
      {key && !broken ? (
        <img
          src={`/sites/${key}.png`}
          alt=""
          width={icon}
          height={icon}
          draggable={false}
          className="object-contain"
          style={{ width: icon, height: icon }}
          onError={() => setBroken(true)}
        />
      ) : favicon && typeof window !== 'undefined' && typeof window.newtab?.favicon === 'function' ? (
        <Favicon url={site.url} size={icon} />
      ) : (
        monogram(site.title)
      )}
    </span>
  )
}
