import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { platformColor } from '../shared/box-query'
import type { Platform } from '../shared/platforms'
import { useIconPresence } from './newtab/useIconPresence'

/**
 * The platform's mark on its brand colour, like the box's tile: the shipped
 * icon is white on purpose, so it sits on the colour it belongs to wherever
 * it is drawn — never on the page's own ground, where a white mark would
 * vanish. The browser's _favicon endpoint answers with a grey globe for a
 * page it has no icon for — never an error — so the image is read and
 * compared with that placeholder; a placeholder, a blank or a broken one all
 * fall back to the initial.
 */
export function PlatformMark(props: { platform: Platform; favicon?: string; size?: number; className?: string }) {
  const { platform, favicon, size = 20, className } = props
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [favicon])
  const presence = useIconPresence(favicon ?? '', 32)
  // 'maybe' falls back too: an icon not yet checked shows the initial for a
  // frame, never the grey globe.
  const shown =
    favicon && !broken && presence === 'yes' ? (
      <img
        className="shrink-0"
        src={favicon}
        alt=""
        width={size}
        height={size}
        draggable={false}
        onError={() => setBroken(true)}
      />
    ) : (
      <span className="initial leading-none font-semibold" style={{ fontSize: size * 0.62 }}>
        {platform.name.slice(0, 1)}
      </span>
    )
  return (
    <span
      className={cn('inline-grid shrink-0 place-items-center overflow-hidden rounded-sm leading-none', className)}
      style={{ width: size, height: size, backgroundColor: platformColor(platform.id), color: '#FFFFFF' }}
      aria-hidden
    >
      {shown}
    </span>
  )
}
