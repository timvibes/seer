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
  // The divider sits only before a read/payload — the roster follows the call
  // directly, no rule between (matches the approved A mockup, 2026-07-27).
  const showRule = (night.role || night.action) && !!night.payload

  return (
    <div className="space-y-2 text-left">
      {/* Treatment A (Tim, 2026-07-27): the role is a ceremonial title card —
          centered, uppercase, letter-spaced, flanked by short rules — so it reads
          unmistakably as "who you're playing" without out-shouting the read or the
          thumb button. The spoken line sits just below in ink at Title: the "say
          this" tier (Tim's per-role scripts live in `night.action`). */}
      {night.role && (
        <div className="flex items-center justify-center gap-3 pt-1">
          <span className="h-0.5 w-5 rounded bg-line" />
          <span data-testid="night-role" className="text-headline uppercase tracking-[0.12em] text-ink">
            {night.role}
          </span>
          <span className="h-0.5 w-5 rounded bg-line" />
        </div>
      )}
      {night.action && (
        <p data-testid="night-script" className="text-balance text-center text-title text-ink">
          {night.action}
        </p>
      )}
      {/* Theatre marker: the role is called but can't really act (absent, dead,
          or out of a potion). The GM performs the call anyway. */}
      {night.note && <p className="text-center text-label text-muted">({night.note})</p>}
      {showRule && <hr className="my-2 w-8 border-0 border-t-2 border-line" />}
      {night.payload && <p className="text-headline text-ink">{night.payload}</p>}
      {night.relay && (
        <p data-testid="night-relay" className="text-label text-muted">
          {night.relay}
        </p>
      )}
      {night.error && <p className="text-body text-ink">{night.error}</p>}

      {/* The Seer's answer takes the stage (Idea 1, 2026-07-27): the roster
          collapses into this card. Tapping it clears the pick and brings the
          roster back to re-choose. Read is ink only — the word carries it, no
          red/green (DESIGN). */}
      {night.seerVerdict && (
        <button
          type="button"
          data-testid="seer-verdict"
          onClick={() => night.selectedId && night.select(night.selectedId)}
          className="w-full space-y-2 rounded-lg border border-line bg-surface px-4 py-6 text-center"
        >
          <p className="text-title text-muted">{night.seerVerdict.name}</p>
          <p className="text-headline uppercase tracking-[0.15em] text-ink">
            {night.seerVerdict.read}
          </p>
          <p className="text-label text-muted">Signal this to the Seer. Tap to change.</p>
        </button>
      )}

      {night.showStrip && (
        // Shown only when tappable — a theatre step or the quiet first night
        // hides the roster entirely rather than show a dead list (Tim, 2026-07-27).
        <TapStrip
          rows={rows}
          selectedId={night.selectedId}
          disabledIds={night.disabledIds}
          onSelect={night.select}
          active={night.stripActive}
          disabledLabel={night.disabledLabel}
        />
      )}
    </div>
  )
}
