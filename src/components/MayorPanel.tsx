import { useState } from 'react'
import { electMayor } from '../lib/games'
import type { Game, Player, Card } from '../types'

type Props = {
  game: Game
  players: Player[]
  cards: Card[]
  onDone: () => void
}

// GM-only Mayor election (E5a). Same big target-first voting as the day vote, but
// no standing step (whoever gets votes is a candidate) and plurality wins — most
// votes, no threshold. A tie for the top runs a head-to-head SECOND ROUND among
// the tied candidates (client-side; the room re-votes). Still tied → no Mayor.
// Only the final round's votes + result are sent to the server.
export function MayorPanel({ game, players, cards, onDone }: Props) {
  const isLiving = (pid: string) => cards.some((c) => c.player_id === pid && !c.killed)
  const living = players.filter((p) => isLiving(p.id))
  const name = (pid: string) => {
    const p = players.find((x) => x.id === pid)
    return p ? `${p.seat}. ${p.display_name}` : '—'
  }
  const first = (pid: string) => players.find((x) => x.id === pid)?.display_name ?? '—'

  const [round, setRound] = useState<1 | 2>(1)
  const [runoff, setRunoff] = useState<string[]>([]) // candidate ids in the runoff
  const [votes, setVotes] = useState<Record<string, string[]>>({})
  const [target, setTarget] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Who can receive votes: round 1 = anyone living; round 2 = the tied top only.
  const candidates = round === 1 ? living : living.filter((p) => runoff.includes(p.id))
  const votedIds = Object.values(votes).flat()
  const count = (id: string) => votes[id]?.length ?? 0
  const cast = votedIds.length

  const tallies = candidates.map((p) => ({ id: p.id, n: count(p.id) })).filter((t) => t.n > 0)
  const top = tallies.length ? Math.max(...tallies.map((t) => t.n)) : 0
  const leaders = tallies.filter((t) => t.n === top)
  const winner = leaders.length === 1 ? leaders[0].id : null
  const tie = leaders.length > 1

  const outcome =
    cast === 0
      ? 'No votes yet.'
      : winner
        ? `${name(winner)} has the most votes — ${top} of ${cast} cast.`
        : round === 1
          ? `Tie at ${top} between ${leaders.map((l) => first(l.id)).join(' & ')} — run a second round.`
          : `Still tied at ${top} — no Mayor.`

  async function submit(mayor: string | null) {
    setBusy(true)
    setError(null)
    try {
      const payload = Object.fromEntries(Object.entries(votes).filter(([, vs]) => vs.length > 0))
      await electMayor(game.id, payload, mayor)
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  function startRunoff() {
    setRunoff(leaders.map((l) => l.id))
    setVotes({})
    setTarget(null)
    setRound(2)
  }

  const bigRow = 'flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left'
  const unsel = 'border-line bg-surface text-ink hover:border-ink'

  // ── Assign voters to the tapped candidate, then Done back to the roster. ──
  if (target) {
    const mine = votes[target] ?? []
    const remaining = living.filter((p) => p.id !== target && !votedIds.includes(p.id))
    return (
      <div className="space-y-3 text-left">
        <div className="flex items-baseline justify-between border-b border-line pb-2">
          <p className="text-title text-ink">Votes for {first(target)}</p>
          <p className="text-title tabular-nums text-ember">{count(target)}</p>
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

  // ── The roster overview (who voted for whom) + elect / runoff / no Mayor. ──
  const overviewRow =
    'flex w-full flex-col items-start gap-1 rounded-xl border border-line bg-surface px-4 py-3 text-left hover:border-ink'
  return (
    <div className="space-y-3 text-left">
      <div>
        <p className="text-title text-ink">Mayor election</p>
        <p className="text-label text-muted">
          {round === 1
            ? 'Round 1 — most votes wins'
            : `Round 2 — head-to-head: ${runoff.map((id) => first(id)).join(' vs ')}`}
        </p>
      </div>
      <p className="text-label text-muted">Tap a candidate to record who voted for them.</p>

      <div className="space-y-1.5">
        {candidates.map((p) => {
          const n = count(p.id)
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

      <div className="grid grid-cols-2 gap-2">
        {winner ? (
          <button
            type="button"
            data-testid="mayor-elect"
            onClick={() => submit(winner)}
            disabled={busy}
            className="rounded-lg bg-ember px-4 py-3 text-title text-ground disabled:opacity-50"
          >
            Elect {first(winner)}
          </button>
        ) : tie && round === 1 ? (
          <button
            type="button"
            onClick={startRunoff}
            disabled={busy}
            className="rounded-lg bg-ember px-4 py-3 text-title text-ground disabled:opacity-50"
          >
            Second round →
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="rounded-lg bg-ember px-4 py-3 text-title text-ground opacity-50"
          >
            Elect
          </button>
        )}
        <button
          type="button"
          data-testid="mayor-none"
          onClick={() => submit(null)}
          disabled={busy}
          className="rounded-lg border border-line px-4 py-3 text-title text-ink hover:border-ink disabled:opacity-50"
        >
          No Mayor
        </button>
      </div>
      <button type="button" onClick={onDone} className="w-full text-label text-muted hover:text-ink">
        Cancel
      </button>
    </div>
  )
}
