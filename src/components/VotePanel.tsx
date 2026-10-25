import { useState } from 'react'
import { resolveVote } from '../lib/games'
import type { Game, Player, Card } from '../types'

type Props = {
  game: Game
  players: Player[]
  cards: Card[]
  onDone: () => void
}

// GM-only day-vote console. Two steps: (1) the Mayor's accusation — tap the
// accused and the stance button (Stands / Doesn't stand) doubles as "start the
// vote"; (2) voting, target-first on big roster rows — tap a player, tap-tap-tap
// their voters, Done, and the roster is the who-voted-for-whom overview where you
// Apply. Voting is offline (players hand-signal); the server re-resolves the tally.
export function VotePanel({ game, players, cards, onDone }: Props) {
  const isLiving = (pid: string) => cards.some((c) => c.player_id === pid && !c.killed)
  const living = players.filter((p) => isLiving(p.id))
  const name = (pid: string) => {
    const p = players.find((x) => x.id === pid)
    return p ? `${p.seat}. ${p.display_name}` : '—'
  }
  const first = (pid: string) => players.find((x) => x.id === pid)?.display_name ?? '—'

  const mayor = game.mayor_player_id
  const mayorLiving = !!mayor && isLiving(mayor)

  const [step, setStep] = useState<'accuse' | 'vote'>(mayorLiving ? 'accuse' : 'vote')
  const [accused, setAccused] = useState('')
  const [stands, setStands] = useState(false)
  const [target, setTarget] = useState<string | null>(null)
  const [votes, setVotes] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The Mayor's vote counts 1.5 — but only against the accused, and only if it stands.
  const effectiveAccused = stands && accused ? accused : null
  const votedIds = Object.values(votes).flat()
  const weigh = (t: string) =>
    (votes[t]?.length ?? 0) + (effectiveAccused === t && mayor && votes[t]?.includes(mayor) ? 0.5 : 0)

  // Live outcome: most votes AND >= ceil(living/3); a tie means no elimination.
  const threshold = Math.ceil(living.length / 3)
  const tallies = living.map((p) => ({ id: p.id, n: weigh(p.id) })).filter((t) => t.n > 0)
  const top = tallies.length ? Math.max(...tallies.map((t) => t.n)) : 0
  const winners = tallies.filter((t) => t.n === top)
  const eliminated = top >= threshold && winners.length === 1 ? winners[0].id : null
  const outcome = !tallies.length
    ? 'No votes yet.'
    : winners.length > 1
      ? `Tie at ${top} votes — no one out.`
      : top < threshold
        ? `Top is ${top}, below the threshold of ${threshold} — no one out.`
        : `${name(eliminated!)} is voted out (${top} votes, threshold ${threshold}).`

  async function apply() {
    setBusy(true)
    setError(null)
    try {
      const payload = Object.fromEntries(tallies.map((t) => [t.id, votes[t.id]]))
      await resolveVote(game.id, payload, effectiveAccused)
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const bigRow = 'flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left'
  const unsel = 'border-line bg-surface text-ink hover:border-ink'
  const sel = 'border-ink bg-surface text-ink'

  // ── Step 1: the Mayor's accusation. The stance choice starts the vote. ──
  if (step === 'accuse') {
    return (
      <div className="space-y-3 text-left">
        <div>
          <p className="text-title text-ink">The Mayor's accusation</p>
          <p className="text-label text-muted">Mayor: {name(mayor!)}</p>
        </div>
        <p className="text-label text-muted">
          Who did {first(mayor!)} accuse? Or start the vote with none.
        </p>
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setAccused('')}
            className={`${bigRow} ${accused === '' ? sel : unsel}`}
          >
            <span className="text-title text-muted">No accusation</span>
          </button>
          {living
            .filter((p) => p.id !== mayor)
            .map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setAccused(p.id)}
                className={`${bigRow} ${accused === p.id ? sel : unsel}`}
              >
                <span className="w-8 shrink-0 text-headline font-semibold tabular-nums text-ink">
                  {p.seat}
                </span>
                <span className="text-body text-muted">{p.display_name}</span>
              </button>
            ))}
        </div>

        {accused === '' ? (
          <button
            type="button"
            data-testid="accuse-start"
            onClick={() => setStep('vote')}
            className="w-full rounded-lg bg-ember px-4 py-3 text-title text-ground"
          >
            Start the vote →
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setStands(true)
                setStep('vote')
              }}
              className="rounded-lg bg-ember px-3 py-3 text-title leading-tight text-ground"
            >
              {first(accused)} stands
              <span className="block text-label font-normal opacity-80">1.5× · start vote</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setStands(false)
                setStep('vote')
              }}
              className="rounded-lg border border-line px-3 py-3 text-title leading-tight text-ink hover:border-ink"
            >
              Doesn't stand
              <span className="block text-label font-normal text-muted">start vote</span>
            </button>
          </div>
        )}
        <button type="button" onClick={onDone} className="w-full text-label text-muted hover:text-ink">
          Cancel
        </button>
      </div>
    )
  }

  // ── Step 2b: assign voters to the tapped target, then Done back to the roster. ──
  if (target) {
    const mine = votes[target] ?? []
    const remaining = living.filter((p) => p.id !== target && !votedIds.includes(p.id))
    return (
      <div className="space-y-3 text-left">
        <div className="flex items-baseline justify-between border-b border-line pb-2">
          <p className="text-title text-ink">Votes for {first(target)}</p>
          <p className="text-title tabular-nums text-ember">{weigh(target)}</p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {mine.length === 0 && <span className="text-label text-muted">No voters yet.</span>}
          {mine.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() =>
                setVotes((cur) => ({ ...cur, [target]: cur[target].filter((x) => x !== v) }))
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-label text-ink hover:border-ink"
            >
              {name(v)} <span className="text-muted">✕</span>
            </button>
          ))}
        </div>

        <p className="text-label text-muted">Tap everyone who voted for them:</p>
        <div className="space-y-1.5">
          {remaining.map((p) => (
            <button
              key={p.id}
              type="button"
              data-testid="voter"
              data-seat={p.seat}
              onClick={() => setVotes((cur) => ({ ...cur, [target]: [...(cur[target] ?? []), p.id] }))}
              className={`${bigRow} border-dashed ${unsel}`}
            >
              <span className="text-body text-ember">+</span>
              <span className="w-8 shrink-0 text-headline font-semibold tabular-nums text-ink">
                {p.seat}
              </span>
              <span className="text-body text-muted">{p.display_name}</span>
            </button>
          ))}
          {remaining.length === 0 && (
            <p className="text-label text-muted">Everyone has cast a vote.</p>
          )}
        </div>

        <button
          type="button"
          data-testid="voters-done"
          onClick={() => setTarget(null)}
          className="w-full rounded-lg bg-ember px-4 py-3 text-title text-ground"
        >
          ✓ Done — {first(target)}
        </button>
      </div>
    )
  }

  // ── Step 2a: the roster overview (who voted for whom) + Apply. ──
  const overviewRow =
    'flex w-full flex-col items-start gap-1 rounded-xl border border-line bg-surface px-4 py-3 text-left hover:border-ink'
  return (
    <div className="space-y-3 text-left">
      <div>
        <p className="text-title tabular-nums text-ink">
          Day {game.phase_number} vote — threshold {threshold} of {living.length} living
        </p>
        {effectiveAccused && (
          <p className="mt-1 text-label text-muted">
            <span className="text-ember">Mayor accused {first(effectiveAccused)}.</span> Their vote for{' '}
            {first(effectiveAccused)} counts 1.5× — applied automatically; just record the vote as usual.
          </p>
        )}
      </div>
      <p className="text-label text-muted">
        Record the day vote — tap whoever received votes, then who voted for them.
      </p>

      <div className="space-y-1.5">
        {living.map((p) => {
          const n = weigh(p.id)
          const vs = votes[p.id] ?? []
          return (
            <button
              key={p.id}
              type="button"
              data-testid="vote-target"
              data-seat={p.seat}
              onClick={() => setTarget(p.id)}
              className={overviewRow}
            >
              <span className="flex w-full items-baseline gap-2">
                <span className="w-8 shrink-0 text-headline font-semibold tabular-nums text-ink">
                  {p.seat}
                </span>
                <span className="flex-1 text-body text-muted">{p.display_name}</span>
                {n > 0 && <span className="text-title font-semibold tabular-nums text-ember">{n}</span>}
              </span>
              {vs.length > 0 && (
                <span className="text-label text-muted">← {vs.map((v) => first(v)).join(', ')}</span>
              )}
            </button>
          )
        })}
      </div>

      <p data-testid="vote-outcome" className="text-body text-ink">
        {outcome}
      </p>
      {error && <p className="text-label text-ink">{error}</p>}

      <button
        type="button"
        data-testid="vote-apply"
        onClick={apply}
        disabled={busy}
        className="w-full rounded-lg bg-ember px-4 py-3 text-title text-ground disabled:opacity-50"
      >
        {busy ? 'Applying…' : 'Apply vote result'}
      </button>
      <div className="flex items-center justify-between">
        {mayorLiving ? (
          <button
            type="button"
            onClick={() => setStep('accuse')}
            className="text-label text-muted hover:text-ink"
          >
            ‹ Edit accusation
          </button>
        ) : (
          <span />
        )}
        <button type="button" onClick={onDone} className="text-label text-muted hover:text-ink">
          Cancel
        </button>
      </div>
    </div>
  )
}
