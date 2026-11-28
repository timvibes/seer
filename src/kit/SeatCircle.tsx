import { useId, useLayoutEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'

// The seat circle (DESIGN.md §0, the kit): the table as it really sits, numbers
// only. Two card marks outside each seat (a lost card is an outline with a red
// slash; a player who is out has a dimmed seat with a red slash). The Mayor wears a
// crown. The player being called glows softly. It shows how many cards are left — never roles — and is GM-screen only.
//
// It sizes itself: as wide as the column allows (max 360 px), then shrinks until
// the whole screen fits above the thumb zone — but never below a floor where every
// seat stays a 44 px thumb target with room between seats (220 px for up to 8
// players, a little more for bigger tables). Past the floor the middle scrolls instead; on
// small phones the rest of the screen tightens first (index.css). Under 290 px it
// is "compact" and the centre should drop its small lines.

export type CircleSeat = { n: number; cards: 0 | 1 | 2; mayor?: boolean }
export type SeatLook = 'chosen' | 'holder' | 'cand' | 'spoken' | 'hit' | 'empty' | 'faded'

const MAX = 360
// The smallest circle where n seats of 44 px fit around the ring with 4 px between
// them: ring circumference >= n × 48, plus the seat, card marks and margins outside it.
const floorFor = (n: number) => Math.max(220, Math.ceil((n * 48) / Math.PI + 80))

export function SeatCircle({
  seats,
  look,
  canTap,
  onTap,
  badge,
  centre,
  arrow,
  ring,
  turn = 0,
  onTurnEnd,
  dimmed,
  name,
  noCards,
  label = 'The table',
}: {
  seats: CircleSeat[]
  look?: (n: number) => SeatLook | SeatLook[] | undefined
  canTap?: (n: number) => boolean
  onTap?: (n: number) => void
  badge?: (n: number) => { text: string; mine?: boolean } | null
  centre?: ReactNode | ((compact: boolean) => ReactNode)
  arrow?: { dir: 1 | -1; from?: number } // speaking order; `from` = the first speaker's seat
  ring?: number | null // 0..1 left on the speaker's countdown (a draining ring), null = none
  turn?: number // degrees the GM has turned the table (seat numbers stay with players)
  onTurnEnd?: (turn: number) => void // makes the table draggable; called with the new turn, snapped to a seat
  dimmed?: boolean // an act-it-out call: nothing to tap
  name?: (n: number) => string // a player's name outside their seat (the setup only)
  noCards?: boolean // before the deal: no card marks
  label?: string
}) {
  const id = useId().replace(/:/g, '')
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(MAX)
  const [fit, setFit] = useState(0)
  // Turning the table by dragging: the angle moved so far, while a finger is down.
  const [drag, setDrag] = useState(0)
  const dragFrom = useRef<number | null>(null)

  // Follow the column's width, and start fitting afresh when the screen resizes.
  useLayoutEffect(() => {
    const el = wrap.current
    const mid = el?.closest('main')
    if (!el || !mid) return
    const ro = new ResizeObserver(() => {
      setWidth(el.clientWidth)
      setFit(0)
    })
    ro.observe(mid)
    return () => ro.disconnect()
  }, [])

  const N = seats.length
  const MIN = Math.min(floorFor(N), MAX, width) // never wider than the column itself
  const D = Math.max(MIN, Math.min(width, MAX) - fit)

  // Shrink while the scrolling middle overflows (each pass removes the overflow).
  useLayoutEffect(() => {
    const mid = wrap.current?.closest('main')
    if (!mid) return
    const over = mid.scrollHeight - mid.clientHeight
    if (over > 0 && D > MIN) setFit((f) => f + over + 4)
  })

  const t = D >= 320 ? 50 : 44
  const c = D / 2
  const R = D / 2 - t / 2 - (name ? 26 : 18)
  const inner = R - t / 2 - 10
  const compact = D < 290
  // The GM sits between two players, so the bottom of the circle is always a gap, never a
  // seat (Tim, 2026-11-15): with an even count, everything shifts by half a seat.
  const spin = turn + drag + (N % 2 === 0 ? 180 / N : 0)
  const angle = (n: number) => ((-90 + (360 * (n - 1)) / N + spin) * Math.PI) / 180
  const at = (n: number, r: number): [number, number] => [c + r * Math.cos(angle(n)), c + r * Math.sin(angle(n))]

  // The speaking-order arrow: leaves the first speaker's seat and curves the way the
  // round goes; before a first speaker is chosen, a faint arrow over the top.
  let arrowEl: ReactNode = null
  if (arrow) {
    const r = inner - 9
    const pt = (deg: number) => [c + r * Math.cos((deg * Math.PI) / 180), c + r * Math.sin((deg * Math.PI) / 180)]
    const a0 = arrow.from
      ? -90 + (360 * (arrow.from - 1)) / N + spin + arrow.dir * 6
      : arrow.dir === 1
        ? -150
        : -30
    const [a, b] = [pt(a0), pt(a0 + arrow.dir * 115)]
    const d = `M${a[0]} ${a[1]} A${r} ${r} 0 0 ${arrow.dir === 1 ? 1 : 0} ${b[0]} ${b[1]}`
    arrowEl = (
      <svg width={D} height={D} aria-hidden="true" className="absolute left-0 top-0" style={{ opacity: arrow.from ? 1 : 0.45 }}>
        <defs>
          <marker id={`${id}ah`} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 Z" fill="var(--sk-ink)" />
          </marker>
        </defs>
        <path d={d} fill="none" stroke="var(--sk-ink)" strokeOpacity={0.25} strokeWidth={3} strokeLinecap="round" />
        <path
          className={arrow.from ? 'kit-flow' : undefined}
          d={d}
          fill="none"
          stroke="var(--sk-ink)"
          strokeWidth={3}
          strokeLinecap="round"
          markerEnd={`url(#${id}ah)`}
        />
      </svg>
    )
  }

  const ringR = inner - 4
  const ringLen = 2 * Math.PI * ringR

  // Drag anywhere on the table (not on a tappable seat) to turn it; it snaps to a seat.
  const pointerAngle = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI
  }
  const turning = onTurnEnd
    ? {
        onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
          if ((e.target as HTMLElement).closest('button:not([disabled])')) return
          dragFrom.current = pointerAngle(e)
          e.currentTarget.setPointerCapture(e.pointerId)
        },
        onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
          if (dragFrom.current === null) return
          let d = pointerAngle(e) - dragFrom.current
          if (d > 180) d -= 360
          if (d < -180) d += 360
          setDrag(d)
        },
        onPointerUp: () => {
          if (dragFrom.current === null) return
          dragFrom.current = null
          const step = 360 / N
          setDrag(0)
          onTurnEnd(Math.round((turn + drag) / step) * step)
        },
        onPointerCancel: () => {
          dragFrom.current = null
          setDrag(0)
        },
      }
    : {}

  return (
    <div ref={wrap} className="flex w-full flex-none justify-center pt-[var(--kit-circle-pad)]">
      <div
        data-compact={compact}
        className={`group relative flex-none ${dimmed ? 'pointer-events-none opacity-45' : ''} ${onTurnEnd ? 'cursor-grab touch-none' : ''}`}
        style={{ width: D, height: D }}
        role="group"
        aria-label={label}
        {...turning}
      >
        <svg width={D} height={D} aria-hidden="true" className="absolute left-0 top-0">
          <defs>
            <pattern id={`${id}hx`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
              <line x1="0" y1="0" x2="0" y2="5" stroke="var(--sk-raised)" strokeWidth="1.2" />
            </pattern>
          </defs>
          <circle cx={c} cy={c} r={inner + 2} fill={`url(#${id}hx)`} stroke="var(--sk-line)" strokeWidth="1.5" />
          <circle cx={c} cy={c} r={R} fill="none" stroke="var(--sk-line)" strokeDasharray="2 5" />
        </svg>
        {arrowEl}
        {ring != null && (
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute -rotate-90"
            style={{ left: c - inner, top: c - inner, width: inner * 2, height: inner * 2 }}
            viewBox={`0 0 ${inner * 2} ${inner * 2}`}
          >
            <circle cx={inner} cy={inner} r={ringR} fill="none" stroke="var(--sk-line)" strokeWidth="4" />
            <circle
              cx={inner}
              cy={inner}
              r={ringR}
              fill="none"
              stroke="var(--sk-ink)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={`${ringLen * Math.max(0, Math.min(1, ring))} ${ringLen}`}
            />
          </svg>
        )}
        <div
          className="absolute flex flex-col items-center justify-center gap-0.5 p-2 text-center"
          style={{ left: c - inner, top: c - inner, width: inner * 2, height: inner * 2 }}
        >
          {typeof centre === 'function' ? centre(compact) : centre}
        </div>
        {seats.map((s) => {
          const out = s.cards === 0
          const raw = look?.(s.n)
          const looks = out ? [] : Array.isArray(raw) ? raw : raw ? [raw] : []
          const can = !out && !!canTap?.(s.n)
          const [x, y] = at(s.n, R)
          const seatCls = out
            ? 'border border-surface bg-transparent text-dim'
            : looks.includes('empty') && !looks.includes('chosen')
              ? 'border-[1.5px] border-dashed border-line bg-transparent text-dim'
            : looks.includes('chosen')
              ? 'border-[3px] border-ink bg-raised'
              : looks.includes('holder')
                ? 'border-2 border-soft bg-surface'
                : looks.includes('cand')
                  ? 'border-2 border-dashed border-ink bg-surface'
                  : looks.includes('hit')
                    ? 'border-2 border-kill bg-surface'
                    : looks.includes('faded')
                      ? 'border border-line bg-transparent text-dim'
                      : 'border-[1.5px] border-line bg-surface'
          const [ox, oy] = at(s.n, R + t / 2 + 11)
          const b = !out && badge ? badge(s.n) : null
          return (
            <span key={s.n}>
              <button
                type="button"
                data-seat={s.n}
                disabled={!can}
                onClick={() => onTap?.(s.n)}
                aria-pressed={looks.includes('chosen')}
                aria-label={`Seat ${s.n}${out ? ', out' : `, ${s.cards} card${s.cards === 1 ? '' : 's'} left`}${
                  looks.includes('holder') ? ', being called' : ''
                }${s.mayor ? ', Mayor' : ''}`}
                className={`absolute flex items-center justify-center rounded-full p-0 font-bold tabular-nums disabled:cursor-default ${seatCls} ${
                  looks.includes('spoken') ? 'text-muted' : ''
                } ${looks.includes('holder') ? 'kit-glow' : ''}`}
                style={{ left: x - t / 2, top: y - t / 2, width: t, height: t, fontSize: t >= 50 ? 21 : 18 }}
              >
                {s.n}
                {out && (
                  <svg width={t} height={t} aria-hidden="true" className="absolute -left-px -top-px">
                    <path d={`M${t * 0.22} ${t * 0.78} L${t * 0.78} ${t * 0.22}`} stroke="var(--sk-kill)" strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
                  </svg>
                )}
              </button>
              {name?.(s.n) && (
                <span
                  className="pointer-events-none absolute w-16 truncate text-center text-[13px] text-muted"
                  style={{ left: at(s.n, R + t / 2 + 13)[0] - 32, top: at(s.n, R + t / 2 + 13)[1] - 9 }}
                >
                  {name(s.n)}
                </span>
              )}
              {!out && !noCards && (
                <>
                  <span className="absolute h-[13px] w-[9px] rounded-[1.5px] bg-soft" style={{ left: ox - 10.5, top: oy - 6.5 }} />
                  <span
                    className={`absolute h-[13px] w-[9px] rounded-[1.5px] ${s.cards >= 2 ? 'bg-soft' : 'border-[1.2px] border-dim'}`}
                    style={{ left: ox + 1.5, top: oy - 6.5 }}
                  />
                  {s.cards < 2 && (
                    <svg width="14" height="16" aria-hidden="true" className="absolute" style={{ left: ox - 1, top: oy - 8 }}>
                      <path d="M2 14 L12 2" stroke="var(--sk-kill)" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  )}
                </>
              )}
              {b && (
                <span
                  className={`pointer-events-none absolute flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-[5px] text-[13px] font-bold tabular-nums ${
                    b.mine ? 'bg-ink text-ground' : 'border border-dim bg-raised text-soft'
                  }`}
                  style={{ left: x + t * 0.36 - 11, top: y - t * 0.36 - 11 }}
                >
                  {b.text}
                </span>
              )}
              {s.mayor && <Crown x={at(s.n, R - t / 2 - 3)[0]} y={at(s.n, R - t / 2 - 3)[1]} />}
            </span>
          )
        })}
      </div>
    </div>
  )
}

