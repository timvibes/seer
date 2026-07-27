import type { Player } from '../types'
import type { Night } from '../lib/useNight'
import { TapStrip } from './TapStrip'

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
        // Shown only when tappable — a theatre step or the quiet first night
        // hides the roster entirely rather than show a dead list (Tim, 2026-07-27).
        <TapStrip
          rows={rows}
          selectedId={night.selectedId}
          disabledIds={night.disabledIds}
          onSelect={night.select}
          active={night.stripActive}
          disabledLabel="guarded last night"
        />
      )}
    </div>
  )
}
