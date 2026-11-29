import { Screen } from '../kit/Screen'
import { Holder } from '../kit/Say'
import { ArmButton } from '../kit/Buttons'
import { skinFor, useSkin } from '../kit/skin'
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
// live state until Restore commits. In the kit's look since stage 5b (D34).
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
  useSkin(skinFor(game.scenario))
  const previewing = draftSeq !== null
  const discard = previewing ? game.committed_seq - draftSeq : 0
  return (
    <Screen
      top={
        <div className="flex items-center justify-between gap-3">
          {/* Live play never shows this bar, so it's the tell that you're not in the present. */}
          <span className="font-title text-[length:var(--kit-chapter)] leading-none [font-weight:var(--sk-title-weight)]">Rewind</span>
          <button type="button" data-testid="rewind-close" onClick={onClose} className="min-h-11 rounded-full border border-soft px-4 font-bold text-ink">
            Back to now
          </button>
        </div>
      }
      thumb={
        previewing ? (
          // Moving to a different point disarms the destructive Restore (a fresh button per point).
          <ArmButton
            key={draftSeq}
            main
            testid="rewind-restore"
            armed={`Tap again: discards ${discard} later step${discard === 1 ? '' : 's'}`}
            onConfirm={onRestore}
          >
            Restore to here
          </ArmButton>
        ) : (
          <p className="m-0 py-2 text-center text-soft">Tap a past step to see the table then.</p>
        )
      }
    >
      <Holder testid="rewind-holder">
        <b>{viewLabel ?? '—'}</b> · {previewing ? 'an earlier point' : 'this is now'}
      </Holder>
      {/* Timeline first: it's what the GM taps; the snapshot below reacts to the pick. */}
      <HistoryPanel game={game} players={players} cards={cards} roles={roles} draftSeq={draftSeq} onJump={onJump} />
      {/* The frozen snapshot, dimmed and inert so it reads as memory, not live. */}
      <div className="flex flex-col gap-1">
        <p className="m-0 text-sm font-bold uppercase tracking-wide text-soft">The table at this point</p>
        <div className="pointer-events-none opacity-60">
          <Roster rows={rows} roles={roles} mayorPlayerId={game.mayor_player_id} revealedRecluses={revealedRecluses} />
        </div>
      </div>
    </Screen>
  )
}
