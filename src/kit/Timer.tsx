import { useEffect, useRef, useState } from 'react'

// Timers (DESIGN.md §0, the kit): count down, then count on past zero ("+0:08"),
// never red, with one short buzz at zero. Timers never decide anything.

export const fmtTime = (s: number) => {
  const a = Math.abs(s)
  return `${s < 0 ? '+' : ''}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`
}

// A countdown that keeps going past zero. `key` restarts it (e.g. the next speaker).
//
// It counts from when it started, by the clock, not by "minus one each second": a phone
// pauses that while the app is in the background, which lost time at the table (Tim,
// 29 Dec). With a `scope` (the game and day), the start is also kept on the phone, so
// reopening the app mid-speech carries on instead of starting again.
type Clock = { start: number | null; spent: number } // spent: ms counted before the current run
const STORE = 'seer-timers' // { scope, clocks: { [key]: Clock } }, only the current scope

function loadClock(scope: string, key: string): Clock | null {
  try {
    const all = JSON.parse(localStorage.getItem(STORE) ?? 'null')
    return all?.scope === scope ? (all.clocks?.[key] ?? null) : null
  } catch {
    return null
  }
}

function saveClock(scope: string, key: string, clock: Clock) {
  try {
    let all = JSON.parse(localStorage.getItem(STORE) ?? 'null')
    if (all?.scope !== scope) all = { scope, clocks: {} }
    all.clocks[key] = clock
    localStorage.setItem(STORE, JSON.stringify(all))
  } catch {
    // no storage (private mode): the timer still runs, it just won't survive a reload
  }
}

export function useCountdown(total: number, key: string | number, running = true, scope?: string) {
  const clock = useRef<Clock>({ start: null, spent: 0 })
  const clockKey = useRef<string | number | null>(null)
  const buzzed = useRef(false)
  const [, setTick] = useState(0)

  const elapsed = (c: Clock) => c.spent + (c.start != null ? Date.now() - c.start : 0)
  if (clockKey.current !== key) {
    // The first key picks up a timer kept on the phone; a new key starts from the top.
    const kept = clockKey.current === null && scope ? loadClock(scope, String(key)) : null
    clock.current = kept ?? { start: null, spent: 0 }
    clockKey.current = key
    buzzed.current = elapsed(clock.current) >= total * 1000
  }

  // Start and stop with `running`, and keep the state on the phone.
  useEffect(() => {
    const c = clock.current
    if (running && c.start == null) c.start = Date.now()
    if (!running && c.start != null) {
      c.spent += Date.now() - c.start
      c.start = null
    }
    if (scope) saveClock(scope, String(key), c)
    setTick((n) => n + 1)
  }, [running, key, scope])

  // Redraw while running, and at once when the app comes back to the front.
  useEffect(() => {
    if (!running) return
    const redraw = () => setTick((n) => n + 1)
    const t = setInterval(redraw, 250)
    document.addEventListener('visibilitychange', redraw)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', redraw)
    }
  }, [running, key])

  const left = total - Math.floor(elapsed(clock.current) / 1000)
  useEffect(() => {
    if (left <= 0 && !buzzed.current) {
      buzzed.current = true
      try {
        navigator.vibrate?.(180)
      } catch {
        // no vibration on this device
      }
    }
  }, [left])
  return { left, fraction: Math.max(0, left) / total }
}

// A short timer as a single bar (30 s speeches, the defence); `big` for screens
// that drop the circle and show only the time.
export function TimerBar({ label, left, total, big }: { label: string; left: number; total: number; big?: boolean }) {
  const f = left < 0 ? 1 : Math.max(0, left) / total
  return (
    <div className={`flex flex-col ${big ? 'gap-3.5 pt-7' : 'gap-2'}`}>
      <div className={`flex ${big ? 'flex-col items-center gap-1.5' : 'items-baseline justify-between'}`}>
        <b className={big ? 'font-medium text-muted' : 'font-bold'}>{label}</b>
        <span className={`font-bold leading-none tabular-nums ${big ? 'text-[72px]' : 'text-[34px]'}`} role="timer">
          {fmtTime(left)}
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-line">
        <div className={`h-full ${left < 0 ? 'bg-soft' : 'bg-ink'}`} style={{ width: `${f * 100}%` }} />
      </div>
    </div>
  )
}
