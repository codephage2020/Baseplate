import { useEffect, useState } from 'react'
import { clockText, CLOCK_SIZES, type ClockPrefs } from '../../shared/clock'
import { lunarDate } from '../../shared/calendar'
import { greetingFor } from '../../shared/newtab'

const date = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' })

export interface StageAtmosphere {
  color: string
  color2: string
  targetName: string
  modeLabel: string
}

export function StageClock({ prefs, zen, toggle }: { prefs: ClockPrefs; zen: boolean; toggle(): void }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  const { time, suffix } = clockText(now, { ...prefs, seconds: zen || prefs.seconds })
  const [hours, minutes, seconds] = time.split(':')
  const px = CLOCK_SIZES.find((v) => v.id === prefs.size)!.px
  const lunar = zen ? lunarDate(now) : null

  return (
    <button type="button" className={zen ? 'zen-clock' : 'top-clock'} title={zen ? '退出专注' : '专注模式'} onClick={toggle}>
      <time
        data-over-water=""
        data-face={zen ? prefs.face : 'plain'}
        style={
          zen
            ? {
                fontSize: `min(19vw, ${px + 32}px)`,
                fontFamily: prefs.font === 'serif' ? 'var(--font-serif)' : prefs.font === 'mono' ? 'var(--font-mono)' : undefined,
                fontWeight: { thin: 300, regular: 400, bold: 700 }[prefs.weight],
              }
            : undefined
        }
      >
        {hours}
        {zen && prefs.face === 'stacked' ? <br /> : <span>:</span>}
        {minutes}
        {seconds && (
          <small>
            {!zen && ':'}
            {seconds}
          </small>
        )}
        {suffix}
      </time>
      <span>
        {date.format(now)}
        {lunar ? `，农历${lunar}` : ''}
        {zen ? '，点击时间或按 ESC 恢复' : ''}
      </span>
    </button>
  )
}

/**
 * Asymmetric editorial hero masthead anchored cleanly to the console column:
 * left wing holds the warm serif greeting and Chinese lunar date; right wing
 * displays a live telemetry readout of the armed AI destination and spectrum.
 */
export function StageMasthead({ atmosphere }: { atmosphere: StageAtmosphere }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const lunar = lunarDate(now)

  return (
    <div className="stage-masthead">
      <div className="masthead-left">
        <span className="masthead-eyebrow" data-over-water="">
          {date.format(now)}
          {lunar ? `　农历${lunar}` : ''}
        </span>
        <p data-over-water="" className="masthead-greeting">
          {greetingFor(now.getHours())}
        </p>
      </div>
      <div className="masthead-telemetry" aria-hidden>
        <span className="telemetry-label">{atmosphere.modeLabel}</span>
        <span className="telemetry-target">
          <i className="telemetry-beacon" />
          <strong>{atmosphere.targetName}</strong>
        </span>
      </div>
    </div>
  )
}
