import { useId, type ReactNode, type Ref } from 'react'

// Every GM and player screen has three zones (DESIGN.md §0, the kit):
// where am I (top) · what is happening (middle, scrolls) · what to do (thumb).
export function Screen({
  top,
  thumb,
  children,
  midRef,
}: {
  top?: ReactNode
  thumb?: ReactNode
  children: ReactNode
  midRef?: Ref<HTMLDivElement>
}) {
  return (
    <div className="mx-auto flex h-dvh w-full max-w-[440px] flex-col bg-[radial-gradient(120%_70%_at_50%_30%,var(--sk-glow)_0%,var(--sk-ground)_70%)] px-4 pb-3 pt-2.5 text-ink">
      {top && <header className="flex flex-none flex-col gap-1.5 pb-2.5">{top}</header>}
      <main ref={midRef} className="flex min-h-0 flex-1 flex-col gap-[var(--kit-gap)] overflow-y-auto pb-2">
        {children}
      </main>
      {thumb && (
        <footer className="flex flex-none flex-col gap-1.5 border-t border-line pt-2">{thumb}</footer>
      )}
    </div>
  )
}

// The top bar: the chapter ("Night II"), the menu, the waxing moons for the steps
// of this phase, and where we are. No "next" here: the main button says what's next.
export function TopBar({
  chapter,
  step,
  steps,
  label,
  labelTestid,
  status,
  onMenu,
}: {
  chapter: string
  step?: number // 0-based; omit for screens without steps
  steps?: number
  label?: string
  labelTestid?: string // a handle for the automated tests
  status?: string // a call that can't act: "not active", "save potion used" (Tim, 2026-11-28)
  onMenu?: () => void
}) {
  return (
    <>
      <div className="flex items-center justify-between">
        <span className="font-title text-[length:var(--kit-chapter)] leading-none [font-weight:var(--sk-title-weight)]">{chapter}</span>
        {onMenu && (
          <button
            type="button"
            onClick={onMenu}
            aria-label="Menu"
            className="size-11 rounded border border-line text-[22px] leading-none text-soft"
          >
            ⋯
          </button>
        )}
      </div>
      {steps !== undefined && step !== undefined && <Moons count={steps} current={step} />}
      {label && (
        <div className="text-base">
          <b data-testid={labelTestid} className="font-bold">
            {label}
          </b>
          {steps !== undefined && step !== undefined && (
            <span className="text-muted">
              {' '}
              · {step + 1} of {steps}
            </span>
          )}
          {status && (
            // Seen at a glance without red: red means a card dies (DESIGN.md §0).
            <span data-testid="step-status" className="ml-2 inline-block rounded-full border border-ink px-2 text-sm font-bold leading-6 text-ink">
              {status}
            </span>
          )}
        </div>
      )}
    </>
  )
}

// A player's top bar (DESIGN.md §0, the player's phone): their name, where they
// are ("Seat 3 · Gravewatch"), and the ⋯ menu. No moons: the steps are the GM's.
export function PlayerBar({ name, sub, onMenu }: { name: string; sub: ReactNode; onMenu?: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <span className="flex flex-col leading-tight">
        <b className="font-title text-[24px] [font-weight:var(--sk-title-weight)]">{name}</b>
        <span className="text-sm text-muted">{sub}</span>
      </span>
      {onMenu && (
        <button type="button" onClick={onMenu} aria-label="Menu" className="size-11 rounded border border-line text-[22px] leading-none text-soft">
          ⋯
        </button>
      )}
    </div>
  )
}

// One moon per step, waxing from a sliver to full across the phase; past steps
// are pale, the current one bright and ringed, the rest dim.
export function Moons({ count, current }: { count: number; current: number }) {
  const id = useId().replace(/:/g, '')
  const w = 340
  const gap = w / count
  const r = 10.5
  const cy = 17
  return (
    <svg className="block h-[var(--kit-moons-h)] w-full" viewBox={`0 0 ${w} 34`} role="img" aria-label={`Step ${current + 1} of ${count}`}>
      <defs>
        {Array.from({ length: count }, (_, i) => (
          <clipPath key={i} id={`${id}m${i}`}>
            <circle cx={gap * i + gap / 2} cy={cy} r={r} />
          </clipPath>
        ))}
      </defs>
      {Array.from({ length: count }, (_, i) => {
        const cx = gap * i + gap / 2
        const col = i < current ? 'var(--sk-soft)' : i === current ? 'var(--sk-ink)' : 'var(--sk-dim)'
        const f = (i + 1) / count
        return (
          <g key={i}>
            <g clipPath={`url(#${id}m${i})`}>
              <circle cx={cx} cy={cy} r={r} fill={col} />
              <circle cx={cx - 2 * r * f} cy={cy} r={r} fill="var(--sk-ground)" />
            </g>
            <circle cx={cx} cy={cy} r={r} fill="none" stroke={col} strokeWidth={1.2} />
            {i === current && <circle cx={cx} cy={cy} r={r + 4.5} fill="none" stroke="var(--sk-ink)" strokeWidth={1.6} />}
          </g>
        )
      })}
    </svg>
  )
}
