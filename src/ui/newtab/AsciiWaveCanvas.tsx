import { useEffect, useRef } from 'react'

/**
 * Living topographic ASCII field: organic dual-harmonic contour waves with
 * velvet-damped pointer ripples and subtle warm terracotta/amber resonance.
 * Cleanses the visual center behind the composer and stills under reduced motion.
 */
export function AsciiWaveCanvas({ theme, dimmed }: { theme: string; dimmed: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let animId = 0
    let width = 0
    let height = 0

    const targetMouse = { x: -999, y: -999, active: false }
    const smoothMouse = { x: -999, y: -999, energy: 0 }
    const chars = '  .,:;~=+*#'

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = width * dpr
      canvas.height = height * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (still) renderFrame()
    }

    const onMouseMove = (e: MouseEvent) => {
      targetMouse.x = e.clientX
      targetMouse.y = e.clientY
      targetMouse.active = true
      if (smoothMouse.x < -500) {
        smoothMouse.x = e.clientX
        smoothMouse.y = e.clientY
      }
      smoothMouse.energy = Math.min(1, smoothMouse.energy + 0.22)
    }

    const onMouseLeave = () => {
      targetMouse.active = false
    }

    let t = 0
    const renderFrame = () => {
      t += 0.011
      if (targetMouse.active) {
        smoothMouse.x += (targetMouse.x - smoothMouse.x) * 0.12
        smoothMouse.y += (targetMouse.y - smoothMouse.y) * 0.12
      }
      smoothMouse.energy *= 0.96

      ctx.clearRect(0, 0, width, height)

      const cellW = 24
      const cellH = 26
      const cols = Math.ceil(width / cellW)
      const rows = Math.ceil(height / cellH)
      const isDark = theme === 'dark'
      const baseAlpha = dimmed ? 0.065 : isDark ? 0.21 : 0.18
      const cx = width * 0.5
      const cy = height * 0.44
      const maxR = Math.hypot(width * 0.55, height * 0.55) || 1

      ctx.font = '11px ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      for (let r = 0; r < rows; r++) {
        const y = r * cellH + cellH / 2
        for (let c = 0; c < cols; c++) {
          const x = c * cellW + cellW / 2

          // Organic topographic wave interference
          const w1 = Math.sin(c * 0.14 + t * 0.9 + Math.cos(r * 0.11 - t * 0.4) * 1.1)
          const w2 = Math.cos(r * 0.18 - t * 0.65 + Math.sin(c * 0.09 + t * 0.35))
          const w3 = Math.sin((c - r) * 0.09 + t * 0.5) * 0.55
          const wave = w1 * 0.48 + w2 * 0.42 + w3 * 0.32

          // Center breathing halo: softer around the focal composer
          const dc = Math.hypot((x - cx) * 0.85, (y - cy) * 1.15) / maxR
          const edgeBoost = 0.42 + Math.min(1, dc * 1.18) * 0.72

          // Velvet pointer ripple
          let ripple = 0
          let warmMix = 0
          if (smoothMouse.x > -400) {
            const dx = x - smoothMouse.x
            const dy = y - smoothMouse.y
            const dist = Math.hypot(dx, dy)
            const radius = 210
            if (dist < radius) {
              const falloff = 1 - dist / radius
              const ring = Math.sin(dist * 0.045 - t * 4.2) * 0.35 + 0.65
              ripple = falloff * falloff * ring * (0.9 + smoothMouse.energy * 0.8)
              warmMix = falloff * (0.65 + smoothMouse.energy * 0.35)
            }
          }

          const norm = Math.max(0, Math.min(1, (wave + 1.22) / 2.44 + ripple * 0.52))
          const charIdx = Math.floor(norm * (chars.length - 1))
          const ch = chars[charIdx]
          if (ch === ' ') continue

          // Ridge crests pick up subtle warm terracotta/amber tone
          const ridgeWarm = norm > 0.78 ? (norm - 0.78) * 2.2 : 0
          const tint = Math.min(1, warmMix + ridgeWarm * 0.5)
          const alpha = Math.min(0.54, baseAlpha * edgeBoost * (0.35 + norm * 0.95 + ripple * 1.15))

          if (isDark) {
            const rr = Math.round(206 + tint * 34)
            const gg = Math.round(198 - tint * 52)
            const bb = Math.round(186 - tint * 90)
            ctx.fillStyle = `rgba(${rr}, ${gg}, ${bb}, ${alpha.toFixed(3)})`
          } else {
            const rr = Math.round(52 + tint * 148)
            const gg = Math.round(46 + tint * 44)
            const bb = Math.round(40 + tint * 10)
            ctx.fillStyle = `rgba(${rr}, ${gg}, ${bb}, ${alpha.toFixed(3)})`
          }
          ctx.fillText(ch, x, y)
        }
      }

      if (!still) animId = requestAnimationFrame(renderFrame)
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('mousemove', onMouseMove, { passive: true })
    window.addEventListener('mouseleave', onMouseLeave)
    if (!still) animId = requestAnimationFrame(renderFrame)

    return () => {
      cancelAnimationFrame(animId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseleave', onMouseLeave)
    }
  }, [theme, dimmed])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0 size-full transition-opacity duration-500"
      style={{ opacity: dimmed ? 0.42 : 1 }}
    />
  )
}
