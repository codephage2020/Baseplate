// The new tab's default backdrop: four blurred colour blobs drifting slowly
// over a faint grid and a noise grain — the design mockup's .bg-stage, with
// its geometry, its drift keyframes and its palettes (BLOB_PALETTES in
// shared/newtab.ts, so the prefs and the top bar agree on how many there are).
// It sits under everything and is deaf to the pointer.
import { useReducedMotion } from 'motion/react'
import type { CSSProperties } from 'react'
import { BLOB_PALETTES } from '../../shared/newtab'

/** Each blob's size, place and drift, as the mockup sets them. */
const BLOBS: { size: string; place: CSSProperties; drift: string }[] = [
  { size: '55vmax', place: { top: '-18vmax', left: '-12vmax' }, drift: 'blob-drift-1 26s ease-in-out infinite alternate' },
  { size: '48vmax', place: { bottom: '-16vmax', right: '-10vmax' }, drift: 'blob-drift-2 32s ease-in-out infinite alternate' },
  { size: '40vmax', place: { top: '30%', left: '55%' }, drift: 'blob-drift-3 24s ease-in-out infinite alternate' },
  { size: '34vmax', place: { top: '55%', left: '12%' }, drift: 'blob-drift-1 38s ease-in-out infinite alternate-reverse' },
]

/** The mockup's drift keyframes; nowhere else animates by vmax, so they live here. */
const KEYFRAMES = `
@keyframes blob-drift-1 { from { transform: translate(0, 0) scale(1); } to { transform: translate(9vmax, 6vmax) scale(1.15); } }
@keyframes blob-drift-2 { from { transform: translate(0, 0) scale(1.1); } to { transform: translate(-8vmax, -7vmax) scale(0.95); } }
@keyframes blob-drift-3 { from { transform: translate(0, 0) rotate(0deg); } to { transform: translate(-10vmax, 8vmax) rotate(30deg); } }
`

/** The faint grid: two hairlines a cell, fading out from above the middle. */
const GRID: CSSProperties = {
  backgroundImage:
    'linear-gradient(rgb(79 110 247 / 0.05) 1px, transparent 1px), linear-gradient(90deg, rgb(79 110 247 / 0.05) 1px, transparent 1px)',
  backgroundSize: '56px 56px',
  maskImage: 'radial-gradient(ellipse 80% 70% at 50% 40%, black 30%, transparent 75%)',
  WebkitMaskImage: 'radial-gradient(ellipse 80% 70% at 50% 40%, black 30%, transparent 75%)',
}

/** The noise grain: an SVG turbulence tile, blended over the colour. */
const NOISE: CSSProperties = {
  opacity: 0.35,
  mixBlendMode: 'overlay',
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.28'/%3E%3C/svg%3E")`,
}

export function BlobBackdrop({ palette, dark }: { palette: number; dark: boolean }) {
  // Reduced motion: the blobs hold still rather than never being drawn.
  const still = useReducedMotion()
  const colours = BLOB_PALETTES[palette] ?? BLOB_PALETTES[0]
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
      // The palettes are daylight colours; dark dims the whole stage instead
      // of re-tinting each blob, so the four palettes stay one set.
      style={dark ? { filter: 'brightness(0.6) saturate(0.9)' } : undefined}
    >
      <style>{KEYFRAMES}</style>
      {BLOBS.map((blob, i) => (
        <div
          key={i}
          className="absolute will-change-transform"
          style={{
            width: blob.size,
            height: blob.size,
            ...blob.place,
            borderRadius: '50%',
            background: `radial-gradient(circle, ${colours[i]}, transparent 65%)`,
            filter: 'blur(90px)',
            opacity: 0.55,
            animation: still ? 'none' : blob.drift,
          }}
        />
      ))}
      <div className="absolute inset-0" style={GRID} />
      <div className="absolute inset-0" style={NOISE} />
    </div>
  )
}
