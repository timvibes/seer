import type { Player } from '../types'
import type { OwedShot } from '../lib/shots'
import { TapStrip } from './TapStrip'

type Props = {
  shot: OwedShot
  players: Player[]
  rows: { player: Player; out: boolean }[]
  selectedTarget: string
  onSelectTarget: (id: string) => void
}

// The guided shot resolver's middle (D16 slice 2): the interrupt that walks the
// GM through each owed on-death shot, one at a time, in seat order. It names only
// the dying player's seat — never the ability — so the table never learns whether
// it was the Hunter or the Big Bad Wolf. The GM looks at that player; they react;
// the GM taps their target (or declines, in the thumb).
//
// Placeholder wording — Tim's exact per-role lines drop in here later.
export function ShotResolver({ shot, players, rows, selectedTarget, onSelectTarget }: Props) {
  const seatOf = (pid: string | null) =>
    pid ? (players.find((p) => p.id === pid)?.seat ?? '?') : '?'

  return (
    <div className="space-y-2 text-left">
      <p className="text-headline text-ink">Player {seatOf(shot.shooterId)} was killed.</p>
      {shot.kind === 'charm' ? (
        <p className="text-body text-muted">
          Their linked player — seat {seatOf(shot.target)} — dies with them.
        </p>
      ) : (
        <>
          <p className="text-body text-muted">
            They may take a shot — tap their target, or decline below.
          </p>
          <hr className="my-2 w-8 border-0 border-t-2 border-line" />
          <TapStrip
            rows={rows}
            selectedId={selectedTarget || null}
            disabledIds={[]}
            onSelect={onSelectTarget}
            active
          />
        </>
      )}
    </div>
  )
}
