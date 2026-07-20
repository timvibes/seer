import type { Player } from '../types'
import type { Night } from '../lib/useNight'

type Props = {
  night: Night
  // Seat order preserved; the strip never reorders as players die (D14 step 1).
  rows: { player: Player; out: boolean }[]
}

// The night's middle zone, Treatment A (DECISIONS D16 step 2): the step owns the
// screen. Role and its call/payload lead; the roster is a subordinate tap-strip
// below — seat + name only, nothing else to read (Tim, 2026-07-20). On a theatre
// step the strip goes inert and the step's words fill the space instead.
export function NightStage({ night, rows }: Props) {
  const showRule = (night.role || night.action) && (night.payload || night.showStrip)

  return (
    <div className="space-y-2 text-left">
      {night.role && <p className="text-headline text-ink">{night.role}</p>}
      {night.action && <p className="text-body text-muted">{night.action}</p>}
      {/* Theatre marker: the role is called but can't really act (absent, dead,
          or out of a potion). The GM performs the motion anyway. */}
      {night.note && <p className="text-label text-muted">({night.note})</p>}
      {showRule && <hr className="my-2 w-8 border-0 border-t-2 border-line" />}
      {night.payload && <p className="text-headline text-ink">{night.payload}</p>}
      {night.relay && <p className="text-label text-muted">{night.relay}</p>}
      {night.error && <p className="text-body text-ink">{night.error}</p>}

      {night.showStrip && (
        // Dimmed and inert on a theatre step: the players are still shown (the
        // room can't tell the GM isn't really choosing) but nothing is tappable.
        <ul className={`space-y-1.5 pt-1 ${night.stripActive ? '' : 'opacity-40'}`}>
          {rows.map(({ player, out }) => {
            const disabled = night.disabledIds.includes(player.id)
            const selectable = night.stripActive && !out && !disabled
            const selected = night.selectedId === player.id

            // Selection is Ink, not ember: a choice, not the action — the thumb
            // zone owns the one ember (DESIGN.md, The Spent Signal Rule). Out rows
            // drop the chip to the bare ground; the border stays (transparent) so
            // rows never resize as players die.
            const shell = `flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-left ${
              out ? 'border-transparent' : selected ? 'border-ink bg-surface' : 'border-line bg-surface'
            } ${disabled ? 'opacity-50' : ''}`

            const inner = (
              <>
                <span className="text-numeric tabular-nums text-muted">{player.seat}</span>
                <span
                  className={`truncate text-title ${out || disabled ? 'text-muted' : 'text-ink'}`}
                >
                  {player.display_name}
                </span>
                {out && <span className="ml-auto text-label text-muted">Out</span>}
                {disabled && !out && (
                  <span className="ml-auto text-label text-muted">guarded last night</span>
                )}
              </>
            )

            return (
              <li key={player.id}>
                {selectable ? (
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => night.select(player.id)}
                    className={`${shell} hover:border-ink`}
                  >
                    {inner}
                  </button>
                ) : (
                  <div className={shell}>{inner}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
