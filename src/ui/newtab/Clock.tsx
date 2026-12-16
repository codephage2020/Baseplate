import { useEffect, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { clockText, clockTickMs, CLOCK_SIZES, CLOCK_WEIGHTS, type ClockPrefs } from '../../shared/clock'
import { lunarDate } from '../../shared/calendar'
import { LINES, lineOfDay } from '../../shared/lines'
import { dayKey } from '../../shared/pictures'
import { greetingFor } from '../../shared/newtab'
import { cn } from '@/lib/utils'

/** The face each family of the settings is set in: the system's own stacks,
 *  nothing fetched. */
const FAMILIES = { default: 'var(--font-sans)', serif: 'var(--font-serif)', mono: 'var(--font-mono)' } as const

const date = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' })

/**
 * The time, large, with the date under it and a greeting under that; it ticks
 * on the minute (on the second when seconds are shown). `left` and `right` sit
 * either side of the three, their bottoms on the greeting's, the time staying
 * in the middle whatever they hold.
 *
 * Beside the greeting, a step quieter: the day in the Chinese calendar — the
 * one date a phone's calendar will not give — as a tail to the sentence rather
 * than a line of its own.
 *
 * Every line is marked `data-over-water`: the water's tiles are opaque, so
 * the shell keeps it from drawing under anything that is (NewTabShell's
 * keep-out), the marks included.
 */
export function Clock(props: {
  onImage: boolean
  prefs: ClockPrefs
  /** A line for the day under the greeting; off unless the user turned it on. */
  line?: boolean
  scenic?: boolean
  left?: ReactNode
  right?: ReactNode
}) {
  const { onImage, prefs, scenic, line, left, right } = props
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      setNow(new Date())
      const every = clockTickMs(prefs)
      timer = setTimeout(tick, every - (Date.now() % every))
    }
    const every = clockTickMs(prefs)
    setNow(new Date())
    timer = setTimeout(tick, every - (Date.now() % every))
    return () => clearTimeout(timer)
  }, [prefs.format, prefs.seconds])
  const { time, suffix } = clockText(now, prefs)
  const lunar = lunarDate(now)
  const size = CLOCK_SIZES.find((option) => option.id === prefs.size)?.px ?? 76
  // The weight is the settings' own choice; 细 is the clock as made, the
  // interface's own face light and wide.
  const weight = CLOCK_WEIGHTS.find((option) => option.id === prefs.weight)?.weight ?? 200
  const still = useReducedMotion()
  return (
    <div className={cn('mb-7 text-center select-none', onImage && 'text-over [text-shadow:0_1px_12px_var(--color-over-shade)]')}>
      <div className="clock-face grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-x-5">
        <div className="col-start-1 row-span-3 row-start-1 min-w-0">{left}</div>
        <time
          dateTime={now.toISOString()}
          data-over-water=""
          data-face={prefs.face}
          className={cn(
            // Light and wide rather than heavy: at this size a thin face reads
            // as air, and the water shows through the gaps between digits.
            'col-start-2 row-start-1 block leading-none tracking-[0.02em] tabular-nums',
            // The gradient is for the plain backdrop; over a picture it would
            // be unreadable, so the white text-over treatment stands.
            !onImage && !scenic && 'bg-clip-text text-transparent',
            prefs.face === 'stacked' && 'flex flex-col items-center gap-1',
          )}
          style={{
            fontSize: `${size}px`,
            fontFamily: FAMILIES[prefs.font],
            fontWeight: weight,
            ...(onImage || scenic ? {} : { backgroundImage: 'linear-gradient(120deg, var(--foreground), var(--brand) 70%)' }),
          }}
        >
          {prefs.face === 'stacked' ? (
            <>
              {/* The digits one over the other: "12" then "30", the minutes smaller. */}
              <span className="block">{time.split(':')[0]}</span>
              <span className="block" style={{ fontSize: `${Math.round(size * 0.62)}px` }}>
                {time.split(':').slice(1).join(':')}
              </span>
            </>
          ) : (
            <PlainTime time={time} still={still ?? false} />
          )}
          {suffix && (
            // The 上午/下午 label, set apart by a hairline rather than by size.
            <span className="ml-3 inline-flex items-baseline gap-3 align-baseline text-sm font-normal tracking-wide text-muted-foreground">
              <span aria-hidden className="h-4 w-px self-center bg-border" />
              {suffix}
            </span>
          )}
        </time>
        <p
          data-over-water=""
          className={cn('col-start-2 row-start-2 mt-2.5 text-sm tracking-wider whitespace-nowrap', !onImage && 'text-muted-foreground')}
        >
          {date.format(now)}
        </p>
        <p data-over-water="" className="col-start-2 row-start-3 mt-1.5 text-lg font-semibold whitespace-nowrap">
          {greetingFor(now.getHours())}
          {lunar && (
            // Beside the greeting, a step quieter: the day in the Chinese
            // calendar, a tail to the sentence rather than a line of its own.
            <>
              ，
              <span className={cn('text-sm font-normal', !onImage && 'text-muted-foreground')}>农历{lunar}</span>
            </>
          )}
        </p>
        <div className="col-start-3 row-span-3 row-start-1 min-w-0">{right}</div>
      </div>
      {line && <DayLine onImage={onImage} />}
    </div>
  )
}

/** The time with its colons breathing, as the mockup's clock does. */
function PlainTime({ time, still }: { time: string; still: boolean }) {
  const parts = time.split(':')
  return parts.map((part, index) => (
    <span key={index}>
      {index > 0 &&
        (still ? (
          ':'
        ) : (
          <motion.span animate={{ opacity: [1, 0.25, 1] }} transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}>
            :
          </motion.span>
        ))}
      {part}
    </span>
  ))
}

/**
 * The day's line, under the greeting: the same all day, and another tomorrow,
 * from the list in shared/lines.ts. Marked `data-over-water` like the rest of
 * the clock, so the water keeps clear of it.
 */
export function DayLine({ onImage }: { onImage: boolean }) {
  const line = lineOfDay(LINES, dayKey(new Date()))
  if (!line) return null
  return (
    <p
      data-over-water=""
      className={cn('mt-4 text-sm', !onImage && 'text-muted-foreground')}
    >
      {line.text}
      {line.by && <span className="ml-1.5 opacity-80">——{line.by}</span>}
    </p>
  )
}
