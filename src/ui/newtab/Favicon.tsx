import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { useIconPresence } from './useIconPresence'

/**
 * A site's favicon, with a way to be without one. The browser's _favicon
 * endpoint answers with a grey globe for a page it has no icon for — never
 * an error — so the image is read and compared with that placeholder
 * (useIconPresence); a blank, a placeholder or a broken one all fall back.
 * The fallback asks the favicon services next (window.newtab.faviconOnline,
 * a data URL remembered for the browser session), and only when they have
 * nothing either does the host's first letter stand in on a quiet surface.
 *
 * The browser's favicon cache answers 32px at most: asked for more, it
 * stretches the 32 it has and calls the answer that size, so a tile drawing
 * more than 32 device px would blur (and differently site by site, by what
 * each happened to have cached). The browser is asked for 32 therefore, and
 * such a tile asks the services too — a sharper answer replaces the
 * stretched one wherever the services have one.
 */
export function Favicon({ url, size = 24, className }: { url: string; size?: number; className?: string }) {
  const device = size * 2
  const cacheSize = Math.min(device, 32)
  const src = window.newtab.favicon(url, cacheSize)
  const presence = useIconPresence(src, cacheSize)
  // Asked when the browser's answer was worth nothing — no icon of its own,
  // or one smaller than the tile draws.
  const online = useOnlineIcon(presence === 'no' || (presence === 'yes' && device > 32) ? url : null, Math.max(device, 64))
  const host = (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, '')
    } catch {
      return url
    }
  })()
  if (online) {
    return (
      <img
        className={cn('shrink-0', className)}
        src={online}
        alt=""
        width={size}
        height={size}
        draggable={false}
      />
    )
  }
  if (presence !== 'yes') {
    return (
      <span
        aria-hidden
        className={cn('inline-grid shrink-0 place-items-center rounded-sm bg-muted leading-none font-semibold text-muted-foreground', className)}
        style={{ width: size, height: size, fontSize: size * 0.5 }}
      >
        {host.slice(0, 1).toUpperCase() || '?'}
      </span>
    )
  }
  return (
    <img
      className={cn('shrink-0', className)}
      src={src}
      alt=""
      width={size}
      height={size}
      draggable={false}
    />
  )
}

/** What the services answered for a page, or null while they are still being
 *  asked (or have nothing). */
function useOnlineIcon(url: string | null, size: number): string | null {
  const [icon, setIcon] = useState<string | null>(null)
  useEffect(() => {
    setIcon(null)
    if (!url || !window.newtab?.faviconOnline) return
    let current = true
    window.newtab.faviconOnline(url, size).then(
      (data) => {
        if (current) setIcon(data)
      },
      () => {},
    )
    return () => void (current = false)
  }, [url, size])
  return icon
}