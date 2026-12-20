import { useState } from 'react'
import { SITE_SIZES, type Site, type SiteRow } from '../../shared/newtab'
import { cn } from '@/lib/utils'
import { bundledSiteIcon, monogram } from './AmbientDock'

/** The corner a tile's icon ground carries, by the row's radius setting. */
const RADIUS_CLASS: Record<SiteRow['radius'], string> = { sharp: 'rounded-sm', soft: 'rounded-md', round: 'rounded-full' }

/** Draw the same icon at its actual size in the drawer and the settings preview. */
export function SiteIcon({ site, size, radius }: { site: Site; size: SiteRow['size']; radius: SiteRow['radius'] }) {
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
      ) : (
        monogram(site.title)
      )}
    </span>
  )
}
