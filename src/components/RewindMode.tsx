import { useEffect, useState } from 'react'
import { Roster, type RosterRow } from './Roster'
import { HistoryPanel } from './HistoryPanel'
import type { RoleMap } from '../lib/roles'
import type { Game, Player, Card } from '../types'

type Props = {
  game: Game
  players: Player[]
  // The table AT the viewed point — live cards when parked at 'now', the previewed
  // snapshot once a past step is picked (PlayView derives this from draftSeq).
  rows: RosterRow[]
  // Live cards — the timeline needs the dealt roles (the pool) to label nights.
  cards: Card[]
  roles: RoleMap
  revealedRecluses: string[]
  draftSeq: number | null
  // The phase label of the point being viewed ("Night 2"), computed by PlayView.
  viewLabel: string | null
  onJump: (seq: number) => void
  onRestore: () => void
  onClose: () => void
}

// The full-screen Rewind mode (D16 step 4). Reversing the game is its own place,
// not a banner layered on the live console — so the GM can never mistake the past
// for now. It's cold and ember-free except the single Restore action, the
// deliberate opposite of "The Fall". Host-only and private: phones stay on the
// live state until Restore commits.
//
// Restore is DESTRUCTIVE — commit_to deletes every step after the chosen point
// (0005_reversal.sql), and there is no redo (DECISIONS 16d, option A). So the
// button arms in two taps and names the cost before it fires.
export function RewindMode({
  game,
  players,
  rows,
  cards,
  roles,
  revealedRecluses,
  draftSeq,
  viewLabel,
  onJump,
  onRestore,
  onClose,
}: Props) {
  const previewing = draftSeq !== null
  const discard = previewing ? game.committed_seq - draftSeq : 0
  const [armed, setArmed] = useState(false)
  // Moving to a different point disarms the destructive Restore.
  useEffect(() => setArmed(false), [draftSeq])

  return (
    <div className="flex min-h-0 w-full max-w-md flex-1 flex-col">
      {/* TOP — the mode bar. Live play never shows this, so it's the tell that
          you're not in the present. "Back to now" is always the way out. */}
      <header className="flex items-center justify-between gap-3 py-3">
        <span className="text-label uppercase tracking-[0.15em] text-muted">
          ◄◄ Viewing the past
        </span>
        <button type="button" onClick={onClose} className="text-label text-muted hover:text-ink">
          Back to now
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pb-4">
        <div className="space-y-1">
          <p className="text-headline text-ink">{viewLabel ?? '—'}</p>
          <p className="text-label text-muted">
            {previewing ? 'An earlier point.' : 'This is now. Tap a step below to go back.'}
          </p>
        </div>

        {/* Timeline first: it's what the GM taps, so it sits directly under the
            heading and the snapshot below reacts to the pick — no scrolling up. */}
        <HistoryPanel
          game={game}
          players={players}
          cards={cards}
          roles={roles}
          draftSeq={draftSeq}
          onJump={onJump}
        />

        {/* The frozen snapshot, dimmed and inert so it reads as memory, not live. */}
        <div className="space-y-1">
          <p className="text-label uppercase tracking-wide text-muted">The table at this point</p>
          <div className="pointer-events-none opacity-60">
            <Roster
              rows={rows}
              roles={roles}
              mayorPlayerId={game.mayor_player_id}
              revealedRecluses={revealedRecluses}
            />
          </div>
        </div>
      </div>

      {/* BOTTOM — the one action, lit only when a past point is selected. */}
      <div className="-mx-6 shrink-0 space-y-2 border-t border-line bg-ground px-6 py-3">
        {previewing ? (
          <button
            type="button"
            onClick={() => (armed ? onRestore() : setArmed(true))}
            className="w-full rounded-lg bg-ember px-4 py-3 text-title text-ground"
          >
            {armed
              ? `Restore — discards ${discard} later step${discard === 1 ? '' : 's'} · tap again`
              : 'Restore to here'}
          </button>
        ) : (
          <p className="py-1 text-center text-label text-muted">Tap a past step to preview it.</p>
        )}
      </div>
    </div>
  )
}
