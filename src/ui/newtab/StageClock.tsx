import { useEffect, useState } from 'react'
import { clockText, CLOCK_SIZES, type ClockPrefs } from '../../shared/clock'

const date = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' })

export function StageClock({ prefs, zen, toggle }: { prefs: ClockPrefs; zen: boolean; toggle(): void }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  const { time, suffix } = clockText(now, { ...prefs, seconds: zen || prefs.seconds })
  const [hours, minutes, seconds] = time.split(':')
  const px = CLOCK_SIZES.find(v => v.id === prefs.size)!.px
  return <button className={zen ? 'zen-clock' : 'top-clock'} title={zen ? '退出专注' : '专注模式'} onClick={toggle}>
    <time data-over-water="" data-face={zen ? prefs.face : "plain"} style={zen ? {fontSize: 'min(19vw,' + (px + 32) + 'px)', fontFamily: prefs.font === 'serif' ? 'var(--font-serif)' : undefined,
      fontWeight: { thin: 300, regular: 400, bold: 700 }[prefs.weight]} : undefined}>
      {hours}{zen && prefs.face === 'stacked' ? <br/> : <span>:</span>}{minutes}{seconds && <small>{!zen && ':'}{seconds}</small>}{suffix}
    </time>
    <span>{date.format(now)}{zen && ' · 点击时间或按 ESC 恢复'}</span>
  </button>
}