function Crown({ x, y }: { x: number; y: number }) {
  return (
    <svg width="18" height="13" viewBox="0 0 18 13" aria-hidden="true" className="absolute" style={{ left: x - 9, top: y - 6 }}>
      <path d="M1 12 L2 3 L6 7 L9 1 L12 7 L16 3 L17 12 Z" fill="var(--sk-ink)" stroke="var(--sk-ground)" strokeWidth="1" />
    </svg>
  )
}

// Centre pieces: a small line, a hint, a big word or number, a role/name line.
// On a compact circle the small line and the hint drop out and the rest shrinks,
// as in the prototypes, so nothing spills over the seats.
export const CentreSmall = ({ children }: { children: ReactNode }) => (
  <span className="text-sm text-soft group-data-[compact=true]:hidden">{children}</span>
)
export const CentreHint = ({ children }: { children: ReactNode }) => (
  <span className="text-sm text-muted group-data-[compact=true]:hidden">{children}</span>
)
export const CentreBig = ({ children, kill }: { children: ReactNode; kill?: boolean }) => (
  <span
    className={`font-title text-[44px] leading-none [font-weight:var(--sk-title-weight)] group-data-[compact=true]:text-[30px] ${kill ? 'text-kill' : ''}`}
  >
    {children}
  </span>
)
export const CentreRole = ({ children }: { children: ReactNode }) => (
  <span className="font-tale text-[26px] font-medium leading-tight group-data-[compact=true]:text-[18px]">{children}</span>
)
