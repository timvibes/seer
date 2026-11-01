import { useState } from 'react'
import type { Player } from '../types'
import type { Night } from '../lib/useNight'
import { sendReveal } from '../lib/games'
import { TapStrip } from './TapStrip'

type Props = {
  night: Night
  gameId: string
  // Full-screen the reveal on the GM's own phone (D24).
  onShow: (text: string) => void
  // Seat order preserved; the strip never reorders as players die (D14 step 1).
  rows: { player: Player; out: boolean }[]
}

// The night's middle zone, Treatment A (DECISIONS D16 step 2): the step owns the
// screen. Role and its call/payload lead; the roster is a subordinate tap-strip
// below — seat + name only, nothing else to read (Tim, 2026-07-20). On a theatre
// step the strip goes inert and the step's words fill the space instead.
export function NightStage({ night, gameId, onShow, rows }: Props) {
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
      {/* Who answers this call — seat + name — so a player who doesn't wake can
          be found without opening the roster (Tim, 2026-11-01). */}
      {night.holders && (
        <p data-testid="night-holders" className="text-center text-label text-muted">
          {night.holders}
        </p>
      )}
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

      {night.reveal && (
        // Keyed per result, so "Sent" resets when the pick changes.
        <RevealCard
          key={`${night.reveal.kind}:${night.reveal.targetId}`}
          reveal={night.reveal}
          gameId={gameId}
          onShow={onShow}
          onClear={() => night.selectedId && night.select(night.selectedId)}
        />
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

// A private night result (Gargoyle check, Gravekeeper answer — D24) and the two ways
// to show it: full-screen on the GM's phone, or sent to the player's own phone (the
// server computes it and delivers it to that phone only). A hand signal always works
// too. At a real table, sending can light up a phone in the dark — the GM chooses.
function RevealCard({
  reveal,
  gameId,
  onShow,
  onClear,
}: {
  reveal: NonNullable<Night['reveal']>
  gameId: string
  onShow: (text: string) => void
  onClear: () => void
}) {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function send() {
    setStatus('sending')
    setError(null)
    try {
      await sendReveal(gameId, reveal.kind, reveal.targetId)
      setStatus('sent')
    } catch (e) {
      setError((e as Error).message)
      setStatus('idle')
    }
  }

  const btn = 'rounded-lg border border-line px-3 py-2.5 text-label text-ink hover:border-ink disabled:opacity-50'
  return (
    <div data-testid="reveal-card" className="space-y-3 rounded-lg border border-line bg-surface px-4 py-5 text-center">
      <button
        type="button"
        onClick={onClear}
        disabled={reveal.kind !== 'gargoyle'}
        className="w-full space-y-2"
      >
        <p className="text-title text-muted">{reveal.title}</p>
        <p data-testid="reveal-text" className="text-headline uppercase tracking-[0.15em] text-ink">
          {reveal.text}
        </p>
        <p className="text-label text-muted">{reveal.hint}</p>
      </button>
      <div className={`grid gap-2 ${reveal.onScreen ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {reveal.onScreen && (
          <button type="button" data-testid="reveal-show" onClick={() => onShow(reveal.text)} className={btn}>
            Show on my screen
          </button>
        )}
        <button
          type="button"
          data-testid="reveal-send"
          onClick={send}
          disabled={status !== 'idle'}
          className={btn}
        >
          {status === 'sent' ? 'Sent to their phone ✓' : status === 'sending' ? 'Sending…' : 'Send to their phone'}
        </button>
      </div>
      {error && <p className="text-label text-ink">{error}</p>}
    </div>
  )
}
