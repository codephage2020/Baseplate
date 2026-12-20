import { useLayoutEffect, useRef, useState } from 'react'
import { DEFAULT_PREFS } from '../../shared/newtab'

const MIN_WIDTH = 280
const maxWidth = () => Math.max(MIN_WIDTH, Math.min(560, Math.floor(window.innerWidth / 2)))

/** The portal and the page share one live width. Only the final drag is saved. */
export function SettingsResizeHandle({ width, onWidth }: { width: number; onWidth(width: number): void }) {
  const [max, setMax] = useState(maxWidth)
  const [preview, setPreview] = useState<number | null>(null)
  const drag = useRef<{ pointerId: number; startX: number; width: number } | null>(null)
  const clamp = (value: number) => Math.round(Math.max(MIN_WIDTH, Math.min(max, value)))
  const shown = clamp(preview ?? width)

  useLayoutEffect(() => {
    const resize = () => setMax(maxWidth())
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('resize', resize)
      document.documentElement.style.removeProperty('--settings-width')
    }
  }, [])
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--settings-width', `${shown}px`)
  }, [shown])

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label="调整设置栏宽度"
      aria-orientation="vertical"
      aria-valuemin={MIN_WIDTH}
      aria-valuemax={max}
      aria-valuenow={shown}
      aria-valuetext={`${shown} 像素`}
      title="拖动调整宽度，双击恢复默认"
      className="settings-resize-handle"
      onDoubleClick={() => onWidth(DEFAULT_PREFS.sidebarWidth)}
      onKeyDown={(event) => {
        const next = { ArrowLeft: shown + 16, ArrowRight: shown - 16, Home: MIN_WIDTH, End: max }[event.key]
        if (next === undefined) return
        event.preventDefault()
        onWidth(clamp(next))
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { pointerId: event.pointerId, startX: event.clientX, width: shown }
      }}
      onPointerMove={(event) => {
        const start = drag.current
        if (start && start.pointerId === event.pointerId) setPreview(clamp(start.width + start.startX - event.clientX))
      }}
      onPointerUp={(event) => {
        const start = drag.current
        if (!start || start.pointerId !== event.pointerId) return
        const next = clamp(start.width + start.startX - event.clientX)
        if (next !== start.width) onWidth(next)
        drag.current = null
        setPreview(null)
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return
        drag.current = null
        setPreview(null)
      }}
    />
  )
}
