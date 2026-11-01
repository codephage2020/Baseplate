// One hook for "does the browser have an icon for this?": reads the icon
// through a canvas and compares it with the _favicon endpoint's placeholder
// (favicon-check.ts), answering 'yes' (draw it), 'no' (fallback), or 'maybe'
// (not decided yet — the caller keeps what it showed before, so nothing
// flickers while the check runs).
import { useEffect, useState } from 'react'
import { iconIsPlaceholder, readIcon } from './favicon-check'

export type IconPresence = 'maybe' | 'yes' | 'no'

export function useIconPresence(src: string, size: number): IconPresence {
  const [presence, setPresence] = useState<IconPresence>('maybe')
  useEffect(() => {
    setPresence('maybe')
    if (!src) return
    // The extension's own file (a platform icon shipped with the build, say):
    // it is there, whatever the browser has cached — no check, no first-letter flash.
    if (typeof location !== 'undefined' && src.startsWith(`${location.origin}/`) && !src.includes('/_favicon/')) {
      setPresence('yes')
      return
    }
    if (typeof window === 'undefined' || !window.newtab) return
    let current = true
    const image = new Image()
    image.src = src
    // jsdom's Image has no decode; there, the answer is yes and the <img> shows as it always did.
    const read = image.decode ? image.decode.bind(image) : () => Promise.resolve()
    read()
      .then(async () => {
        if (!current) return
        if (!readIcon(src, size, image)) return setPresence('no')
        setPresence((await iconIsPlaceholder(src, size, image)) ? 'no' : 'yes')
      })
      .catch(() => {
        if (current) setPresence('no')
      })
    return () => void (current = false)
  }, [src, size])
  return presence
}
