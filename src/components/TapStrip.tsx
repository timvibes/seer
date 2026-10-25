import type { Player } from '../types'

type Props = {
  // Seat order preserved; the strip never reorders as players die (D14 step 1).
  rows: { player: Player; out: boolean }[]
  selectedId: string | null
  disabledIds: string[]
  onSelect: (id: string) => void
  // Tappable when true; dimmed and inert when false (a theatre/relay step).
  active: boolean
  disabledLabel?: string
}

// The roster as a tap surface (D16): seat + name, one choice at a time. Shared by
// the night sequence and the day's shot resolver. Selection is an Ink ring — a
// choice, not the action (the thumb owns the one ember). Out rows drop the chip
// to the bare ground; the border stays (transparent) so rows never resize.
export function TapStrip({ rows, selectedId, disabledIds, onSelect, active, disabledLabel }: Props) {
  return (
    <ul className={`space-y-1.5 pt-1 ${active ? '' : 'opacity-40'}`}>
      {rows.map(({ player, out }) => {
        const disabled = disabledIds.includes(player.id)
        const selectable = active && !out && !disabled
        const selected = selectedId === player.id

        const shell = `flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-left ${
          out ? 'border-transparent' : selected ? 'border-ink bg-surface' : 'border-line bg-surface'
        } ${disabled ? 'opacity-50' : ''}`

        const inner = (
          <>
            <span className="text-numeric tabular-nums text-muted">{player.seat}</span>
            <span className={`truncate text-title ${out || disabled ? 'text-muted' : 'text-ink'}`}>
              {player.display_name}
            </span>
            {out && <span className="ml-auto text-label text-muted">Out</span>}
            {disabled && !out && disabledLabel && (
              <span className="ml-auto text-label text-muted">{disabledLabel}</span>
            )}
          </>
        )

        return (
          <li key={player.id}>
            {selectable ? (
              <button
                type="button"
                data-testid="tap-row"
                data-seat={player.seat}
                aria-pressed={selected}
                onClick={() => onSelect(player.id)}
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
  )
}
