import { useRef, useState, type MouseEvent } from 'react'
import { RoleArt } from '../kit/RoleArt'
import { Sheet } from '../kit/Sheet'
import type { Role } from '../types'

// The deck as a grid of mini cards (DESIGN.md §0, the setup, option A): name and
// emblem only; tap to put a card in or out; the plain Werewolf has a − n + counter;
// ★ marks the tale's recommended cards; press and hold a card to see what it does.

export function DeckGrid({
  roles,
  count,
  recommended,
  onToggle,
  onWolves,
  canAdd,
}: {
  roles: Role[]
  count: (key: string) => number
  recommended: (key: string) => boolean
  onToggle: (key: string) => void
  onWolves: (delta: number) => void
  canAdd: boolean
}) {
  const [info, setInfo] = useState<Role | null>(null)
  const hold = useRef<{ timer?: ReturnType<typeof setTimeout>; fired: boolean }>({ fired: false })
  const holdProps = (r: Role) => ({
    onPointerDown: () => {
      hold.current.fired = false
      clearTimeout(hold.current.timer)
      hold.current.timer = setTimeout(() => {
        hold.current.fired = true
        setInfo(r)
      }, 480)
    },
    onPointerUp: () => clearTimeout(hold.current.timer),
    onPointerLeave: () => clearTimeout(hold.current.timer),
    onPointerCancel: () => clearTimeout(hold.current.timer),
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  })
  // a long press shouldn't also toggle the card when the finger lifts
  const tapped = (fn: () => void) => () => {
    if (hold.current.fired) {
      hold.current.fired = false
      return
    }
    fn()
  }

  const card = 'relative flex min-h-[132px] select-none flex-col items-center gap-1.5 rounded-lg px-1.5 pb-2 pt-2.5 text-center [-webkit-touch-callout:none]'
  const on = 'border-2 border-ink bg-raised text-ink'
  const off = 'border border-line bg-surface text-soft'
  const art = 'flex h-16 w-full items-center justify-center rounded border border-line bg-ground'
  const star = (k: string) =>
    recommended(k) ? (
      <span className="absolute left-[7px] top-[7px] text-[11px] text-muted" aria-label="recommended">
        ★
      </span>
    ) : null

  return (
    <>
      <div className="grid grid-cols-3 gap-2.5">
        {roles.map((r) => {
          const n = count(r.key)
          if (r.key === 'werewolf') {
            return (
              <div key={r.key} role="group" aria-label={`Werewolf, ${n} in the deck`} className={`${card} ${on}`} {...holdProps(r)}>
                {star(r.key)}
                <span className={art}>
                  <RoleArt role={r.key} emoji={r.emoji} />
                </span>
                <span className="text-sm font-bold leading-tight">{r.name}</span>
                <span className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="One Werewolf fewer"
                    data-testid="wolf-minus"
                    disabled={n <= 0}
                    onClick={() => onWolves(-1)}
                    className="size-9 rounded-full border border-soft bg-ground text-lg font-bold leading-none disabled:opacity-30"
                  >
                    −
                  </button>
                  <b className="min-w-[18px] tabular-nums">{n}</b>
                  <button
                    type="button"
                    aria-label="One Werewolf more"
                    data-testid="wolf-plus"
                    onClick={() => onWolves(1)}
                    className={`size-9 rounded-full border border-soft bg-ground text-lg font-bold leading-none ${canAdd ? '' : 'opacity-30'}`}
                  >
                    +
                  </button>
                </span>
              </div>
            )
          }
          return (
            <button
              key={r.key}
              type="button"
              aria-pressed={n > 0}
              data-testid={`card-${r.key}`}
              onClick={tapped(() => onToggle(r.key))}
              className={`${card} ${n > 0 ? on : off}`}
              {...holdProps(r)}
            >
              {star(r.key)}
              {n > 0 && (
                <span aria-hidden="true" className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-ground">
                  ✓
                </span>
              )}
              <span className={`${art} ${n > 0 ? '' : 'opacity-45'}`}>
                <RoleArt role={r.key} emoji={r.emoji} />
              </span>
              <span className={`text-sm font-bold leading-tight ${n > 0 ? '' : 'opacity-45'}`}>{r.name}</span>
            </button>
          )
        })}
      </div>
      {info && <RoleInfo role={info} onClose={() => setInfo(null)} />}
    </>
  )
}

// What a card does: its emblem, name and description, in a sheet from the bottom.
export function RoleInfo({ role, onClose }: { role: Role; onClose: () => void }) {
  return (
    <Sheet onClose={onClose} label={role.name}>
      <div className="flex items-center gap-3.5 px-5 py-4">
        <span className="flex-none">
          <RoleArt role={role.key} emoji={role.emoji} size={64} />
        </span>
        <div>
          <h2 className="m-0 font-title text-[28px] leading-none [font-weight:var(--sk-title-weight)]">{role.name}</h2>
          <p className="mb-0 mt-1 text-soft">{role.description ?? ''}</p>
        </div>
      </div>
    </Sheet>
  )
}
