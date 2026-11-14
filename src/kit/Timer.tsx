import { useEffect, useRef, useState } from 'react'

// Timers (DESIGN.md §0, the kit): count down, then count on past zero ("+0:08"),
// never red, with one short buzz at zero. Timers never decide anything.

export const fmtTime = (s: number) => {
  const a = Math.abs(s)
  return `${s < 0 ? '+' : ''}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`
}

// A countdown that keeps going past zero. `key` restarts it (e.g. the next speaker).
export function useCountdown(total: number, key: string | number, running = true) {
  const [left, setLeft] = useState(total)
  const buzzed = useRef(false)
  const [lastKey, setLastKey] = useState(key)
  if (key !== lastKey) {
    // a new speaker or timer: start again from the top
    setLastKey(key)
    setLeft(total)
    buzzed.current = false
  }
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setLeft((l) => l - 1), 1000)
    return () => clearInterval(t)
  }, [running, key])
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
