import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { platformColor } from '../shared/box-query'
import type { Platform } from '../shared/platforms'
import { useIconPresence } from './newtab/useIconPresence'

export function PlatformMark(props: { platform: Platform; favicon?: string; size?: number; className?: string }) {
  const { platform, favicon, size = 20, className } = props
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [favicon])
  const presence = useIconPresence(favicon ?? '', 32)
  if (favicon && !broken && presence === 'yes') {
    return (
      <img
        className={cn(
          'shrink-0 object-contain',
          platform.id === 'chatgpt' && 'dark:invert',
          platform.id === 'kimi' && 'dark:invert dark:hue-rotate-180',
          platform.id === 'tongyi' && 'dark:brightness-0 dark:invert',
          className,
        )}
        src={favicon}
        alt=""
        width={size}
        height={size}
        draggable={false}
        onError={() => setBroken(true)}
      />
    )
  }
  return (
    <span
      className={cn('inline-grid shrink-0 place-items-center overflow-hidden rounded-sm leading-none', className)}
      style={{ width: size, height: size, backgroundColor: platformColor(platform.id), color: '#FFFFFF' }}
      aria-hidden
    >
      <span className="initial leading-none font-semibold" style={{ fontSize: size * 0.62 }}>
        {platform.name.slice(0, 1)}
      </span>
    </span>
  )
}
